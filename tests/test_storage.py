"""Tests for SQLite persistence, disk capture reading, and search helpers."""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from lpr.plate_format import parse_plate
from lpr.storage import (
    PlateDatabase,
    int_to_timestamp,
    read_capture,
    recent_captures,
    search_captures,
    summarize_captures,
    timestamp_to_int,
)


def _write_fake_capture(outputs_dir: Path, ts: str, text: str) -> Path:
    day = ts.split(" ")[0]
    day_dir = outputs_dir / day
    cap_dir = day_dir / ts
    cap_dir.mkdir(parents=True, exist_ok=True)
    (day_dir / f"{ts}.jpg").write_bytes(b"FRAME")
    (cap_dir / f"{ts}.jpg").write_bytes(b"PLATE")
    (cap_dir / f"{ts}-OCR.jpg").write_bytes(b"OCR")
    (cap_dir / f"{ts}.txt").write_text(f"{text}\n", encoding="utf-8")
    return cap_dir


def test_timestamp_round_trip():
    ts = "2026-07-26 10-46-30.55"
    value = timestamp_to_int(ts)
    assert int_to_timestamp(value) == ts


def test_disk_capture_read_and_search(tmp_path: Path):
    _write_fake_capture(tmp_path, "2026-07-25 20-52-10.44", "52D68911")
    _write_fake_capture(tmp_path, "2026-07-26 10-36-51.55", "45Sin86183")
    _write_fake_capture(tmp_path, "2026-07-26 10-46-30.55", "79D79781")

    caps = recent_captures(limit=10, outputs_dir=tmp_path)
    assert [c.text for c in caps] == ["79D79781", "45Sin86183", "52D68911"]
    assert caps[0].frame_image is not None
    assert caps[0].plate is not None
    assert caps[0].plate.province == "چهارمحال و بختیاری"

    single = read_capture(tmp_path / "2026-07-26" / "2026-07-26 10-36-51.55")
    assert single.text == "45Sin86183"
    assert single.plate.province == "فارس"

    # Search by Latin partial, Persian digits, and province
    assert len(search_captures(caps, plate="45sin")) == 1
    assert len(search_captures(caps, plate="۴۵س")) == 1
    assert len(search_captures(caps, province="تهران")) == 1

    stats = summarize_captures(caps)
    assert stats["total"] == 3
    assert stats["valid"] == 3
    assert stats["unique_plates"] == 3


def test_sqlite_database_round_trip(tmp_path: Path):
    db_path = tmp_path / "lpr.db"
    db = PlateDatabase(backend="sqlite", sqlite_path=db_path)
    assert db.enabled is True
    assert db.backend == "sqlite"

    p1 = parse_plate("79D79781")
    p2 = parse_plate("97PuV54683")
    db.save_plate("79D79781", "2026-07-26 10-46-30.55", p1, confidence=0.98)
    db.save_plate("97PuV54683", "2026-07-26 10-35-04.69", p2, confidence=0.95)
    db.save_error("expected 7 digits", "2026-07-26 10-30-00.00")

    all_rows = db.search()
    assert len(all_rows) == 2
    assert all_rows[0]["plate"] == "79D79781"

    fars_rows = db.search(province="فارس")
    assert len(fars_rows) == 1
    assert fars_rows[0]["category"] == "حمل و نقل عمومی"

    persian_rows = db.search(plate="۹۷ع")
    assert len(persian_rows) == 1
    db.close()
