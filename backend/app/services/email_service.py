"""Email delivery service for account recovery flows."""

import json
import logging
import smtplib
from email.message import EmailMessage
from urllib import request as url_request

from app.core.config import get_settings

logger = logging.getLogger(__name__)


def build_reset_password_link(raw_token: str) -> str:
    settings = get_settings()
    base_url = (settings.frontend_url or "http://localhost:5173").rstrip("/")
    return f"{base_url}/reset-password?token={raw_token}"


def build_reset_password_email(reset_link: str) -> tuple[str, str, str]:
    settings = get_settings()
    expire_minutes = settings.password_reset_expire_minutes
    subject = "[ANTOJ] Đặt lại mật khẩu tài khoản"
    text_body = (
        "Xin chào,\n\n"
        "Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản ANTOJ của bạn.\n"
        f"Truy cập liên kết sau (hiệu lực {expire_minutes} phút, chỉ dùng 1 lần):\n"
        f"{reset_link}\n\n"
        "Nếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này.\n"
    )
    html_body = (
        "<p>Xin chào,</p>"
        "<p>Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản <strong>ANTOJ</strong>.</p>"
        f'<p><a href="{reset_link}">Đặt lại mật khẩu</a> '
        f"(hiệu lực {expire_minutes} phút, chỉ dùng 1 lần).</p>"
        "<p>Nếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này.</p>"
    )
    return subject, text_body, html_body


def _send_via_smtp(to_email: str, subject: str, text_body: str, html_body: str) -> None:
    settings = get_settings()
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = settings.email_from
    msg["To"] = to_email
    msg.set_content(text_body)
    msg.add_alternative(html_body, subtype="html")

    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15) as server:
        if settings.smtp_use_tls:
            server.starttls()
        if settings.smtp_user and settings.smtp_password:
            server.login(settings.smtp_user, settings.smtp_password)
        server.send_message(msg)


def _send_via_resend(to_email: str, subject: str, text_body: str, html_body: str) -> None:
    settings = get_settings()
    payload = json.dumps(
        {
            "from": settings.email_from,
            "to": [to_email],
            "subject": subject,
            "text": text_body,
            "html": html_body,
        }
    ).encode("utf-8")

    req = url_request.Request(
        "https://api.resend.com/emails",
        data=payload,
        method="POST",
        headers={
            "Authorization": f"Bearer {settings.resend_api_key}",
            "Content-Type": "application/json",
        },
    )
    with url_request.urlopen(req, timeout=15) as resp:
        if resp.status >= 400:
            raise RuntimeError(f"Resend API trả về mã lỗi {resp.status}")


def send_password_reset_email(to_email: str, raw_token: str) -> str:
    settings = get_settings()
    reset_link = build_reset_password_link(raw_token)
    subject, text_body, html_body = build_reset_password_email(reset_link)
    provider = (settings.email_provider or "log").strip().lower()

    if provider == "log":
        logger.info("Password reset email [LOG] to=%s link=%s", to_email, reset_link)
        return reset_link
    if provider == "resend":
        if not settings.resend_api_key:
            raise RuntimeError("Thiếu RESEND_API_KEY cho EMAIL_PROVIDER=resend.")
        _send_via_resend(to_email, subject, text_body, html_body)
        return reset_link
    if not settings.smtp_host:
        raise RuntimeError("Thiếu SMTP_HOST cho EMAIL_PROVIDER=smtp.")
    _send_via_smtp(to_email, subject, text_body, html_body)
    return reset_link