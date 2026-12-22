import type {
  ArchiveFilterState,
  CameraFeed,
  CharacterGlyph,
  LiveFilterState,
  ParsedIranianPlate,
  PlateCapture,
  PlateStyleVariant,
  TelemetrySummary,
  VehicleCategory,
} from '../types/anpr';

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

const LATIN_TO_PERSIAN_LETTER: Record<string, string> = {
  B: 'ب',
  J: 'ج',
  D: 'د',
  Sin: 'س',
  S: 'س',
  Sad: 'ص',
  Ta: 'ط',
  Gh: 'ق',
  Q: 'ق',
  L: 'ل',
  M: 'م',
  N: 'ن',
  V: 'و',
  H: 'ه',
  Y: 'ی',
  PuV: 'ع',
  E: 'ع',
  T: 'ت',
  Taxi: 'ت',
  A: 'الف',
};

const PERSIAN_TO_LATIN_CANONICAL: Record<string, string> = {
  ب: 'B',
  ج: 'J',
  د: 'D',
  س: 'Sin',
  ص: 'Sad',
  ط: 'Ta',
  ق: 'Gh',
  ل: 'L',
  م: 'M',
  ن: 'N',
  و: 'V',
  ه: 'H',
  ی: 'Y',
  ع: 'PuV',
  ت: 'T',
};

export const PROVINCE_CODE_MAP: Record<string, string> = {
  '11': 'تهران',
  '22': 'تهران',
  '33': 'تهران',
  '44': 'تهران',
  '55': 'تهران',
  '66': 'تهران',
  '77': 'تهران',
  '88': 'تهران',
  '99': 'تهران',
  '63': 'فارس',
  '73': 'فارس',
  '83': 'فارس',
  '93': 'فارس',
  '71': 'چهارمحال و بختیاری',
  '81': 'چهارمحال و بختیاری',
  '13': 'اصفهان',
  '23': 'اصفهان',
  '43': 'اصفهان',
  '53': 'اصفهان',
  '68': 'البرز',
  '78': 'البرز',
  '12': 'خراسان رضوی',
  '32': 'خراسان رضوی',
  '42': 'خراسان رضوی',
};

export function toPersianDigits(input: string): string {
  return input.replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit);
}

export function toLatinDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (ch) => String(ch.charCodeAt(0) - 0x0660));
}

export function resolveLetterStyleVariant(
  persianLetter: string,
  category?: VehicleCategory
): PlateStyleVariant {
  if (category === 'تاکسی' || persianLetter === 'ت') return 'taxi';
  if (category === 'حمل و نقل عمومی' || persianLetter === 'ع') return 'public';
  return 'standard';
}

export function parseIranianPlate(
  rawCode: string,
  category?: VehicleCategory
): ParsedIranianPlate {
  const cleaned = rawCode.trim();
  const match = cleaned.match(/^(\d{2})([A-Za-z]+)(\d{3})(\d{2})$/);

  if (!match) {
    const fallbackDigits = toLatinDigits(cleaned).replace(/\s+/g, '');
    return {
      rawCode: cleaned,
      leftTwo: fallbackDigits.slice(0, 2) || '00',
      latinLetter: 'D',
      persianLetter: 'د',
      rightThree: fallbackDigits.slice(2, 5) || '000',
      provinceCode: fallbackDigits.slice(5, 7) || '11',
      persianLeftTwo: toPersianDigits(fallbackDigits.slice(0, 2) || '00'),
      persianRightThree: toPersianDigits(fallbackDigits.slice(2, 5) || '000'),
      persianProvinceCode: toPersianDigits(fallbackDigits.slice(5, 7) || '11'),
      persianFormatted: toPersianDigits(cleaned),
      persianCompact: toPersianDigits(cleaned).replace(/\s+/g, ''),
      styleVariant: resolveLetterStyleVariant('د', category),
    };
  }

  const [, leftTwo, latinLetterRaw, rightThree, provinceCode] = match;
  const matchedKey =
    Object.keys(LATIN_TO_PERSIAN_LETTER).find(
      (key) => key.toLowerCase() === latinLetterRaw.toLowerCase()
    ) ?? latinLetterRaw;
  const persianLetter = LATIN_TO_PERSIAN_LETTER[matchedKey] ?? latinLetterRaw;

  const persianLeftTwo = toPersianDigits(leftTwo);
  const persianRightThree = toPersianDigits(rightThree);
  const persianProvinceCode = toPersianDigits(provinceCode);

  return {
    rawCode: cleaned,
    leftTwo,
    latinLetter: matchedKey,
    persianLetter,
    rightThree,
    provinceCode,
    persianLeftTwo,
    persianRightThree,
    persianProvinceCode,
    persianFormatted: `${persianLeftTwo} ${persianLetter} ${persianRightThree}`,
    persianCompact: `${persianLeftTwo}${persianLetter}${persianRightThree}${persianProvinceCode}`,
    styleVariant: resolveLetterStyleVariant(persianLetter, category),
  };
}

