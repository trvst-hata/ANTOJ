"""Tokenization and similarity comparison helpers for plagiarism detection."""

from __future__ import annotations

from difflib import SequenceMatcher
import re

_BLOCK_COMMENT_RE = re.compile(r"/\*.*?\*/", re.DOTALL)
_LINE_COMMENT_C_RE = re.compile(r"//[^\n]*")
_LINE_COMMENT_PY_RE = re.compile(r"#[^\n]*")
_TOKEN_RE = re.compile(
    r'"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\'|[A-Za-z_]\w*|\d+(?:\.\d+)?|==|!=|<=|>=|&&|\|\||->|::|<<|>>|[+\-*/%=<>!&|^~()[\]{};:,.]'
)

_KEYWORDS = frozenset(
    {
        "if",
        "else",
        "elif",
        "for",
        "while",
        "do",
        "switch",
        "case",
        "break",
        "continue",
        "return",
        "def",
        "class",
        "import",
        "from",
        "as",
        "try",
        "except",
        "finally",
        "with",
        "in",
        "not",
        "and",
        "or",
        "int",
        "long",
        "double",
        "float",
        "char",
        "bool",
        "void",
        "auto",
        "const",
        "static",
        "public",
        "private",
        "protected",
        "using",
        "namespace",
        "struct",
        "vector",
        "string",
        "let",
        "var",
        "function",
        "true",
        "false",
        "null",
        "none",
        "main",
    }
)


def _strip_comments_preserve_lines(source_code: str, language: str) -> str:
    """Remove language comments while keeping line breaks intact for line mapping."""
    lang = (language or "").strip().lower()
    text = source_code or ""

    if lang in {"py", "python", "python3"}:
        return _LINE_COMMENT_PY_RE.sub("", text)

    def _keep_newlines(match: re.Match[str]) -> str:
        return "\n" * match.group(0).count("\n")

    text = _BLOCK_COMMENT_RE.sub(_keep_newlines, text)
    return _LINE_COMMENT_C_RE.sub("", text)


def _normalize_token(raw: str) -> str:
    if (raw.startswith('"') and raw.endswith('"')) or (
        raw.startswith("'") and raw.endswith("'")
    ):
        return "STR"
    if raw[0].isdigit():
        return "NUM"
    if raw[0].isalpha() or raw[0] == "_":
        lowered = raw.lower()
        return lowered if lowered in _KEYWORDS else "ID"
    return raw


def tokenize_with_lines(source_code: str, language: str) -> list[tuple[str, int]]:
    """Tokenize source code into normalized tokens paired with 1-based line numbers."""
    cleaned = _strip_comments_preserve_lines(source_code, language)
    tokens: list[tuple[str, int]] = []
    for line_no, line in enumerate(cleaned.splitlines(), start=1):
        for match in _TOKEN_RE.finditer(line):
            tokens.append((_normalize_token(match.group(0)), line_no))
    return tokens


def compare_two_codes(
    code_a: str,
    lang_a: str,
    code_b: str,
    lang_b: str,
    *,
    min_block_tokens: int = 4,
) -> dict[str, object]:
    """Compare two source code strings and return similarity percentage and matched blocks."""
    seq_a = tokenize_with_lines(code_a, lang_a)
    seq_b = tokenize_with_lines(code_b, lang_b)

    toks_a = [tok for tok, _ in seq_a]
    toks_b = [tok for tok, _ in seq_b]

    if not toks_a or not toks_b:
        return {"similarity_percent": 0.0, "matched_blocks": []}

    matcher = SequenceMatcher(None, toks_a, toks_b, autojunk=False)
    similarity = round(matcher.ratio() * 100, 1)

    matched_blocks: list[dict[str, int]] = []
    for block in matcher.get_matching_blocks():
        if block.size < min_block_tokens:
            continue
        lines_a = [seq_a[i][1] for i in range(block.a, block.a + block.size)]
        lines_b = [seq_b[j][1] for j in range(block.b, block.b + block.size)]
        matched_blocks.append(
            {
                "start_line_a": min(lines_a),
                "end_line_a": max(lines_a),
                "start_line_b": min(lines_b),
                "end_line_b": max(lines_b),
                "token_count": block.size,
            }
        )

    return {
        "similarity_percent": similarity,
        "matched_blocks": matched_blocks,
    }
