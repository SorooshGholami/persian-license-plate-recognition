import type { TelemetrySummary } from '../types/anpr';

interface TelemetryStripProps {
  summary: TelemetrySummary;
  selectedProvince: string;
  onSelectProvince: (province: string) => void;
}

const PROVINCE_SWATCH_VARS = [
  'var(--swatch-1)',
  'var(--swatch-2)',
  'var(--swatch-3)',
  'var(--swatch-4)',
  'var(--swatch-5)',
];

export function TelemetryStrip({
  summary,
  selectedProvince,
  onSelectProvince,
}: TelemetryStripProps) {
  const confidenceTone =
    summary.averageConfidence >= 97
      ? 'text-status-good'
      : summary.averageConfidence >= 94
        ? 'text-status-warn'
        : 'text-status-bad';

  return (
    <section
      aria-label="Compact telemetry summary"
      className="instrument-card rounded-[12px] overflow-hidden"
    >
      <div className="grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-[var(--border-subtle)]">
        {/* Metric 1: Total Captures */}
        <div className="md:col-span-2 px-5 py-4 flex flex-col justify-between">
          <span className="text-xs font-medium text-[var(--ink-muted)]">
            Total Captures
          </span>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span
              data-testid="kpi-total-captures"
              className="font-mono text-2xl font-semibold text-[var(--ink)] tabular-nums tracking-tight"
            >
              {summary.totalCaptures}
            </span>
            <span className="text-xs text-[var(--ink-muted)]">passes</span>
          </div>
        </div>

        {/* Metric 2: Unique Vehicles (5s dedup) */}
        <div className="md:col-span-3 px-5 py-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--ink-muted)]">
              Unique Vehicles
            </span>
            <span className="font-mono text-[11px] font-medium text-[var(--ink-faint)]">
              5s dedup
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span
              data-testid="kpi-unique-vehicles"
              className="font-mono text-2xl font-semibold text-[var(--ink)] tabular-nums tracking-tight"
            >
              {summary.uniqueVehicles5s}
            </span>
            <span className="text-xs text-[var(--ink-muted)]">distinct plates</span>
          </div>
        </div>

        {/* Metric 3: Average OCR Confidence */}
        <div className="md:col-span-2 px-5 py-4 flex flex-col justify-between">
          <span className="text-xs font-medium text-[var(--ink-muted)]">
            Avg OCR Confidence
          </span>
          <div className="mt-2 flex items-baseline gap-1">
            <span
              data-testid="kpi-avg-confidence"
              className={`font-mono text-2xl font-semibold tabular-nums tracking-tight ${confidenceTone}`}
            >
              {summary.averageConfidence.toFixed(1)}
            </span>
            <span className="font-mono text-xs font-semibold text-[var(--ink-muted)]">
              %
            </span>
          </div>
        </div>

        {/* Metric 4: Visual Province Breakdown */}
        <div className="md:col-span-5 px-5 py-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--ink-muted)]">
              Province Breakdown
            </span>
            {selectedProvince !== 'all' && (
              <button
                type="button"
                onClick={() => onSelectProvince('all')}
                className="text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
              >
                Show all
              </button>
            )}
          </div>

          {/* Calibrated Proportional Distribution Bar */}
          <div
            className="mt-2.5 h-2.5 w-full rounded-full bg-[var(--well)] overflow-hidden flex gap-[2px] shadow-[inset_0_1px_2px_rgba(15,23,42,0.08)]"
            aria-hidden="true"
          >
            {summary.provinceBreakdown.map((item, idx) => (
              <div
                key={item.province}
                className="h-full transition-all duration-300 first:rounded-l-full last:rounded-r-full"
                style={{
                  width: `${item.percentage}%`,
                  backgroundColor: PROVINCE_SWATCH_VARS[idx % PROVINCE_SWATCH_VARS.length],
                }}
              />
            ))}
          </div>

          {/* Interactive Province Legend */}
          <div dir="ltr" className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5">
            {summary.provinceBreakdown.map((item, idx) => {
              const isSelected = selectedProvince === item.province;
              return (
                <button
                  key={item.province}
                  type="button"
                  onClick={() =>
                    onSelectProvince(isSelected ? 'all' : item.province)
                  }
                  className={`inline-flex items-center gap-1.5 text-xs transition-opacity cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] rounded-[4px] ${
                    selectedProvince !== 'all' && !isSelected
                      ? 'opacity-45 hover:opacity-80'
                      : 'opacity-100'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="w-2.5 h-2.5 rounded-[2.5px] shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]"
                    style={{
                      backgroundColor:
                        PROVINCE_SWATCH_VARS[idx % PROVINCE_SWATCH_VARS.length],
                    }}
                  />
                  <span dir="rtl" className="font-persian font-bold text-[var(--ink)]">
                    {item.province}
                  </span>
                  <span className="font-mono text-[11px] font-medium text-[var(--ink-muted)] tabular-nums">
                    {item.count} ({Math.round(item.percentage)}%)
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
