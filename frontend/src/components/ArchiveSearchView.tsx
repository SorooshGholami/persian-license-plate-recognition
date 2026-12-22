import { useCallback, useEffect, useState } from 'react';
import { Clock, Download, Eye, RotateCcw, Search } from 'lucide-react';
import type { ArchiveFilterState, PlateCapture, VehicleCategory } from '../types/anpr';
import {
  filterArchiveCaptures,
  formatDisplayTimeWithSeconds,
} from '../utils/plateParser';
import { mapBackendCapture, type BackendCapturePayload } from '../utils/apiAdapter';
import { IranianPlate } from './IranianPlate';
import { CroppedPlatePreview, OcrSegmentationPreview } from './PlatePreviewWidgets';
import { GlassSelect } from './GlassSelect';

export interface ServerExportParams {
  plate?: string;
  province?: string;
  category?: string;
  start?: string;
  end?: string;
}

interface ArchiveSearchViewProps {
  captures: PlateCapture[];
  provinces: string[];
  categories: VehicleCategory[];
  backendMode: 'standalone' | 'demo' | 'live';
  onInspect: (capture: PlateCapture) => void;
  onExportFilteredCsv: (filtered: PlateCapture[], params?: ServerExportParams) => void;
}

const EMPTY_ARCHIVE_FILTER: ArchiveFilterState = {
  query: '',
  province: 'all',
  category: 'all',
  startDateTime: '',
  endDateTime: '',
};

