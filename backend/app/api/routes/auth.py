"""Authentication endpoints: register, login, Google OAuth, password reset, and profile."""

from urllib.parse import urlencode, urlparse

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.rate_limit import check_rate_limit
from app.core.security import create_access_token, require_bearer_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.auth import (
    ForgotPasswordRequest,
    LoginRequest,
    MessageResponse,
    RegisterRequest,
    ResetPasswordRequest,
    TokenResponse,
    UserResponse,
)
from app.services.auth_service import (
    GOOGLE_AUTH_URL,
    authenticate_or_create_google_user,
    authenticate_user,
    create_google_oauth_state,
    exchange_google_code_for_userinfo,
    register_user,
    verify_google_oauth_state,
)
from app.services.password_reset_service import (
    request_password_reset,
    reset_password,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _resolve_public_origin(request: Request) -> str:
    """Resolve the public origin (scheme://host) accounting for reverse proxy headers."""
    forwarded_proto = request.headers.get("x-forwarded-proto")
    scheme = (
        forwarded_proto.split(",", 1)[0].strip()
        if forwarded_proto
        else request.url.scheme
    )
    forwarded_host = request.headers.get("x-forwarded-host")
    host = (
        forwarded_host.split(",", 1)[0].strip()
        if forwarded_host
        else (request.headers.get("host") or request.url.netloc)
    )
    return f"{scheme}://{host}"


def _extract_origin(url: str | None) -> str | None:
    if not url:
        return None
    parsed = urlparse(url.strip())
    if parsed.scheme in {"http", "https"} and parsed.netloc:
        return f"{parsed.scheme}://{parsed.netloc}"
    return None


def _resolve_frontend_origin(request: Request, settings: Settings) -> str:
    """Resolve the public frontend origin safely across proxies and explicit env config."""
    if settings.frontend_url:
        return settings.frontend_url.rstrip("/")

    forwarded_host = request.headers.get("x-forwarded-host")
    if forwarded_host:
        forwarded_proto = request.headers.get("x-forwarded-proto")
        scheme = (
            forwarded_proto.split(",", 1)[0].strip()
            if forwarded_proto
            else request.url.scheme
        )
        host = forwarded_host.split(",", 1)[0].strip()
        if host:
            return f"{scheme}://{host}"

    redirect_origin = _extract_origin(settings.google_redirect_uri)
    if redirect_origin:
        return redirect_origin

    cors_set = {o.rstrip("/") for o in settings.cors_origins}
    for hdr in ("origin", "referer"):
        candidate = _extract_origin(request.headers.get(hdr))
        if candidate and candidate in cors_set:
            return candidate

    return _resolve_public_origin(request)


@router.get(
    "/google/status",
    status_code=status.HTTP_200_OK,
    summary="Report whether Google OAuth is configured on the server",
)
def google_status(
    request: Request,
    settings: Settings = Depends(get_settings),
) -> dict[str, object]:
    """Expose non-secret Google OAuth configuration status for the login UI."""
    frontend_origin = _resolve_frontend_origin(request, settings)
    redirect_uri = (
        settings.google_redirect_uri
        or f"{frontend_origin}/api/auth/google/callback"
    )
    return {
        "enabled": bool(settings.google_client_id and settings.google_client_secret),
        "redirect_uri": redirect_uri,
    }


@router.get(
    "/google/login",
    status_code=status.HTTP_302_FOUND,
    summary="Redirect user to Google OAuth 2.0 consent screen",
)
def google_login(
    request: Request,
    settings: Settings = Depends(get_settings),
) -> RedirectResponse:
    """Initiate Google OAuth 2.0 Authorization Code flow."""
    frontend_origin = _resolve_frontend_origin(request, settings)
    if not settings.google_client_id or not settings.google_client_secret:
        return RedirectResponse(
            url=f"{frontend_origin}/login?google_error=not_configured",
            status_code=status.HTTP_302_FOUND,
        )

    redirect_uri = (
        settings.google_redirect_uri
        or f"{frontend_origin}/api/auth/google/callback"
    )
    state = create_google_oauth_state(
        settings,
        redirect_uri=redirect_uri,
        frontend_origin=frontend_origin,
    )
    params = urlencode(
        {
            "client_id": settings.google_client_id,
            "redirect_uri": redirect_uri,
            "response_type": "code",
            "scope": "openid email profile",
            "state": state,
            "prompt": "select_account",
        }
    )
    return RedirectResponse(
        url=f"{GOOGLE_AUTH_URL}?{params}",
        status_code=status.HTTP_302_FOUND,
    )


@router.get(
    "/google/callback",
    status_code=status.HTTP_302_FOUND,
    summary="Handle Google OAuth 2.0 callback and issue ANTOJ JWT",
)
def google_callback(
    request: Request,
    code: str | None = Query(default=None),
    state: str | None = Query(default=None),
    error: str | None = Query(default=None),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> RedirectResponse:
    """Verify OAuth state, exchange code with Google, upsert user, and redirect with JWT."""
    fallback_origin = _resolve_frontend_origin(request, settings)
    frontend_origin = fallback_origin
    redirect_uri = (
        settings.google_redirect_uri
        or f"{fallback_origin}/api/auth/google/callback"
    )

    if state:
        try:
            state_claims = verify_google_oauth_state(state, settings)
            if isinstance(state_claims.get("frontend_origin"), str):
                frontend_origin = state_claims["frontend_origin"]
            if isinstance(state_claims.get("redirect_uri"), str):
                redirect_uri = state_claims["redirect_uri"]
        except ValueError:
            return RedirectResponse(
                url=f"{frontend_origin}/login?google_error=invalid_state",
                status_code=status.HTTP_302_FOUND,
            )
    elif error:
        return RedirectResponse(
            url=f"{frontend_origin}/login?google_error=cancelled",
            status_code=status.HTTP_302_FOUND,
        )
    else:
        return RedirectResponse(
            url=f"{frontend_origin}/login?google_error=invalid_state",
            status_code=status.HTTP_302_FOUND,
        )

    if error:
        return RedirectResponse(
            url=f"{frontend_origin}/login?google_error=cancelled",
            status_code=status.HTTP_302_FOUND,
        )

    if not code:
        return RedirectResponse(
            url=f"{frontend_origin}/login?google_error=invalid_state",
            status_code=status.HTTP_302_FOUND,
        )

    try:
        userinfo = exchange_google_code_for_userinfo(
            code=code,
            redirect_uri=redirect_uri,
            settings=settings,
        )
    except Exception:
        return RedirectResponse(
            url=f"{frontend_origin}/login?google_error=exchange_failed",
            status_code=status.HTTP_302_FOUND,
        )

    try:
        user = authenticate_or_create_google_user(db, userinfo["email"])
    except HTTPException as exc:
        error_code = (
            "account_disabled"
            if exc.status_code == status.HTTP_403_FORBIDDEN
            else "exchange_failed"
        )
        return RedirectResponse(
            url=f"{frontend_origin}/login?google_error={error_code}",
            status_code=status.HTTP_302_FOUND,
        )

    access_token = create_access_token(user=user, settings=settings)
    return RedirectResponse(
        url=f"{frontend_origin}/auth/google/callback#token={access_token}",
        status_code=status.HTTP_302_FOUND,
    )


@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new user account",
)
def register(
    payload: RegisterRequest,
    db: Session = Depends(get_db),
) -> User:
    """Register a new standard user account and return safe profile fields."""
    return register_user(db, payload)


@router.post(
    "/login",
    response_model=TokenResponse,
    status_code=status.HTTP_200_OK,
    summary="Authenticate and obtain a JWT access token",
)
def login(
    payload: LoginRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> TokenResponse:
    """Verify credentials and return a signed Bearer JWT plus user metadata."""
    user = authenticate_user(db, payload)
    access_token = create_access_token(user=user, settings=settings)
    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        user=UserResponse.model_validate(user),
    )


@router.post(
    "/refresh",
    response_model=TokenResponse,
    status_code=status.HTTP_200_OK,
    summary="Issue a fresh JWT access token for an active authenticated user",
)
def refresh_token(
    current_user: User = Depends(require_bearer_user),
    settings: Settings = Depends(get_settings),
) -> TokenResponse:
    """Sliding session refresh: replace a valid token with a newly signed JWT."""
    if not current_user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is disabled.",
        )
    access_token = create_access_token(user=current_user, settings=settings)
    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        user=UserResponse.model_validate(current_user),
    )


