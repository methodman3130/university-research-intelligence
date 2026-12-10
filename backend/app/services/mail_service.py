"""
Outbound transactional email, via Resend's plain HTTP API.

Using the HTTP API directly rather than the `resend` SDK keeps this to
one `requests` call — `requests` is already a dependency, so this adds
no new package. There's only one email in this app right now (password
reset); if that changes, this is the place to add the next one.
"""

import logging

import requests

from app.core.config import settings

logger = logging.getLogger(__name__)

RESEND_ENDPOINT = "https://api.resend.com/emails"


def send_password_reset_email(to_email: str, reset_link: str) -> bool:
    """Send the password-reset email. Returns True if Resend accepted
    it, False if email isn't configured or the send failed — the caller
    (auth_routes.forgot_password) decides what to do about False, since
    the right fallback differs between development and production."""
    if not settings.resend_api_key:
        return False

    try:
        response = requests.post(
            RESEND_ENDPOINT,
            headers={"Authorization": f"Bearer {settings.resend_api_key}"},
            json={
                "from": settings.mail_from,
                "to": [to_email],
                "subject": "Reset your UC Research Opportunities Hub password",
                "html": (
                    "<p>Someone requested a password reset for this account on "
                    "UC Research Opportunities Hub.</p>"
                    f'<p><a href="{reset_link}">Click here to choose a new password</a>.</p>'
                    "<p>This link works once and expires in 30 minutes. If you "
                    "didn't request this, you can safely ignore this email — "
                    "your password hasn't been changed.</p>"
                ),
            },
            timeout=10,
        )
        response.raise_for_status()
        return True
    except requests.RequestException:
        logger.exception("Failed to send password reset email to %s", to_email)
        return False
