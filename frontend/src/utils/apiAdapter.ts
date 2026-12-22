import { CAMERA_FEEDS } from '../data/mockCaptures';
import type { PlateCapture, VehicleCategory } from '../types/anpr';
import {
  buildCharacterGlyphs,
  formatCanonicalTimestamp,
  parseIranianPlate,
} from './plateParser';

export interface BackendCapturePayload {
  timestamp: string;
  date: string;
  plate: string;
  camera_id?: string;
  confidence?: number | null;
  valid?: boolean;
  plate_fa?: string;
  province?: string;
  category?: string;
  plate_image?: string;
  ocr_image?: string;
  frame_image?: string;
}

const VALID_CATEGORIES = new Set<VehicleCategory>([
  'شخصی',
  'حمل و نقل عمومی',
  'تاکسی',
]);

function parseBackendTimestampMs(ts: string): number {
  const m = ts.match(/^(\d{4})-(\d{2})-(\d{2})[\sT](\d{2})[-:](\d{2})(?:[-:](\d{2}))?/);
  if (!m) return Date.now();
  return new Date(
    Number(m[1]),
    Number(m[2]) - 1,
    Number(m[3]),
    Number(m[4]),
    Number(m[5]),
    Number(m[6] ?? 0),
    0
  ).getTime();
}

function asDataUrl(b64?: string): string | undefined {
  if (!b64) return undefined;
  return b64.startsWith('data:') ? b64 : `data:image/jpeg;base64,${b64}`;
}

export function mapBackendCapture(
  raw: BackendCapturePayload,
  index: number,
  isNew = false
): PlateCapture {
  const camId = raw.camera_id || 'CAM-01';
  const camera = CAMERA_FEEDS.find((c) => c.id === camId) ?? CAMERA_FEEDS[index % CAMERA_FEEDS.length];
  const rawCategory = (raw.category || 'شخصی') as VehicleCategory;
  const category: VehicleCategory = VALID_CATEGORIES.has(rawCategory) ? rawCategory : 'شخصی';
  const parsed = parseIranianPlate(raw.plate || '00D00011', category);
  const confidence =
    raw.confidence != null
      ? Number((raw.confidence <= 1 ? raw.confidence * 100 : raw.confidence).toFixed(1))
      : 97.2;
  const capturedAtMs = parseBackendTimestampMs(raw.timestamp || raw.date || '');
  const dt = new Date(capturedAtMs);

  const realFrame = asDataUrl(raw.frame_image);
  return {
    id: `CAP-${String(1006 + index).padStart(4, '0')}`,
    rawCode: raw.plate || parsed.rawCode,
    parsed,
    province: raw.province || camera.province,
    category,
    confidence,
    cameraId: camera.id,
    cameraLocation: `${camera.city} · ${camera.corridor}`,
    timestamp: formatCanonicalTimestamp(dt),
    timestampIso: dt.toISOString(),
    capturedAtMs,
    frameUrl: realFrame || camera.imageUrl,
    realFrameUrl: realFrame,
    plateImageUrl: asDataUrl(raw.plate_image),
    ocrImageUrl: asDataUrl(raw.ocr_image),
    fromBackend: true,
    vehicleBox: camera.vehicleBox,
    plateBox: camera.plateBox,
    glyphs: buildCharacterGlyphs(parsed, confidence, index),
    isNew,
  };
}
