import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Plus } from 'lucide-react';
import { ALL_CATEGORIES, CAMERA_FEEDS, createInitialCaptures } from './data/mockCaptures';
import type { LiveFilterState, PlateCapture } from './types/anpr';
import {
  computeTelemetrySummary,
  createSimulatedCapture,
  filterLiveCaptures,
  generateCapturesCsv,
} from './utils/plateParser';
import { mapBackendCapture, type BackendCapturePayload } from './utils/apiAdapter';
import { CameraFeedViewport } from './components/CameraFeedViewport';
import { LatestSpotlightPanel } from './components/LatestSpotlightPanel';
import { TelemetryStrip } from './components/TelemetryStrip';
import { CaptureStream } from './components/CaptureStream';
import { ArchiveSearchView } from './components/ArchiveSearchView';
import { InspectionModal } from './components/InspectionModal';

type ActiveView = 'live' | 'archive';

function triggerCsvDownload(csvContent: string, filename: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('live');
  const [captures, setCaptures] = useState<PlateCapture[]>(() => createInitialCaptures());
  const [backendMode, setBackendMode] = useState<'standalone' | 'demo' | 'live'>('standalone');
  const [sseConnected, setSseConnected] = useState<boolean>(true);
  const [activeCameraId, setActiveCameraId] = useState<string>(CAMERA_FEEDS[2].id); // CAM-03 matches initial top capture 79D79781
  const [simSequence, setSimSequence] = useState<number>(0);
  const [inspectedCapture, setInspectedCapture] = useState<PlateCapture | null>(null);
  const [liveFilters, setLiveFilters] = useState<LiveFilterState>({
    query: '',
    province: 'all',
    category: 'all',
  });
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);

  // Hydrate from Flask REST/SSE API when served by `scripts/run_web.py`
  useEffect(() => {
    let active = true;
    let es: EventSource | null = null;
    let eventCounter = 100;

    async function connectBackend() {
      try {
        const healthRes = await fetch('/api/health');
        if (!healthRes.ok) return;
        const health = await healthRes.json();
        if (!active || health?.status !== 'ok') return;

        const mode = health.mode === 'live' ? 'live' : 'demo';
        setBackendMode(mode);

        const capRes = await fetch('/api/captures?limit=100');
        if (capRes.ok) {
          const data = await capRes.json();
          const list: BackendCapturePayload[] = Array.isArray(data?.captures) ? data.captures : [];
          if (active) {
            if (list.length > 0) {
              const mapped = list.map((item, idx) => mapBackendCapture(item, list.length - idx, false));
              setCaptures(mapped);
              setActiveCameraId(mapped[0].cameraId);
            } else if (mode === 'live') {
              // Real live RTSP server with empty DB: show genuine empty state, never fake demo plates
              setCaptures([]);
            }
          }
        }

        if (typeof EventSource !== 'undefined') {
          es = new EventSource('/api/events');
          es.addEventListener('connected', () => {
            if (active) setSseConnected(true);
          });
          es.addEventListener('plate', (ev) => {
            try {
              const payload = JSON.parse((ev as MessageEvent).data) as BackendCapturePayload;
              eventCounter += 1;
              const incoming = mapBackendCapture(payload, eventCounter, true);
              if (active) {
                setCaptures((prev) => [
                  incoming,
                  ...prev.map((item) => (item.isNew ? { ...item, isNew: false } : item)),
                ]);
                setActiveCameraId(incoming.cameraId);
              }
            } catch {
              // ignore malformed SSE event
            }
          });
          es.onerror = () => {
            if (active) setSseConnected(false);
          };
        }
      } catch {
        // Standalone static GitHub Pages mode: keep bundled captures cleanly
      }
    }

    connectBackend();
    return () => {
      active = false;
      if (es) es.close();
    };
  }, []);

  const latestCapture: PlateCapture | null = captures[0] ?? null;

  // Camera viewport displays the most recent capture from the selected camera, falling back to latest global capture
  const cameraFocusedCapture: PlateCapture | null = useMemo(() => {
    const match = captures.find((cap) => cap.cameraId === activeCameraId);
    return match ?? latestCapture;
  }, [captures, activeCameraId, latestCapture]);

  const availableProvinces = useMemo(() => {
    const set = new Set<string>();
    for (const cap of captures) {
      set.add(cap.province);
    }
    return Array.from(set);
  }, [captures]);

  const filteredLiveCaptures = useMemo(
    () => filterLiveCaptures(captures, liveFilters),
    [captures, liveFilters]
  );

  const telemetrySummary = useMemo(
    () => computeTelemetrySummary(captures, 5000),
    [captures]
  );

  const handleSimulatePass = useCallback(async () => {
    if (backendMode === 'demo') {
      try {
        const res = await fetch('/api/demo/trigger', { method: 'POST' });
        if (res.ok) {
          if (activeView !== 'live') setActiveView('live');
          return;
        }
      } catch {
        // fall through to local simulation
      }
    }

    const nextCamIndex = (simSequence + 1) % CAMERA_FEEDS.length;
    const nextCameraId = CAMERA_FEEDS[nextCamIndex].id;
    const latestTs = captures[0]?.capturedAtMs ?? Date.now();
    // Advance simulated capture smoothly after latest timestamp so chronological sorting and archive queries stay coherent
    const nextMs = Math.max(Date.now(), latestTs + 6_500);
    const simulated = createSimulatedCapture(CAMERA_FEEDS, simSequence, nextCameraId, nextMs);

    setCaptures((prev) => [
      simulated,
      ...prev.map((item) => (item.isNew ? { ...item, isNew: false } : item)),
    ]);
    setActiveCameraId(simulated.cameraId);
    setSimSequence((prev) => prev + 1);
    if (activeView !== 'live') {
      setActiveView('live');
    }
  }, [backendMode, simSequence, captures, activeView]);

  const handleExportCsv = useCallback(
    (
      rowsToExport: PlateCapture[],
      prefix = 'iranian-anpr-captures',
      serverParams?: {
        plate?: string;
        province?: string;
        category?: string;
        start?: string;
        end?: string;
      }
    ) => {
      if (backendMode !== 'standalone') {
        const qs = new URLSearchParams();
        if (serverParams?.plate) qs.set('plate', serverParams.plate);
        if (serverParams?.province && serverParams.province !== 'all') {
          qs.set('province', serverParams.province);
        }
        if (serverParams?.category && serverParams.category !== 'all') {
          qs.set('category', serverParams.category);
        }
        if (serverParams?.start) qs.set('start', serverParams.start);
        if (serverParams?.end) qs.set('end', serverParams.end);
        const queryStr = qs.toString();
        const url = queryStr ? `/api/export.csv?${queryStr}` : '/api/export.csv';
        const link = document.createElement('a');
        link.href = url;
        link.download = `${prefix}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setExportFeedback('Downloading server CSV export (UTF-8 BOM)...');
        window.setTimeout(() => setExportFeedback(null), 3000);
        return;
      }
      const csv = generateCapturesCsv(rowsToExport);
      const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
      triggerCsvDownload(csv, `${prefix}-${stamp}.csv`);
      setExportFeedback(`Exported ${rowsToExport.length} records to CSV`);
      window.setTimeout(() => setExportFeedback(null), 3000);
    },
    [backendMode]
  );

  const handleResetLiveFilters = useCallback(() => {
    setLiveFilters({ query: '', province: 'all', category: 'all' });
  }, []);

  return (
    <div className="instrument-canvas min-h-screen flex flex-col">
      {/* Architectural Top Bar */}
      <header
        className="sticky top-0 z-30 backdrop-blur-xl border-b border-[var(--border)] shadow-[0_1px_0_rgba(255,255,255,0.08)]"
        style={{ backgroundColor: 'var(--header-bg)' }}
      >
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-[58px] md:h-[64px] flex items-center justify-between gap-3 sm:gap-6">
          {/* Zone 1: Sculpted Brand Emblem & Wordmark */}
          <div className="flex items-center gap-3 whitespace-nowrap min-w-0">
            <span className="brand-emblem shrink-0" aria-hidden="true">
              <svg viewBox="0 0 28 28" className="w-[19px] h-[19px]" fill="none">
                <path d="M4.5 9.5V6.5A2 2 0 0 1 6.5 4.5h3" stroke="#7DD3FC" strokeWidth="2.1" strokeLinecap="round" />
                <path d="M18.5 4.5h3a2 2 0 0 1 2 2v3" stroke="#7DD3FC" strokeWidth="2.1" strokeLinecap="round" />
                <path d="M23.5 18.5v3a2 2 0 0 1-2 2h-3" stroke="#7DD3FC" strokeWidth="2.1" strokeLinecap="round" />
                <path d="M9.5 23.5h-3a2 2 0 0 1-2-2v-3" stroke="#7DD3FC" strokeWidth="2.1" strokeLinecap="round" />
                <rect x="7" y="10.2" width="14" height="7.6" rx="1.8" fill="rgba(255,255,255,0.14)" stroke="#F8FAFC" strokeWidth="1.6" />
                <rect x="7.8" y="11" width="2.4" height="6" rx="0.6" fill="#60A5FA" />
                <line x1="12" y1="14" x2="18.6" y2="14" stroke="#F8FAFC" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </span>
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[14.5px] sm:text-[15.5px] font-extrabold tracking-[-0.025em] text-[var(--ink)] truncate">
                Iranian Plate Recognition
              </span>
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-mono font-bold tracking-wider text-[#BAE6FD] bg-[#7DD3FC]/14 border border-[#7DD3FC]/32">
                v2.0
              </span>
            </div>
          </div>

          {/* Zone 2: Primary Navigation Views (Desktop) */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 h-full"
          >
            <button
              type="button"
              onClick={() => setActiveView('live')}
              aria-current={activeView === 'live' ? 'page' : undefined}
              className={`relative h-full inline-flex items-center text-[13.5px] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent)] ${
                activeView === 'live'
                  ? 'text-[var(--ink)] font-semibold'
                  : 'text-[var(--ink-muted)] font-medium hover:text-[var(--ink)]'
              }`}
            >
              <span>Live Monitor</span>
              {activeView === 'live' && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-[2.5px] rounded-t-full bg-[var(--accent)]"
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveView('archive')}
              aria-current={activeView === 'archive' ? 'page' : undefined}
              className={`relative h-full inline-flex items-center text-[13.5px] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent)] ${
                activeView === 'archive'
                  ? 'text-[var(--ink)] font-semibold'
                  : 'text-[var(--ink-muted)] font-medium hover:text-[var(--ink)]'
              }`}
            >
              <span>Archive & Search</span>
              {activeView === 'archive' && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-[2.5px] rounded-t-full bg-[var(--accent)]"
                />
              )}
            </button>
          </nav>

          {/* Zone 3: Live SSE Telemetry & Instrument Controls */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div
              role="status"
              aria-live="polite"
              className="sse-live-pill hidden lg:inline-flex whitespace-nowrap shrink-0"
            >
              <span aria-hidden="true" className="sse-beacon" />
              <span className="font-extrabold">{sseConnected ? 'SSE LIVE' : 'RECONNECTING'}</span>
            </div>

            <button
              type="button"
              onClick={() =>
                handleExportCsv(
                  activeView === 'live' ? filteredLiveCaptures : captures,
                  'iranian-anpr-captures',
                  activeView === 'live'
                    ? {
                        plate: liveFilters.query,
                        province: liveFilters.province,
                        category: liveFilters.category,
                      }
                    : undefined
                )
              }
              className="btn-secondary-tactile hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold rounded-[7px] transition-all active:translate-y-[0.5px] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>

            {backendMode !== 'live' && (
              <button
                type="button"
                onClick={handleSimulatePass}
                className="btn-primary-tactile inline-flex items-center gap-1.5 h-9 px-3 sm:px-4 text-xs font-semibold rounded-[7px] transition-all active:translate-y-[0.5px] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Simulate Pass</span>
              </button>
            )}
          </div>
        </div>

        {/* Compact Mobile Navigation Sub-Bar */}
        <div className="md:hidden border-t border-[var(--border-subtle)] px-4 h-[42px] flex items-center justify-between gap-2 bg-[var(--surface-subtle)]">
          <nav
            aria-label="Mobile navigation"
            className="flex items-center gap-4 h-full shrink-0"
          >
            <button
              type="button"
              onClick={() => setActiveView('live')}
              aria-current={activeView === 'live' ? 'page' : undefined}
              className={`relative h-full inline-flex items-center text-xs whitespace-nowrap ${
                activeView === 'live'
                  ? 'text-[var(--ink)] font-bold'
                  : 'text-[var(--ink-muted)] font-semibold'
              }`}
            >
              <span>Live Monitor</span>
              {activeView === 'live' && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--accent)]"
                />
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveView('archive')}
              aria-current={activeView === 'archive' ? 'page' : undefined}
              className={`relative h-full inline-flex items-center text-xs whitespace-nowrap ${
                activeView === 'archive'
                  ? 'text-[var(--ink)] font-bold'
                  : 'text-[var(--ink-muted)] font-semibold'
              }`}
            >
              <span>Archive & Search</span>
              {activeView === 'archive' && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--accent)]"
                />
              )}
            </button>
          </nav>
        </div>
      </header>

      {/* Main Workspace Stage */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col gap-6">
        {exportFeedback && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-between px-4 py-2.5 rounded-[12px] bg-[rgba(125,211,252,0.14)] border border-[rgba(125,211,252,0.34)] backdrop-blur-md text-xs font-semibold text-[#E0F2FE]"
          >
            <span>{exportFeedback}</span>
            <button
              type="button"
              onClick={() => setExportFeedback(null)}
              className="text-[#7DD3FC] font-bold hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {activeView === 'live' ? (
          <>
            {/* Hero 2-Column Balanced Split: Live 16:9 Camera Feed + Latest Recognition Spotlight */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-7 xl:col-span-7 flex flex-col">
                <CameraFeedViewport
                  cameras={CAMERA_FEEDS}
                  activeCameraId={activeCameraId}
                  onSelectCamera={setActiveCameraId}
                  activeCapture={cameraFocusedCapture}
                  onInspectCapture={setInspectedCapture}
                  liveStreamUrl={backendMode === 'live' ? '/video_feed' : undefined}
                />
              </div>

              <div className="lg:col-span-5 xl:col-span-5 flex flex-col">
                <LatestSpotlightPanel
                  capture={cameraFocusedCapture}
                  onInspect={setInspectedCapture}
                />
              </div>
            </div>

            {/* Full-Width Compact Telemetry Summary Strip */}
            <TelemetryStrip
              summary={telemetrySummary}
              selectedProvince={liveFilters.province}
              onSelectProvince={(province) =>
                setLiveFilters((prev) => ({ ...prev, province }))
              }
            />

            {/* Captured Vehicles Stream with Instant Unified Filtering */}
            <CaptureStream
              captures={filteredLiveCaptures}
              totalCount={captures.length}
              filters={liveFilters}
              provinces={availableProvinces}
              categories={ALL_CATEGORIES}
              onChangeFilters={setLiveFilters}
              onResetFilters={handleResetLiveFilters}
              onInspect={setInspectedCapture}
            />
          </>
        ) : (
          <ArchiveSearchView
            captures={captures}
            provinces={availableProvinces}
            categories={ALL_CATEGORIES}
            backendMode={backendMode}
            onInspect={setInspectedCapture}
            onExportFilteredCsv={(rows, params) =>
              handleExportCsv(rows, 'iranian-anpr-archive', params)
            }
          />
        )}
      </main>

      {/* Quiet Instrument Footer */}
      <footer className="hybrid-footer mt-4">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--ink-muted)]">
          <span>Iranian Plate Recognition · ANPR / LPR v2.0</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() =>
                handleExportCsv(
                  activeView === 'live' ? filteredLiveCaptures : captures
                )
              }
              className="sm:hidden text-[var(--accent)] font-semibold hover:underline cursor-pointer"
            >
              Export CSV
            </button>
            <span className="font-mono text-[11px] tabular-nums">
              6 Active Optical Channels · 5s Deduplication
            </span>
          </div>
        </div>
      </footer>

      {/* Full-Frame Inspection Lightbox Modal */}
      <InspectionModal
        capture={inspectedCapture}
        onClose={() => setInspectedCapture(null)}
      />
    </div>
  );
}
