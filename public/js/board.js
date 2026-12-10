// Advisory board widgets shared by the public home page and the logged-in dashboard overview:
// level tiles, Leaflet map, barangay list, active advisories and weather readings.
// Both pages use the same element ids (#level-tiles, #map, #barangay-list, #active, #readings…).
import { api } from './api.js';
import { $, esc, levelChip, formatDate, fmt, LEVELS, LEVEL_COLORS, errorState, emptyState, loadingState } from './ui.js';
import { icon, LEVEL_ICONS } from './icons.js';

let barangays = [];
const rank = (b) => LEVELS.indexOf(b.current_level ?? 'NORMAL');
const byRisk = (a, b) => rank(b) - rank(a) || a.municipality.localeCompare(b.municipality) || a.name.localeCompare(b.name);
const levelName = (level) => (level === 'NORMAL' ? 'Normal' : `${level[0]}${level.slice(1).toLowerCase()} advisory`);

function renderTiles(list) {
  const totals = Object.fromEntries(LEVELS.map((l) => [l, 0]));
  list.forEach((b) => { if (b.current_level) totals[b.current_level] += 1; });
  $('#level-tiles').innerHTML = [...LEVELS].reverse().map((level) => `
    <div class="level-tile lv-${level}">
      <span class="badge">${icon(LEVEL_ICONS[level])}</span>
      <div>
        <div class="count">${totals[level]}</div>
        <div class="label">${levelName(level)}</div>
        <div class="sub">${totals[level] === 1 ? 'barangay' : 'barangays'}</div>
      </div>
    </div>`).join('');
}

export function filterBarangays(filter = '') {
  const list = $('#barangay-list');
  if (!list || barangays.length === 0) return;
  const term = filter.trim().toLowerCase();
  const rows = barangays
    .filter((b) => `${b.name} ${b.municipality}`.toLowerCase().includes(term))
    .sort(byRisk);
  $('#list-note').textContent = term ? `${rows.length} of ${barangays.length} shown` : 'Highest level first';
  list.innerHTML = rows.length
    ? rows.map((b) => `<li>${icon('pin')}<div><strong>${esc(b.name)}</strong><div class="town">${esc(b.municipality)}</div></div>${levelChip(b.current_level)}</li>`).join('')
    : `<li class="empty">${emptyState('No barangay matches your search.')}</li>`;
}

function renderMap() {
  if (typeof L === 'undefined') {
    $('#map').innerHTML = errorState('The map library could not load. The barangay list still works.');
    return;
  }
  const map = L.map('map', { scrollWheelZoom: false }).setView([15.95, 120.35], 10);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    attribution: '© OpenStreetMap contributors'
  }).addTo(map);
  barangays.forEach((b) => {
    const level = b.current_level ?? 'NORMAL';
    L.circleMarker([b.latitude, b.longitude], {
      radius: 9, weight: 2, color: '#13243a', fillColor: LEVEL_COLORS[level], fillOpacity: 0.9
    }).addTo(map).bindPopup(`<strong>${esc(b.name)}</strong>, ${esc(b.municipality)}<br>Level: ${esc(level)}`);
  });
}

// Barangays whose latest advisory is above NORMAL, with that advisory's message.
async function loadActive(active) {
  if (active.length === 0) {
    $('#active').innerHTML = `
      <div class="all-clear">
        <span class="badge">${icon('shieldCheck')}</span>
        <div><strong>No active flood advisories</strong>
          <p>All ${barangays.length} monitored barangays are under normal condition.</p></div>
      </div>`;
    return;
  }
  try {
    const { advisories } = await api('/advisories?limit=200');
    const latest = new Map();
    advisories.forEach((a) => { if (!latest.has(a.barangay_id)) latest.set(a.barangay_id, a); });
    $('#active').innerHTML = `<ul class="active-list">${active.map((b) => {
      const a = latest.get(b.id);
      return `<li class="active-item lv-${b.current_level}">${levelChip(b.current_level)}
        <div><strong>${esc(b.name)}, ${esc(b.municipality)}</strong>
          ${a ? `<p>${esc(a.message)}</p><p class="muted">${formatDate(a.created_at)} · <span class="mono">${esc(a.reference_code)}</span></p>` : ''}</div></li>`;
    }).join('')}</ul>`;
  } catch (err) {
    $('#active').innerHTML = errorState(`Could not load active advisories. ${err.message}`);
  }
}

