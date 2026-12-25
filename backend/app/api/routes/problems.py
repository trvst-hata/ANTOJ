"""Problem listing, filtering, detail, management, and test case endpoints."""

import io
import os
import zipfile
from pathlib import Path as FilePath

from fastapi import APIRouter, Depends, File, HTTPException, Path, Query, UploadFile, status
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import require_admin_or_setter
from app.core.security import get_optional_bearer_user
from app.db.session import get_db
from app.models.problem import Problem
from app.models.tag import Tag
from app.models.test_case import TestCase
from app.models.user import User
from app.schemas.problem import (
    ProblemCreateRequest,
    ProblemDetailResponse,
    ProblemDifficulty,
    ProblemListResponse,
    ProblemManageListResponse,
    ProblemManageResponse,
    ProblemSortBy,
    ProblemStatusFilter,
    ProblemUpdateRequest,
    ProblemVisibilityFilter,
    SortOrder,
    TestCaseManageResponse,
    TestCaseUploadResponse,
)
from app.services.problem_service import (
    get_problem_detail,
    list_manageable_problems,
    list_public_problems,
)

router = APIRouter(prefix="/api/problems", tags=["problems"])

MAX_SINGLE_FILE_SIZE = 5 * 1024 * 1024       # 5 MB
MAX_ZIP_SIZE = 20 * 1024 * 1024               # 20 MB
MAX_ZIP_EXTRACTED_BYTES = 50 * 1024 * 1024  # 50 MB tổng sau giải nén
MAX_ZIP_ENTRIES = 500                       # tối đa số entry trong file zip


def _commit_or_409(db: Session, detail: str) -> None:
    """Commit transaction and translate SQLAlchemy IntegrityError into 409 Conflict."""
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=detail,
        )


def _get_problem_by_id_or_404(db: Session, problem_id: int) -> Problem:
    problem = db.query(Problem).filter(Problem.id == problem_id).first()
    if not problem:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Không tìm thấy bài tập với id={problem_id}.",
        )
    return problem


def _resolve_tags_or_400(db: Session, tag_ids: list[int]) -> list[Tag]:
    """Lấy danh sách Tag theo tag_ids, báo 400 nếu có id không tồn tại."""
    unique_ids = list(dict.fromkeys(tag_ids))
    if not unique_ids:
        return []

    tags = db.query(Tag).filter(Tag.id.in_(unique_ids)).all()
    found_ids = {t.id for t in tags}
    missing = [tid for tid in unique_ids if tid not in found_ids]
    if missing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Không tìm thấy Tag với id: {', '.join(map(str, missing))}.",
        )
    return tags


def _decode_text_or_400(raw: bytes, filename: str) -> str:
    try:
        return raw.decode("utf-8").replace("\r\n", "\n")
    except UnicodeDecodeError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"File '{filename}' không phải văn bản UTF-8 hợp lệ.",
        )


