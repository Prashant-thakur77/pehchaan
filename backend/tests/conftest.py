"""Test setup: fast MFCC features, a temporary data dir per test session, no models needed."""

from __future__ import annotations

import os
import tempfile

os.environ.setdefault("FEATURES", "mfcc")
os.environ.setdefault("AUGMENT", "0")
os.environ["DATA_DIR"] = tempfile.mkdtemp(prefix="pehchaan-test-")
