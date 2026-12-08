// GET /api/weather/:barangayId  -> forecast, river discharge and the computed advisory level.
import { findBarangay } from '../models/barangayModel.js';
import { assessBarangay } from '../services/advisoryService.js';
import { requireId } from '../utils/validators.js';
import { notFound } from '../utils/httpError.js';

export async function forBarangay(req, res) {
  const barangay = await findBarangay(requireId(req.params.barangayId, 'Barangay id'));
  if (!barangay) throw notFound('Barangay');
  // Headers must be set before the response is sent, never in finally (that runs after res.json).
  res.set('Cache-Control', 'no-store');
  const started = Date.now();
  try {
    res.json(await assessBarangay(barangay));
  } catch (err) {
    // Re-throw with context; the error handler sends { error } with status 503.
    err.message = `Weather data for ${barangay.name} is unavailable right now. ${err.message}`;
    throw err;
  } finally {
    // Runs on success and on failure; only logs, so it is safe after the response is sent.
    console.log(`[weather] ${barangay.name} assessed in ${Date.now() - started} ms`);
  }
}
