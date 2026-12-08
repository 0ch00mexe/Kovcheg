#!/usr/bin/env python3
"""
Ковчег (Classic) — минималистичная классическая версия десктоп-окна
на стандартной системной теме без дополнительного оформления.
"""

from __future__ import annotations

import sys
from pathlib import Path

_DIR = str(Path(__file__).resolve().parent)
if _DIR not in sys.path:
    sys.path.insert(0, _DIR)

from kovcheg_gui import main  # noqa: E402

if __name__ == "__main__":
    main(classic=True)
