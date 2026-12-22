const cap01Frame = './images/capture-01-frame.jpg';
const cap01Ocr = './images/capture-01-ocr.jpg';
const cap01Plate = './images/capture-01-plate.jpg';
const cap02Frame = './images/capture-02-frame.jpg';
const cap02Ocr = './images/capture-02-ocr.jpg';
const cap02Plate = './images/capture-02-plate.jpg';
const cap03Frame = './images/capture-03-frame.jpg';
const cap03Ocr = './images/capture-03-ocr.jpg';
const cap03Plate = './images/capture-03-plate.jpg';
const cap04Frame = './images/capture-04-frame.jpg';
const cap04Ocr = './images/capture-04-ocr.jpg';
const cap04Plate = './images/capture-04-plate.jpg';
const cap05Frame = './images/capture-05-frame.jpg';
const cap05Ocr = './images/capture-05-ocr.jpg';
const cap05Plate = './images/capture-05-plate.jpg';
const cap06Frame = './images/capture-06-frame.jpg';
const cap06Ocr = './images/capture-06-ocr.jpg';
const cap06Plate = './images/capture-06-plate.jpg';
import type { CameraFeed, PlateCapture, VehicleCategory } from '../types/anpr';
import {
  buildCharacterGlyphs,
  formatCanonicalTimestamp,
  parseIranianPlate,
} from '../utils/plateParser';

export const CAMERA_FEEDS: CameraFeed[] = [
  {
    id: 'CAM-01',
    label: 'CAM-01',
    corridor: 'Tehran Corridor N',
    city: 'Tehran',
    province: 'تهران',
    lane: 'Lane 2 · Center',
    fps: 25,
    resolution: '1920×1080',
    imageUrl: cap01Frame,
    vehicleBox: { x: 42.8, y: 51.2, w: 15.6, h: 25.2 },
    plateBox: { x: 47.4, y: 68.4, w: 6.2, h: 3.6 },
    shutterSpeed: '1/2000s',
  },
  {
    id: 'CAM-02',
    label: 'CAM-02',
    corridor: 'Shiraz Blvd West',
    city: 'Shiraz',
    province: 'فارس',
    lane: 'Lane 1 · Express',
    fps: 30,
    resolution: '1920×1080',
    imageUrl: cap05Frame,
    vehicleBox: { x: 41.4, y: 51.4, w: 17.6, h: 24.4 },
    plateBox: { x: 51.0, y: 69.6, w: 5.8, h: 3.4 },
    shutterSpeed: '1/2500s',
  },
  {
    id: 'CAM-03',
    label: 'CAM-03',
    corridor: 'Shahrekord Ring Rd',
    city: 'Shahrekord',
    province: 'چهارمحال و بختیاری',
    lane: 'Lane 2 · Westbound',
    fps: 25,
    resolution: '1920×1080',
    imageUrl: cap06Frame,
    vehicleBox: { x: 40.8, y: 50.6, w: 19.0, h: 22.8 },
    plateBox: { x: 54.0, y: 65.8, w: 5.0, h: 3.4 },
    shutterSpeed: '1/2000s',
  },
  {
    id: 'CAM-04',
    label: 'CAM-04',
    corridor: 'Shiraz Transit Overpass',
    city: 'Shiraz',
    province: 'فارس',
    lane: 'Lane 2 · Commercial',
    fps: 30,
    resolution: '1920×1080',
    imageUrl: cap03Frame,
    vehicleBox: { x: 37.6, y: 31.4, w: 28.6, h: 47.2 },
    plateBox: { x: 54.8, y: 67.4, w: 6.8, h: 4.0 },
    shutterSpeed: '1/1600s',
  },
  {
    id: 'CAM-05',
    label: 'CAM-05',
    corridor: 'Chaharmahal Arterial N',
    city: 'Shahrekord',
    province: 'چهارمحال و بختیاری',
    lane: 'Lane 1 · Southbound',
    fps: 25,
    resolution: '1920×1080',
    imageUrl: cap04Frame,
    vehicleBox: { x: 40.0, y: 48.4, w: 23.6, h: 33.8 },
    plateBox: { x: 54.6, y: 74.2, w: 6.6, h: 4.0 },
    shutterSpeed: '1/2000s',
  },
  {
    id: 'CAM-06',
    label: 'CAM-06',
    corridor: 'Highway Checkpoint E',
    city: 'Shahrekord',
    province: 'چهارمحال و بختیاری',
    lane: 'Lane 3 · Passing',
    fps: 30,
    resolution: '1920×1080',
    imageUrl: cap02Frame,
    vehicleBox: { x: 14.4, y: 48.8, w: 15.6, h: 17.0 },
    plateBox: { x: 16.8, y: 61.8, w: 4.6, h: 2.8 },
    shutterSpeed: '1/2500s',
  },
];

