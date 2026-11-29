"""FastAPI app: /api routers, /ws, and the built React app with an SPA fallback, all on one port."""

from __future__ import annotations

import logging
import mimetypes
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, Response
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import errors, lifecycle
from .config import settings
from .routers import health

mimetypes.add_type("application/manifest+json", ".webmanifest")
mimetypes.add_type("text/javascript", ".js")

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
log = logging.getLogger("pehchaan")


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    await lifecycle.startup()
    yield
    await lifecycle.shutdown()


app = FastAPI(title="Pehchaan", lifespan=lifespan)
app.add_exception_handler(errors.AppError, errors.app_error_handler)
app.add_exception_handler(StarletteHTTPException, errors.http_error_handler)
app.add_exception_handler(RequestValidationError, errors.validation_error_handler)


@app.exception_handler(Exception)
async def server_error(request: Request, exc: Exception) -> JSONResponse:
    log.exception("unhandled error on %s", request.url.path)
    return JSONResponse(errors.body("server_error"), status_code=500)


for module in lifecycle.routers():
    app.include_router(module.router)
app.include_router(health.router)


def _static_file(path: str) -> FileResponse | None:
    root = settings.static_dir.resolve()
    if not root.exists():
        return None
    target = (root / path).resolve()
    if path and target.is_file() and root in target.parents:
        return FileResponse(target)
    index = root / "index.html"
    return FileResponse(index) if index.exists() else None


@app.api_route("/{path:path}", methods=["GET", "HEAD"], include_in_schema=False)
def spa(path: str) -> Response:
    """Serve the built app; any unknown non-API path falls back to index.html."""
    if path.startswith("api/") or path == "api" or path.startswith("ws/"):
        raise errors.AppError(404, "not_found")
    found = _static_file(path)
    if found is None:
        return JSONResponse(errors.body("not_found"), status_code=404)
    return found
