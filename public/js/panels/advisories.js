// Advisory history panel: chart, filters, table, manual issue/edit/delete, CSV export, auto-evaluation.
import { api } from '../api.js';
import { $, esc, fmt, formatDate, levelChip, loadingState, errorState, emptyState, toast, withBusy, LEVELS, LEVEL_COLORS, barangayLabel } from '../ui.js';
import { openFormDialog, openInfoDialog, confirmDialog } from '../dialog.js';
import { icon, LEVEL_ICONS } from '../icons.js';

let chart = null;
let ctx;

const canManage = (a) => ctx.user.role === 'mdrrmo' || (ctx.user.role === 'official' && ctx.user.barangay_id === a.barangay_id);

function filters() {
  const p = new URLSearchParams();
  if ($('#adv-filter-barangay').value) p.set('barangayId', $('#adv-filter-barangay').value);
  if ($('#adv-filter-level').value) p.set('level', $('#adv-filter-level').value);
  if ($('#adv-filter-source').value) p.set('source', $('#adv-filter-source').value);
  return p;
}

async function loadChart() {
  if (typeof Chart === 'undefined') return;
  try {
    const { daily } = await api('/advisories/stats?days=14');
    const days = [...new Set(daily.map((d) => d.day))];
    chart?.destroy();
    chart = new Chart($('#adv-chart'), {
      type: 'bar',
      data: {
        labels: days.map((d) => d.slice(5)),
        datasets: LEVELS.map((level) => ({
          label: level,
          data: days.map((day) => daily.find((d) => d.day === day && d.level === level)?.total ?? 0),
          backgroundColor: LEVEL_COLORS[level]
        }))
      },
      options: { maintainAspectRatio: false, scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, beginAtZero: true, ticks: { precision: 0 } } } }
    });
  } catch (err) {
    toast(`Chart: ${err.message}`, 'error');
  }
}

async function loadTable() {
  const box = $('#adv-table');
  box.innerHTML = loadingState();
  try {
    const { advisories } = await api(`/advisories?limit=200&${filters()}`);
    if (!advisories.length) { box.innerHTML = emptyState('No advisories match these filters.'); return; }
    box.innerHTML = `<table class="responsive"><thead><tr>
      <th>Issued</th><th>Barangay</th><th>Level</th><th class="num">24h rain</th><th class="num">Peak/h</th><th>Source</th><th>Reference</th><th></th>
      </tr></thead><tbody>${advisories.map((a) => `<tr>
        <td data-label="Issued">${formatDate(a.created_at)}</td>
        <td data-label="Barangay">${esc(a.barangay_name)}, ${esc(a.municipality)}</td>
        <td data-label="Level">${levelChip(a.level)}</td>
        <td data-label="24h rain" class="num mono">${fmt(a.rain_24h_mm)}</td>
        <td data-label="Peak/h" class="num mono">${fmt(a.max_hourly_mm)}</td>
        <td data-label="Source">${a.source === 'auto' ? 'Automatic' : esc(a.issued_by_name ?? 'Manual')}</td>
        <td data-label="Reference" class="mono">${esc(a.reference_code)}</td>
        <td data-label="Actions"><div class="actions">
          <button class="btn small" data-view="${a.id}">View</button>
          ${canManage(a) ? `<button class="btn small" data-edit="${a.id}">Edit</button>` : ''}
          ${ctx.user.role === 'mdrrmo' ? `<button class="btn small danger" data-delete="${a.id}">Delete</button>` : ''}
        </div></td></tr>`).join('')}</tbody></table>`;
    box.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => view(advisories.find((a) => a.id === Number(b.dataset.view)))));
    box.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => edit(advisories.find((a) => a.id === Number(b.dataset.edit)))));
    box.querySelectorAll('[data-delete]').forEach((b) => b.addEventListener('click', () => remove(advisories.find((a) => a.id === Number(b.dataset.delete)))));
  } catch (err) {
    box.innerHTML = errorState(err.message);
  }
}

const refresh = () => Promise.all([loadTable(), loadChart()]);

