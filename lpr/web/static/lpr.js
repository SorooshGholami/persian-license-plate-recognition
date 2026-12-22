(() => {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function esc(str) {
    return String(str ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function renderPlateHtml(info, small = true) {
    if (!info) {
      return '<span class="pill">Invalid plate</span>';
    }
    const cls = small ? "ir-plate sm" : "ir-plate";
    return `
      <span class="${cls}" role="img" aria-label="Iranian plate ${esc(info.template)}">
        <span class="pl-band">
          <span class="pl-flag"><i></i><i></i><i></i></span>
          <span class="pl-ir">I.R.<br>IRAN</span>
        </span>
        <span class="pl-face">
          <span class="pl-seg">${esc(info.prefix)}</span>
          <span class="pl-seg pl-letter">${esc(info.letter)}</span>
          <span class="pl-seg">${esc(info.serial)}</span>
        </span>
        <span class="pl-prov">
          <span class="pl-word">ایران</span>
          <span class="pl-code">${esc(info.province_code)}</span>
        </span>
      </span>
    `;
  }

  function imgSrc(b64) {
    return b64 ? `data:image/jpeg;base64,${b64}` : "";
  }

  function buildRow(cap, isNew = false) {
    const tr = document.createElement("tr");
    if (isNew) tr.classList.add("row-new");
    tr.dataset.capture = JSON.stringify(cap);
    tr.dataset.raw = (cap.plate || "").toLowerCase();
    tr.dataset.fa = (cap.plate_fa || "").toLowerCase();
    tr.dataset.province = cap.province || "";
    tr.dataset.category = cap.category || "";

    const metaParts = [cap.province, cap.category].filter(Boolean).join(" · ");
    const confBadge = cap.confidence != null
      ? `<span class="pill conf">${(cap.confidence * 100).toFixed(1)}%</span>`
      : "";

    const plateThumb = cap.plate_image
      ? `<button type="button" class="thumb-btn" data-inspect="1"><img src="${imgSrc(cap.plate_image)}" alt="Cropped ${esc(cap.plate)}"></button>`
      : '<span class="card-meta">—</span>';

    const ocrThumb = cap.ocr_image
      ? `<button type="button" class="thumb-btn" data-inspect="1"><img src="${imgSrc(cap.ocr_image)}" alt="OCR ${esc(cap.plate)}"></button>`
      : '<span class="card-meta">—</span>';

    tr.innerHTML = `
      <td class="cell-time">
        <div>${esc(cap.date)}</div>
        <span class="cam-tag">${esc(cap.camera_id || "CAM-01")}</span>
      </td>
      <td>
        ${renderPlateHtml(cap.plate_info, true)}
        ${metaParts ? `<div class="cell-meta">${esc(metaParts)}</div>` : ""}
      </td>
      <td>
        <div class="meta-pills" style="justify-content:flex-start;">
          <span class="pill raw">${esc(cap.plate || "—")}</span>
          ${confBadge}
        </div>
      </td>
      <td>${plateThumb}</td>
      <td>${ocrThumb}</td>
      <td>
        <button type="button" class="btn btn-sm" data-inspect="1">Inspect</button>
      </td>
    `;
    return tr;
  }

  function updateSpotlight(cap) {
    const stage = $("#spotlight-plate");
    if (!stage || !cap) return;
    stage.innerHTML = renderPlateHtml(cap.plate_info, false);

    const pills = $("#spotlight-pills");
    if (pills) {
      const conf = cap.confidence != null
        ? `<span class="pill conf">${(cap.confidence * 100).toFixed(1)}% OCR</span>`
        : "";
      pills.innerHTML = `
        <span class="pill raw">${esc(cap.plate)}</span>
        ${cap.province ? `<span class="pill fa">${esc(cap.province)}</span>` : ""}
        ${cap.category ? `<span class="pill fa">${esc(cap.category)}</span>` : ""}
        ${conf}
      `;
    }

    const cropImg = $("#spotlight-crop-img");
    if (cropImg && cap.plate_image) cropImg.src = imgSrc(cap.plate_image);

    const ocrImg = $("#spotlight-ocr-img");
    if (ocrImg && cap.ocr_image) ocrImg.src = imgSrc(cap.ocr_image);

    const meta = $("#spotlight-meta");
    if (meta) meta.textContent = `${cap.camera_id || "CAM-01"} · ${cap.date}`;

    const panel = $("#spotlight-panel");
    if (panel) panel.dataset.capture = JSON.stringify(cap);
  }

  /* --------------------------------------------------------- Lightbox */
  const modal = $("#inspect-modal");
  function openModal(cap) {
    if (!modal || !cap) return;
    $("#modal-title").textContent = `${cap.camera_id || "CAM-01"} · ${cap.date}`;
    $("#modal-plate").innerHTML = renderPlateHtml(cap.plate_info, false);
    const meta = [cap.plate, cap.province, cap.category].filter(Boolean).join("  ·  ");
    $("#modal-meta").textContent = meta;

    const frameWrap = $("#modal-frame-wrap");
    const frameImg = $("#modal-frame-img");
    if (cap.frame_image) {
      frameImg.src = imgSrc(cap.frame_image);
      frameWrap.style.display = "block";
    } else {
      frameWrap.style.display = "none";
    }

    const cropImg = $("#modal-crop-img");
    cropImg.src = imgSrc(cap.plate_image);
    cropImg.parentElement.style.display = cap.plate_image ? "block" : "none";

    const ocrImg = $("#modal-ocr-img");
    ocrImg.src = imgSrc(cap.ocr_image);
    ocrImg.parentElement.style.display = cap.ocr_image ? "block" : "none";

    modal.classList.add("open");
  }

  function closeModal() {
    if (modal) modal.classList.remove("open");
  }

  document.addEventListener("click", (ev) => {
    const inspectBtn = ev.target.closest("[data-inspect]");
    if (inspectBtn) {
      const holder = inspectBtn.closest("[data-capture]");
      if (holder && holder.dataset.capture) {
        try {
          openModal(JSON.parse(holder.dataset.capture));
        } catch {
          // ignore malformed payload
        }
      }
      return;
    }
    if (ev.target.closest("[data-close-modal]") || ev.target === modal) {
      closeModal();
    }
  });

  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") closeModal();
  });

  /* --------------------------------------------------- Client-side Filter */
  function normalizeQuery(text) {
    const fa = "۰۱۲۳۴۵۶۷۸۹";
    return String(text || "")
      .trim()
      .replace(/[۰-۹]/g, (d) => String(fa.indexOf(d)))
      .replace(/\s+/g, "")
      .toLowerCase();
  }

  function applyLiveFilter() {
    const table = $("#live-plates-body");
    if (!table) return;
    const q = normalizeQuery($("#filter-plate")?.value || "");
    const prov = $("#filter-province")?.value || "";
    const cat = $("#filter-category")?.value || "";

    let visible = 0;
    for (const tr of $$("tr[data-capture]", table)) {
      const matchPlate =
        !q ||
        (tr.dataset.raw || "").includes(q) ||
        normalizeQuery(tr.dataset.fa || "").includes(q);
      const matchProv = !prov || tr.dataset.province === prov;
      const matchCat = !cat || tr.dataset.category === cat;
      const show = matchPlate && matchProv && matchCat;
      tr.style.display = show ? "" : "none";
      if (show) visible += 1;
    }

    const counter = $("#table-count");
    if (counter) counter.textContent = `${visible} shown`;

    const exportLink = $("#export-csv-btn");
    if (exportLink) {
      const params = new URLSearchParams();
      if ($("#filter-plate")?.value.trim()) params.set("plate", $("#filter-plate").value.trim());
      if (prov) params.set("province", prov);
      if (cat) params.set("category", cat);
      const qs = params.toString();
      exportLink.href = `/api/export.csv${qs ? `?${qs}` : ""}`;
    }
  }

  ["#filter-plate", "#filter-province", "#filter-category"].forEach((sel) => {
    const el = $(sel);
    if (el) el.addEventListener("input", applyLiveFilter);
    if (el) el.addEventListener("change", applyLiveFilter);
  });

  const resetBtn = $("#filter-reset");
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      if ($("#filter-plate")) $("#filter-plate").value = "";
      if ($("#filter-province")) $("#filter-province").value = "";
      if ($("#filter-category")) $("#filter-category").value = "";
      applyLiveFilter();
    });
  }

  /* --------------------------------------------------- Stats Refresh */
  async function refreshStats() {
    try {
      const res = await fetch("/api/stats");
      if (!res.ok) return;
      const s = await res.json();
      const set = (id, val) => {
        const el = $(id);
        if (el && val != null) el.textContent = val;
      };
      set("#kpi-total", s.total);
      set("#kpi-total-sub", `${s.valid} validated (${s.valid_rate}%)`);
      set("#kpi-unique", s.unique_plates);
      set("#kpi-conf", s.avg_confidence != null ? `${s.avg_confidence}%` : `${s.valid_rate}%`);
      set("#kpi-province", s.top_province || "—");
    } catch {
      // ignore transient network errors
    }
  }

  /* --------------------------------------------------- Native SSE Feed */
  const tbody = $("#live-plates-body");
  if (tbody && typeof EventSource !== "undefined") {
    const limit = Number(tbody.dataset.limit || 25);
    const ssePill = $("#sse-status");
    const es = new EventSource("/api/events");

    es.addEventListener("connected", () => {
      if (ssePill) ssePill.classList.add("live");
    });

    es.addEventListener("plate", (ev) => {
      try {
        const cap = JSON.parse(ev.data);
        const empty = $(".empty-row", tbody);
        if (empty) empty.remove();
        tbody.prepend(buildRow(cap, true));
        while (tbody.children.length > limit) {
          tbody.lastElementChild.remove();
        }
        updateSpotlight(cap);
        applyLiveFilter();
        refreshStats();
      } catch {
        // ignore invalid SSE frame
      }
    });

    es.onerror = () => {
      if (ssePill) ssePill.classList.remove("live");
    };
  }

  /* --------------------------------------------------- Demo Trigger */
  const simBtn = $("#simulate-pass-btn");
  if (simBtn) {
    simBtn.addEventListener("click", async () => {
      simBtn.disabled = true;
      try {
        await fetch("/api/demo/trigger", { method: "POST" });
      } finally {
        setTimeout(() => {
          simBtn.disabled = false;
        }, 350);
      }
    });
  }
})();