def _extract_io_pairs(files: list[UploadFile]) -> list[tuple[str, str, str]]:
    """Trả về danh sách (case_name, input_text, expected_output_text) sắp xếp theo tên."""
    if not files:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Vui lòng tải lên ít nhất một cặp file .in/.out hoặc file .zip.",
        )

    pairs: dict[str, dict[str, tuple[str, bytes]]] = {}

    def register_file(raw_name: str, data: bytes) -> None:
        clean_name = os.path.basename(raw_name)
        if not clean_name or clean_name.startswith("."):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Tên file không hợp lệ: '{raw_name}'.",
            )
        if len(data) > MAX_SINGLE_FILE_SIZE:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"File '{clean_name}' vượt quá dung lượng tối đa (5 MB).",
            )

        lower = clean_name.lower()
        if lower.endswith(".in"):
            base_key = clean_name[:-3]
            kind = "in"
        elif lower.endswith(".out"):
            base_key = clean_name[:-4]
            kind = "out"
        else:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"File '{clean_name}' sai định dạng. Chỉ chấp nhận .in, .out hoặc .zip.",
            )

        if not base_key:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Tên test case trống trong file '{clean_name}'.",
            )

        slot = pairs.setdefault(base_key, {})
        if kind in slot:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Trùng lặp file .{kind} cho test case '{base_key}'.",
            )
        slot[kind] = (clean_name, data)

    for upload in files:
        fname = upload.filename or ""
        content = upload.file.read()

        if fname.lower().endswith(".zip"):
            if len(content) == 0:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"File nén '{fname}' rỗng.",
                )
            if len(content) > MAX_ZIP_SIZE:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"File nén '{fname}' vượt quá dung lượng tối đa (20 MB).",
                )
            try:
                with zipfile.ZipFile(io.BytesIO(content), "r") as zf:
                    infos = zf.infolist()
                    if not infos:
                        raise HTTPException(
                            status_code=status.HTTP_400_BAD_REQUEST,
                            detail=f"File nén '{fname}' không chứa tệp nào.",
                        )
                    if len(infos) > MAX_ZIP_ENTRIES:
                        raise HTTPException(
                            status_code=status.HTTP_400_BAD_REQUEST,
                            detail=f"File nén '{fname}' vượt quá số lượng tệp tối đa ({MAX_ZIP_ENTRIES}).",
                        )

                    total_extracted = 0
                    for info in infos:
                        if info.is_dir():
                            continue
                        member_path = FilePath(info.filename)
                        if member_path.is_absolute() or ".." in member_path.parts:
                            raise HTTPException(
                                status_code=status.HTTP_400_BAD_REQUEST,
                                detail=f"Đường dẫn file trong zip không hợp lệ: '{info.filename}'.",
                            )
                        inner_name = os.path.basename(info.filename)
                        if inner_name.startswith("._") or inner_name == ".DS_Store":
                            continue

                        total_extracted += info.file_size
                        if (
                            info.file_size > MAX_SINGLE_FILE_SIZE
                            or total_extracted > MAX_ZIP_EXTRACTED_BYTES
                        ):
                            raise HTTPException(
                                status_code=status.HTTP_400_BAD_REQUEST,
                                detail=f"File nén '{fname}' vượt quá giới hạn giải nén (nghi ngờ Zip Bomb).",
                            )

                        extracted_bytes = zf.read(info.filename)
                        register_file(inner_name, extracted_bytes)
            except zipfile.BadZipFile:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"File '{fname}' không phải file .zip hợp lệ.",
                )
        else:
            register_file(fname, content)

    result: list[tuple[str, str, str]] = []
    for base_key, slot in sorted(pairs.items()):
        if "in" in slot and "out" not in slot:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Test case '{base_key}' có file .in nhưng thiếu file '{base_key}.out'.",
            )
        if "out" in slot and "in" not in slot:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Test case '{base_key}' có file .out nhưng thiếu file '{base_key}.in'.",
            )
        in_name, in_bytes = slot["in"]
        out_name, out_bytes = slot["out"]
        result.append(
            (
                base_key,
                _decode_text_or_400(in_bytes, in_name),
                _decode_text_or_400(out_bytes, out_name),
            )
        )

    return result


@router.get(
    "",
    response_model=ProblemListResponse,
    status_code=status.HTTP_200_OK,
    summary="List and filter public problems",
)
def read_problems(
    search: str | None = Query(default=None, max_length=100),
    difficulty: ProblemDifficulty | None = Query(default=None),
    status_filter: ProblemStatusFilter | None = Query(default=None),
    tags: str | None = Query(
        default=None,
        description="Danh sách slug Tag phân tách bằng dấu phẩy (ví dụ: quy-hoach-dong,do-thi)",
    ),
    sort_by: ProblemSortBy = Query(default="id"),
    sort_order: SortOrder = Query(default="asc"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_bearer_user),
) -> ProblemListResponse:
    """Return paginated public problems filtered by keyword, difficulty, status, tags and sorting."""
    tag_slugs = (
        [s.strip() for s in tags.split(",") if s.strip()]
        if tags
        else None
    )
    return list_public_problems(
        db,
        search=search,
        difficulty=difficulty,
        status_filter=status_filter,
        tags=tag_slugs,
        sort_by=sort_by,
        sort_order=sort_order,
        page=page,
        page_size=page_size,
        current_user=current_user,
    )


@router.get(
    "/manage",
    response_model=ProblemManageListResponse,
    status_code=status.HTTP_200_OK,
    summary="List all problems including hidden drafts (Admin/Setter)",
)
def read_manageable_problems(
    search: str | None = Query(default=None, max_length=100),
    difficulty: ProblemDifficulty | None = Query(default=None),
    visibility: ProblemVisibilityFilter = Query(default="ALL"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin_or_setter),
) -> ProblemManageListResponse:
    """Return paginated problems (public and hidden) with test case counts."""
    return list_manageable_problems(
        db,
        search=search,
        difficulty=difficulty,
        visibility=visibility,
        page=page,
        page_size=page_size,
    )


@router.get(
    "/{problem_ref}",
    response_model=ProblemDetailResponse,
    status_code=status.HTTP_200_OK,
    summary="Get problem detail and sample test cases",
)
def read_problem_detail(
    problem_ref: str = Path(..., min_length=1, max_length=50),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_bearer_user),
) -> ProblemDetailResponse:
    """Return full problem specification and sample test cases without exposing hidden tests."""
    return get_problem_detail(
        db,
        problem_ref=problem_ref,
        current_user=current_user,
    )