export function buildCharacterGlyphs(
  parsed: ParsedIranianPlate,
  overallConfidence: number,
  seedOffset = 0
): CharacterGlyph[] {
  const tokens: Array<{ persianChar: string; latinClass: string; role: CharacterGlyph['role'] }> = [
    { persianChar: parsed.persianLeftTwo[0] ?? '۰', latinClass: parsed.leftTwo[0] ?? '0', role: 'digit' },
    { persianChar: parsed.persianLeftTwo[1] ?? '۰', latinClass: parsed.leftTwo[1] ?? '0', role: 'digit' },
    { persianChar: parsed.persianLetter, latinClass: parsed.latinLetter, role: 'letter' },
    { persianChar: parsed.persianRightThree[0] ?? '۰', latinClass: parsed.rightThree[0] ?? '0', role: 'digit' },
    { persianChar: parsed.persianRightThree[1] ?? '۰', latinClass: parsed.rightThree[1] ?? '0', role: 'digit' },
    { persianChar: parsed.persianRightThree[2] ?? '۰', latinClass: parsed.rightThree[2] ?? '0', role: 'digit' },
    { persianChar: parsed.persianProvinceCode[0] ?? '۰', latinClass: parsed.provinceCode[0] ?? '0', role: 'province' },
    { persianChar: parsed.persianProvinceCode[1] ?? '۰', latinClass: parsed.provinceCode[1] ?? '0', role: 'province' },
  ];

  // Zero-sum deterministic variance offsets so the glyph confidences average close to overallConfidence
  const offsets = [0.7, 0.4, -1.6, 0.6, 0.2, -0.4, 0.3, -0.2];

  return tokens.map((token, idx) => {
    const shifted = offsets[(idx + seedOffset) % offsets.length] ?? 0;
    const adjusted = Math.min(99.9, Math.max(88.0, Number((overallConfidence + shifted).toFixed(1))));
    return {
      index: idx,
      persianChar: token.persianChar,
      latinClass: token.latinClass,
      confidence: adjusted,
      role: token.role,
    };
  });
}

export function normalizeQueryForMatch(input: string): string {
  return toLatinDigits(input)
    .replace(/[\s\-_|/]+/g, '')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .toLowerCase();
}

export function matchesPlateQuery(capture: PlateCapture, query: string): boolean {
  const trimmed = query.trim();
  if (!trimmed) return true;

  const normalized = normalizeQueryForMatch(trimmed);
  if (!normalized) return true;

  // Convert any Persian letters in the query to canonical Latin tokens as well
  let queryAsLatin = normalized;
  for (const [persianChar, latinToken] of Object.entries(PERSIAN_TO_LATIN_CANONICAL)) {
    queryAsLatin = queryAsLatin.split(persianChar).join(latinToken.toLowerCase());
  }

  const haystackRaw = capture.rawCode.toLowerCase();
  const haystackPersianMain = normalizeQueryForMatch(
    `${capture.parsed.leftTwo}${capture.parsed.persianLetter}${capture.parsed.rightThree}${capture.parsed.provinceCode}`
  );
  const haystackPersianSpaced = normalizeQueryForMatch(capture.parsed.persianFormatted);
  const haystackProvince = normalizeQueryForMatch(capture.province);
  const haystackCamera = normalizeQueryForMatch(capture.cameraId);
  const haystackCategory = normalizeQueryForMatch(capture.category);

  return (
    haystackRaw.includes(normalized) ||
    haystackRaw.includes(queryAsLatin) ||
    haystackPersianMain.includes(normalized) ||
    haystackPersianSpaced.includes(normalized) ||
    haystackProvince.includes(normalized) ||
    haystackCamera.includes(normalized) ||
    haystackCategory.includes(normalized)
  );
}

