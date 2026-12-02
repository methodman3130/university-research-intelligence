"""Vercel serverless entry point for the FastAPI backend.

Vercel's Python runtime looks for a module-level ASGI callable named
``app``. Everything else — routing, CORS, auth — stays in
``backend/app/main.py`` exactly as it was on Render, so this file is a
thin adapter and not a second copy of the application.

``vercel.json`` rewrites /api/* and /health to this function. Vercel
hands the ASGI app the *original* request path, so FastAPI's routes
(``/api/auth/register`` and friends) match unchanged.
"""

import os
import sys

# backend/ is not an installed package; put it on the path so the
# existing `from app.main import app` import tree resolves untouched.
sys.path.insert(
    0,
    os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "backend"),
)

from app.main import app  # noqa: E402  (path setup must precede import)

__all__ = ["app"]
