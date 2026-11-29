"""Runtime settings, read once from the environment. Every value has a default, so no .env is needed."""

from __future__ import annotations

import os
import subprocess
from dataclasses import dataclass, field
from pathlib import Path


def _git_sha() -> str:
    try:
        out = subprocess.run(
            ["git", "rev-parse", "--short", "HEAD"],
            capture_output=True,
            text=True,
            timeout=2,
            cwd=Path(__file__).resolve().parent,
        )
        return out.stdout.strip() or "dev"
    except (OSError, subprocess.SubprocessError):
        return "dev"


def _float_or_none(name: str) -> float | None:
    raw = os.environ.get(name, "").strip()
    return float(raw) if raw else None


@dataclass
class Settings:
    port: int = field(default_factory=lambda: int(os.environ.get("PORT", "3000")))
    data_dir: Path = field(default_factory=lambda: Path(os.environ.get("DATA_DIR", "/data")))
    model_dir: Path = field(default_factory=lambda: Path(os.environ.get("MODEL_DIR", "/models")))
    features: str = field(default_factory=lambda: os.environ.get("FEATURES", "wavlm").lower())
    phrase_score: str = field(default_factory=lambda: os.environ.get("PHRASE_SCORE", "min").lower())
    augment: bool = field(default_factory=lambda: os.environ.get("AUGMENT", "1") != "0")
    cutoff_env: float | None = field(default_factory=lambda: _float_or_none("CUTOFF_DEFAULT"))
    margin_env: float | None = field(default_factory=lambda: _float_or_none("MARGIN_ABS"))
    compare_asr: bool = field(default_factory=lambda: os.environ.get("COMPARE_ASR", "0") == "1")
    tts: str = field(default_factory=lambda: os.environ.get("TTS", "browser").lower())
    escalate_s: float = field(default_factory=lambda: float(os.environ.get("ESCALATE_S", "20")))
    version: str = field(default_factory=lambda: os.environ.get("APP_VERSION") or _git_sha())
    static_dir: Path = field(
        default_factory=lambda: Path(os.environ.get("STATIC_DIR", Path(__file__).resolve().parent / "static"))
    )
    seed_dir: Path = field(
        default_factory=lambda: Path(
            os.environ.get("SEED_DIR", Path(__file__).resolve().parent.parent / "seed")
        )
    )
    results_path: Path = field(
        default_factory=lambda: Path(
            os.environ.get(
                "RESULTS_PATH", Path(__file__).resolve().parent.parent.parent / "eval" / "results.json"
            )
        )
    )

    def __post_init__(self) -> None:
        if self.features not in ("wavlm", "mfcc"):
            self.features = "wavlm"
        if self.phrase_score not in ("min", "best2"):
            self.phrase_score = "min"

    @property
    def db_path(self) -> Path:
        return self.data_dir / "pehchaan.db"

    @property
    def samples_dir(self) -> Path:
        return self.data_dir / "samples"


settings = Settings()


def reload_settings() -> Settings:
    """Re-read the environment in place, so every module holding `settings` sees the change (tests)."""
    settings.__dict__.update(Settings().__dict__)
    return settings
