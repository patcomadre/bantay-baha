// GET /api/weather/:barangayId  -> forecast, river discharge and the computed advisory level.
import { findBarangay } from '../models/barangayModel.js';
import { assessBarangay } from '../services/advisoryService.js';
import { requireId } from '../utils/validators.js';
import { notFound } from '../utils/httpError.js';

export async function forBarangay(req, res) {
  const barangay = await findBarangay(requireId(req.params.barangayId, 'Barangay id'));
  if (!barangay) throw notFound('Barangay');
  try {
    res.json(await assessBarangay(barangay));
  } catch (err) {
    // Re-throw with context; the error handler sends { error } with status 503.
    err.message = `Weather data for ${barangay.name} is unavailable right now. ${err.message}`;
    throw err;
  } finally {
    res.set('Cache-Control', 'no-store');
  }
}
