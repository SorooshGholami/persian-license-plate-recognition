"""Persisting results: image/text files on disk, plus SQLite or MySQL storage.

On-disk layout (unchanged from v1, so historical captures load directly)::

    outputs/<date>/<timestamp>.jpg           full frame with detection boxes
    outputs/<date>/<timestamp>/
        <timestamp>.jpg                      cropped plate
        <timestamp>-OCR.jpg                  plate with per-character boxes
        <timestamp>.txt                      recognised plate text

SQLite (``outputs/lpr.db``) is enabled by default with zero external setup so
fast plate search works out of the box. MySQL remains supported via
``LPR_DB_BACKEND=mysql``. When the database is disabled or unreachable, the
pipeline degrades cleanly to disk-only persistence and disk-based search.
"""

from __future__ import annotations

import base64
import sqlite3
import threading
from collections import Counter
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import TYPE_CHECKING, Iterable

from lpr import config
from lpr.plate_format import (
    PlateInfo,
    normalize_plate_query,
    to_latin_digits,
    try_parse_plate,
)

if TYPE_CHECKING:
    import numpy as np

#: Database timestamps are stored as hundredths of a second since the epoch,
#: which keeps them sortable integers while preserving the capture precision.
_TIMESTAMP_SCALE = 100


def format_timestamp(moment: datetime | None = None) -> str:
    """Format ``moment`` the way capture directories are named."""
    moment = moment or datetime.now()
    return moment.strftime(config.TIMESTAMP_FORMAT)[:-4]


def timestamp_to_int(timestamp: str) -> int:
    """Convert a capture timestamp into its integer database form."""
    moment = datetime.strptime(timestamp, config.TIMESTAMP_FORMAT)
    return int(moment.timestamp() * _TIMESTAMP_SCALE)


def int_to_timestamp(value: float) -> str:
    """Inverse of :func:`timestamp_to_int`."""
    return format_timestamp(datetime.fromtimestamp(float(value) / _TIMESTAMP_SCALE))


@dataclass(frozen=True)
class Capture:
    """One saved detection, as read back from disk or demo fixtures."""

    timestamp: str
    directory: Path | None
    text: str
    plate_image: str | None
    """Base64-encoded JPEG of the cropped plate, ready for an ``<img>`` tag."""
    ocr_image: str | None
    """Base64-encoded JPEG of the annotated plate."""
    frame_image: str | None = None
    """Base64-encoded JPEG of the full camera frame with detection box."""
    confidence: float | None = None
    """Average OCR character confidence in ``[0.0, 1.0]`` when available."""
    camera_id: str = "CAM-01"

    @property
    def date(self) -> str:
        """Capture time without the fractional seconds."""
        return self.timestamp[:-3] if "." in self.timestamp else self.timestamp

    @property
    def plate(self) -> PlateInfo | None:
        """Parsed Iranian plate details, or ``None`` if invalid."""
        parsed, _ = try_parse_plate(self.text)
        return parsed

    @property
    def timestamp_int(self) -> int | None:
        """Sortable integer timestamp, or ``None`` if unparseable."""
        try:
            return timestamp_to_int(self.timestamp)
        except ValueError:
            return None

    def to_dict(self, *, include_images: bool = True) -> dict:
        """Serialise for templates, JSON APIs, and Server-Sent Events."""
        parsed = self.plate
        payload: dict = {
            "timestamp": self.timestamp,
            "date": self.date,
            "plate": self.text,
            "camera_id": self.camera_id,
            "confidence": round(self.confidence, 4) if self.confidence is not None else None,
            "valid": parsed is not None,
            "plate_info": parsed.to_dict() if parsed else None,
            "plate_fa": parsed.template if parsed else "",
            "province": (parsed.province or "") if parsed else "",
            "category": (parsed.category or "") if parsed else "",
        }
        if include_images:
            payload["plate_image"] = self.plate_image or ""
            payload["ocr_image"] = self.ocr_image or ""
            payload["frame_image"] = self.frame_image or ""
        return payload


