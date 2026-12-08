// Dashboard shell: checks the login, shows role-based tabs and starts each panel.
import { api, session } from './api.js';
import { $, $$, toast } from './ui.js';
import { initForecast } from './panels/forecast.js';
import { initAdvisories } from './panels/advisories.js';
import { initReports } from './panels/reports.js';
import { initBarangays } from './panels/barangays.js';
import { initUsers } from './panels/users.js';

const ROLE_NAMES = { resident: 'Resident', official: 'Barangay official', mdrrmo: 'MDRRMO staff' };

if (!session.token) location.replace('/login');

const started = new Set();

function showPanel(name, ctx) {
  $$('.sidenav .tab').forEach((tab) => tab.setAttribute('aria-selected', String(tab.dataset.panel === name)));
  $$('.panel').forEach((panel) => { panel.hidden = panel.id !== `panel-${name}`; });
  if (!started.has(name)) {
    started.add(name);
    ({ forecast: initForecast, advisories: initAdvisories, reports: initReports, barangays: initBarangays, users: initUsers })[name](ctx);
  }
  try { sessionStorage.setItem('bantaybaha.tab', name); } catch { /* ignore */ }
}

async function main() {
  const [{ user }, { barangays }] = await Promise.all([api('/auth/me'), api('/barangays')]);
  session.save(session.token, user);
  const ctx = { user, barangays };

  $('#who-name').textContent = user.full_name;
  $('#who-role').textContent = `${ROLE_NAMES[user.role]}${user.barangay_name ? ` · ${user.barangay_name}, ${user.municipality}` : ''}`;

  // Only show controls that this role may use (the API enforces the same rules).
  $$('[data-role]').forEach((el) => { el.hidden = !el.dataset.role.split(' ').includes(user.role); });

  $$('.sidenav .tab').forEach((tab) => tab.addEventListener('click', () => showPanel(tab.dataset.panel, ctx)));
  let first = 'forecast';
  try { first = sessionStorage.getItem('bantaybaha.tab') ?? 'forecast'; } catch { /* ignore */ }
  const firstTab = $(`.sidenav .tab[data-panel="${first}"]`);
  showPanel(firstTab && !firstTab.hidden ? first : 'forecast', ctx);
}

$('#logout').addEventListener('click', () => {
  session.clear();
  location.href = '/';
});

main().catch((err) => toast(err.message, 'error'));