interface SeedCaptureSpec {
  id: string;
  rawCode: string;
  province: string;
  category: VehicleCategory;
  confidence: number;
  cameraId: string;
  minutesAgo: number;
  secondsOffset: number;
  frameUrl: string;
  plateImageUrl: string;
  ocrImageUrl: string;
}

const SEED_SPECS: SeedCaptureSpec[] = [
  {
    id: 'CAP-1006',
    rawCode: '79D79781',
    province: 'چهارمحال و بختیاری',
    category: 'شخصی',
    confidence: 98.4,
    cameraId: 'CAM-03',
    minutesAgo: 1,
    secondsOffset: 12,
    frameUrl: cap06Frame,
    plateImageUrl: cap06Plate,
    ocrImageUrl: cap06Ocr,
  },
  {
    id: 'CAP-1005',
    rawCode: '45Sin86183',
    province: 'فارس',
    category: 'شخصی',
    confidence: 96.8,
    cameraId: 'CAM-02',
    minutesAgo: 4,
    secondsOffset: 41,
    frameUrl: cap05Frame,
    plateImageUrl: cap05Plate,
    ocrImageUrl: cap05Ocr,
  },
  {
    id: 'CAP-1004',
    rawCode: '98D35271',
    province: 'چهارمحال و بختیاری',
    category: 'شخصی',
    confidence: 97.6,
    cameraId: 'CAM-05',
    minutesAgo: 9,
    secondsOffset: 23,
    frameUrl: cap04Frame,
    plateImageUrl: cap04Plate,
    ocrImageUrl: cap04Ocr,
  },
  {
    id: 'CAP-1003',
    rawCode: '97PuV54683',
    province: 'فارس',
    category: 'حمل و نقل عمومی',
    confidence: 95.2,
    cameraId: 'CAM-04',
    minutesAgo: 15,
    secondsOffset: 54,
    frameUrl: cap03Frame,
    plateImageUrl: cap03Plate,
    ocrImageUrl: cap03Ocr,
  },
  {
    id: 'CAP-1002',
    rawCode: '56D89871',
    province: 'چهارمحال و بختیاری',
    category: 'شخصی',
    confidence: 99.1,
    cameraId: 'CAM-06',
    minutesAgo: 22,
    secondsOffset: 8,
    frameUrl: cap02Frame,
    plateImageUrl: cap02Plate,
    ocrImageUrl: cap02Ocr,
  },
  {
    id: 'CAP-1001',
    rawCode: '52D68911',
    province: 'تهران',
    category: 'شخصی',
    confidence: 97.3,
    cameraId: 'CAM-01',
    minutesAgo: 31,
    secondsOffset: 37,
    frameUrl: cap01Frame,
    plateImageUrl: cap01Plate,
    ocrImageUrl: cap01Ocr,
  },
];

const BASE_ANCHOR_MS = new Date(2026, 11, 22, 14, 42, 0, 0).getTime();

export function createInitialCaptures(): PlateCapture[] {
  return SEED_SPECS.map((spec, index) => {
    const camera = CAMERA_FEEDS.find((c) => c.id === spec.cameraId) ?? CAMERA_FEEDS[0];
    const capturedAtMs =
      BASE_ANCHOR_MS - spec.minutesAgo * 60_000 - spec.secondsOffset * 1_000;
    const dt = new Date(capturedAtMs);
    const parsed = parseIranianPlate(spec.rawCode, spec.category);

    return {
      id: spec.id,
      rawCode: spec.rawCode,
      parsed,
      province: spec.province,
      category: spec.category,
      confidence: spec.confidence,
      cameraId: camera.id,
      cameraLocation: `${camera.city} · ${camera.corridor}`,
      timestamp: formatCanonicalTimestamp(dt),
      timestampIso: dt.toISOString(),
      capturedAtMs,
      frameUrl: spec.frameUrl,
      realFrameUrl: spec.frameUrl,
      plateImageUrl: spec.plateImageUrl,
      ocrImageUrl: spec.ocrImageUrl,
      vehicleBox: camera.vehicleBox,
      plateBox: camera.plateBox,
      glyphs: buildCharacterGlyphs(parsed, spec.confidence, index),
    };
  });
}

export const ALL_CATEGORIES: VehicleCategory[] = ['شخصی', 'حمل و نقل عمومی', 'تاکسی'];