# --------------------------------------------------------------------------
# Writing
# --------------------------------------------------------------------------
def save_capture(
    frame: "np.ndarray",
    plate: "np.ndarray",
    ocr_image: "np.ndarray",
    text: str,
    timestamp: str | None = None,
    outputs_dir: Path | None = None,
) -> Path:
    """Write one detection to disk and return its directory."""
    import cv2  # imported lazily so pure-Python web/tests do not need OpenCV

    timestamp = timestamp or format_timestamp()
    outputs_dir = Path(outputs_dir or config.OUTPUTS_DIR)

    day_dir = outputs_dir / timestamp.split(" ")[0]
    capture_dir = day_dir / timestamp
    capture_dir.mkdir(parents=True, exist_ok=True)

    cv2.imwrite(str(day_dir / f"{timestamp}.jpg"), frame)
    cv2.imwrite(str(capture_dir / f"{timestamp}.jpg"), plate)
    cv2.imwrite(str(capture_dir / f"{timestamp}-OCR.jpg"), ocr_image)
    (capture_dir / f"{timestamp}.txt").write_text(text, encoding="utf-8")

    return capture_dir


# --------------------------------------------------------------------------
# Reading & searching
# --------------------------------------------------------------------------
def _encode_image(path: Path) -> str:
    return base64.b64encode(path.read_bytes()).decode("utf-8")


def read_capture(directory: Path) -> Capture:
    """Load one capture directory into a :class:`Capture`."""
    directory = Path(directory)
    text, plate_image, ocr_image = "", None, None

    for entry in directory.iterdir():
        if not entry.is_file():
            continue
        if entry.name.endswith("-OCR.jpg"):
            ocr_image = _encode_image(entry)
        elif entry.suffix == ".jpg":
            plate_image = _encode_image(entry)
        elif entry.suffix == ".txt":
            text = entry.read_text(encoding="utf-8").strip()

    frame_path = directory.parent / f"{directory.name}.jpg"
    frame_image = _encode_image(frame_path) if frame_path.is_file() else None

    return Capture(
        timestamp=directory.name,
        directory=directory,
        text=text,
        plate_image=plate_image,
        ocr_image=ocr_image,
        frame_image=frame_image,
    )


def _parse_dir_names(parent: Path, pattern: str) -> list[datetime]:
    """Return sub-directory names of ``parent`` parsed with ``pattern``."""
    if not parent.is_dir():
        return []
    parsed = []
    for entry in parent.iterdir():
        if not entry.is_dir():
            continue
        try:
            parsed.append(datetime.strptime(entry.name, pattern))
        except ValueError:
            continue  # not a capture directory; ignore
    return parsed


def latest_day(outputs_dir: Path | None = None) -> Path | None:
    """Return the most recent day directory, or ``None`` if there is none."""
    outputs_dir = Path(outputs_dir or config.OUTPUTS_DIR)
    days = _parse_dir_names(outputs_dir, config.DATE_FORMAT)
    if not days:
        return None
    return outputs_dir / max(days).strftime(config.DATE_FORMAT)


def recent_captures(
    limit: int | None = None, outputs_dir: Path | None = None
) -> list[Capture]:
    """Return the newest captures across all days, newest first."""
    limit = limit if limit is not None else config.WEB_PLATE_LIMIT
    outputs_dir = Path(outputs_dir or config.OUTPUTS_DIR)
    days = sorted(_parse_dir_names(outputs_dir, config.DATE_FORMAT), reverse=True)
    if not days:
        return []

    results: list[Capture] = []
    for day in days:
        day_dir = outputs_dir / day.strftime(config.DATE_FORMAT)
        moments = sorted(
            _parse_dir_names(day_dir, config.TIMESTAMP_FORMAT), reverse=True
        )
        for moment in moments:
            capture_path = day_dir / moment.strftime(config.TIMESTAMP_FORMAT)[:-4]
            if capture_path.is_dir():
                results.append(read_capture(capture_path))
                if limit > 0 and len(results) >= limit:
                    return results
    return results


def search_captures(
    captures: Iterable[Capture],
    *,
    plate: str | None = None,
    province: str | None = None,
    category: str | None = None,
    start: int | None = None,
    end: int | None = None,
) -> list[Capture]:
    """Filter an iterable of captures by Latin/Persian plate, province, category, or time."""
    plate_q = normalize_plate_query(plate) if plate else ""
    province_q = (province or "").strip()
    category_q = (category or "").strip()

    matched: list[Capture] = []
    for cap in captures:
        parsed = cap.plate

        if plate_q:
            haystacks = [
                normalize_plate_query(cap.text),
                to_latin_digits(parsed.template).lower() if parsed else "",
                parsed.to_latin().lower() if parsed else "",
                (parsed.template if parsed else "").lower(),
            ]
            if not any(plate_q in h for h in haystacks if h):
                continue

        if province_q:
            if not parsed or (parsed.province or "") != province_q:
                continue

        if category_q:
            if not parsed or (parsed.category or "") != category_q:
                continue

        if start is not None or end is not None:
            ts = cap.timestamp_int
            if ts is None:
                continue
            if start is not None and ts < start:
                continue
            if end is not None and ts > end:
                continue

        matched.append(cap)

    return matched


