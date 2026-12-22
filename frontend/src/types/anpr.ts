export type VehicleCategory = 'شخصی' | 'حمل و نقل عمومی' | 'تاکسی';

export type PlateStyleVariant = 'standard' | 'public' | 'taxi';

export interface ParsedIranianPlate {
  rawCode: string;
  leftTwo: string;
  latinLetter: string;
  persianLetter: string;
  rightThree: string;
  provinceCode: string;
  persianLeftTwo: string;
  persianRightThree: string;
  persianProvinceCode: string;
  persianFormatted: string;
  persianCompact: string;
  styleVariant: PlateStyleVariant;
}

export interface CharacterGlyph {
  index: number;
  persianChar: string;
  latinClass: string;
  confidence: number;
  role: 'digit' | 'letter' | 'province';
}

export interface BoundingBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CameraFeed {
  id: string;
  label: string;
  corridor: string;
  city: string;
  province: string;
  lane: string;
  fps: number;
  resolution: string;
  imageUrl: string;
  vehicleBox: BoundingBox;
  plateBox: BoundingBox;
  shutterSpeed: string;
}

export interface PlateCapture {
  id: string;
  rawCode: string;
  parsed: ParsedIranianPlate;
  province: string;
  category: VehicleCategory;
  confidence: number;
  cameraId: string;
  cameraLocation: string;
  timestamp: string; // "YYYY-MM-DD HH-MM" canonical format + seconds stored in timestampIso
  timestampIso: string;
  capturedAtMs: number;
  frameUrl: string;
  realFrameUrl?: string;
  plateImageUrl?: string;
  ocrImageUrl?: string;
  fromBackend?: boolean;
  vehicleBox: BoundingBox;
  plateBox: BoundingBox;
  glyphs: CharacterGlyph[];
  isNew?: boolean;
}

export interface LiveFilterState {
  query: string;
  province: string;
  category: string;
}

export interface ArchiveFilterState {
  query: string;
  province: string;
  category: string;
  startDateTime: string;
  endDateTime: string;
}

export interface ProvinceBreakdownItem {
  province: string;
  count: number;
  percentage: number;
}

export interface TelemetrySummary {
  totalCaptures: number;
  uniqueVehicles5s: number;
  averageConfidence: number;
  provinceBreakdown: ProvinceBreakdownItem[];
}
