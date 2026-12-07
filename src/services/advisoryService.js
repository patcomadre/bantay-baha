// Combines the weather service with the advisory rules and the database.
import { listBarangays } from '../models/barangayModel.js';
import { createAdvisory, latestAdvisoryFor } from '../models/advisoryModel.js';
import { getForecast, getRiverDischarge, manilaHourIso } from './weatherService.js';
import { computeAdvisoryLevel, buildAdvisoryMessage, summarizeHourly, LEVEL_INFO } from './advisoryRules.js';
import { generateReferenceCode } from './authService.js';
import { advisoryEvents } from './events.js';

// Fetches the forecast + river data for one barangay and computes its advisory level.
export async function assessBarangay(barangay) {
  const [forecast, river] = await Promise.all([
    getForecast(barangay.latitude, barangay.longitude),
    getRiverDischarge(barangay.latitude, barangay.longitude)
  ]);

  const summary = summarizeHourly(forecast.data.hourly, manilaHourIso(), 24);
  const result = computeAdvisoryLevel(
    { rain24h: summary.rain24h, maxHourly: summary.maxHourly, discharge: river.today },
    barangay
  );

  return {
    barangay: { id: barangay.id, name: barangay.name, municipality: barangay.municipality },
    level: result.level,
    action: LEVEL_INFO[result.level].action,
    reasons: result.reasons,
    signals: result.signals,
    rain24h: summary.rain24h,
    maxHourly: summary.maxHourly,
    peakTime: summary.peakTime,
    riverDischarge: river.today,
    thresholds: {
      yellow_mm: barangay.yellow_mm, orange_mm: barangay.orange_mm,
      red_mm: barangay.red_mm, discharge_threshold: barangay.discharge_threshold
    },
    hourly: summary.hours,
    daily: forecast.data.daily,
    river: river.data?.data ?? null,
    source: {
      fetchedAt: new Date(forecast.fetchedAt).toISOString(),
      cached: forecast.cached,
      stale: forecast.stale,
      warnings: [forecast.warning, river.warning].filter(Boolean)
    }
  };
}

// Issues an automatic advisory when the computed level differs from the latest one on record.
export async function evaluateAndRecord(barangay) {
  const assessment = await assessBarangay(barangay);
  const latest = await latestAdvisoryFor(barangay.id);
  if (latest && latest.level === assessment.level) {
    return { assessment, advisory: null };
  }
  const advisory = await createAdvisory({
    reference_code: generateReferenceCode(),
    barangay_id: barangay.id,
    level: assessment.level,
    rain_24h_mm: assessment.rain24h,
    max_hourly_mm: assessment.maxHourly,
    river_discharge: assessment.riverDischarge,
    message: buildAdvisoryMessage(`${barangay.name}, ${barangay.municipality}`, assessment.level, assessment.reasons),
    source: 'auto'
  });
  advisoryEvents.emit('advisory:issued', advisory);
  return { assessment, advisory };
}

// Evaluates every barangay. Promise.allSettled lets one failed barangay not stop the others.
export async function evaluateAllBarangays() {
  const barangays = await listBarangays();
  const results = await Promise.allSettled(barangays.map((b) => evaluateAndRecord(b)));

  const summary = { evaluated: barangays.length, issued: 0, failed: 0, changes: [], errors: [] };
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') {
      if (r.value.advisory) {
        summary.issued += 1;
        summary.changes.push({ barangay: barangays[i].name, municipality: barangays[i].municipality, level: r.value.advisory.level });
      }
    } else {
      summary.failed += 1;
      summary.errors.push({ barangay: barangays[i].name, error: r.reason.message });
    }
  });
  advisoryEvents.emit('evaluation:done', summary);
  return summary;
}
