"""Flask Control Room dashboard with native Server-Sent Events (SSE).

Serves an MJPEG live stream, pushes newly recognised plates over native SSE
(``/api/events``) with cropped + OCR images attached, provides instant search
backed by SQLite/MySQL or disk captures, and exports filtered results as CSV.

Supports ``demo=True`` so the entire dashboard runs without TensorFlow, OpenCV,
or a connected RTSP camera.
"""

from __future__ import annotations

import base64
import csv
import io
import json
import queue
import threading
import time
from datetime import datetime
from pathlib import Path
from typing import Iterator

from flask import (
    Flask,
    Response,
    abort,
    flash,
    jsonify,
    render_template,
    request,
    send_from_directory,
)

from lpr import __version__, config
from lpr.plate_data import CATEGORIES, PROVINCES
from lpr.storage import (
    Capture,
    PlateDatabase,
    capture_dir_for,
    read_capture,
    recent_captures,
    search_captures,
    summarize_captures,
)
from lpr.web.demo import DemoStore

#: Seconds to idle when the camera has not produced a frame yet.
_IDLE_SLEEP = 0.05
#: Date format accepted by the search form and REST API.
_SEARCH_TIME_FORMAT = "%Y-%m-%d %H-%M"


class EventBroker:
    """Thread-safe fan-out broadcaster for native Server-Sent Events."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._subscribers: set[queue.Queue[str]] = set()

    def subscribe(self) -> queue.Queue[str]:
        q: queue.Queue[str] = queue.Queue(maxsize=64)
        with self._lock:
            self._subscribers.add(q)
        return q

    def unsubscribe(self, q: queue.Queue[str]) -> None:
        with self._lock:
            self._subscribers.discard(q)

    def publish(self, event: str, payload: dict) -> None:
        message = f"event: {event}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n"
        with self._lock:
            dead: list[queue.Queue[str]] = []
            for q in self._subscribers:
                try:
                    q.put_nowait(message)
                except queue.Full:
                    dead.append(q)
            for q in dead:
                self._subscribers.discard(q)


def _encode_cv_jpeg(image: object) -> str:
    if image is None:
        return ""
    import cv2

    ok, buf = cv2.imencode(".jpg", image)
    if not ok:
        return ""
    return base64.b64encode(buf.tobytes()).decode("utf-8")


def _result_to_capture(result: object, annotated: object = None) -> Capture:
    """Convert a live :class:`PlateResult` into a full :class:`Capture`."""
    crop_b64 = ""
    ocr_b64 = ""
    frame_b64 = ""

    capture_dir = getattr(result, "capture_dir", None)
    if capture_dir is not None and capture_dir.is_dir():
        disk_cap = read_capture(capture_dir)
        crop_b64 = disk_cap.plate_image or ""
        ocr_b64 = disk_cap.ocr_image or ""
        frame_b64 = disk_cap.frame_image or ""
    else:
        ocr_obj = getattr(result, "ocr", None)
        if ocr_obj is not None:
            ocr_b64 = _encode_cv_jpeg(getattr(ocr_obj, "annotated", None))
        frame_b64 = _encode_cv_jpeg(annotated)

    ocr_obj = getattr(result, "ocr", None)
    confidence = ocr_obj.mean_confidence if ocr_obj is not None and ocr_obj.confidences else None

    return Capture(
        timestamp=result.timestamp,
        directory=capture_dir,
        text=result.text,
        plate_image=crop_b64 or None,
        ocr_image=ocr_b64 or None,
        frame_image=frame_b64 or None,
        confidence=confidence,
        camera_id="CAM-01",
    )


def _parse_time_bounds(
    start_str: str, end_str: str
) -> tuple[int | None, int | None, str | None]:
    """Parse optional start/end date filters into hundredth-of-second ints."""
    bounds: list[int | None] = [None, None]
    for idx, (value, label) in enumerate(((start_str, "start"), (end_str, "end"))):
        if not value:
            continue
        parsed_dt: datetime | None = None
        for fmt in (_SEARCH_TIME_FORMAT, "%Y-%m-%dT%H:%M", "%Y-%m-%d"):
            try:
                parsed_dt = datetime.strptime(value, fmt)
                break
            except ValueError:
                continue
        if parsed_dt is None:
            return None, None, f"Invalid {label} date. Use YYYY-MM-DD HH-MM."
        bounds[idx] = int(parsed_dt.timestamp() * 100)
    return bounds[0], bounds[1], None


def create_app(
    pipeline: object | None = None,
    camera: object | None = None,
    *,
    demo: bool = False,
    outputs_dir: object | None = None,
    database: PlateDatabase | None = None,
) -> Flask:
    """Build the Flask Control Room application.

    Args:
        pipeline: Recognition pipeline; created lazily in live mode when omitted.
        camera: Video source; created lazily in live mode when omitted.
        demo: Run in self-contained demo mode using ``docs/images/`` fixtures
            with zero TensorFlow/OpenCV/camera dependency.
        outputs_dir: Override output directory for disk-backed reads.
        database: Override database instance (used by tests).
    """
    app = Flask(__name__)
    app.secret_key = config.WEB_SECRET_KEY

    broker = EventBroker()
    demo_store = DemoStore() if demo else None
    resolved_outputs = outputs_dir or config.OUTPUTS_DIR

    if not demo:
        if pipeline is None:
            from lpr.pipeline import LicensePlatePipeline

            pipeline = LicensePlatePipeline(database=database, outputs_dir=resolved_outputs)
        if camera is None:
            from lpr.camera import CameraStream

            camera = CameraStream().start()
    elif database is None:
        database = PlateDatabase(backend="none")

    def _active_db() -> PlateDatabase | None:
        if database is not None:
            return database
        if pipeline is not None:
            return getattr(pipeline, "database", None)
        return None

    def _load_all_captures(limit: int | None = None) -> list[Capture]:
        if demo_store is not None:
            return demo_store.list_captures(limit=limit)
        return recent_captures(limit=limit if limit is not None else 0, outputs_dir=resolved_outputs)

    def _query_captures(
        plate: str = "",
        province: str = "",
        category: str = "",
        start_int: int | None = None,
        end_int: int | None = None,
        limit: int | None = None,
    ) -> list[Capture]:
        if demo_store is not None:
            items = search_captures(
                demo_store.list_captures(),
                plate=plate or None,
                province=province or None,
                category=category or None,
                start=start_int,
                end=end_int,
            )
            return items[:limit] if limit else items

        db = _active_db()
        if db is not None and db.enabled and (plate or province or category or start_int or end_int):
            rows = db.search(
                plate=plate or None,
                province=province or None,
                category=category or None,
                start=start_int,
                end=end_int,
            )
            captures: list[Capture] = []
            for row in rows:
                directory = capture_dir_for(row["timestamp"], outputs_dir=resolved_outputs)
                if directory.is_dir():
                    cap = read_capture(directory)
                    captures.append(cap)
            if captures:
                return captures[:limit] if limit else captures

        # Fallback: direct disk scan (works even if DB is empty or disabled)
        all_items = recent_captures(limit=0, outputs_dir=resolved_outputs)
        filtered = search_captures(
            all_items,
            plate=plate or None,
            province=province or None,
            category=category or None,
            start=start_int,
            end=end_int,
        )
        return filtered[:limit] if limit else filtered

    def _template_context(captures: list[Capture], filters: dict | None = None) -> dict:
        all_caps = _load_all_captures()
        stats = summarize_captures(all_caps)
        db = _active_db()
        return {
            "version": __version__,
            "demo_mode": demo,
            "captures": captures,
            "stats": stats,
            "count_limit": config.WEB_PLATE_LIMIT,
            "db_backend": "demo" if demo else (db.backend if db else "none"),
            "provinces": sorted(set(PROVINCES.values())),
            "categories": sorted(set(CATEGORIES.values())),
            "filters": filters or {"plate": "", "province": "", "category": "", "start": "", "end": ""},
        }

    # -- static font & compiled React SPA assets --------------------------
    spa_dir = Path(app.static_folder or "") / "app"

    @app.route("/assets/fonts/<path:filename>")
    def serve_font(filename: str) -> Response:
        return send_from_directory(str(config.ASSETS_DIR / "fonts"), filename)

    @app.route("/assets/<path:filename>")
    def serve_spa_assets(filename: str) -> Response:
        return send_from_directory(str(spa_dir / "assets"), filename)

    @app.route("/images/<path:filename>")
    def serve_demo_images(filename: str) -> Response:
        return send_from_directory(str(config.DOCS_IMAGES_DIR), filename)

    # -- HTML pages -------------------------------------------------------
    @app.route("/")
    def index() -> Response | str:
        if (spa_dir / "index.html").is_file():
            return send_from_directory(str(spa_dir), "index.html")
        captures = _load_all_captures(limit=config.WEB_PLATE_LIMIT)
        return render_template("index.html", **_template_context(captures))

    @app.route("/search")
    def search() -> str:
        plate = (request.args.get("plate") or "").strip()
        province = (request.args.get("province") or "").strip()
        category = (request.args.get("category") or "").strip()
        start = (request.args.get("start") or "").strip()
        end = (request.args.get("end") or "").strip()
        filters = {
            "plate": plate,
            "province": province,
            "category": category,
            "start": start,
            "end": end,
        }

        start_int, end_int, err = _parse_time_bounds(start, end)
        if err:
            flash(err)
            return render_template("search.html", **_template_context([], filters))

        captures = _query_captures(
            plate=plate,
            province=province,
            category=category,
            start_int=start_int,
            end_int=end_int,
        )
        return render_template("search.html", **_template_context(captures, filters))

    # -- JSON REST API ----------------------------------------------------
    @app.route("/api/health")
    def api_health() -> Response:
        db = _active_db()
        camera_running = True if demo else bool(getattr(camera, "is_running", False))
        return jsonify(
            {
                "status": "ok",
                "version": __version__,
                "mode": "demo" if demo else "live",
                "camera_running": camera_running,
                "db_backend": "demo" if demo else (db.backend if db else "none"),
                "captures_count": len(_load_all_captures()),
            }
        )

    @app.route("/api/stats")
    def api_stats() -> Response:
        db = _active_db()
        stats = summarize_captures(_load_all_captures())
        stats["mode"] = "demo" if demo else "live"
        stats["db_backend"] = "demo" if demo else (db.backend if db else "none")
        stats["version"] = __version__
        return jsonify(stats)

    @app.route("/api/captures")
    def api_captures() -> Response:
        plate = (request.args.get("plate") or "").strip()
        province = (request.args.get("province") or "").strip()
        category = (request.args.get("category") or "").strip()
        start = (request.args.get("start") or "").strip()
        end = (request.args.get("end") or "").strip()
        include_images = (request.args.get("include_images") or "1") not in {"0", "false"}
        try:
            limit = int(request.args.get("limit") or config.WEB_PLATE_LIMIT)
        except ValueError:
            limit = config.WEB_PLATE_LIMIT

        start_int, end_int, err = _parse_time_bounds(start, end)
        if err:
            return jsonify({"error": err}), 400

        items = _query_captures(
            plate=plate,
            province=province,
            category=category,
            start_int=start_int,
            end_int=end_int,
            limit=max(0, limit),
        )
        return jsonify(
            {
                "count": len(items),
                "captures": [c.to_dict(include_images=include_images) for c in items],
            }
        )

    @app.route("/api/export.csv")
    def api_export_csv() -> Response:
        plate = (request.args.get("plate") or "").strip()
        province = (request.args.get("province") or "").strip()
        category = (request.args.get("category") or "").strip()
        start = (request.args.get("start") or "").strip()
        end = (request.args.get("end") or "").strip()

        start_int, end_int, err = _parse_time_bounds(start, end)
        if err:
            return jsonify({"error": err}), 400

        items = _query_captures(
            plate=plate,
            province=province,
            category=category,
            start_int=start_int,
            end_int=end_int,
        )

        buf = io.StringIO()
        buf.write("\ufeff")  # UTF-8 BOM for clean Persian rendering in Excel
        writer = csv.writer(buf)
        writer.writerow(
            ["Date", "Camera", "Raw Plate", "Persian Plate", "Province", "Category", "Confidence"]
        )
        for cap in items:
            p = cap.plate
            writer.writerow(
                [
                    cap.date,
                    cap.camera_id,
                    cap.text,
                    p.template if p else "",
                    (p.province or "") if p else "",
                    (p.category or "") if p else "",
                    f"{cap.confidence * 100:.1f}%" if cap.confidence is not None else "",
                ]
            )

        return Response(
            buf.getvalue(),
            mimetype="text/csv; charset=utf-8",
            headers={"Content-Disposition": 'attachment; filename="lpr-captures.csv"'},
        )

    @app.route("/api/events")
    def api_events() -> Response:
        """Native Server-Sent Events stream for real-time plate detections."""
        if request.args.get("once") == "1":
            return Response(
                "event: connected\ndata: {}\n\n",
                mimetype="text/event-stream",
                headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
            )

        sub = broker.subscribe()

        def stream() -> Iterator[str]:
            try:
                yield "event: connected\ndata: {}\n\n"
                while True:
                    try:
                        yield sub.get(timeout=15.0)
                    except queue.Empty:
                        yield ": keepalive\n\n"
            finally:
                broker.unsubscribe(sub)

        return Response(
            stream(),
            mimetype="text/event-stream",
            headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
        )

    @app.route("/api/demo/trigger", methods=["POST"])
    def api_demo_trigger() -> Response:
        if not demo or demo_store is None:
            abort(404)
        cap = demo_store.trigger_live_pass()
        payload = cap.to_dict(include_images=True)
        broker.publish("plate", payload)
        return jsonify(payload), 201

    # -- live MJPEG stream ------------------------------------------------
    def live_frames() -> Iterator[bytes]:
        if demo_store is not None:
            yield from demo_store.mjpeg_frames()
            return

        import cv2

        while getattr(camera, "is_running", False):
            frame = camera.read()
            if frame is None:
                time.sleep(_IDLE_SLEEP)
                continue

            detections = pipeline.detector.detect(frame)
            annotated = pipeline.annotate(frame, detections)

            for result in pipeline.process(frame, detections, annotated):
                print(f"[plate] {result.describe()}")
                if not result.deduplicated:
                    cap = _result_to_capture(result, annotated=annotated)
                    broker.publish("plate", cap.to_dict(include_images=True))

            encoded, buffer = cv2.imencode(".jpg", annotated)
            if not encoded:
                continue

            yield (
                b"--frame\r\nContent-Type: image/jpeg\r\n\r\n"
                + buffer.tobytes()
                + b"\r\n"
            )

    @app.route("/video_feed")
    def video_feed() -> Response:
        return Response(
            live_frames(), mimetype="multipart/x-mixed-replace; boundary=frame"
        )

    app.config["LPR_PIPELINE"] = pipeline
    app.config["LPR_CAMERA"] = camera
    app.config["LPR_BROKER"] = broker
    app.config["LPR_DEMO"] = demo
    return app
