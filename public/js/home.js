// Public advisory board: level totals, Leaflet map, barangay list and latest advisories.
import { api } from './api.js';
import { $, esc, levelChip, formatDate, LEVELS, LEVEL_COLORS, errorState, emptyState } from './ui.js';
import { initNav } from './nav.js';

initNav();

let barangays = [];

function renderTiles(list) {
  const totals = Object.fromEntries(LEVELS.map((l) => [l, 0]));
  list.forEach((b) => { if (b.current_level) totals[b.current_level] += 1; });
  $('#level-tiles').innerHTML = [...LEVELS].reverse().map((level) => `
    <div class="level-tile lv-${level}">
      <div class="count">${totals[level]}</div>
      <div class="label">${level === 'NORMAL' ? 'Normal' : `${level[0]}${level.slice(1).toLowerCase()} advisory`} · barangays</div>
    </div>`).join('');
}

function renderList(filter = '') {
  const term = filter.trim().toLowerCase();
  const rank = (b) => -LEVELS.indexOf(b.current_level ?? 'NORMAL');
  const rows = barangays
    .filter((b) => `${b.name} ${b.municipality}`.toLowerCase().includes(term))
    .sort((a, b) => rank(a) - rank(b) || a.municipality.localeCompare(b.municipality));
  $('#barangay-list').innerHTML = rows.length
    ? rows.map((b) => `<li><div><strong>${esc(b.name)}</strong><div class="town">${esc(b.municipality)}</div></div>${levelChip(b.current_level)}</li>`).join('')
    : `<li>${emptyState('No barangay matches your search.')}</li>`;
}

function renderMap() {
  if (typeof L === 'undefined') {
    $('#map').innerHTML = errorState('The map library could not load. The list on the right still works.');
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
      radius: 9, weight: 2, color: '#1b2430', fillColor: LEVEL_COLORS[level], fillOpacity: 0.9
    }).addTo(map).bindPopup(`<strong>${esc(b.name)}</strong>, ${esc(b.municipality)}<br>Level: ${esc(level)}`);
  });
}

async function loadFeed() {
  const level = $('#feed-level').value;
  const feed = $('#feed');
  feed.innerHTML = '<li class="muted">Loading…</li>';
  try {
    const { advisories } = await api(`/advisories?limit=10${level ? `&level=${level}` : ''}`);
    feed.innerHTML = advisories.length
      ? advisories.map((a) => `
        <li>
          <div class="meta">${levelChip(a.level)} <strong>${esc(a.barangay_name)}, ${esc(a.municipality)}</strong>
            <span>${formatDate(a.created_at)}</span><span class="mono">${esc(a.reference_code)}</span>
            <span>${a.source === 'auto' ? 'Automatic' : `Issued by ${esc(a.issued_by_name ?? 'staff')}`}</span></div>
          <p style="margin:.3rem 0 0">${esc(a.message)}</p>
        </li>`).join('')
      : `<li>${emptyState('No advisories at this level.')}</li>`;
  } catch (err) {
    feed.innerHTML = `<li>${errorState(err.message)}</li>`;
  }
}

async function init() {
  try {
    ({ barangays } = await api('/barangays'));
    $('#as-of').textContent = `${barangays.length} monitored barangays · as of ${formatDate(new Date().toISOString())}`;
    renderTiles(barangays);
    renderList();
    renderMap();
  } catch (err) {
    $('#level-tiles').innerHTML = errorState(`Could not load barangays. ${err.message}`);
    $('#barangay-list').innerHTML = '';
    $('#as-of').textContent = 'Data unavailable';
  }
  loadFeed();
}

$('#search').addEventListener('input', (e) => renderList(e.target.value));
$('#feed-level').addEventListener('change', loadFeed);
init();