function formatArchiveQueryTime(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}-${pad(d.getMinutes())}`;
}

export function ArchiveSearchView({
  captures,
  provinces,
  categories,
  backendMode,
  onInspect,
  onExportFilteredCsv,
}: ArchiveSearchViewProps) {
  const [draft, setDraft] = useState<ArchiveFilterState>(EMPTY_ARCHIVE_FILTER);
  const [applied, setApplied] = useState<ArchiveFilterState>(EMPTY_ARCHIVE_FILTER);
  const [activePreset, setActivePreset] = useState<string>('all');
  const [serverResults, setServerResults] = useState<PlateCapture[] | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const runServerQuery = useCallback(
    async (filter: ArchiveFilterState) => {
      if (backendMode === 'standalone') {
        setServerResults(null);
        setServerError(null);
        return;
      }
      setIsLoading(true);
      setServerError(null);
      try {
        const qs = new URLSearchParams();
        qs.set('limit', '200');
        if (filter.query.trim()) qs.set('plate', filter.query.trim());
        if (filter.province !== 'all') qs.set('province', filter.province);
        if (filter.category !== 'all') qs.set('category', filter.category);
        if (filter.startDateTime.trim()) qs.set('start', filter.startDateTime.trim());
        if (filter.endDateTime.trim()) qs.set('end', filter.endDateTime.trim());

        const res = await fetch(`/api/captures?${qs.toString()}`);
        const data = await res.json();
        if (!res.ok) {
          setServerError(data?.error || 'Archive query failed.');
          setServerResults([]);
          return;
        }
        const list: BackendCapturePayload[] = Array.isArray(data?.captures) ? data.captures : [];
        setServerResults(list.map((item, idx) => mapBackendCapture(item, list.length - idx, false)));
      } catch {
        setServerResults(null);
      } finally {
        setIsLoading(false);
      }
    },
    [backendMode]
  );

  useEffect(() => {
    runServerQuery(applied);
  }, [applied, backendMode, captures.length, runServerQuery]);

  const localResult = filterArchiveCaptures(captures, applied);
  const filteredCaptures =
    backendMode !== 'standalone' && serverResults !== null ? serverResults : localResult.items;
  const dateError =
    backendMode !== 'standalone' ? serverError : localResult.dateError;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setApplied({ ...draft });
    setActivePreset('custom');
  };

  const handleClear = () => {
    setDraft(EMPTY_ARCHIVE_FILTER);
    setApplied(EMPTY_ARCHIVE_FILTER);
    setActivePreset('all');
  };

  const applyQuickWindow = (presetId: 'all' | '15m' | '1h') => {
    if (presetId === 'all') {
      const next = { ...draft, startDateTime: '', endDateTime: '' };
      setDraft(next);
      setApplied(next);
      setActivePreset('all');
      return;
    }
    const anchorMs =
      backendMode === 'live'
        ? Date.now()
        : (captures[0]?.capturedAtMs ?? Date.now());
    const spanMs = presetId === '15m' ? 15 * 60_000 : 60 * 60_000;
    const endDateTime = formatArchiveQueryTime(anchorMs + 60_000);
    const startDateTime = formatArchiveQueryTime(anchorMs - spanMs);
    const next = { ...draft, startDateTime, endDateTime };
    setDraft(next);
    setApplied(next);
    setActivePreset(presetId);
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Structured Archive Query Instrument */}
      <section
        aria-label="Archive search filters"
        className="instrument-card rounded-[16px] relative z-20"
      >
        <div className="px-6 py-4 border-b border-[var(--border-subtle)] bg-transparent flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-semibold text-[var(--ink)] tracking-tight">
              Archive & Forensic Plate Search
            </h1>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5">
              Query historical ANPR captures by Latin or Persian plate, province, vehicle class, and exact time window.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden sm:inline-flex items-center gap-1.5 text-[11.5px] font-extrabold uppercase tracking-wider text-[var(--ink-secondary)]" style={{ fontFamily: '"Outfit", "Plus Jakarta Sans", sans-serif' }}>
              <Clock className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Window</span>
            </span>
            <div className="quick-window-group" role="group" aria-label="Quick time window">
              <button
                type="button"
                onClick={() => applyQuickWindow('all')}
                className={`quick-window-btn ${activePreset === 'all' ? 'is-active' : ''}`}
              >
                All Time
              </button>
              <button
                type="button"
                onClick={() => applyQuickWindow('15m')}
                className={`quick-window-btn ${activePreset === '15m' ? 'is-active' : ''}`}
              >
                Last 15 min
              </button>
              <button
                type="button"
                onClick={() => applyQuickWindow('1h')}
                className={`quick-window-btn ${activePreset === '1h' ? 'is-active' : ''}`}
              >
                Last 1 hour
              </button>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 bg-transparent">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {/* Plate Query */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="archive-plate-query"
                className="text-xs font-semibold text-[var(--ink-secondary)]"
              >
                Plate (Latin or Persian)
              </label>
              <div className="glass-input-wrap">
                <input
                  id="archive-plate-query"
                  type="text"
                  value={draft.query}
                  onChange={(e) => setDraft({ ...draft, query: e.target.value })}
                  placeholder={'45Sin86183 or \u2068۴۵س۸۶۱\u2069'}
                  className="field-tactile w-full h-10 px-3 text-sm placeholder:text-[var(--ink-faint)]"
                />
              </div>
            </div>

            {/* Province */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="archive-province"
                className="text-xs font-semibold text-[var(--ink-secondary)]"
              >
                Province
              </label>
              <GlassSelect
                id="archive-province"
                ariaLabel="Province"
                size="md"
                persian
                value={draft.province}
                onChange={(province) => setDraft({ ...draft, province })}
                options={[
                  { value: 'all', label: 'All Provinces' },
                  ...provinces.map((prov) => ({ value: prov, label: prov })),
                ]}
              />
            </div>

            {/* Vehicle Category */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="archive-category"
                className="text-xs font-semibold text-[var(--ink-secondary)]"
              >
                Vehicle Category
              </label>
              <GlassSelect
                id="archive-category"
                ariaLabel="Vehicle Category"
                size="md"
                persian
                value={draft.category}
                onChange={(category) => setDraft({ ...draft, category })}
                options={[
                  { value: 'all', label: 'All Categories' },
                  ...categories.map((cat) => ({ value: cat, label: cat })),
                ]}
              />
            </div>

            {/* Start Date-Time */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="archive-start-dt"
                className="text-xs font-semibold text-[var(--ink-secondary)]"
              >
                Start Date-Time
              </label>
              <div className="glass-input-wrap">
                <input
                  id="archive-start-dt"
                  type="text"
                  value={draft.startDateTime}
                  onChange={(e) => setDraft({ ...draft, startDateTime: e.target.value })}
                  placeholder="YYYY-MM-DD HH-MM"
                  className="field-tactile w-full h-10 px-3 font-mono text-xs placeholder:text-[var(--ink-faint)]"
                />
              </div>
            </div>

            {/* End Date-Time */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="archive-end-dt"
                className="text-xs font-semibold text-[var(--ink-secondary)]"
              >
                End Date-Time
              </label>
              <div className="glass-input-wrap">
                <input
                  id="archive-end-dt"
                  type="text"
                  value={draft.endDateTime}
                  onChange={(e) => setDraft({ ...draft, endDateTime: e.target.value })}
                  placeholder="YYYY-MM-DD HH-MM"
                  className="field-tactile w-full h-10 px-3 font-mono text-xs placeholder:text-[var(--ink-faint)]"
                />
              </div>
            </div>
          </div>

          {dateError && (
            <div
              role="alert"
              className="mt-4 px-3.5 py-2.5 rounded-[10px] bg-[rgba(226,168,180,0.14)] border border-[rgba(226,168,180,0.36)] text-xs font-semibold text-[#F4D0D7]"
            >
              {dateError}
            </div>
          )}

          {/* Action Row */}
          <div className="mt-5 pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <button
                type="submit"
                className="btn-primary-tactile inline-flex items-center gap-2 h-9 px-4 text-xs font-semibold rounded-[7px] transition-all active:translate-y-[0.5px] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Search</span>
              </button>
              <button
                type="button"
                onClick={handleClear}
                className="btn-secondary-tactile inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium rounded-[7px] transition-all active:translate-y-[0.5px] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            </div>

            <div className="flex items-center gap-4">
              <span
                data-testid="archive-result-count"
                className="font-mono text-xs font-medium text-[var(--ink-muted)] tabular-nums"
              >
                {isLoading ? 'Querying database...' : `${filteredCaptures.length} matching records`}
              </span>
              <button
                type="button"
                onClick={() =>
                  onExportFilteredCsv(filteredCaptures, {
                    plate: applied.query.trim() || undefined,
                    province: applied.province,
                    category: applied.category,
                    start: applied.startDateTime.trim() || undefined,
                    end: applied.endDateTime.trim() || undefined,
                  })
                }
                disabled={filteredCaptures.length === 0 || isLoading}
                className="btn-accent-tactile inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold disabled:opacity-45 disabled:pointer-events-none rounded-[7px] transition-all active:translate-y-[0.5px] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Filtered CSV</span>
              </button>
            </div>
          </div>
        </form>
      </section>

      {/* Archive Results List */}
      <section
        aria-label="Archive search results"
        className="instrument-card rounded-[12px] overflow-hidden"
      >
        <div className="hidden xl:grid xl:grid-cols-12 gap-4 px-5 py-2.5 bg-[var(--surface-subtle)] border-b border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--ink-muted)]">
          <div className="col-span-2">Timestamp & Camera</div>
          <div className="col-span-3">Iranian License Plate</div>
          <div className="col-span-2">Origin & Category</div>
          <div className="col-span-2">Raw OCR & Confidence</div>
          <div className="col-span-3 text-right pr-2">Cropped ROI & OCR Segmentation</div>
        </div>

        {filteredCaptures.length === 0 ? (
          <div className="px-6 py-16 text-center flex flex-col items-center gap-3 bg-transparent">
            <p className="text-sm font-semibold text-[var(--ink)]">
              {dateError ? 'Adjust the date-time format to run this query' : 'No archival records found'}
            </p>
            <p className="text-xs text-[var(--ink-muted)] max-w-md">
              Use <span className="font-mono font-medium">YYYY-MM-DD HH-MM</span> for date-time boundaries or clear filters to inspect all recorded passes.
            </p>
            <button
              type="button"
              onClick={handleClear}
              className="btn-primary-tactile mt-1 px-4 py-2 text-xs font-semibold rounded-[7px] transition-all cursor-pointer"
            >
              Clear Archive Filters
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {filteredCaptures.map((cap) => {
              const confTone =
                cap.confidence >= 97
                  ? 'text-status-good'
                  : cap.confidence >= 94
                    ? 'text-status-warn'
                    : 'text-status-bad';

              return (
                <li key={cap.id}>
                  <button
                    type="button"
                    onClick={() => onInspect(cap)}
                    aria-label={`Inspect archived capture ${cap.rawCode} from ${cap.timestamp}`}
                    className="stream-row-btn group w-full text-left px-5 py-3.5 grid grid-cols-1 md:grid-cols-12 gap-4 items-center bg-transparent transition-all duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--accent)]"
                  >
                    <div className="md:col-span-3 xl:col-span-2 flex flex-col gap-0.5 min-w-0">
                      <span className="font-mono text-xs font-semibold text-[var(--ink)] tabular-nums">
                        {cap.timestamp}
                      </span>
                      <div className="flex items-center gap-1.5 font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
                        <span className="text-[var(--accent)] font-semibold">{cap.cameraId}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatDisplayTimeWithSeconds(cap.capturedAtMs)}</span>
                      </div>
                      <span className="text-[11px] text-[var(--ink-faint)] truncate">
                        {cap.cameraLocation}
                      </span>
                    </div>

                    <div className="md:col-span-4 xl:col-span-3 flex items-center">
                      <IranianPlate parsed={cap.parsed} size="card" />
                    </div>

                    <div className="md:col-span-3 xl:col-span-2 flex flex-col gap-0.5 min-w-0">
                      <span className="font-persian text-[14.5px] font-bold text-[var(--ink)] truncate">
                        {cap.province}
                      </span>
                      <span className="font-persian text-xs font-medium text-[var(--ink-muted)] truncate">
                        {cap.category}
                      </span>
                    </div>

                    <div className="md:col-span-2 xl:col-span-2 flex flex-col gap-1 min-w-0">
                      <span className="ocr-code-text">
                        {cap.rawCode}
                      </span>
                      <span className={`ocr-conf-text ${confTone}`}>
                        {cap.confidence.toFixed(1)}% OCR
                      </span>
                    </div>

                    <div className="md:col-span-12 xl:col-span-3 flex items-center justify-between xl:justify-end gap-2.5">
                      <div className="flex items-center gap-2">
                        <CroppedPlatePreview
                          parsed={cap.parsed}
                          imageUrl={cap.plateImageUrl}
                          size="sm"
                          className="ring-1 ring-black/15"
                        />
                        <OcrSegmentationPreview
                          glyphs={cap.glyphs}
                          imageUrl={cap.ocrImageUrl}
                          size="sm"
                        />
                      </div>
                      <span
                        aria-hidden="true"
                        className="inline-flex items-center justify-center w-8 h-8 rounded-[7px] text-[var(--ink-muted)] group-hover:text-[var(--accent)] group-hover:bg-[var(--accent-tint)] transition-colors shrink-0"
                      >
                        <Eye className="w-4 h-4" />
                      </span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
