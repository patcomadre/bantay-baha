// Business-rule tests: positive, negative and boundary case for each function.
// `npm run test:slop` runs this same file against the unreviewed AI version (ai-slop/advisoryRules.js).
import './setup-env.js';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

const target = process.env.ADVISORY_RULES_MODULE ?? '../src/services/advisoryRules.js';
const rules = await import(target);
const { computeAdvisoryLevel, levelFromRainfall, levelFromHourly, levelFromDischarge, validateThresholds,
  summarizeHourly, buildAdvisoryMessage, countByLevel, maxLevel } = rules;

const T = { yellow_mm: 40, orange_mm: 70, red_mm: 110, discharge_threshold: 140 };

describe('levelFromRainfall', () => {
  test('positive: 80 mm in 24 h is ORANGE for these thresholds', () => {
    assert.equal(levelFromRainfall(80, T), 'ORANGE');
  });
  test('negative: rejects negative rainfall', () => {
    assert.throws(() => levelFromRainfall(-5, T), /non-negative/);
  });
  test('boundary: exactly the yellow threshold is YELLOW, just below is NORMAL', () => {
    assert.equal(levelFromRainfall(40, T), 'YELLOW');
    assert.equal(levelFromRainfall(39.9, T), 'NORMAL');
    assert.equal(levelFromRainfall(110, T), 'RED');
  });
});

describe('levelFromHourly (PAGASA intensity bands)', () => {
  test('positive: 20 mm/h is ORANGE', () => assert.equal(levelFromHourly(20), 'ORANGE'));
  test('negative: rejects text input', () => assert.throws(() => levelFromHourly('heavy'), TypeError));
  test('boundary: 7.5 mm/h is YELLOW and 30 mm/h is RED', () => {
    assert.equal(levelFromHourly(7.5), 'YELLOW');
    assert.equal(levelFromHourly(7.4), 'NORMAL');
    assert.equal(levelFromHourly(30), 'RED');
  });
});

describe('levelFromDischarge', () => {
  test('positive: 1.5x the safe level is ORANGE', () => assert.equal(levelFromDischarge(210, 140), 'ORANGE'));
  test('negative: missing river data does not raise the level', () => assert.equal(levelFromDischarge(null, 140), 'NORMAL'));
  test('boundary: exactly the safe level is YELLOW', () => {
    assert.equal(levelFromDischarge(140, 140), 'YELLOW');
    assert.equal(levelFromDischarge(139.9, 140), 'NORMAL');
  });
});

describe('validateThresholds', () => {
  test('positive: increasing thresholds are valid', () => assert.equal(validateThresholds(T), true));
  test('negative: orange lower than yellow is rejected', () => {
    assert.throws(() => validateThresholds({ ...T, orange_mm: 30 }), /increase/);
  });
  test('boundary: equal yellow and orange is rejected', () => {
    assert.throws(() => validateThresholds({ ...T, orange_mm: 40 }), /increase/);
  });
});

describe('computeAdvisoryLevel', () => {
  test('positive: the highest of the three signals wins', () => {
    const r = computeAdvisoryLevel({ rain24h: 45, maxHourly: 16, discharge: 50 }, T);
    assert.equal(r.level, 'ORANGE');
    assert.equal(r.signals.byRain, 'YELLOW');
    assert.equal(r.signals.byHour, 'ORANGE');
    assert.ok(r.reasons.length >= 2);
  });
  test('positive: high river discharge alone raises the level', () => {
    assert.equal(computeAdvisoryLevel({ rain24h: 0, maxHourly: 0, discharge: 150 }, T).level, 'YELLOW');
  });
  test('negative: invalid thresholds throw', () => {
    assert.throws(() => computeAdvisoryLevel({ rain24h: 1, maxHourly: 1 }, { ...T, red_mm: 10 }), RangeError);
  });
  test('boundary: zero rain and no river data is NORMAL', () => {
    const r = computeAdvisoryLevel({ rain24h: 0, maxHourly: 0, discharge: null }, T);
    assert.equal(r.level, 'NORMAL');
    assert.match(r.reasons[0], /below all thresholds/);
  });
});

describe('summarizeHourly', () => {
  const hourly = {
    time: ['2026-12-08T10:00', '2026-12-08T11:00', '2026-12-08T12:00', '2026-12-08T13:00'],
    precipitation: [1, 5, 2.5, 9],
    precipitation_probability: [10, 50, 60, 90]
  };
  test('positive: sums the window from the given hour and finds the peak', () => {
    const s = summarizeHourly(hourly, '2026-12-08T11:00', 2);
    assert.equal(s.rain24h, 7.5);
    assert.equal(s.maxHourly, 5);
    assert.equal(s.peakTime, '2026-12-08T11:00');
    assert.equal(s.hours.length, 2);
  });
  test('negative: malformed arrays throw', () => {
    assert.throws(() => summarizeHourly({ time: ['a'], precipitation: [] }, 'a'), /malformed/);
  });
  test('boundary: window longer than the data uses what is available', () => {
    assert.equal(summarizeHourly(hourly, '2026-12-08T13:00', 24).rain24h, 9);
  });
});

describe('buildAdvisoryMessage / countByLevel / maxLevel', () => {
  test('positive: message names the barangay and level', () => {
    assert.match(buildAdvisoryMessage('Pantal, Dagupan City', 'RED', ['heavy rain']), /^RED ADVISORY for Pantal, Dagupan City: .*Evacuate/);
  });
  test('negative: unknown level throws', () => assert.throws(() => buildAdvisoryMessage('X', 'PURPLE', []), /Unknown/));
  test('boundary: empty list counts zero for every level', () => {
    assert.deepEqual(countByLevel([]), { NORMAL: 0, YELLOW: 0, ORANGE: 0, RED: 0 });
  });
  test('positive: counts and picks the highest level', () => {
    assert.deepEqual(countByLevel([{ level: 'RED' }, { level: 'RED' }, { level: 'NORMAL' }]), { NORMAL: 1, YELLOW: 0, ORANGE: 0, RED: 2 });
    assert.equal(maxLevel('YELLOW', 'RED', 'NORMAL'), 'RED');
  });
});