/**
 * Parses archive date-time strings formatted as "YYYY-MM-DD HH-MM" (primary spec)
 * or "YYYY-MM-DD HH:MM" / "YYYY-MM-DD" into epoch milliseconds.
 * Returns null if empty, or NaN if syntactically invalid.
 */
export function parseArchiveDateTime(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  const fullMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})(?:[\sT](\d{2})[-:](\d{2}))?$/);
  if (!fullMatch) return Number.NaN;

  const year = Number(fullMatch[1]);
  const month = Number(fullMatch[2]);
  const day = Number(fullMatch[3]);
  const hour = fullMatch[4] !== undefined ? Number(fullMatch[4]) : 0;
  const minute = fullMatch[5] !== undefined ? Number(fullMatch[5]) : 0;

  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) {
    return Number.NaN;
  }

  const dt = new Date(year, month - 1, day, hour, minute, 0, 0);
  if (
    dt.getFullYear() !== year ||
    dt.getMonth() !== month - 1 ||
    dt.getDate() !== day
  ) {
    return Number.NaN;
  }

  return dt.getTime();
}

export function formatCanonicalTimestamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}-${pad(date.getMinutes())}`;
}

export function formatDisplayTimeWithSeconds(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function filterLiveCaptures(
  captures: PlateCapture[],
  filters: LiveFilterState
): PlateCapture[] {
  return captures.filter((item) => {
    if (filters.province && filters.province !== 'all' && item.province !== filters.province) {
      return false;
    }
    if (filters.category && filters.category !== 'all' && item.category !== filters.category) {
      return false;
    }
    return matchesPlateQuery(item, filters.query);
  });
}

export function filterArchiveCaptures(
  captures: PlateCapture[],
  filters: ArchiveFilterState
): { items: PlateCapture[]; dateError: string | null } {
  const startMs = parseArchiveDateTime(filters.startDateTime);
  const endMs = parseArchiveDateTime(filters.endDateTime);

  if (Number.isNaN(startMs)) {
    return {
      items: [],
      dateError: 'Invalid Start Date-Time. Use format YYYY-MM-DD HH-MM.',
    };
  }

  if (Number.isNaN(endMs)) {
    return {
      items: [],
      dateError: 'Invalid End Date-Time. Use format YYYY-MM-DD HH-MM.',
    };
  }

  if (startMs !== null && endMs !== null && startMs > endMs) {
    return {
      items: [],
      dateError: 'Start Date-Time must be earlier than End Date-Time.',
    };
  }

  const endBoundaryMs = endMs !== null ? endMs + 59_999 : null;

  const items = captures.filter((item) => {
    if (filters.province && filters.province !== 'all' && item.province !== filters.province) {
      return false;
    }
    if (filters.category && filters.category !== 'all' && item.category !== filters.category) {
      return false;
    }
    if (startMs !== null && item.capturedAtMs < startMs) {
      return false;
    }
    if (endBoundaryMs !== null && item.capturedAtMs > endBoundaryMs) {
      return false;
    }
    return matchesPlateQuery(item, filters.query);
  });

  return { items, dateError: null };
}

/**
 * Computes compact telemetry KPIs including 5-second plate deduplication.
 * Captures of the same rawCode within 5,000ms are merged into a single unique pass.
 */
export function computeTelemetrySummary(
  captures: PlateCapture[],
  dedupWindowMs = 5000
): TelemetrySummary {
  const totalCaptures = captures.length;
  if (totalCaptures === 0) {
    return {
      totalCaptures: 0,
      uniqueVehicles5s: 0,
      averageConfidence: 0,
      provinceBreakdown: [],
    };
  }

  // Sort ascending by capture time to apply 5-second sliding deduplication window per plate
  const chronological = [...captures].sort((a, b) => a.capturedAtMs - b.capturedAtMs);
  const lastSeenByPlate = new Map<string, number>();
  let uniqueVehicles5s = 0;

  for (const cap of chronological) {
    const key = cap.rawCode.toUpperCase();
    const prevTime = lastSeenByPlate.get(key);
    if (prevTime === undefined || cap.capturedAtMs - prevTime > dedupWindowMs) {
      uniqueVehicles5s += 1;
    }
    lastSeenByPlate.set(key, cap.capturedAtMs);
  }

  const confidenceSum = captures.reduce((acc, item) => acc + item.confidence, 0);
  const averageConfidence = Number((confidenceSum / totalCaptures).toFixed(1));

  const provinceCounts = new Map<string, number>();
  for (const cap of captures) {
    provinceCounts.set(cap.province, (provinceCounts.get(cap.province) ?? 0) + 1);
  }

  const provinceBreakdown = Array.from(provinceCounts.entries())
    .map(([province, count]) => ({
      province,
      count,
      percentage: Number(((count / totalCaptures) * 100).toFixed(1)),
    }))
    .sort((a, b) => b.count - a.count);

  return {
    totalCaptures,
    uniqueVehicles5s,
    averageConfidence,
    provinceBreakdown,
  };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateCapturesCsv(captures: PlateCapture[]): string {
  const headers = [
    'Capture ID',
    'Timestamp',
    'Camera ID',
    'Camera Location',
    'Raw OCR Code',
    'Persian Plate',
    'Province Code',
    'Province',
    'Vehicle Category',
    'OCR Confidence (%)',
  ];

  const rows = captures.map((cap) =>
    [
      cap.id,
      cap.timestamp,
      cap.cameraId,
      cap.cameraLocation,
      cap.rawCode,
      `${cap.parsed.persianFormatted} | ایران ${cap.parsed.persianProvinceCode}`,
      cap.parsed.provinceCode,
      cap.province,
      cap.category,
      cap.confidence.toFixed(1),
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  // Prefix UTF-8 BOM so Persian text renders cleanly in Excel / spreadsheet apps
  return `\uFEFF${headers.join(',')}\n${rows.join('\n')}`;
}

interface SimulatedPlateTemplate {
  rawCode: string;
  province: string;
  category: VehicleCategory;
  confidence: number;
}

const SIMULATED_POOL: SimulatedPlateTemplate[] = [
  { rawCode: '34B61222', province: 'تهران', category: 'شخصی', confidence: 98.9 },
  { rawCode: '61T40983', province: 'فارس', category: 'تاکسی', confidence: 96.4 },
  { rawCode: '82N73413', province: 'اصفهان', category: 'شخصی', confidence: 99.2 },
  { rawCode: '48PuV91511', province: 'تهران', category: 'حمل و نقل عمومی', confidence: 95.8 },
  { rawCode: '71M28471', province: 'چهارمحال و بختیاری', category: 'شخصی', confidence: 98.1 },
  { rawCode: '29Sin50763', province: 'فارس', category: 'شخصی', confidence: 97.5 },
  { rawCode: '65L81268', province: 'البرز', category: 'شخصی', confidence: 98.6 },
  { rawCode: '19T32833', province: 'تهران', category: 'تاکسی', confidence: 94.9 },
  { rawCode: '87J94181', province: 'چهارمحال و بختیاری', category: 'شخصی', confidence: 97.9 },
  { rawCode: '53V16843', province: 'اصفهان', category: 'شخصی', confidence: 98.3 },
];

export function createSimulatedCapture(
  cameras: CameraFeed[],
  sequenceNumber: number,
  preferredCameraId?: string,
  nowMs: number = Date.now()
): PlateCapture {
  const template = SIMULATED_POOL[sequenceNumber % SIMULATED_POOL.length];
  const camera =
    (preferredCameraId ? cameras.find((c) => c.id === preferredCameraId) : undefined) ??
    cameras[sequenceNumber % cameras.length];

  const parsed = parseIranianPlate(template.rawCode, template.category);
  const dt = new Date(nowMs);

  return {
    id: `CAP-${String(1007 + sequenceNumber).padStart(4, '0')}`,
    rawCode: template.rawCode,
    parsed,
    province: template.province,
    category: template.category,
    confidence: template.confidence,
    cameraId: camera.id,
    cameraLocation: `${camera.city} · ${camera.corridor}`,
    timestamp: formatCanonicalTimestamp(dt),
    timestampIso: dt.toISOString(),
    capturedAtMs: nowMs,
    frameUrl: camera.imageUrl,
    vehicleBox: camera.vehicleBox,
    plateBox: camera.plateBox,
    glyphs: buildCharacterGlyphs(parsed, template.confidence, sequenceNumber + 1),
    isNew: true,
  };
}