def summarize_captures(captures: Iterable[Capture]) -> dict:
    """Compute telemetry KPIs for a collection of captures."""
    items = list(captures)
    total = len(items)
    valid_items = [c for c in items if c.plate is not None]
    unique_plates = {c.text for c in valid_items}
    provinces = Counter(c.plate.province for c in valid_items if c.plate and c.plate.province)
    categories = Counter(c.plate.category for c in valid_items if c.plate and c.plate.category)
    confidences = [c.confidence for c in items if c.confidence is not None]

    return {
        "total": total,
        "valid": len(valid_items),
        "valid_rate": round((len(valid_items) / total) * 100, 1) if total else 0.0,
        "unique_plates": len(unique_plates),
        "avg_confidence": (
            round((sum(confidences) / len(confidences)) * 100, 1) if confidences else None
        ),
        "top_province": provinces.most_common(1)[0][0] if provinces else None,
        "provinces": dict(provinces.most_common()),
        "categories": dict(categories.most_common()),
    }


def capture_dir_for(timestamp_value: float, outputs_dir: Path | None = None) -> Path:
    """Map a database timestamp back to its capture directory."""
    outputs_dir = Path(outputs_dir or config.OUTPUTS_DIR)
    timestamp = int_to_timestamp(timestamp_value)
    return outputs_dir / timestamp.split(" ")[0] / timestamp