// PAGASA rainfall intensity classes (mm per hour).
export function rainLabel(maxHourly) {
  if (maxHourly === null || maxHourly === undefined) return 'No forecast data';
  if (maxHourly === 0) return 'No rain expected';
  if (maxHourly < 2.5) return 'Light rain';
  if (maxHourly < 7.5) return 'Moderate rain';
  if (maxHourly < 15) return 'Heavy rain';
  if (maxHourly < 30) return 'Intense rain';
  return 'Torrential rain';
}

async function loadReadings() {
  const id = $('#readings-barangay').value;
  if (!id) return;
  const box = $('#readings');
  box.innerHTML = loadingState('Getting the latest forecast…');
  $('#readings-updated').textContent = '';
  try {
    const w = await api(`/weather/${id}`);
    const limit = w.thresholds.discharge_threshold;
    const hasRiver = w.riverDischarge !== null && w.riverDischarge !== undefined;
    const high = hasRiver && w.riverDischarge >= limit;
    const notes = [w.source.stale ? 'Weather service is unreachable, showing the last saved forecast.' : '', ...w.source.warnings].filter(Boolean);
    box.innerHTML = `
      <div class="readings">
        <div class="reading rain">
          <span class="badge">${icon('cloudRain')}</span>
          <div><div class="k">Rain outlook, next 24 h</div>
            <div class="v">${rainLabel(w.maxHourly)}</div>
            <div class="s">${fmt(w.rain24h)} mm total · heaviest hour ${fmt(w.maxHourly)} mm</div></div>
        </div>
        <div class="reading river${high ? ' high' : ''}">
          <span class="badge">${icon('waves')}</span>
          <div><div class="k">River discharge today</div>
            <div class="v">${hasRiver ? (high ? 'Above safe level' : 'Below safe level') : 'No river data'}</div>
            <div class="s">${hasRiver ? `${fmt(w.riverDischarge)} m³/s · ` : ''}safe level ${fmt(limit)} m³/s</div></div>
        </div>
      </div>
      ${notes.length ? `<p class="banner" role="status" style="margin:1rem 0 0">${esc(notes.join(' '))}</p>` : ''}`;
    $('#readings-updated').innerHTML = `${icon('refresh')} Updated ${new Date(w.source.fetchedAt).toLocaleTimeString('en-PH', { timeZone: 'Asia/Manila', hour: 'numeric', minute: '2-digit' })}`;
  } catch (err) {
    box.innerHTML = errorState(`Weather readings are unavailable right now. ${err.message}`);
  }
}

function initReadings() {
  const select = $('#readings-barangay');
  select.innerHTML = [...barangays].sort(byRisk)
    .map((b) => `<option value="${b.id}">${esc(b.name)}, ${esc(b.municipality)}</option>`).join('');
  select.disabled = false;
  select.addEventListener('change', loadReadings);
  $('#readings-refresh').addEventListener('click', loadReadings);
  loadReadings();
}

// Loads the barangays once and draws every widget. Resolves with the list of barangays
// that currently have an advisory above NORMAL (the dashboard uses it for the bell).
export async function startBoard({ searchValue = '' } = {}) {
  try {
    ({ barangays } = await api('/barangays'));
    $('#as-of').textContent = `As of ${formatDate(new Date().toISOString())}`;
    $('#as-of-count').textContent = `${barangays.length} monitored barangays`;
    const active = barangays.filter((b) => b.current_level && b.current_level !== 'NORMAL').sort(byRisk);
    renderTiles(barangays);
    filterBarangays(searchValue);
    renderMap();
    loadActive(active);
    initReadings();
    return active;
  } catch (err) {
    $('#level-tiles').innerHTML = errorState(`Could not load barangays. ${err.message}`);
    $('#barangay-list').innerHTML = '';
    $('#active').innerHTML = errorState('Data unavailable.');
    $('#readings').innerHTML = errorState('Data unavailable.');
    $('#as-of').textContent = 'Data unavailable';
    return [];
  }
}

// Ctrl+K (or Cmd+K) jumps to the search box.
export function bindSearchShortcut(input) {
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      input.focus();
    }
  });
}
