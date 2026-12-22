"""Integration tests for the Flask v2.0 Control Room & REST/SSE API."""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from lpr.web import create_app


def test_demo_pages_and_api_endpoints():
    app = create_app(demo=True)
    app.config["TESTING"] = True
    client = app.test_client()

    # Main Control Room page serves compiled React SPA (or SSR fallback) with zero legacy Bootstrap/jQuery
    home = client.get("/")
    assert home.status_code == 200
    html = home.get_data(as_text=True)
    assert "Iranian Plate Recognition" in html
    assert "bootstrap.min.css" not in html
    assert "socket.io.js" not in html

    # Captures API returns parsed Iranian plates & provinces
    all_caps = client.get("/api/captures?include_images=0").get_json()
    assert all_caps["count"] == 6
    assert any(c["plate"] == "79D79781" and c["province"] == "چهارمحال و بختیاری" for c in all_caps["captures"])

    # Health check
    health = client.get("/api/health").get_json()
    assert health["status"] == "ok"
    assert health["mode"] == "demo"
    assert health["captures_count"] == 6

    # Telemetry stats
    stats = client.get("/api/stats").get_json()
    assert stats["total"] == 6
    assert stats["valid"] == 6
    assert stats["unique_plates"] == 6

    # REST filtering by Latin, Persian, and province
    by_latin = client.get("/api/captures?plate=45Sin&include_images=0").get_json()
    assert by_latin["count"] == 1
    assert by_latin["captures"][0]["plate"] == "45Sin86183"

    by_persian = client.get("/api/captures?plate=۴۵س&include_images=0").get_json()
    assert by_persian["count"] == 1

    by_prov = client.get("/api/captures?province=تهران&include_images=0").get_json()
    assert by_prov["count"] == 1
    assert by_prov["captures"][0]["plate"] == "52D68911"

    # Search HTML view
    search_res = client.get("/search?category=حمل+و+نقل+عمومی")
    assert search_res.status_code == 200
    assert "97PuV54683" in search_res.get_data(as_text=True)

    # CSV export includes UTF-8 BOM and Persian text
    csv_res = client.get("/api/export.csv")
    assert csv_res.status_code == 200
    csv_text = csv_res.get_data(as_text=True)
    assert csv_text.startswith("\ufeffDate,Camera,Raw Plate")
    assert "79D79781" in csv_text
    assert "فارس" in csv_text

    # SSE endpoint headers
    sse = client.get("/api/events?once=1")
    assert sse.status_code == 200
    assert "text/event-stream" in sse.content_type
    assert "event: connected" in sse.get_data(as_text=True)

    # Demo live pass trigger
    triggered = client.post("/api/demo/trigger")
    assert triggered.status_code == 201
    payload = triggered.get_json()
    assert payload["plate"]
    assert payload["plate_image"]
    assert payload["ocr_image"]
    assert client.get("/api/health").get_json()["captures_count"] == 7

    # Bundled font serves cleanly
    font_res = client.get("/assets/fonts/Nazaninb.ttf")
    assert font_res.status_code == 200
    assert len(font_res.data) > 1000
