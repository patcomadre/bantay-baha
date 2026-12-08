// MDRRMO panel: barangays and their rainfall thresholds (create, edit, delete).
import { api } from '../api.js';
import { $, esc, fmt, levelChip, loadingState, errorState, toast } from '../ui.js';
import { openFormDialog, confirmDialog } from '../dialog.js';

let ctx;

const FIELDS = [
  ['name', 'Barangay name', 'text', 'name'],
  ['municipality', 'Municipality / city', 'text', 'municipality'],
  ['latitude', 'Latitude', 'number', 'latitude', '0.0001'],
  ['longitude', 'Longitude', 'number', 'longitude', '0.0001'],
  ['elevationM', 'Elevation (m)', 'number', 'elevation_m', '0.1'],
  ['population', 'Population', 'number', 'population', '1'],
  ['yellowMm', 'Yellow at (mm / 24 h)', 'number', 'yellow_mm', '0.1'],
  ['orangeMm', 'Orange at (mm / 24 h)', 'number', 'orange_mm', '0.1'],
  ['redMm', 'Red at (mm / 24 h)', 'number', 'red_mm', '0.1'],
  ['dischargeThreshold', 'River safe level (m³/s)', 'number', 'discharge_threshold', '0.1']
];

const formBody = (b = {}) => `<div class="form-row">${FIELDS.map(([name, label, type, column, step]) => `
  <div class="field"><label for="f-${name}">${label}</label>
  <input id="f-${name}" name="${name}" type="${type}" ${step ? `step="${step}"` : ''} value="${esc(b[column] ?? '')}" required></div>`).join('')}</div>`;

const toBody = (data) => Object.fromEntries(Object.entries(data).map(([k, v]) => [k, ['name', 'municipality'].includes(k) ? v : Number(v)]));

async function load() {
  const box = $('#bgy-table');
  box.innerHTML = loadingState();
  try {
    const { barangays } = await api('/barangays');
    ctx.barangays = barangays;
    box.innerHTML = `<table class="responsive"><thead><tr><th>Barangay</th><th>Level</th><th class="num">Yellow</th><th class="num">Orange</th><th class="num">Red</th><th class="num">River</th><th class="num">Elev.</th><th></th></tr></thead><tbody>
      ${barangays.map((b) => `<tr>
        <td data-label="Barangay"><strong>${esc(b.name)}</strong><div class="muted" style="font-size:.8rem">${esc(b.municipality)}</div></td>
        <td data-label="Level">${levelChip(b.current_level)}</td>
        <td data-label="Yellow" class="num mono">${fmt(b.yellow_mm, 0)}</td>
        <td data-label="Orange" class="num mono">${fmt(b.orange_mm, 0)}</td>
        <td data-label="Red" class="num mono">${fmt(b.red_mm, 0)}</td>
        <td data-label="River" class="num mono">${fmt(b.discharge_threshold, 0)}</td>
        <td data-label="Elev." class="num mono">${fmt(b.elevation_m, 0)} m</td>
        <td data-label="Actions"><div class="actions"><button class="btn small" data-edit="${b.id}">Edit</button><button class="btn small danger" data-delete="${b.id}">Delete</button></div></td>
      </tr>`).join('')}</tbody></table>`;
    const find = (id) => barangays.find((b) => b.id === Number(id));
    box.querySelectorAll('[data-edit]').forEach((btn) => btn.addEventListener('click', () => edit(find(btn.dataset.edit))));
    box.querySelectorAll('[data-delete]').forEach((btn) => btn.addEventListener('click', () => remove(find(btn.dataset.delete))));
  } catch (err) {
    box.innerHTML = errorState(err.message);
  }
}

function create() {
  openFormDialog({
    title: 'Add barangay', submitLabel: 'Add barangay', body: formBody(),
    onSubmit: async (data) => { await api('/barangays', { method: 'POST', body: toBody(data) }); toast('Barangay added'); load(); }
  });
}

function edit(b) {
  openFormDialog({
    title: `Edit ${b.name}, ${b.municipality}`, body: formBody(b),
    onSubmit: async (data) => { await api(`/barangays/${b.id}`, { method: 'PUT', body: toBody(data) }); toast('Thresholds saved'); load(); }
  });
}

function remove(b) {
  confirmDialog('Delete barangay?', `${b.name}, ${b.municipality} and its advisory history and reports will be deleted.`, async () => {
    await api(`/barangays/${b.id}`, { method: 'DELETE' });
    toast('Barangay deleted');
    load();
  });
}

export function initBarangays(context) {
  ctx = context;
  $('#bgy-new').addEventListener('click', create);
  load();
}
