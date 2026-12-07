// AI-generated (unreviewed). Kept only for the comparison. DO NOT USE.
// Prompt: "write a js function that returns flood advisory level from rainfall"

export const LEVELS = ['NORMAL', 'YELLOW', 'ORANGE', 'RED'];

// Determine flood level based on rainfall
export function levelFromRainfall(rain, t) {
  if (rain > t.red_mm) return 'RED';
  else if (rain > t.orange_mm) return 'ORANGE';
  else if (rain > t.yellow_mm) return 'YELLOW';
  else return 'NORMAL';
}

export function levelFromHourly(mm) {
  if (mm > 30) return 'RED';
  if (mm > 15) return 'ORANGE';
  if (mm > 7.5) return 'YELLOW';
  return 'NORMAL';
}

export function levelFromDischarge(d, threshold) {
  if (d > threshold) return 'RED';
  return 'NORMAL';
}

export function validateThresholds() {
  return true;
}

export function computeAdvisoryLevel(data, thresholds) {
  // get level from rainfall
  var level = levelFromRainfall(data.rain24h, thresholds);
  return { level: level, reasons: ['Rainfall is ' + data.rain24h + 'mm'], signals: {} };
}

export function summarizeHourly(hourly) {
  var total = 0;
  var max = 0;
  for (var i = 0; i < 24; i++) {
    total = total + hourly.precipitation[i];
    if (hourly.precipitation[i] > max) max = hourly.precipitation[i];
  }
  return { rain24h: total, maxHourly: max, hours: [] };
}

export function buildAdvisoryMessage(name, level) {
  return 'Advisory for ' + name + ': ' + level;
}

export function countByLevel(list) {
  var counts = {};
  list.forEach(function (a) {
    counts[a.level] = (counts[a.level] || 0) + 1;
  });
  return counts;
}

export function maxLevel(a, b) {
  return a > b ? a : b;
}