@router.post(
    "",
    response_model=ProblemManageResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new problem (Admin/Setter)",
)
def create_problem_endpoint(
    payload: ProblemCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin_or_setter),
) -> Problem:
    clean_code = payload.code.strip()
    clean_title = payload.title.strip()
    if not clean_code or not clean_title:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mã bài tập và tiêu đề không được chỉ chứa khoảng trắng.",
        )

    if db.query(Problem).filter(Problem.code == clean_code).first():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Mã bài tập '{clean_code}' đã tồn tại.",
        )

    resolved_tags = _resolve_tags_or_400(db, payload.tag_ids)

    problem = Problem(
        code=clean_code,
        title=clean_title,
        description=payload.description,
        input_format=payload.input_format,
        output_format=payload.output_format,
        constraints=payload.constraints,
        difficulty=payload.difficulty,
        time_limit_ms=payload.time_limit_ms,
        memory_limit_mb=payload.memory_limit_mb,
        is_public=payload.is_public,
        contest_id=payload.contest_id,
        created_by=current_user.id,
        tags=resolved_tags,
    )
    db.add(problem)
    _commit_or_409(db, f"Không thể tạo bài tập do xung đột dữ liệu (mã '{clean_code}' hoặc contest_id).")
    db.refresh(problem)
    return problem


@router.put(
    "/{problem_id}",
    response_model=ProblemManageResponse,
    status_code=status.HTTP_200_OK,
    summary="Update a problem (Admin/Setter)",
)
def update_problem_endpoint(
    problem_id: int,
    payload: ProblemUpdateRequest,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin_or_setter),
) -> Problem:
    problem = _get_problem_by_id_or_404(db, problem_id)
    updates = payload.model_dump(exclude_unset=True)

    tag_ids = updates.pop("tag_ids", None)

    if "code" in updates and updates["code"] is not None:
        clean_code = updates["code"].strip()
        if not clean_code:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Mã bài tập không được chỉ chứa khoảng trắng.",
            )
        dup = (
            db.query(Problem)
            .filter(Problem.code == clean_code, Problem.id != problem_id)
            .first()
        )
        if dup:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Mã bài tập '{clean_code}' đã tồn tại ở bài khác.",
            )
        updates["code"] = clean_code

    if "title" in updates and updates["title"] is not None:
        clean_title = updates["title"].strip()
        if not clean_title:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Tiêu đề bài tập không được chỉ chứa khoảng trắng.",
            )
        updates["title"] = clean_title

    for key, val in updates.items():
        setattr(problem, key, val)

    if tag_ids is not None:
        problem.tags = _resolve_tags_or_400(db, tag_ids)

    _commit_or_409(db, "Không thể cập nhật bài tập do xung đột mã hoặc ràng buộc dữ liệu.")
    db.refresh(problem)
    return problem


@router.delete(
    "/{problem_id}",
    status_code=status.HTTP_200_OK,
    summary="Delete a problem and its test cases (Admin/Setter)",
)
def delete_problem_endpoint(
    problem_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin_or_setter),
) -> dict[str, str]:
    problem = _get_problem_by_id_or_404(db, problem_id)
    db.delete(problem)
    _commit_or_409(db, f"Không thể xóa bài tập id={problem_id} do đang có dữ liệu tham chiếu.")
    return {"message": f"Đã xóa bài tập id={problem_id} cùng toàn bộ Test Case liên quan."}


@router.post(
    "/{problem_id}/testcases",
    response_model=TestCaseUploadResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Upload .in/.out pairs or .zip test cases (Admin/Setter)",
)
def upload_testcases_endpoint(
    problem_id: int,
    files: list[UploadFile] = File(...),
    is_sample: bool = False,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin_or_setter),
) -> TestCaseUploadResponse:
    problem = _get_problem_by_id_or_404(db, problem_id)
    extracted_pairs = _extract_io_pairs(files)

    max_order = (
        db.query(func.coalesce(func.max(TestCase.order_index), 0))
        .filter(TestCase.problem_id == problem.id)
        .scalar()
        or 0
    )

    created_items: list[TestCase] = []
    for idx, (_, in_text, out_text) in enumerate(extracted_pairs, start=1):
        tc = TestCase(
            problem_id=problem.id,
            input_data=in_text,
            expected_output=out_text,
            is_sample=is_sample,
            order_index=max_order + idx,
        )
        db.add(tc)
        created_items.append(tc)

    _commit_or_409(db, "Không thể lưu Test Case do xung đột dữ liệu.")
    for tc in created_items:
        db.refresh(tc)

    return TestCaseUploadResponse(
        uploaded_count=len(created_items),
        test_cases=created_items,
    )


