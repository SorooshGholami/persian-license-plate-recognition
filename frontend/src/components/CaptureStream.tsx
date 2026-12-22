import { RotateCcw, Search, Eye, X } from 'lucide-react';
import type { LiveFilterState, PlateCapture, VehicleCategory } from '../types/anpr';
import { formatDisplayTimeWithSeconds } from '../utils/plateParser';
import { IranianPlate } from './IranianPlate';
import { CroppedPlatePreview, OcrSegmentationPreview } from './PlatePreviewWidgets';
import { GlassSelect } from './GlassSelect';

interface CaptureStreamProps {
  captures: PlateCapture[];
  totalCount: number;
  filters: LiveFilterState;
  provinces: string[];
  categories: VehicleCategory[];
  onChangeFilters: (next: LiveFilterState) => void;
  onResetFilters: () => void;
  onInspect: (capture: PlateCapture) => void;
  onSelectForCamera?: (capture: PlateCapture) => void;
}

export function CaptureStream({
  captures,
  totalCount,
  filters,
  provinces,
  categories,
  onChangeFilters,
  onResetFilters,
  onInspect,
}: CaptureStreamProps) {
  const hasActiveFilter =
    filters.query.trim() !== '' ||
    filters.province !== 'all' ||
    filters.category !== 'all';

  return (
    <section
      aria-label="Captured vehicles stream"
      className="instrument-card rounded-[16px]"
    >
      {/* Stream Header & Unified Filter Toolbar */}
      <div className="px-5 py-4 border-b border-[var(--border-subtle)] bg-transparent flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 relative z-20">
        <div className="flex items-baseline gap-3 shrink-0">
          <h2 className="text-base font-semibold text-[var(--ink)] tracking-tight">
            Captured Vehicles Stream
          </h2>
          <span
            data-testid="stream-result-count"
            className="font-mono text-xs font-medium text-[var(--ink-muted)] tabular-nums"
          >
            {captures.length} of {totalCount}
          </span>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 flex-1 lg:max-w-[780px] justify-end">
          {/* Unified Smooth Glass Search Input */}
          <div className="glass-search-box flex-1 min-w-[220px]">
            <Search aria-hidden="true" className="glass-input-icon w-4 h-4" />
            <label htmlFor="live-plate-search" className="sr-only">
              Search plate in Latin or Persian
            </label>
            <input
              id="live-plate-search"
              type="text"
              value={filters.query}
              onChange={(e) => onChangeFilters({ ...filters, query: e.target.value })}
              placeholder={'Search plate (e.g. 45Sin86183 or \u2068۴۵س۸۶۱\u2069)...'}
              className="glass-search-input"
            />
            {filters.query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => onChangeFilters({ ...filters, query: '' })}
                className="shrink-0 inline-flex items-center justify-center text-[var(--ink-muted)] hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Custom Animated Glass Province Dropdown */}
          <div className="shrink-0">
            <GlassSelect
              id="live-province-filter"
              ariaLabel="Filter by province"
              value={filters.province}
              persian
              onChange={(province) => onChangeFilters({ ...filters, province })}
              options={[
                { value: 'all', label: 'All Provinces' },
                ...provinces.map((prov) => ({ value: prov, label: prov })),
              ]}
            />
          </div>

          {/* Custom Animated Glass Category Dropdown */}
          <div className="shrink-0">
            <GlassSelect
              id="live-category-filter"
              ariaLabel="Filter by vehicle category"
              value={filters.category}
              persian
              onChange={(category) => onChangeFilters({ ...filters, category })}
              options={[
                { value: 'all', label: 'All Categories' },
                ...categories.map((cat) => ({ value: cat, label: cat })),
              ]}
            />
          </div>

          {/* Reset Button */}
          <button
            type="button"
            onClick={onResetFilters}
            disabled={!hasActiveFilter}
            className="btn-secondary-tactile inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium rounded-[7px] disabled:opacity-45 disabled:pointer-events-none transition-all active:translate-y-[0.5px] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Column Labels Strip (Desktop) */}
      <div className="hidden xl:grid xl:grid-cols-12 gap-4 px-5 py-2.5 bg-[var(--surface-subtle)] border-b border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--ink-muted)]">
        <div className="col-span-2">Camera & Time</div>
        <div className="col-span-3">Iranian License Plate</div>
        <div className="col-span-2">Origin & Category</div>
        <div className="col-span-2">Raw OCR & Confidence</div>
        <div className="col-span-3 text-right pr-2">Cropped ROI & OCR Segmentation</div>
      </div>

      {/* Capture Stream Rows */}
      {captures.length === 0 ? (
        <div className="px-6 py-14 text-center flex flex-col items-center justify-center gap-3 bg-transparent">
          <p className="text-sm font-semibold text-[var(--ink)]">
            No vehicle captures match the current filters
          </p>
          <p className="text-xs text-[var(--ink-muted)] max-w-md">
            Try searching with Latin OCR characters (like <span className="font-mono font-medium">45Sin86183</span>)
            or Persian numerals (like <span className="font-persian font-medium">۴۵س۸۶۱</span>), or reset the active filters.
          </p>
          <button
            type="button"
            onClick={onResetFilters}
            className="btn-primary-tactile mt-1 px-4 py-2 text-xs font-semibold rounded-[7px] transition-all cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-[var(--border-subtle)]">
          {captures.map((cap) => {
            const confColor =
              cap.confidence >= 97
                ? 'text-status-good'
                : cap.confidence >= 94
                  ? 'text-status-warn'
                  : 'text-status-bad';
            const barColor =
              cap.confidence >= 97
                ? 'bg-status-good'
                : cap.confidence >= 94
                  ? 'bg-status-warn'
                  : 'bg-status-bad';

            return (
              <li
                key={cap.id}
                className={cap.isNew ? 'animate-capture-enter' : undefined}
              >
                <button
                  type="button"
                  onClick={() => onInspect(cap)}
                  aria-label={`Inspect capture ${cap.rawCode} (${cap.province}, ${cap.category}) from ${cap.cameraId}`}
                  className="stream-row-btn group w-full text-left px-5 py-3.5 grid grid-cols-1 md:grid-cols-12 gap-4 items-center bg-transparent transition-all duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--accent)]"
                >
                  {/* Camera & Timestamp */}
                  <div className="md:col-span-3 xl:col-span-2 flex flex-col gap-0.5 min-w-0">
                    <div className="flex items-center gap-2 font-mono text-xs">
                      <span className="font-semibold text-[var(--accent)]">{cap.cameraId}</span>
                      <span aria-hidden="true" className="text-[var(--border-strong)]">
                        ·
                      </span>
                      <span className="text-[var(--ink)] font-semibold tabular-nums">
                        {formatDisplayTimeWithSeconds(cap.capturedAtMs)}
                      </span>
                    </div>
                    <span className="text-xs text-[var(--ink-secondary)] truncate">
                      {cap.cameraLocation}
                    </span>
                    <span className="font-mono text-[11px] text-[var(--ink-faint)] tabular-nums">
                      {cap.timestamp}
                    </span>
                  </div>

                  {/* Authentic Iranian License Plate */}
                  <div className="md:col-span-4 xl:col-span-3 flex items-center">
                    <IranianPlate
                      parsed={cap.parsed}
                      size="card"
                      className="transition-transform duration-150 group-hover:scale-[1.015]"
                    />
                  </div>

                  {/* Province & Category (Unboxed Zero-Pill Typography) */}
                  <div className="md:col-span-3 xl:col-span-2 flex flex-col gap-0.5 min-w-0">
                    <span className="font-persian text-[14.5px] font-bold text-[var(--ink)] truncate">
                      {cap.province}
                    </span>
                    <span className="font-persian text-xs font-medium text-[var(--ink-muted)] truncate">
                      {cap.category}
                    </span>
                  </div>

                  {/* Raw OCR & Confidence */}
                  <div className="md:col-span-2 xl:col-span-2 flex flex-col gap-1.5 min-w-0">
                    <div className="flex items-center justify-between md:justify-start gap-2.5">
                      <span className="ocr-code-text">
                        {cap.rawCode}
                      </span>
                      <span className={`ocr-conf-text ${confColor}`}>
                        {cap.confidence.toFixed(1)}%
                      </span>
                    </div>
                    <div className="w-full max-w-[144px] h-[4.5px] rounded-full bg-[var(--well)] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barColor}`}
                        style={{ width: `${cap.confidence}%` }}
                      />
                    </div>
                  </div>

                  {/* Cropped Plate & OCR Segmentation Mini Previews + Inspect Cue */}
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
  );
}
