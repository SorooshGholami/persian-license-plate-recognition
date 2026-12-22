import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTelemetrySummary,
  createSimulatedCapture,
  filterArchiveCaptures,
  filterLiveCaptures,
  generateCapturesCsv,
  matchesPlateQuery,
  parseArchiveDateTime,
  parseIranianPlate,
  toPersianDigits,
} from './plateParser';
import { CAMERA_FEEDS, createInitialCaptures } from '../data/mockCaptures';

test('parseIranianPlate parses all 6 pre-populated Iranian OCR codes accurately', () => {
  const cases = [
    { raw: '79D79781', formatted: '۷۹ د ۷۹۷', code: '۸۱', variant: 'standard' },
    { raw: '45Sin86183', formatted: '۴۵ س ۸۶۱', code: '۸۳', variant: 'standard' },
    { raw: '98D35271', formatted: '۹۸ د ۳۵۲', code: '۷۱', variant: 'standard' },
    { raw: '97PuV54683', formatted: '۹۷ ع ۵۴۶', code: '۸۳', variant: 'public' },
    { raw: '56D89871', formatted: '۵۶ د ۸۹۸', code: '۷۱', variant: 'standard' },
    { raw: '52D68911', formatted: '۵۲ د ۶۸۹', code: '۱۱', variant: 'standard' },
  ];

  for (const c of cases) {
    const parsed = parseIranianPlate(c.raw);
    assert.equal(parsed.persianFormatted, c.formatted);
    assert.equal(parsed.persianProvinceCode, c.code);
    assert.equal(parsed.styleVariant, c.variant);
  }
});

test('matchesPlateQuery supports both Latin and Persian plate queries seamlessly', () => {
  const captures = createInitialCaptures();
  const farsCapture = captures.find((c) => c.rawCode === '45Sin86183');
  assert.ok(farsCapture);

  // Latin queries
  assert.equal(matchesPlateQuery(farsCapture, '45Sin86183'), true);
  assert.equal(matchesPlateQuery(farsCapture, '45sin'), true);
  assert.equal(matchesPlateQuery(farsCapture, '86183'), true);

  // Persian queries (compact and spaced)
  assert.equal(matchesPlateQuery(farsCapture, '۴۵س۸۶۱'), true);
  assert.equal(matchesPlateQuery(farsCapture, '۴۵ س ۸۶۱'), true);
  assert.equal(matchesPlateQuery(farsCapture, 'فارس'), true);

  // Non-matching query
  assert.equal(matchesPlateQuery(farsCapture, '79D79781'), false);
  assert.equal(matchesPlateQuery(farsCapture, '۷۹د۷۹۷'), false);
});

test('computeTelemetrySummary applies 5-second deduplication and accurate averages', () => {
  const initial = createInitialCaptures();
  const summary = computeTelemetrySummary(initial);

  assert.equal(summary.totalCaptures, 6);
  assert.equal(summary.uniqueVehicles5s, 6);
  // (98.4 + 96.8 + 97.6 + 95.2 + 99.1 + 97.3) / 6 = 584.4 / 6 = 97.4
  assert.equal(summary.averageConfidence, 97.4);
  assert.equal(summary.provinceBreakdown[0].province, 'چهارمحال و بختیاری');
  assert.equal(summary.provinceBreakdown[0].count, 3);

  // Duplicate capture of the same plate 2.5 seconds later should NOT increment uniqueVehicles5s
  const duplicateWithin5s = {
    ...initial[0],
    id: 'CAP-DUP',
    capturedAtMs: initial[0].capturedAtMs + 2500,
  };
  const dedupSummary = computeTelemetrySummary([duplicateWithin5s, ...initial]);
  assert.equal(dedupSummary.totalCaptures, 7);
  assert.equal(dedupSummary.uniqueVehicles5s, 6);
});

test('parseArchiveDateTime and filterArchiveCaptures handle YYYY-MM-DD HH-MM boundaries', () => {
  const captures = createInitialCaptures();
  const validStart = parseArchiveDateTime('2026-12-22 14-30');
  assert.ok(typeof validStart === 'number' && !Number.isNaN(validStart));

  const invalid = parseArchiveDateTime('not-a-date');
  assert.equal(Number.isNaN(invalid), true);

  // Captures within last 10 minutes of 14:42 (minutesAgo: 1, 4, 9 => 14:40, 14:37, 14:32)
  const filtered = filterArchiveCaptures(captures, {
    query: '',
    province: 'all',
    category: 'all',
    startDateTime: '2026-12-22 14-30',
    endDateTime: '2026-12-22 14-42',
  });
  assert.equal(filtered.dateError, null);
  assert.equal(filtered.items.length, 3);

  // Inverted range returns explicit validation error
  const inverted = filterArchiveCaptures(captures, {
    query: '',
    province: 'all',
    category: 'all',
    startDateTime: '2026-12-22 15-00',
    endDateTime: '2026-12-22 14-00',
  });
  assert.ok(inverted.dateError);
});

test('filterLiveCaptures, CSV generation, and createSimulatedCapture work end-to-end', () => {
  const captures = createInitialCaptures();

  const publicOnly = filterLiveCaptures(captures, {
    query: '',
    province: 'all',
    category: 'حمل و نقل عمومی',
  });
  assert.equal(publicOnly.length, 1);
  assert.equal(publicOnly[0].rawCode, '97PuV54683');

  const csv = generateCapturesCsv(publicOnly);
  assert.ok(csv.startsWith('\uFEFFCapture ID,'));
  assert.ok(csv.includes('97PuV54683'));
  assert.ok(csv.includes('حمل و نقل عمومی'));

  const simulated = createSimulatedCapture(CAMERA_FEEDS, 0, 'CAM-04', 1797950000000);
  assert.equal(simulated.cameraId, 'CAM-04');
  assert.equal(simulated.glyphs.length, 8);
  assert.equal(toPersianDigits('0123456789'), '۰۱۲۳۴۵۶۷۸۹');
});
