// CRUD for barangays and their rainfall thresholds.
import * as Barangays from '../models/barangayModel.js';
import { validateThresholds } from '../services/advisoryRules.js';
import { requireString, requireNumber, requireId } from '../utils/validators.js';
import { notFound, badRequest, conflict } from '../utils/httpError.js';

// Maps camelCase request fields to database columns with their validation rules.
const FIELDS = {
  name: ['name', (v) => requireString(v, 'Name', { min: 2, max: 80 })],
  municipality: ['municipality', (v) => requireString(v, 'Municipality', { min: 2, max: 80 })],
  latitude: ['latitude', (v) => requireNumber(v, 'Latitude', { min: 15.0, max: 16.7 })],
  longitude: ['longitude', (v) => requireNumber(v, 'Longitude', { min: 119.7, max: 121.0 })],
  elevationM: ['elevation_m', (v) => requireNumber(v, 'Elevation', { min: -10, max: 2000 })],
  population: ['population', (v) => requireNumber(v, 'Population', { min: 0, max: 1_000_000 })],
  yellowMm: ['yellow_mm', (v) => requireNumber(v, 'Yellow threshold', { min: 1, max: 1000 })],
  orangeMm: ['orange_mm', (v) => requireNumber(v, 'Orange threshold', { min: 1, max: 1000 })],
  redMm: ['red_mm', (v) => requireNumber(v, 'Red threshold', { min: 1, max: 1000 })],
  dischargeThreshold: ['discharge_threshold', (v) => requireNumber(v, 'Discharge threshold', { min: 1, max: 100000 })]
};

function parseBody(body, { partial }) {
  const data = {};
  for (const [key, [column, validate]] of Object.entries(FIELDS)) {
    if (body?.[key] === undefined) {
      if (!partial && !['elevationM', 'population'].includes(key)) throw badRequest(`${key} is required`);
      continue;
    }
    data[column] = validate(body[key]);
  }
  return data;
}

function checkThresholds(data) {
  try {
    validateThresholds(data);
  } catch (err) {
    throw badRequest(err.message);
  }
}

export async function list(req, res) {
  res.json({ barangays: await Barangays.listBarangays() });
}

export async function getOne(req, res) {
  const barangay = await Barangays.findBarangay(requireId(req.params.id));
  if (!barangay) throw notFound('Barangay');
  res.json({ barangay });
}

export async function create(req, res) {
  const data = { elevation_m: 0, population: 0, ...parseBody(req.body, { partial: false }) };
  checkThresholds(data);
  res.status(201).json({ barangay: await Barangays.createBarangay(data) });
}

export async function update(req, res) {
  const id = requireId(req.params.id);
  const existing = await Barangays.findBarangay(id);
  if (!existing) throw notFound('Barangay');
  const changes = parseBody(req.body, { partial: true });
  if (Object.keys(changes).length === 0) throw badRequest('Send at least one field to update');
  checkThresholds({ ...existing, ...changes });
  res.json({ barangay: await Barangays.updateBarangay(id, changes) });
}

export async function remove(req, res) {
  const id = requireId(req.params.id);
  if (!(await Barangays.findBarangay(id))) throw notFound('Barangay');
  const residents = await Barangays.countResidents(id);
  if (residents > 0) throw conflict(`Cannot delete: ${residents} user account(s) still belong to this barangay`);
  await Barangays.deleteBarangay(id);
  res.status(204).end();
}
