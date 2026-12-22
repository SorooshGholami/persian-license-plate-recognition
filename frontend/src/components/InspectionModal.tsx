import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { PlateCapture } from '../types/anpr';
import { formatDisplayTimeWithSeconds } from '../utils/plateParser';
import { IranianPlate } from './IranianPlate';
import { CroppedPlatePreview, OcrSegmentationPreview } from './PlatePreviewWidgets';

interface InspectionModalProps {
  capture: PlateCapture | null;
  onClose: () => void;
}

export function InspectionModal({ capture, onClose }: InspectionModalProps) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [capture?.id]);

  useEffect(() => {
    if (!capture) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [capture, onClose]);

  if (!capture) return null;

  const confidenceTone =
    capture.confidence >= 97
      ? 'text-status-good'
      : capture.confidence >= 94
        ? 'text-status-warn'
        : 'text-status-bad';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="inspection-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
    >
      {/* Backdrop */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-[#0D111A]/58 transition-opacity"
      />

      {/* Elevated Lightbox Instrument Sheet */}
      <div
        className="relative z-10 w-full max-w-[1040px] max-h-[92vh] overflow-y-auto backdrop-blur-2xl border border-[var(--border-strong)] rounded-[16px] shadow-[0_28px_80px_-16px_rgba(0,0,0,0.55)] animate-modal-enter"
        style={{ background: 'var(--modal-bg)' }}
      >
        {/* Top Inspection Header */}
        <div
          className="sticky top-0 z-20 backdrop-blur-xl border-b border-[var(--border-subtle)] px-6 py-4 flex items-center justify-between gap-4"
          style={{ background: 'var(--modal-bg)' }}
        >
          <div className="min-w-0">
            <h2
              id="inspection-modal-title"
              className="text-base font-semibold text-[var(--ink)] tracking-tight"
            >
              Full-Frame Inspection · {capture.rawCode}
            </h2>
            <p className="text-xs text-[var(--ink-muted)] font-mono tabular-nums mt-0.5 truncate">
              {capture.id} · {capture.cameraId} · {capture.cameraLocation} · {capture.timestamp} ({formatDisplayTimeWithSeconds(capture.capturedAtMs)})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspection modal"
            className="btn-secondary-tactile inline-flex items-center justify-center w-9 h-9 rounded-[8px] transition-all shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Lightbox Body */}
        <div className="p-6 flex flex-col gap-6">
          {/* Sculptural Plate + Verified Telemetry Summary */}
          <div className="instrument-platen flex flex-col md:flex-row items-center justify-between gap-6 p-5 rounded-[10px] border border-[var(--border)]">
            <IranianPlate parsed={capture.parsed} size="hero" />

            <div className="grid grid-cols-2 gap-x-8 gap-y-3 w-full md:w-auto text-left">
              <div>
                <div className="text-[11px] font-medium text-[var(--ink-muted)]">
                  Issuing Province
                </div>
                <div className="font-persian text-sm font-bold text-[var(--ink)] mt-0.5">
                  {capture.province}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-[var(--ink-muted)]">
                  Vehicle Category
                </div>
                <div className="font-persian text-sm font-semibold text-[var(--ink)] mt-0.5">
                  {capture.category}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-[var(--ink-muted)]">
                  Raw OCR Code
                </div>
                <div className="ocr-code-text mt-0.5">
                  {capture.rawCode}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-[var(--ink-muted)]">
                  OCR Confidence
                </div>
                <div className={`ocr-conf-text mt-0.5 ${confidenceTone}`}>
                  {capture.confidence.toFixed(1)}%
                </div>
              </div>
            </div>
          </div>

          {/* Full-Resolution 16:9 Camera Frame (Real TensorFlow Detection Output) */}
          <div>
            <div className="flex items-center justify-between gap-3 mb-2">
              <span className="text-xs font-semibold text-[var(--ink-secondary)]">
                Full-Resolution Camera Frame (SSD MobileNet V2 FPN Output)
              </span>
              <span className="font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
                {capture.cameraId} · {capture.cameraLocation}
              </span>
            </div>

            <div
              className="relative w-full aspect-video rounded-[10px] overflow-hidden border border-[var(--bezel-border)] shadow-[0_8px_24px_-12px_rgba(15,23,42,0.45)]"
              style={{ backgroundColor: 'var(--bezel)' }}
            >
              {!imgError ? (
                <img
                  src={capture.realFrameUrl || capture.frameUrl}
                  alt={`Full camera frame showing detected vehicle ${capture.rawCode}`}
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-xs font-mono text-slate-400">
                  Frame preview unavailable ({capture.cameraId})
                </div>
              )}
            </div>
          </div>

          {/* Side-by-Side Real Cropped Plate & OCR Character-Box Segmentation */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-[var(--ink-secondary)]">
                  Cropped Plate (OpenCV ROI)
                </span>
                <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                  Clean Frame Crop
                </span>
              </div>
              <CroppedPlatePreview
                parsed={capture.parsed}
                imageUrl={capture.plateImageUrl}
                size="lg"
                className="ring-1 ring-black/15"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-[var(--ink-secondary)]">
                  OCR Character-Box Segmentation
                </span>
                <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                  OpenCV + VGG CNN
                </span>
              </div>
              <OcrSegmentationPreview
                glyphs={capture.glyphs}
                imageUrl={capture.ocrImageUrl}
                size="lg"
              />
            </div>
          </div>

          {/* Per-Glyph Precision Readout Strip */}
          <div>
            <div className="text-xs font-semibold text-[var(--ink-secondary)] mb-2">
              Per-Character Recognition Confidence
            </div>
            <div dir="ltr" className="grid grid-cols-4 sm:grid-cols-8 gap-2">
              {capture.glyphs.map((glyph) => {
                const isLetter = glyph.role === 'letter';
                return (
                  <div
                    key={`modal-g-${glyph.index}`}
                    className={`flex flex-col items-center py-2.5 px-2 rounded-[7px] border shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${
                      isLetter
                        ? 'bg-[var(--accent-tint)] border-[var(--accent-tint-border)]'
                        : 'bg-[var(--surface-subtle)] border-[var(--border)]'
                    }`}
                  >
                    <span className="font-mono text-[10px] text-[var(--ink-faint)]">
                      #{glyph.index + 1}
                    </span>
                    <span
                      className={`font-persian text-lg font-extrabold leading-snug mt-0.5 ${
                        isLetter ? 'text-[var(--accent)]' : 'text-[var(--ink)]'
                      }`}
                    >
                      {glyph.persianChar}
                    </span>
                    <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                      {glyph.latinClass}
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-status-good tabular-nums mt-1">
                      {glyph.confidence.toFixed(1)}%
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
