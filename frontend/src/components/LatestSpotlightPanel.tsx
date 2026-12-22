import { ArrowUpRight } from 'lucide-react';
import type { PlateCapture } from '../types/anpr';
import { IranianPlate } from './IranianPlate';
import { CroppedPlatePreview, OcrSegmentationPreview } from './PlatePreviewWidgets';

interface LatestSpotlightPanelProps {
  capture: PlateCapture | null;
  onInspect: (capture: PlateCapture) => void;
}

export function LatestSpotlightPanel({ capture, onInspect }: LatestSpotlightPanelProps) {
  if (!capture) {
    return (
      <section
        aria-label="Latest recognition spotlight"
        className="instrument-card flex flex-col rounded-[12px] overflow-hidden h-full"
      >
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[var(--border-subtle)] bg-transparent">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[var(--ink)] tracking-tight">
              Latest Recognition Spotlight
            </h2>
            <p className="text-xs text-[var(--ink-muted)] font-mono mt-0.5">
              Live RTSP pipeline active · awaiting detections
            </p>
          </div>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center gap-2">
          <p className="text-sm font-bold text-[var(--ink)]">
            No vehicle passes recorded yet
          </p>
          <p className="text-xs text-[var(--ink-muted)] max-w-xs">
            Recognized Iranian plates from the live TensorFlow SSD + VGG OCR pipeline will appear here automatically over SSE.
          </p>
        </div>
      </section>
    );
  }

  const confidenceTone =
    capture.confidence >= 97
      ? 'text-status-good'
      : capture.confidence >= 94
        ? 'text-status-warn'
        : 'text-status-bad';

  return (
    <section
      aria-label="Latest recognition spotlight"
      className="instrument-card flex flex-col rounded-[12px] overflow-hidden h-full"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[var(--border-subtle)] bg-transparent">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-[var(--ink)] tracking-tight">
            Latest Recognition Spotlight
          </h2>
          <p className="text-xs text-[var(--ink-muted)] font-mono tabular-nums mt-0.5">
            {capture.id} · {capture.cameraId} · {capture.timestamp}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onInspect(capture)}
          className="btn-accent-tactile inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-[7px] transition-all active:translate-y-[0.5px] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
        >
          <span>Inspect</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Sculptural Plate Vitrine Stage */}
      <div className="instrument-platen px-5 py-6 border-b border-[var(--border)] flex flex-col items-center gap-4">
        <div
          key={capture.id}
          className="w-full flex justify-center animate-capture-enter"
        >
          <IranianPlate parsed={capture.parsed} size="hero" />
        </div>

        {/* Clean Unboxed High-Contrast Metadata Strip */}
        <div className="w-full flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-1 text-xs">
          <div
            className="flex items-center gap-2 font-persian text-[13.5px] font-bold text-[var(--ink)]"
            dir="rtl"
          >
            <span>{capture.province}</span>
            <span aria-hidden="true" className="text-[var(--border-strong)] font-sans">
              ·
            </span>
            <span className="text-[var(--ink-secondary)] font-semibold">
              {capture.category}
            </span>
          </div>

          <div className="flex items-center gap-2.5 tabular-nums">
            <span className="ocr-code-text">{capture.rawCode}</span>
            <span aria-hidden="true" className="text-[var(--border-strong)]">
              ·
            </span>
            <span className={`ocr-conf-text ${confidenceTone}`}>
              {capture.confidence.toFixed(1)}% OCR
            </span>
          </div>
        </div>
      </div>

      {/* Character-by-Character OCR Glyph Breakdown */}
      <div className="flex-1 flex flex-col justify-center px-5 py-5 border-b border-[var(--border-subtle)] bg-transparent">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-semibold text-[var(--ink-secondary)]">
            Character OCR Breakdown
          </span>
          <span className="text-[11px] font-mono text-[var(--ink-muted)] tabular-nums">
            8 glyphs segmented
          </span>
        </div>

        <div dir="ltr" className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
          {capture.glyphs.map((glyph) => {
            const barWidth = Math.max(20, Math.min(100, (glyph.confidence - 80) * 5));
            const isLetter = glyph.role === 'letter';
            const barTone = isLetter
              ? 'bg-[var(--accent)]'
              : glyph.confidence >= 97
                ? 'bg-status-good'
                : 'bg-status-warn';

            return (
              <div
                key={`${capture.id}-g-${glyph.index}`}
                style={{ animationDelay: `${glyph.index * 32}ms` }}
                className={`animate-glyph-pop flex flex-col items-center py-2.5 px-1 rounded-[8px] border shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all duration-200 hover:-translate-y-0.5 ${
                  isLetter
                    ? 'bg-[var(--accent-tint)] border-[var(--accent-tint-border)]'
                    : 'bg-[var(--surface-subtle)] border-[var(--border)]'
                }`}
              >
                <span
                  className={`font-persian text-base font-extrabold leading-tight ${
                    isLetter ? 'text-[var(--accent)]' : 'text-[var(--ink)]'
                  }`}
                >
                  {glyph.persianChar}
                </span>
                <span className="font-mono text-[10px] font-medium text-[var(--ink-muted)] leading-tight mt-0.5 truncate max-w-full">
                  {glyph.latinClass}
                </span>
                <span className="font-mono text-[9.5px] font-semibold text-[var(--ink-secondary)] tabular-nums mt-1">
                  {glyph.confidence.toFixed(1)}
                </span>
                <div className="w-full h-[3px] bg-[var(--well)] rounded-full mt-1.5 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${barTone}`}
                    style={{ width: `${barWidth}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Side-by-Side Cropped Plate & OCR Segmentation Previews */}
      <div className="px-5 py-4 bg-[var(--surface-subtle)]">
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onInspect(capture)}
            aria-label={`Inspect cropped plate for ${capture.rawCode}`}
            className="group text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] rounded-[7px] cursor-pointer"
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11.5px] font-semibold text-[var(--ink-secondary)] group-hover:text-[var(--accent)] transition-colors">
                Cropped Plate
              </span>
              <span className="text-[10px] font-mono font-medium text-[var(--ink-faint)]">
                ROI
              </span>
            </div>
            <CroppedPlatePreview
              parsed={capture.parsed}
              imageUrl={capture.plateImageUrl}
              size="md"
              className="ring-1 ring-black/15 shadow-[0_2px_6px_-2px_rgba(15,23,42,0.22)] group-hover:ring-[var(--accent)] transition-all"
            />
          </button>

          <button
            type="button"
            onClick={() => onInspect(capture)}
            aria-label={`Inspect OCR segmentation for ${capture.rawCode}`}
            className="group text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] rounded-[7px] cursor-pointer"
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11.5px] font-semibold text-[var(--ink-secondary)] group-hover:text-[var(--accent)] transition-colors">
                OCR Segmentation
              </span>
              <span className="text-[10px] font-mono font-medium text-[var(--ink-faint)]">
                Boxes
              </span>
            </div>
            <OcrSegmentationPreview
              glyphs={capture.glyphs}
              imageUrl={capture.ocrImageUrl}
              size="md"
              className="shadow-[0_2px_6px_-2px_rgba(15,23,42,0.25)] group-hover:border-[var(--accent)] transition-all"
            />
          </button>
        </div>
      </div>
    </section>
  );
}