@router.get(
    "/{problem_id}/testcases",
    response_model=list[TestCaseManageResponse],
    status_code=status.HTTP_200_OK,
    summary="List all test cases of a problem (Admin/Setter)",
)
def list_testcases_endpoint(
    problem_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin_or_setter),
) -> list[TestCase]:
    problem = _get_problem_by_id_or_404(db, problem_id)
    return (
        db.query(TestCase)
        .filter(TestCase.problem_id == problem.id)
        .order_by(TestCase.order_index.asc(), TestCase.id.asc())
        .all()
    )


@router.patch(
    "/{problem_id}/testcases/{testcase_id}/sample",
    response_model=TestCaseManageResponse,
    status_code=status.HTTP_200_OK,
    summary="Toggle or set sample flag on a test case (Admin/Setter)",
)
def toggle_sample_testcase_endpoint(
    problem_id: int,
    testcase_id: int,
    is_sample: bool | None = None,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin_or_setter),
) -> TestCase:
    problem = _get_problem_by_id_or_404(db, problem_id)
    tc = (
        db.query(TestCase)
        .filter(TestCase.id == testcase_id, TestCase.problem_id == problem.id)
        .first()
    )
    if not tc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy Test Case trong bài tập này.",
        )

    tc.is_sample = (not tc.is_sample) if is_sample is None else is_sample
    _commit_or_409(db, "Không thể cập nhật trạng thái Test Case do xung đột dữ liệu.")
    db.refresh(tc)
    return tc


@router.delete(
    "/{problem_id}/testcases/{testcase_id}",
    status_code=status.HTTP_200_OK,
    summary="Delete a single test case (Admin/Setter)",
)
def delete_testcase_endpoint(
    problem_id: int,
    testcase_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin_or_setter),
) -> dict[str, str]:
    problem = _get_problem_by_id_or_404(db, problem_id)
    tc = (
        db.query(TestCase)
        .filter(TestCase.id == testcase_id, TestCase.problem_id == problem.id)
        .first()
    )
    if not tc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy Test Case trong bài tập này.",
        )

    db.delete(tc)
    _commit_or_409(db, f"Không thể xóa Test Case id={testcase_id} do xung đột dữ liệu.")
    return {"message": f"Đã xóa Test Case id={testcase_id}."}
from typing import List, Optional
from fastapi import Depends, HTTPException, Query
from sqlalchemy import case
from sqlalchemy.orm import Session

# Kiểm tra lại đường dẫn import đúng theo project của bạn:
from app.models.submission import Submission
from app.models.user import User
from app.schemas.submission import SubmissionListItem@router.get("/{ref}/top-submissions", response_model=List[SubmissionListItem])
def get_top_submissions(
    ref: str,
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    # Nếu repo có hàm lấy user không bắt buộc (cho khách xem) thì thay vào đây
    current_user: Optional[User] = Depends(get_current_user),
):
    # Thay bằng hàm tìm bài theo {ref} đang có sẵn trong file problems.py
    problem = get_problem_by_ref(db, ref)
    if not problem:
        raise HTTPException(status_code=404, detail="Không tìm thấy đề bài")

    rows = (
        db.query(Submission, User)
        .join(User, Submission.user_id == User.id)
        .filter(
            Submission.problem_id == problem.id,
            Submission.verdict == "AC",  # chỉ lấy bài AC
        )
        .order_by(
            # Đẩy NULL xuống cuối (cách viết an toàn cho SQL Server)
            case((Submission.execution_time_ms.is_(None), 1), else_=0),
            Submission.execution_time_ms.asc(),
            case((Submission.memory_kb.is_(None), 1), else_=0),  # đổi nếu cột bộ nhớ tên khác
            Submission.memory_kb.asc(),
            Submission.created_at.asc(),
        )
        .limit(limit)
        .all()
    )

    is_privileged = False
    if current_user is not None:
        role_val = getattr(current_user.role, "value", current_user.role)
        is_privileged = str(role_val).lower() in {"admin", "setter"}

    return [
        SubmissionListItem(
            id=sub.id,
            problem_id=problem.id,
            problem_code=problem.code,       # đổi nếu cột mã bài tên khác (vd: problem.slug)
            problem_title=problem.title,     # xóa dòng này nếu schema không có problem_title
            username=user.username,
            language=sub.language,
            verdict=sub.verdict,
            execution_time_ms=sub.execution_time_ms,
            memory_kb=sub.memory_kb,         # đổi nếu cột bộ nhớ tên khác
            created_at=sub.created_at,
            can_view_code=(
                current_user is not None
                and (sub.user_id == current_user.id or is_privileged)
            ),
        )
        for sub, user in rows
    ]