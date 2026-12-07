// Flood reports from residents: create, list, edit, verify, delete.
import * as Reports from '../models/reportModel.js';
import { findBarangay } from '../models/barangayModel.js';
import { requireId, requireOneOf, requireString } from '../utils/validators.js';
import { notFound, forbidden, badRequest, conflict } from '../utils/httpError.js';

export const WATER_LEVELS = ['ankle', 'knee', 'waist', 'chest'];
export const STATUSES = ['pending', 'verified', 'dismissed'];

const isStaffFor = (user, report) =>
  user.role === 'mdrrmo' || (user.role === 'official' && user.barangay_id === report.barangay_id);

// What each role is allowed to see.
export async function list(req, res) {
  const { role, id, barangay_id } = req.user;
  const status = req.query.status ? requireOneOf(req.query.status, 'status', STATUSES) : undefined;
  const filters = { status };
  if (role === 'resident') filters.userId = id;
  else if (role === 'official') filters.barangayId = barangay_id;
  else if (req.query.barangayId) filters.barangayId = requireId(req.query.barangayId, 'barangayId');
  res.json({ reports: await Reports.listReports(filters) });
}

async function loadVisible(req) {
  const report = await Reports.findReport(requireId(req.params.id));
  if (!report) throw notFound('Report');
  if (report.user_id !== req.user.id && !isStaffFor(req.user, report)) throw notFound('Report');
  return report;
}

export async function getOne(req, res) {
  res.json({ report: await loadVisible(req) });
}

export async function create(req, res) {
  const barangayId = req.body.barangayId ? requireId(req.body.barangayId, 'Barangay') : req.user.barangay_id;
  if (!barangayId) throw badRequest('Barangay is required');
  if (!(await findBarangay(barangayId))) throw badRequest('Selected barangay does not exist');
  const report = await Reports.createReport({
    barangay_id: barangayId,
    user_id: req.user.id,
    water_level: requireOneOf(req.body.waterLevel, 'Water level', WATER_LEVELS),
    description: requireString(req.body.description, 'Description', { min: 10, max: 500 })
  });
  res.status(201).json({ report });
}

// Owners edit their own pending report; officials/MDRRMO change the status.
export async function update(req, res) {
  const report = await loadVisible(req);
  const changes = {};
  const isOwner = report.user_id === req.user.id;

  if (req.body.waterLevel !== undefined || req.body.description !== undefined) {
    if (!isOwner) throw forbidden('Only the person who sent the report can edit its details');
    if (report.status !== 'pending') throw conflict('This report was already reviewed and can no longer be edited');
    if (req.body.waterLevel !== undefined) changes.water_level = requireOneOf(req.body.waterLevel, 'Water level', WATER_LEVELS);
    if (req.body.description !== undefined) changes.description = requireString(req.body.description, 'Description', { min: 10, max: 500 });
  }
  if (req.body.status !== undefined) {
    if (!isStaffFor(req.user, report)) throw forbidden('Only barangay officials or MDRRMO staff can verify reports');
    changes.status = requireOneOf(req.body.status, 'Status', STATUSES);
    changes.verified_by = changes.status === 'pending' ? null : req.user.id;
  }
  if (Object.keys(changes).length === 0) throw badRequest('Send waterLevel, description or status to update');
  res.json({ report: await Reports.updateReport(report.id, changes) });
}

export async function remove(req, res) {
  const report = await loadVisible(req);
  if (report.user_id !== req.user.id && req.user.role !== 'mdrrmo') {
    throw forbidden('Only the reporter or MDRRMO staff can delete a report');
  }
  await Reports.deleteReport(report.id);
  res.status(204).end();
}