# --------------------------------------------------------------------------
# Database (SQLite default + optional MySQL)
# --------------------------------------------------------------------------
class PlateDatabase:
    """Thread-safe plate database supporting SQLite (default), MySQL, or disabled."""

    _SQLITE_PLATE = """
        CREATE TABLE IF NOT EXISTS Plate (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            plate TEXT NOT NULL,
            plate_fa TEXT NULL,
            province TEXT NULL,
            category TEXT NULL,
            confidence REAL NULL,
            timestamp INTEGER NOT NULL
        )
    """

    _SQLITE_ERROR = """
        CREATE TABLE IF NOT EXISTS Error (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            Reason TEXT NOT NULL,
            TimeStamp TEXT NOT NULL
        )
    """

    _SQLITE_INDEX = (
        "CREATE INDEX IF NOT EXISTS idx_plate_timestamp ON Plate (timestamp DESC)"
    )

    _MYSQL_PLATE = """
        CREATE TABLE IF NOT EXISTS Plate (
            id INT NOT NULL AUTO_INCREMENT,
            plate VARCHAR(25) CHARACTER SET utf8mb4
                  COLLATE utf8mb4_general_ci NOT NULL,
            plate_fa VARCHAR(40) CHARACTER SET utf8mb4
                     COLLATE utf8mb4_general_ci NULL,
            province VARCHAR(60) CHARACTER SET utf8mb4
                     COLLATE utf8mb4_general_ci NULL,
            category VARCHAR(60) CHARACTER SET utf8mb4
                     COLLATE utf8mb4_general_ci NULL,
            confidence FLOAT NULL,
            timestamp BIGINT(30),
            PRIMARY KEY (id)
        )
    """

    _MYSQL_ERROR = """
        CREATE TABLE IF NOT EXISTS Error (
            id INT NOT NULL AUTO_INCREMENT,
            Reason VARCHAR(255) CHARACTER SET utf8mb4
                   COLLATE utf8mb4_general_ci NOT NULL,
            TimeStamp VARCHAR(40),
            PRIMARY KEY (id)
        )
    """

    def __init__(
        self,
        enabled: bool | None = None,
        *,
        backend: str | None = None,
        sqlite_path: Path | str | None = None,
    ) -> None:
        if backend is not None:
            resolved_backend = backend.lower()
        elif enabled is False:
            resolved_backend = "none"
        elif enabled is True:
            resolved_backend = "mysql" if config.DB_BACKEND == "mysql" else "sqlite"
        else:
            resolved_backend = config.DB_BACKEND

        self.backend = resolved_backend
        self.enabled = resolved_backend != "none"
        self.sqlite_path = Path(sqlite_path or config.DB_SQLITE_PATH)
        self._connection = None
        self._lock = threading.Lock()

        if self.enabled:
            try:
                self._connect()
                self._create_tables()
            except Exception as exc:  # noqa: BLE001 - degrade, never crash
                print(f"[db:{self.backend}] disabled: {exc}")
                self.enabled = False
                self.backend = "none"

    def _connect(self) -> None:
        if self.backend == "sqlite":
            self.sqlite_path.parent.mkdir(parents=True, exist_ok=True)
            conn = sqlite3.connect(str(self.sqlite_path), check_same_thread=False)
            conn.row_factory = sqlite3.Row
            conn.execute("PRAGMA journal_mode=WAL;")
            self._connection = conn
            return

        if self.backend == "mysql":
            import mysql.connector as mysql  # optional dependency

            self._connection = mysql.connect(
                host=config.DB_HOST,
                port=config.DB_PORT,
                user=config.DB_USER,
                passwd=config.DB_PASSWORD,
                database=config.DB_NAME,
            )
            return

        raise ValueError(f"Unsupported database backend: {self.backend!r}")

    def _placeholder(self) -> str:
        return "?" if self.backend == "sqlite" else "%s"

    def _execute(self, sql: str, values: tuple = ()) -> None:
        if not self.enabled or self._connection is None:
            return
        with self._lock:
            try:
                cursor = self._connection.cursor()
                cursor.execute(sql, values)
                self._connection.commit()
                cursor.close()
            except Exception as exc:  # noqa: BLE001 - a dead DB must not stop OCR
                print(f"[db:{self.backend}] write failed: {exc}")

    def _create_tables(self) -> None:
        if self.backend == "sqlite":
            self._execute(self._SQLITE_PLATE)
            self._execute(self._SQLITE_ERROR)
            self._execute(self._SQLITE_INDEX)
        else:
            self._execute(self._MYSQL_PLATE)
            self._execute(self._MYSQL_ERROR)

    def save_plate(
        self,
        text: str,
        timestamp: str,
        plate: PlateInfo | None,
        confidence: float | None = None,
    ) -> None:
        """Record a recognised plate."""
        ph = self._placeholder()
        self._execute(
            f"INSERT INTO Plate (plate, plate_fa, province, category, confidence, timestamp) "
            f"VALUES ({ph}, {ph}, {ph}, {ph}, {ph}, {ph})",
            (
                text,
                plate.template if plate else None,
                plate.province if plate else None,
                plate.category if plate else None,
                round(confidence, 4) if confidence is not None else None,
                timestamp_to_int(timestamp),
            ),
        )

    def save_error(self, reason: str, timestamp: str) -> None:
        """Record why a capture could not be parsed into a valid plate."""
        ph = self._placeholder()
        self._execute(
            f"INSERT INTO Error (Reason, TimeStamp) VALUES ({ph}, {ph})",
            (reason, timestamp),
        )

    def search(
        self,
        plate: str | None = None,
        start: int | None = None,
        end: int | None = None,
        province: str | None = None,
        category: str | None = None,
    ) -> list[dict]:
        """Query stored plates by text, province, category, and/or timestamp range."""
        if not self.enabled or self._connection is None:
            return []

        ph = self._placeholder()
        clauses: list[str] = []
        values: list[object] = []

        if plate:
            q = f"%{plate.strip()}%"
            clauses.append(f"(LOWER(plate) LIKE LOWER({ph}) OR plate_fa LIKE {ph})")
            values.extend([q, q])
        if province:
            clauses.append(f"province = {ph}")
            values.append(province.strip())
        if category:
            clauses.append(f"category = {ph}")
            values.append(category.strip())
        if start is not None and end is not None:
            clauses.append(f"timestamp BETWEEN {ph} AND {ph}")
            values.extend([start, end])
        elif start is not None:
            clauses.append(f"timestamp >= {ph}")
            values.append(start)
        elif end is not None:
            clauses.append(f"timestamp <= {ph}")
            values.append(end)

        sql = "SELECT * FROM Plate"
        if clauses:
            sql += " WHERE " + " AND ".join(clauses)
        sql += " ORDER BY timestamp DESC"

        with self._lock:
            try:
                if self.backend == "sqlite":
                    cursor = self._connection.cursor()
                    cursor.execute(sql, tuple(values))
                    rows = [dict(row) for row in cursor.fetchall()]
                else:
                    cursor = self._connection.cursor(dictionary=True)
                    cursor.execute(sql, tuple(values))
                    rows = cursor.fetchall()
                cursor.close()
                return rows
            except Exception as exc:  # noqa: BLE001
                print(f"[db:{self.backend}] query failed: {exc}")
                return []

    def close(self) -> None:
        with self._lock:
            if self._connection is not None:
                self._connection.close()
                self._connection = None