@router.get(
    "/me",
    response_model=UserResponse,
    status_code=status.HTTP_200_OK,
    summary="Get the currently authenticated user",
)
def get_me(current_user: User = Depends(require_bearer_user)) -> User:
    """Return the profile of the user identified by the Bearer JWT."""
    return current_user


@router.post(
    "/forgot-password",
    response_model=MessageResponse,
    status_code=status.HTTP_200_OK,
    summary="Request a password reset email",
)
def forgot_password_endpoint(
    payload: ForgotPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> MessageResponse:
    client_ip = request.client.host if request.client else "unknown"
    check_rate_limit(
        f"forgot:ip:{client_ip}",
        max_requests=5,
        window_seconds=900,
    )
    check_rate_limit(
        f"forgot:email:{payload.email.strip().lower()}",
        max_requests=3,
        window_seconds=900,
    )
    message = request_password_reset(db, payload.email)
    return MessageResponse(message=message)


@router.post(
    "/reset-password",
    response_model=MessageResponse,
    status_code=status.HTTP_200_OK,
    summary="Reset password using a one-time token",
)
def reset_password_endpoint(
    payload: ResetPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> MessageResponse:
    client_ip = request.client.host if request.client else "unknown"
    check_rate_limit(
        f"reset:ip:{client_ip}",
        max_requests=10,
        window_seconds=900,
    )
    message = reset_password(db, payload.token, payload.new_password)
    return MessageResponse(message=message)