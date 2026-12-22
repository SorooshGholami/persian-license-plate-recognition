"""Self-contained demo fixtures for running the web dashboard without TensorFlow.

Uses the six real pipeline captures stored under ``docs/images/`` so anyone can
launch the full Flask Control Room UI, MJPEG stream, Server-Sent Events feed,
search/filtering, lightbox inspection, and CSV export with a single command::

    python scripts/run_web.py --demo
"""

from __future__ import annotations

import base64
import threading
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Iterator

from lpr import config
from lpr.storage import Capture, format_timestamp


@dataclass(frozen=True)
class DemoRecord:
    slug: str
    camera_id: str
    timestamp: str
    text: str
    confidence: float


DEMO_RECORDS: tuple[DemoRecord, ...] = (
    DemoRecord("capture-06", "CAM-04", "2026-07-26 10-46-30.55", "79D79781", 0.984),
    DemoRecord("capture-05", "CAM-02", "2026-07-26 10-36-51.55", "45Sin86183", 0.968),
    DemoRecord("capture-04", "CAM-03", "2026-07-26 10-36-11.30", "98D35271", 0.976),
    DemoRecord("capture-03", "CAM-01", "2026-07-26 10-35-04.69", "97PuV54683", 0.952),
    DemoRecord("capture-02", "CAM-05", "2026-07-26 10-27-00.15", "56D89871", 0.991),
    DemoRecord("capture-01", "CAM-06", "2026-07-25 20-52-10.44", "52D68911", 0.973),
)


def _b64(path: Path) -> str | None:
    if not path.is_file():
        return None
    return base64.b64encode(path.read_bytes()).decode("utf-8")


class DemoStore:
    """In-memory store seeded with real pipeline captures for ``--demo`` mode."""

    def __init__(self, images_dir: Path | None = None) -> None:
        self.images_dir = Path(images_dir or config.DOCS_IMAGES_DIR)
        self._lock = threading.Lock()
        self._cursor = 0
        self._captures: list[Capture] = [
            self._build_capture(rec, rec.timestamp) for rec in DEMO_RECORDS
        ]
        self._frame_bytes: list[bytes] = self._load_frames()

    def _build_capture(self, rec: DemoRecord, timestamp: str) -> Capture:
        return Capture(
            timestamp=timestamp,
            directory=None,
            text=rec.text,
            plate_image=_b64(self.images_dir / f"{rec.slug}-plate.jpg"),
            ocr_image=_b64(self.images_dir / f"{rec.slug}-ocr.jpg"),
            frame_image=_b64(self.images_dir / f"{rec.slug}-frame.jpg"),
            confidence=rec.confidence,
            camera_id=rec.camera_id,
        )

    def _load_frames(self) -> list[bytes]:
        frames: list[bytes] = []
        for rec in DEMO_RECORDS:
            p = self.images_dir / f"{rec.slug}-frame.jpg"
            if p.is_file():
                frames.append(p.read_bytes())
        return frames

    def list_captures(self, limit: int | None = None) -> list[Capture]:
        with self._lock:
            items = list(self._captures)
        if limit and limit > 0:
            return items[:limit]
        return items

    def trigger_live_pass(self) -> Capture:
        """Emit the next real capture with a fresh timestamp to demo SSE."""
        with self._lock:
            rec = DEMO_RECORDS[self._cursor % len(DEMO_RECORDS)]
            self._cursor += 1
            cap = self._build_capture(rec, format_timestamp())
            self._captures.insert(0, cap)
            if len(self._captures) > 100:
                self._captures = self._captures[:100]
            return cap

    def mjpeg_frames(self, interval: float = 2.5) -> Iterator[bytes]:
        """Yield real detection frames as a valid MJPEG multipart stream."""
        if not self._frame_bytes:
            return
        idx = 0
        while True:
            payload = self._frame_bytes[idx % len(self._frame_bytes)]
            idx += 1
            yield (
                b"--frame\r\nContent-Type: image/jpeg\r\n\r\n"
                + payload
                + b"\r\n"
            )
            time.sleep(interval)
