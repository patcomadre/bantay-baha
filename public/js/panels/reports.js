// Flood reports panel: residents send and manage reports; officials/MDRRMO verify them.
import { api } from '../api.js';
import { $, esc, formatDate, loadingState, errorState, emptyState, toast, showFormError, withBusy, formData, barangayLabel } from '../ui.js';
import { openFormDialog, confirmDialog } from '../dialog.js';

let ctx;
const STATUS_CLASS = { pending: 'neutral', verified: 'lv-NORMAL', dismissed: 'lv-RED' };
const statusChip = (s) => `<span class="chip ${STATUS_CLASS[s]}">${esc(s)}</span>`;

const isStaffFor = (r) => ctx.user.role === 'mdrrmo' || (ctx.user.role === 'official' && ctx.user.barangay_id === r.barangay_id);

async function load() {
  const box = $('#rep-table');
  box.innerHTML = loadingState();
  try {
    const status = $('#rep-filter').value;
    const { reports } = await api(`/reports${status ? `?status=${status}` : ''}`);
    if (!reports.length) { box.innerHTML = emptyState('No reports yet.'); return; }
    box.innerHTML = `<table class="responsive"><thead><tr><th>Sent</th><th>Barangay</th><th>Water</th><th>Details</th><th>Status</th><th></th></tr></thead><tbody>
      ${reports.map((r) => `<tr>
        <td data-label="Sent">${formatDate(r.created_at)}<div class="muted" style="font-size:.8rem">${esc(r.reporter_name)}</div></td>
        <td data-label="Barangay">${esc(r.barangay_name)}</td>
        <td data-label="Water">${esc(r.water_level)}</td>
        <td data-label="Details">${esc(r.description)}</td>
        <td data-label="Status">${statusChip(r.status)}</td>
        <td data-label="Actions"><div class="actions">
          ${r.user_id === ctx.user.id && r.status === 'pending' ? `<button class="btn small" data-edit="${r.id}">Edit</button>` : ''}
          ${isStaffFor(r) && r.status !== 'verified' ? `<button class="btn small" data-status="verified" data-id="${r.id}">Verify</button>` : ''}
          ${isStaffFor(r) && r.status !== 'dismissed' ? `<button class="btn small" data-status="dismissed" data-id="${r.id}">Dismiss</button>` : ''}
          ${r.user_id === ctx.user.id || ctx.user.role === 'mdrrmo' ? `<button class="btn small danger" data-delete="${r.id}">Delete</button>` : ''}
        </div></td></tr>`).join('')}</tbody></table>`;
    const find = (id) => reports.find((r) => r.id === Number(id));
    box.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => edit(find(b.dataset.edit))));
    box.querySelectorAll('[data-delete]').forEach((b) => b.addEventListener('click', () => remove(find(b.dataset.delete))));
    box.querySelectorAll('[data-status]').forEach((b) => b.addEventListener('click', () => setStatus(find(b.dataset.id), b.dataset.status)));
  } catch (err) {
    box.innerHTML = errorState(err.message);
  }
}

const levelOptions = (selected) => ['ankle', 'knee', 'waist', 'chest']
  .map((l) => `<option value="${l}" ${l === selected ? 'selected' : ''}>${l[0].toUpperCase()}${l.slice(1)}-deep</option>`).join('');

function edit(r) {
  openFormDialog({
    title: 'Edit your report',
    body: `<div class="field"><label for="d-water">Water level</label><select id="d-water" name="waterLevel">${levelOptions(r.water_level)}</select></div>
      <div class="field"><label for="d-desc">What is happening?</label><textarea id="d-desc" name="description" minlength="10" maxlength="500">${esc(r.description)}</textarea></div>`,
    onSubmit: async (data) => {
      await api(`/reports/${r.id}`, { method: 'PUT', body: data });
      toast('Report updated');
      load();
    }
  });
}

async function setStatus(r, status) {
  try {
    await api(`/reports/${r.id}`, { method: 'PUT', body: { status } });
    toast(`Report marked ${status}`);
    load();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function remove(r) {
  confirmDialog('Delete report?', 'This flood report will be removed permanently.', async () => {
    await api(`/reports/${r.id}`, { method: 'DELETE' });
    toast('Report deleted');
    load();
  });
}

export function initReports(context) {
  ctx = context;
  const titles = { resident: 'My reports', official: `Reports in ${ctx.user.barangay_name ?? 'my barangay'}`, mdrrmo: 'All reports' };
  $('#rep-list-title').textContent = titles[ctx.user.role];
  $('#rep-barangay').innerHTML = ctx.barangays.map((b) => `<option value="${b.id}">${esc(barangayLabel(b))}</option>`).join('');
  $('#rep-barangay').value = String(ctx.user.barangay_id ?? ctx.barangays[0]?.id);
  $('#rep-filter').addEventListener('change', load);

  $('#rep-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = formData(form);
    if (!data.waterLevel) { showFormError(form, 'Choose the water level'); form.elements.waterLevel.setAttribute('aria-invalid', 'true'); return; }
    if (data.description.trim().length < 10) { showFormError(form, 'Describe the situation in at least 10 characters'); form.elements.description.setAttribute('aria-invalid', 'true'); return; }
    showFormError(form, '');
    await withBusy(form.querySelector('button[type=submit]'), async () => {
      try {
        await api('/reports', { method: 'POST', body: { ...data, barangayId: Number(data.barangayId) } });
        form.reset();
        $('#rep-barangay').value = String(ctx.user.barangay_id ?? ctx.barangays[0]?.id);
        toast('Report sent. Thank you!');
        load();
      } catch (err) {
        showFormError(form, err.message);
      }
    });
  });
  load();
}
