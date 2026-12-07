// Advisory history: list, view, export CSV, manual issue, edit, delete, run auto-evaluation.
import * as Advisories from '../models/advisoryModel.js';
import { findBarangay } from '../models/barangayModel.js';
import { evaluateAllBarangays } from '../services/advisoryService.js';
import { LEVELS, LEVEL_INFO, countByLevel } from '../services/advisoryRules.js';
import { generateReferenceCode } from '../services/authService.js';
import { advisoryEvents } from '../services/events.js';
import { requireId, requireOneOf, requireString, optionalString, requireNumber } from '../utils/validators.js';
import { notFound, forbidden, badRequest } from '../utils/httpError.js';
import { toCsv } from '../utils/csv.js';

function readFilters(query) {
  return {
    barangayId: query.barangayId ? requireId(query.barangayId, 'barangayId') : undefined,
    level: query.level ? requireOneOf(String(query.level).toUpperCase(), 'level', LEVELS) : undefined,
    source: query.source ? requireOneOf(query.source, 'source', ['auto', 'manual']) : undefined,
    limit: query.limit ? requireNumber(query.limit, 'limit', { min: 1, max: 500 }) : 100,
    offset: query.offset ? requireNumber(query.offset, 'offset', { min: 0, max: 100000 }) : 0
  };
}

// Officials may only act on their own barangay; MDRRMO may act on any.
function assertCanManage(user, barangayId) {
  if (user.role === 'official' && user.barangay_id !== barangayId) {
    throw forbidden('Barangay officials can only manage advisories for their own barangay');
  }
}

export async function list(req, res) {
  const advisories = await Advisories.listAdvisories(readFilters(req.query));
  res.json({ advisories, totals: countByLevel(advisories) });
}

export async function stats(req, res) {
  const days = req.query.days ? requireNumber(req.query.days, 'days', { min: 1, max: 90 }) : 14;
  res.json({ days, daily: await Advisories.dailyLevelCounts(days), levels: LEVELS });
}

export async function getOne(req, res) {
  const advisory = await Advisories.findAdvisory(requireId(req.params.id));
  if (!advisory) throw notFound('Advisory');
  res.json({ advisory });
}

export async function exportCsv(req, res) {
  const rows = await Advisories.listAdvisories({ ...readFilters(req.query), limit: 5000 });
  const csv = toCsv(rows, [
    { key: 'reference_code', label: 'Reference' },
    { key: 'created_at', label: 'Issued (UTC)' },
    { key: 'municipality', label: 'Municipality' },
    { key: 'barangay_name', label: 'Barangay' },
    { key: 'level', label: 'Level' },
    { key: 'rain_24h_mm', label: '24h rain (mm)' },
    { key: 'max_hourly_mm', label: 'Peak hourly (mm)' },
    { key: 'river_discharge', label: 'River discharge (m3/s)' },
    { key: 'source', label: 'Source' },
    { key: 'issued_by_name', label: 'Issued by' },
    { key: 'message', label: 'Message' }
  ]);
  const stamp = new Date().toISOString().slice(0, 10);
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="advisories-${stamp}.csv"`);
  res.send(csv);
}

export async function create(req, res) {
  const barangayId = requireId(req.body.barangayId, 'Barangay');
  const level = requireOneOf(String(req.body.level ?? '').toUpperCase(), 'Level', LEVELS);
  const barangay = await findBarangay(barangayId);
  if (!barangay) throw badRequest('Selected barangay does not exist');
  assertCanManage(req.user, barangayId);

  const note = optionalString(req.body.message, 'Message', { min: 5, max: 500 });
  const message = note ?? `${LEVEL_INFO[level].label.toUpperCase()} ADVISORY for ${barangay.name}, ${barangay.municipality}: ${LEVEL_INFO[level].action}`;

  const advisory = await Advisories.createAdvisory({
    reference_code: generateReferenceCode(),
    barangay_id: barangayId,
    level,
    message,
    source: 'manual',
    issued_by: req.user.id
  });
  advisoryEvents.emit('advisory:issued', advisory);
  res.status(201).json({ advisory });
}

export async function update(req, res) {
  const id = requireId(req.params.id);
  const existing = await Advisories.findAdvisory(id);
  if (!existing) throw notFound('Advisory');
  assertCanManage(req.user, existing.barangay_id);

  const changes = {};
  if (req.body.level !== undefined) changes.level = requireOneOf(String(req.body.level).toUpperCase(), 'Level', LEVELS);
  if (req.body.message !== undefined) changes.message = requireString(req.body.message, 'Message', { min: 5, max: 500 });
  if (Object.keys(changes).length === 0) throw badRequest('Send level and/or message to update');
  res.json({ advisory: await Advisories.updateAdvisory(id, changes) });
}

export async function remove(req, res) {
  const id = requireId(req.params.id);
  if (!(await Advisories.deleteAdvisory(id))) throw notFound('Advisory');
  res.status(204).end();
}

export async function evaluate(req, res) {
  const summary = await evaluateAllBarangays();
  res.json(summary);
}
