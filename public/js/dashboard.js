// Dashboard shell: checks the login, shows role-based tabs and starts each panel.
import { api, session } from './api.js';
import { $, $$, toast, formatDate } from './ui.js';
import { startBoard, filterBarangays, bindSearchShortcut } from './board.js';
import { initForecast } from './panels/forecast.js';
import { initAdvisories } from './panels/advisories.js';
import { initReports } from './panels/reports.js';
import { initBarangays } from './panels/barangays.js';
import { initUsers } from './panels/users.js';

const ROLE_NAMES = { resident: 'Resident', official: 'Barangay official', mdrrmo: 'MDRRMO staff' };

if (!session.token) location.replace('/login');

const started = new Set();
const search = $('#search');
const initOverview = () => startBoard({ searchValue: search.value });
const PANELS = { overview: initOverview, forecast: initForecast, advisories: initAdvisories, reports: initReports, barangays: initBarangays, users: initUsers };

function showPanel(name, ctx) {
  $$('.sidebar .tab').forEach((tab) => tab.setAttribute('aria-selected', String(tab.dataset.panel === name)));
  $$('.panel').forEach((panel) => { panel.hidden = panel.id !== `panel-${name}`; });
  // On phones the tabs are one scrollable row: keep the selected tab visible.
  if (matchMedia('(max-width: 900px)').matches) {
    $(`.sidebar .tab[data-panel="${name}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  if (!started.has(name)) {
    started.add(name);
    PANELS[name](ctx);
  }
  try { sessionStorage.setItem('bantaybaha.tab', name); } catch { /* ignore */ }
}

async function main() {
  const [{ user }, { barangays }] = await Promise.all([api('/auth/me'), api('/barangays')]);
  session.save(session.token, user);
  const ctx = { user, barangays };

  const roleText = `${ROLE_NAMES[user.role]}${user.barangay_name ? ` · ${user.barangay_name}, ${user.municipality}` : ''}`;
  $('#who-name').textContent = user.full_name;
  $('#who-role').textContent = ROLE_NAMES[user.role];
  $('#hello-role').textContent = `Welcome, ${user.full_name.split(' ')[0]} · ${roleText}`;
  $('#as-of').textContent = `As of ${formatDate(new Date().toISOString())}`;
  $('#as-of-count').textContent = `${barangays.length} monitored barangays`;

  // Bell: a dot appears when any barangay has an advisory above NORMAL.
  const active = barangays.filter((b) => b.current_level && b.current_level !== 'NORMAL');
  $('#bell-dot').hidden = active.length === 0;
  $('#bell').setAttribute('aria-label', active.length ? `${active.length} active advisories` : 'No active advisories');
  $('#bell').title = $('#bell').getAttribute('aria-label');
  $('#bell').addEventListener('click', () => {
    showPanel('overview', ctx);
    $('#active').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  // Search filters the barangay list on the overview.
  search.addEventListener('input', () => {
    if (!started.has('overview') || $('#panel-overview').hidden) showPanel('overview', ctx);
    filterBarangays(search.value);
  });
  bindSearchShortcut(search);
  $('#view-all').addEventListener('click', (e) => { e.preventDefault(); showPanel('advisories', ctx); });

  // Only show controls that this role may use (the API enforces the same rules).
  $$('[data-role]').forEach((el) => { el.hidden = !el.dataset.role.split(' ').includes(user.role); });

  $$('.sidebar .tab').forEach((tab) => tab.addEventListener('click', () => showPanel(tab.dataset.panel, ctx)));
  let first = 'overview';
  try { first = sessionStorage.getItem('bantaybaha.tab') ?? 'overview'; } catch { /* ignore */ }
  const firstTab = $(`.sidebar .tab[data-panel="${first}"]`);
  showPanel(firstTab && !firstTab.hidden ? first : 'overview', ctx);
}

$('#logout').addEventListener('click', () => {
  session.clear();
  try { sessionStorage.removeItem('bantaybaha.tab'); } catch { /* ignore */ }
  location.href = '/';
});

main().catch((err) => toast(err.message, 'error'));