function view(a) {
  const level = LEVELS.includes(a.level) ? a.level : 'NORMAL';
  const source = a.source === 'auto' ? 'Automatic · Open-Meteo rules' : `Manual · by ${esc(a.issued_by_name ?? 'staff')}`;
  const stat = (label, value, unit) => `<div class="adv-stat"><span>${label}</span><strong class="mono">${value}${value === '—' ? '' : ` <small>${unit}</small>`}</strong></div>`;
  openInfoDialog(`
    <div class="adv-view lv-${level.toLowerCase()}">
      <header class="adv-head">
        <span class="adv-icon">${icon(LEVEL_ICONS[level])}</span>
        <div class="adv-title">
          <h2>${level[0] + level.slice(1).toLowerCase()} advisory</h2>
          <p>${icon('pin')} ${esc(a.barangay_name)}, ${esc(a.municipality)}</p>
        </div>
        <button class="adv-x" type="button" data-close aria-label="Close">×</button>
      </header>
      <dl class="adv-meta">
        <div><dt>Issued</dt><dd>${formatDate(a.created_at)}</dd></div>
        <div><dt>Source</dt><dd>${source}</dd></div>
      </dl>
      <div class="adv-stats">
        ${stat('Rain, 24 h', fmt(a.rain_24h_mm), 'mm')}
        ${stat('Heaviest hour', fmt(a.max_hourly_mm), 'mm')}
        ${stat('River discharge', fmt(a.river_discharge), 'm³/s')}
      </div>
      <p class="adv-msg">${esc(a.message)}</p>
      <footer class="adv-foot">
        <span class="adv-ref">Reference <code>${esc(a.reference_code)}</code></span>
        <button class="btn primary" type="button" data-close>Close</button>
      </footer>
    </div>`);
}

const levelOptions = (selected) => LEVELS.map((l) => `<option ${l === selected ? 'selected' : ''}>${l}</option>`).join('');

function issue() {
  const allowed = ctx.user.role === 'official' ? ctx.barangays.filter((b) => b.id === ctx.user.barangay_id) : ctx.barangays;
  openFormDialog({
    title: 'Issue a manual advisory',
    submitLabel: 'Issue advisory',
    body: `
      <div class="field"><label for="d-bgy">Barangay</label><select id="d-bgy" name="barangayId">${allowed.map((b) => `<option value="${b.id}">${esc(barangayLabel(b))}</option>`).join('')}</select></div>
      <div class="field"><label for="d-level">Level</label><select id="d-level" name="level">${levelOptions('YELLOW')}</select></div>
      <div class="field"><label for="d-msg">Message (optional)</label><textarea id="d-msg" name="message" maxlength="500" placeholder="Leave blank to use the standard message for the level."></textarea></div>`,
    onSubmit: async (data) => {
      const { advisory } = await api('/advisories', { method: 'POST', body: { ...data, barangayId: Number(data.barangayId) } });
      toast(`Advisory ${advisory.reference_code} issued`);
      refresh();
    }
  });
}

function edit(a) {
  openFormDialog({
    title: `Edit ${a.reference_code}`,
    body: `
      <div class="field"><label for="d-level">Level</label><select id="d-level" name="level">${levelOptions(a.level)}</select></div>
      <div class="field"><label for="d-msg">Message</label><textarea id="d-msg" name="message" required minlength="5" maxlength="500">${esc(a.message)}</textarea></div>`,
    onSubmit: async (data) => {
      await api(`/advisories/${a.id}`, { method: 'PUT', body: data });
      toast('Advisory updated');
      refresh();
    }
  });
}

function remove(a) {
  confirmDialog('Delete advisory?', `${a.reference_code} for ${a.barangay_name} will be removed from the history. This cannot be undone.`, async () => {
    await api(`/advisories/${a.id}`, { method: 'DELETE' });
    toast('Advisory deleted');
    refresh();
  });
}

async function exportCsv(button) {
  await withBusy(button, async () => {
    try {
      const res = await api(`/advisories/export.csv?${filters()}`, { raw: true });
      const blob = await res.blob();
      const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `advisories-${new Date().toISOString().slice(0, 10)}.csv` });
      link.click();
      URL.revokeObjectURL(link.href);
    } catch (err) {
      toast(err.message, 'error');
    }
  });
}

async function evaluate(button) {
  await withBusy(button, async () => {
    try {
      const s = await api('/advisories/evaluate', { method: 'POST' });
      toast(`Checked ${s.evaluated} barangays: ${s.issued} new advisories, ${s.failed} failed`);
      refresh();
    } catch (err) {
      toast(err.message, 'error');
    }
  });
}

export function initAdvisories(context) {
  ctx = context;
  $('#adv-filter-barangay').innerHTML += ctx.barangays.map((b) => `<option value="${b.id}">${esc(barangayLabel(b))}</option>`).join('');
  ['#adv-filter-barangay', '#adv-filter-level', '#adv-filter-source'].forEach((s) => $(s).addEventListener('change', loadTable));
  $('#adv-new').addEventListener('click', issue);
  $('#adv-export').addEventListener('click', (e) => exportCsv(e.currentTarget));
  $('#adv-evaluate').addEventListener('click', (e) => evaluate(e.currentTarget));
  refresh();
}
