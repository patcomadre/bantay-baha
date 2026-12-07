// Pure business rules for flood advisories. No database, no network: easy to unit test.
//
// Levels follow the PAGASA color-coded rainfall warning idea, adapted per barangay:
//   NORMAL  - no significant rain expected
//   YELLOW  - flooding possible in low-lying areas; monitor
//   ORANGE  - flooding threatening; prepare to evacuate
//   RED     - serious flooding expected; evacuate
export const LEVELS = Object.freeze(['NORMAL', 'YELLOW', 'ORANGE', 'RED']);

// PAGASA hourly rainfall intensity bands (mm/hour).
export const HOURLY_BANDS = Object.freeze({ YELLOW: 7.5, ORANGE: 15, RED: 30 });

export const LEVEL_INFO = Object.freeze({
  NORMAL: { label: 'Normal', action: 'No flood threat. Stay updated.' },
  YELLOW: { label: 'Yellow', action: 'Flooding possible in low-lying areas. Monitor the weather.' },
  ORANGE: { label: 'Orange', action: 'Flooding is threatening. Prepare to evacuate.' },
  RED: { label: 'Red', action: 'Serious flooding expected. Evacuate to the nearest evacuation center.' }
});

export const levelRank = (level) => {
  const rank = LEVELS.indexOf(level);
  if (rank === -1) throw new Error(`Unknown advisory level: ${level}`);
  return rank;
};

export const maxLevel = (...levels) => levels.reduce((a, b) => (levelRank(b) > levelRank(a) ? b : a), 'NORMAL');

function assertNonNegative(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new TypeError(`${name} must be a non-negative number`);
  }
}

// Checks that the barangay's thresholds are numbers in increasing order.
export function validateThresholds({ yellow_mm, orange_mm, red_mm, discharge_threshold }) {
  [['yellow_mm', yellow_mm], ['orange_mm', orange_mm], ['red_mm', red_mm], ['discharge_threshold', discharge_threshold]]
    .forEach(([name, value]) => assertNonNegative(value, name));
  if (!(yellow_mm > 0 && yellow_mm < orange_mm && orange_mm < red_mm)) {
    throw new RangeError('Thresholds must increase: 0 < yellow < orange < red');
  }
  return true;
}

// Level from 24-hour rainfall using the barangay's own thresholds.
export function levelFromRainfall(rain24h, t) {
  assertNonNegative(rain24h, 'rain24h');
  if (rain24h >= t.red_mm) return 'RED';
  if (rain24h >= t.orange_mm) return 'ORANGE';
  if (rain24h >= t.yellow_mm) return 'YELLOW';
  return 'NORMAL';
}

// Level from the heaviest single hour (PAGASA intensity bands).
export function levelFromHourly(maxHourly) {
  assertNonNegative(maxHourly, 'maxHourly');
  if (maxHourly >= HOURLY_BANDS.RED) return 'RED';
  if (maxHourly >= HOURLY_BANDS.ORANGE) return 'ORANGE';
  if (maxHourly >= HOURLY_BANDS.YELLOW) return 'YELLOW';
  return 'NORMAL';
}

// River discharge at or above the threshold means at least YELLOW;
// 1.5x the threshold means at least ORANGE.
export function levelFromDischarge(discharge, threshold) {
  if (discharge === null || discharge === undefined) return 'NORMAL'; // flood data not available
  assertNonNegative(discharge, 'discharge');
  if (discharge >= threshold * 1.5) return 'ORANGE';
  if (discharge >= threshold) return 'YELLOW';
  return 'NORMAL';
}

// Main rule: the advisory is the highest level produced by any of the three signals.
export function computeAdvisoryLevel({ rain24h, maxHourly, discharge = null }, thresholds) {
  validateThresholds(thresholds);
  const byRain = levelFromRainfall(rain24h, thresholds);
  const byHour = levelFromHourly(maxHourly);
  const byRiver = levelFromDischarge(discharge, thresholds.discharge_threshold);
  const level = maxLevel(byRain, byHour, byRiver);

  const reasons = [];
  if (byRain !== 'NORMAL') reasons.push(`24-hour rainfall ${rain24h.toFixed(1)} mm reached the ${byRain} threshold`);
  if (byHour !== 'NORMAL') reasons.push(`peak hourly rain ${maxHourly.toFixed(1)} mm/h is ${byHour} intensity`);
  if (byRiver !== 'NORMAL') reasons.push(`river discharge ${discharge.toFixed(1)} m³/s is above the safe level`);
  if (reasons.length === 0) reasons.push('rainfall and river levels are below all thresholds');

  return { level, reasons, signals: { byRain, byHour, byRiver } };
}

// Reduces Open-Meteo hourly arrays to the numbers the rules need, for the next `hours` hours
// starting at `fromIso` (ISO local time string like "2026-12-08T14:00").
export function summarizeHourly({ time = [], precipitation = [], precipitation_probability = [] }, fromIso, hours = 24) {
  if (!Array.isArray(time) || time.length !== precipitation.length) {
    throw new TypeError('Hourly data is malformed');
  }
  let start = time.findIndex((t) => t >= fromIso);
  if (start === -1) start = 0;
  const window = time.slice(start, start + hours).map((t, i) => ({
    time: t,
    rain: Number(precipitation[start + i]) || 0,
    probability: Number(precipitation_probability[start + i]) || 0
  }));

  let rain24h = 0;
  let peak = { time: null, rain: 0 };
  for (const hour of window) {
    rain24h += hour.rain;
    if (hour.rain > peak.rain) peak = hour;
  }
  return {
    rain24h: Math.round(rain24h * 10) / 10,
    maxHourly: Math.round(peak.rain * 10) / 10,
    peakTime: peak.time,
    hours: window
  };
}

// Builds the public advisory message shown to residents.
export function buildAdvisoryMessage(barangayName, level, reasons) {
  const info = LEVEL_INFO[level];
  if (!info) throw new Error(`Unknown advisory level: ${level}`);
  return `${info.label.toUpperCase()} ADVISORY for ${barangayName}: ${info.action} Basis: ${reasons.join('; ')}.`;
}

// Counts advisories per level, e.g. { NORMAL: 3, YELLOW: 5, ORANGE: 1, RED: 0 }.
export function countByLevel(advisories) {
  const totals = Object.fromEntries(LEVELS.map((l) => [l, 0]));
  advisories.forEach((a) => {
    if (a.level in totals) totals[a.level] += 1;
  });
  return totals;
}
