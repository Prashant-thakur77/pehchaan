"""One error shape for the whole API: {error, message_hi, message_en}."""

from __future__ import annotations

from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

MESSAGES: dict[str, tuple[str, str]] = {
    "bad_audio": (
        "रिकॉर्डिंग पढ़ी नहीं जा सकी। फिर से बोलिए।",
        "Could not read the recording. Please say it again.",
    ),
    "too_short": ("रिकॉर्डिंग बहुत छोटी थी।", "The recording was too short."),
    "not_found": ("यह चीज़ नहीं मिली।", "Not found."),
    "no_profile": ("पहले प्रोफ़ाइल बनाइए।", "Create a profile first."),
    "teach_more": ("पहले कम से कम 2 वाक्य सिखाइए।", "Teach at least 2 phrases first."),
    "confirm_not_ready": ("पहले हाँ और नहीं सिखाइए।", "Teach haan and nahi first."),
    "system_phrase": ("हाँ, नहीं और ग़लत था हटाए नहीं जा सकते।", "haan, nahi and galat tha cannot be deleted."),
    "not_ready": (
        "इंजन अभी तैयार हो रहा है, थोड़ी देर में फिर कोशिश करें।",
        "The engine is still getting ready, try again in a moment.",
    ),
    "expired": ("यह रिकॉर्डिंग अब उपलब्ध नहीं है।", "This recording is no longer available."),
    "bad_request": ("ग़लत अनुरोध।", "Invalid request."),
    "needs_haan": (
        "आपकी अपनी 'हाँ' के बिना कुछ नहीं किया जाता।",
        "Nothing is done without your own spoken 'haan'.",
    ),
    "bad_import": ("यह फ़ाइल इम्पोर्ट नहीं हो सकी।", "This file could not be imported."),
    "asr_off": ("आम वॉइस असिस्टेंट की तुलना बंद है।", "The normal-assistant comparison is off."),
    "tts_off": ("सर्वर की आवाज़ बंद है।", "Server voice is off."),
    "server_error": (
        "सर्वर में गड़बड़ हुई। फिर से कोशिश करें।",
        "Something went wrong on the server. Please try again.",
    ),
}


class AppError(Exception):
    def __init__(self, status: int, error: str, detail: str | None = None) -> None:
        super().__init__(error)
        self.status = status
        self.error = error
        self.detail = detail


def body(error: str, detail: str | None = None) -> dict[str, str]:
    hi, en = MESSAGES.get(error, MESSAGES["server_error"])
    out = {"error": error, "message_hi": hi, "message_en": en}
    if detail:
        out["detail"] = detail
    return out


async def app_error_handler(request: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, AppError)
    return JSONResponse(body(exc.error, exc.detail), status_code=exc.status)


async def http_error_handler(request: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, StarletteHTTPException)
    code = "not_found" if exc.status_code == 404 else "bad_request"
    return JSONResponse(body(code), status_code=exc.status_code)


async def validation_error_handler(request: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, RequestValidationError)
    first = exc.errors()[0] if exc.errors() else {}
    where = ".".join(str(p) for p in first.get("loc", []))
    return JSONResponse(body("bad_request", f"{where}: {first.get('msg', 'invalid')}"), status_code=422)
