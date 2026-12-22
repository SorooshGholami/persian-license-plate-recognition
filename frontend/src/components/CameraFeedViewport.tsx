import { useState } from 'react';
import { Maximize2 } from 'lucide-react';
import type { CameraFeed, PlateCapture } from '../types/anpr';
import { formatDisplayTimeWithSeconds } from '../utils/plateParser';

interface CameraFeedViewportProps {
  cameras: CameraFeed[];
  activeCameraId: string;
  onSelectCamera: (cameraId: string) => void;
  activeCapture: PlateCapture | null;
  onInspectCapture: (capture: PlateCapture) => void;
  liveStreamUrl?: string;
}

export function CameraFeedViewport({
  cameras,
  activeCameraId,
  onSelectCamera,
  activeCapture,
  onInspectCapture,
  liveStreamUrl,
}: CameraFeedViewportProps) {
  const [imgFailed, setImgFailed] = useState<Record<string, boolean>>({});
  const activeCamera = cameras.find((c) => c.id === activeCameraId) ?? cameras[0];

  const displayRaw = activeCapture?.rawCode ?? 'STANDBY';
  const displayConfidence = activeCapture?.confidence ?? 0;

  return (
    <section
      aria-label="Live traffic camera viewport"
      className="instrument-card flex flex-col rounded-[12px] overflow-hidden h-full"
    >
      {/* Instrument Header Bar */}
      <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-[var(--border-subtle)] bg-transparent">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-mono text-xs font-semibold tracking-wider text-[var(--accent)] whitespace-nowrap shrink-0">
            {activeCamera.id}
          </span>
          <span aria-hidden="true" className="text-[var(--border-strong)]">
            /
          </span>
          <h2 className="text-sm font-semibold text-[var(--ink)] truncate">
            {activeCamera.city} — {activeCamera.corridor}
          </h2>
        </div>

        <div className="flex items-center gap-4 shrink-0">
          <div className="hidden sm:flex items-center gap-2 font-mono text-[11px] text-[var(--ink-muted)] tabular-nums whitespace-nowrap">
            <span>{activeCamera.lane}</span>
            <span aria-hidden="true">·</span>
            <span>{activeCamera.resolution}</span>
            <span aria-hidden="true">·</span>
            <span>{activeCamera.fps} fps</span>
          </div>
          <button
            type="button"
            disabled={!activeCapture}
            onClick={() => activeCapture && onInspectCapture(activeCapture)}
            aria-label={`Inspect full frame from ${activeCamera.id}`}
            className="btn-secondary-tactile inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-[7px] disabled:opacity-45 disabled:pointer-events-none transition-all active:translate-y-[0.5px] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>Inspect</span>
          </button>
        </div>
      </div>

      {/* 16:9 Precision Optical Viewport */}
      <div
        className="relative flex-1 p-2.5 sm:p-3 flex items-center justify-center"
        style={{ backgroundColor: 'var(--bezel)' }}
      >
        <div
          className="relative w-full aspect-video overflow-hidden rounded-[6px] bg-[#161B25] ring-1 ring-white/12 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_10px_28px_-10px_rgba(0,0,0,0.6)]"
        >
          {!imgFailed[activeCamera.id] ? (
            <img
              key={liveStreamUrl || activeCapture?.frameUrl || activeCamera.imageUrl}
              src={liveStreamUrl || activeCapture?.frameUrl || activeCamera.imageUrl}
              alt={`ANPR traffic camera capture at ${activeCamera.city} ${activeCamera.corridor}`}
              referrerPolicy="no-referrer"
              onError={() =>
                setImgFailed((prev) => ({ ...prev, [activeCamera.id]: true }))
              }
              onClick={() => activeCapture && onInspectCapture(activeCapture)}
              className={`w-full h-full object-cover select-none animate-reticle-lock ${activeCapture ? 'cursor-pointer' : ''}`}
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#1F2430] to-[#12151C] text-slate-300 font-mono text-xs gap-1.5">
              <span>{activeCamera.id}</span>
              <span className="text-slate-400">
                {activeCamera.city} · {activeCamera.corridor}
              </span>
            </div>
          )}

          {/* Subtle Indigo-Lilac Optical Scan Sweep */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-transparent via-[#818CF8]/28 to-transparent animate-optical-scan"
          />

          {/* Calibrated Corner Optical Reticles */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-3">
            <span className="absolute top-0 left-0 w-4 h-4 border-t-[1.5px] border-l-[1.5px] border-white/85" />
            <span className="absolute top-0 right-0 w-4 h-4 border-t-[1.5px] border-r-[1.5px] border-white/85" />
            <span className="absolute bottom-0 left-0 w-4 h-4 border-b-[1.5px] border-l-[1.5px] border-white/85" />
            <span className="absolute bottom-0 right-0 w-4 h-4 border-b-[1.5px] border-r-[1.5px] border-white/85" />
          </div>

          {/* Bottom-Left Detected Plate Glass Pill */}
          {activeCapture ? (
            <div
              key={`${activeCamera.id}-${activeCapture.id}`}
              className="absolute bottom-5 left-5 inline-flex items-center gap-2 bg-[#0F141E]/58 backdrop-blur-md text-white px-3.5 py-1.5 rounded-full border border-white/22 shadow-md animate-reticle-lock"
            >
              <span className="ocr-code-text !text-[12px] !text-[#BAE6FD]">
                {displayRaw}
              </span>
              <span className="text-white/35 text-[10px]">|</span>
              <span
                dir="ltr"
                className="inline-flex items-center gap-1 font-persian text-[12px] font-extrabold text-white"
              >
                <span>{activeCapture.parsed.persianLeftTwo}</span>
                <span>{activeCapture.parsed.persianLetter}</span>
                <span>{activeCapture.parsed.persianRightThree}</span>
              </span>
              <span className="ocr-conf-text !text-[11.5px] text-[#60A5FA]">
                {displayConfidence.toFixed(1)}%
              </span>
            </div>
          ) : (
            <div className="absolute bottom-5 left-5 inline-flex items-center gap-2 bg-[#0F141E]/58 backdrop-blur-md text-white px-3.5 py-1.5 rounded-full border border-white/22 shadow-md">
              <span className="ocr-code-text !text-[11.5px] !text-[#BAE6FD]">
                RTSP LIVE · WAITING FOR VEHICLE
              </span>
            </div>
          )}

          {/* Top-Left Frosted Glass Camera Badge */}
          <div className="absolute top-5 left-5 flex items-center gap-2.5 bg-[#0F141E]/55 backdrop-blur-md text-white px-3 py-1.5 rounded-full border border-white/22 shadow-md">
            <span className="sse-beacon" aria-hidden="true" />
            <span className="font-mono text-[11px] font-bold tracking-wider">
              {activeCamera.id}
            </span>
            <span className="text-white/35 text-[10px]">·</span>
            <span className="font-mono text-[11px] text-white/90 tabular-nums">
              {activeCapture
                ? formatDisplayTimeWithSeconds(activeCapture.capturedAtMs)
                : 'LIVE'}
            </span>
          </div>

          {/* Bottom-Right Frosted Telemetry Pill */}
          <div className="hidden sm:flex absolute bottom-5 right-5 items-center gap-2 bg-[#0F141E]/55 backdrop-blur-md text-white/90 px-3 py-1.5 rounded-full border border-white/18 font-mono text-[10px] tabular-nums shadow-md">
            <span>ANPR LPR v2.0</span>
            <span className="text-white/35">·</span>
            <span>{activeCamera.shutterSpeed}</span>
            <span className="text-white/35">·</span>
            <span>{activeCamera.province}</span>
          </div>
        </div>
      </div>

      {/* 6-Camera Interactive Switcher Rail */}
      <div className="px-4 py-3 bg-[var(--surface-subtle)] border-t border-[var(--border-subtle)]">
        <div
          role="tablist"
          aria-label="Camera switcher"
          className="grid grid-cols-3 sm:grid-cols-6 gap-1.5"
        >
          {cameras.map((cam) => {
            const isSelected = cam.id === activeCamera.id;
            return (
              <button
                key={cam.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => onSelectCamera(cam.id)}
                className={`group flex flex-col items-start px-2.5 py-2 rounded-[7px] text-left transition-all duration-150 active:translate-y-[0.5px] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent)] ${
                  isSelected ? 'cam-tab-active' : 'cam-tab-idle'
                }`}
              >
                <span className="font-mono text-[11px] font-semibold tracking-wide whitespace-nowrap">
                  {cam.id}
                </span>
                <span
                  className={`text-[11px] truncate w-full mt-0.5 ${
                    isSelected
                      ? 'text-white/80'
                      : 'text-[var(--ink-muted)] group-hover:text-[var(--ink-secondary)]'
                  }`}
                >
                  {cam.city}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
