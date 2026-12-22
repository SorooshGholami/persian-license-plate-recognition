# Iranian License Plate Recognition (LPR v2.0)

[![CI](https://github.com/SorooshGholami/persian-license-plate-recognition/actions/workflows/ci.yml/badge.svg)](https://github.com/SorooshGholami/persian-license-plate-recognition/actions/workflows/ci.yml)
![Python 3.9–3.11](https://img.shields.io/badge/Python-3.9--3.11-3776ab)
![React + Tailwind v4](https://img.shields.io/badge/Frontend-React%20%2B%20Tailwind%20v4-38bdf8)
![Flask + SSE](https://img.shields.io/badge/Backend-Flask%20%2B%20Native%20SSE-0ea5e9)
![License](https://img.shields.io/badge/License-Proprietary-slate)

End-to-end detection, Persian character recognition, SQLite/MySQL archiving, and a real-time **Control Room web dashboard** for Iranian vehicle license plates.

A fine-tuned **SSD MobileNet V2 FPN** locates the plate in a frame, OpenCV connected-component segmentation splits it into characters, and a **VGG-style CNN** trained on the [Iranis dataset](https://github.com/mut-deep/IRANIS-dataset) classifies each glyph in a single batched call. The result is validated against the Iranian 7-digit plate format, resolved to its issuing province and vehicle category, deduplicated temporally across consecutive video frames, and streamed over native **Server-Sent Events (SSE)** to the dashboard.

> **Interactive live preview:** [**Open Control Room Demo &rarr;**](https://sorooshgholami.github.io/persian-license-plate-recognition/demo.html)
> Filter real pipeline captures by Latin or Persian plate text, switch cameras, inspect full-frame/cropped/OCR lightboxes, simulate live passes, and export CSV directly in the browser.

![Iranian LPR v2.0 Control Room](docs/preview-dashboard.png)

<details>
<summary>Full-frame + Cropped Plate + OCR Lightbox Preview</summary>

![LPR Capture Inspection Lightbox](docs/preview-lightbox.png)

</details>

---

## What is new in v2.0

- **Modern React + TypeScript + Tailwind CSS v4 Control Room UI:** Replaced legacy Bootstrap/jQuery/Socket.IO with a custom frosted Mist-Graphite glass dashboard (`frontend/`) featuring multi-camera viewport, authentic Iranian plate rendering (`I.R. IRAN` band, province code, vehicle category), per-character OCR breakdown, live province telemetry bar, Archive & Forensic Search view, and full-frame/crop/OCR inspection lightbox.
- **Native Server-Sent Events (SSE) + REST API:** Replaced `Flask-SocketIO` with lightweight standard HTTP SSE (`/api/events`) plus `/api/captures`, `/api/stats`, `/api/health`, and UTF-8-BOM `/api/export.csv`. Live detections stream cropped & OCR images in real time, and Archive Search queries SQLite/MySQL directly via `/api/captures`.
- **Built-in SQLite + Disk Search Fallback:** Search works out of the box with zero external database setup (`outputs/lpr.db`, WAL mode), supports both Latin (`45Sin86183`) and Persian (`۴۵س۸۶۱`) queries, and still supports MySQL (`LPR_DB_BACKEND=mysql`).
- **Temporal Deduplication:** Suppresses redundant saves when the same vehicle stays in frame across consecutive frames (`LPR_DEDUP_SECONDS=5.0`).
- **One-Command Demo & Docker Mode:** Run `python scripts/run_web.py --demo` or `docker compose up` to launch the full dashboard using real captures with zero GPU, TensorFlow, or camera required.

---

## Architecture

```mermaid
flowchart LR
    A[Frame<br/>RTSP / Webcam / Image] --> B[PlateDetector<br/>SSD MobileNet V2 FPN]
    B --> C[Clean Crop<br/>score &gt; 0.7]
    C --> D[PlateOCR<br/>OpenCV + VGG CNN]
    D --> E[parse_plate<br/>IR-7D Validate + Province]
    E --> F{Temporal Dedup<br/>5s Window}
    F --> G[(outputs/ + SQLite / MySQL)]
    F --> H[Flask REST + SSE<br/>Control Room UI]
```

An Iranian civilian plate is **two digits, one Persian letter, three digits, and a two-digit province code**. Raw OCR output such as `12PwD35373` is validated by `lpr.plate_format`, converted to Persian (`۱۲♿۳۵۳۷۳`), and mapped to its province (`فارس`) and category (`معلولان و جانبازان`).

---

## Quick Start

### 1. Instant Demo Mode (no TensorFlow or camera needed)

```bash
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install Flask
python scripts/run_web.py --demo --port 5000
```

Or with Docker:

```bash
docker compose up --build
```

Open <http://127.0.0.1:5000>.

### 2. Full Recognition Pipeline (TensorFlow + OpenCV)

Requires **Python 3.9–3.11** (`requirements.txt` pins `tensorflow<2.16` to preserve compatibility with the trained Keras `.h5` OCR weights and vendored TF Object Detection API).

```bash
pip install -r requirements.txt
cp .env.example .env

python scripts/detect_image.py photo.jpg --show      # offline still image
python scripts/detect_video.py --source 0            # live camera / RTSP
python scripts/run_web.py --host 0.0.0.0 --port 5000 # live Control Room
```

---

## REST & Real-Time SSE API

| Endpoint | Method | Purpose |
| --- | --- | --- |
| `/` | `GET` | Live Control Room dashboard (MJPEG stream, KPIs, spotlight, live table) |
| `/search` | `GET` | Archive search by Latin/Persian plate, province, category, and date range |
| `/api/captures` | `GET` | JSON query (`?plate=&province=&category=&start=&end=&limit=&include_images=0\|1`) |
| `/api/stats` | `GET` | Telemetry KPIs (totals, unique vehicles, avg confidence, top provinces) |
| `/api/events` | `GET` | Native Server-Sent Events (`text/event-stream`) pushing live detections |
| `/api/export.csv` | `GET` | UTF-8-BOM CSV export of filtered captures (Excel-ready Persian text) |
| `/api/health` | `GET` | JSON service health check (`status`, `version`, `mode`, `db_backend`) |
| `/api/demo/trigger` | `POST` | Emits one real capture over SSE when running with `--demo` |

---

## Project Layout

```text
.
├── .github/workflows/ci.yml   pytest + Ruff CI verification
├── configs/                   pipeline.config, label_map.pbtxt
├── lpr/
│   ├── config.py              .env-aware central configuration
│   ├── detector.py            SSD MobileNet V2 FPN plate detector
│   ├── ocr.py                 OpenCV character segmentation + VGG CNN
│   ├── plate_format.py        IR-7D format validation & Persian conversion
│   ├── plate_data.py          Provinces, letters, vehicle categories
│   ├── plate_render.py        Clean Iranian plate renderer
│   ├── camera.py              Threaded, self-reconnecting RTSP/video capture
│   ├── storage.py             Disk + SQLite (WAL) / MySQL persistence & search
│   ├── pipeline.py            End-to-end pipeline + temporal deduplication
│   └── web/                   Flask Control Room (REST + SSE + --demo mode)
├── scripts/                   CLI entry points (detect_image, detect_video, run_web, train_*)
├── assets/                    Persian font (Nazaninb.ttf) & blank plate template
├── docs/                      Interactive GitHub Pages demo (`demo.html`), real capture images & previews
├── frontend/                  React + TypeScript + Vite + Tailwind CSS v4 Control Room source
├── tests/                     Unit & web API test suite (runs without TF/GPU)
├── Dockerfile                 Container image for the Control Room
└── docker-compose.yml         One-command local container deployment
```

---

## Configuration

All settings load from environment variables or `.env` (gitignored). See [`.env.example`](.env.example).

| Variable | Default | Purpose |
| --- | --- | --- |
| `LPR_CAMERA_SOURCE` | `0` | RTSP URL, video path, or webcam index |
| `LPR_DETECTION_THRESHOLD` | `0.7` | Minimum score to crop a plate |
| `LPR_DEDUP_SECONDS` | `5.0` | Cooldown suppressing duplicate consecutive reads |
| `LPR_DB_BACKEND` | `sqlite` | `sqlite` (zero-config), `mysql`, or `none` |
| `LPR_DB_SQLITE_PATH` | `outputs/lpr.db` | SQLite database file path |
| `LPR_WEB_PORT` | `5000` | Control Room HTTP port |

---

## Verification & Tests

Pure-Python unit tests and Flask REST/SSE integration tests run without TensorFlow or a camera:

```bash
pytest -v
ruff check lpr scripts tests
```

---

## License

**Proprietary — All Rights Reserved.** This repository is a **public source-available preview**; no licence is granted to use, copy, modify, or distribute the software without prior written permission. See [LICENSE](LICENSE) and [NOTICE](NOTICE).

Contact: **soroosh1267@gmail.com**
