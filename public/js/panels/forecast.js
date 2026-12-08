// Forecast panel: computed advisory level, hourly rain chart, 3-day totals and river discharge.
import { api } from '../api.js';
import { $, esc, fmt, formatDate, levelChip, loadingState, errorState, barangayLabel } from '../ui.js';

let rainChart = null;
let riverChart = null;

const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

function render(data) {
  const lvl = data.level;
  const warn = data.source.stale || data.source.warnings.length
    ? `<p class="banner" role="status">${esc(data.source.stale ? 'Weather service is unreachable, showing the last saved forecast. ' : '')}${esc(data.source.warnings.join(' '))}</p>`
    : '';
  $('#fc-content').innerHTML = `
    ${warn}
    <div class="grid grid-2">
      <div class="advisory-hero lv-${lvl}">
        <div class="big">${esc(lvl)} ${lvl === 'NORMAL' ? '' : 'ADVISORY'}</div>
        <p><strong>${esc(data.action)}</strong></p>
        <p>Why: ${esc(data.reasons.join('; '))}.</p>
      </div>
      <div class="grid stats-3">
        <div class="stat"><div class="k">Rain, next 24 h</div><div class="v">${fmt(data.rain24h)} mm</div></div>
        <div class="stat"><div class="k">Heaviest hour</div><div class="v">${fmt(data.maxHourly)} mm</div></div>
        <div class="stat"><div class="k">River discharge</div><div class="v">${data.riverDischarge === null ? '—' : `${fmt(data.riverDischarge)}`}</div></div>
      </div>
    </div>
    <div class="card">
      <div class="card-head"><h2>Hourly rain, next 24 hours</h2>
        <span class="muted" style="font-size:.82rem">Thresholds: ${levelChip('YELLOW')} ${data.thresholds.yellow_mm} mm · ${levelChip('ORANGE')} ${data.thresholds.orange_mm} mm · ${levelChip('RED')} ${data.thresholds.red_mm} mm per 24 h</span></div>
      <div class="chart-box"><canvas id="rain-chart" role="img" aria-label="Hourly rainfall and rain probability"></canvas></div>
    </div>
    <div class="grid grid-2">
      <div class="card">
        <h2>River discharge, 7 days</h2>
        <div class="chart-box"><canvas id="river-chart" role="img" aria-label="River discharge forecast"></canvas></div>
        <p class="muted" style="font-size:.82rem">Safe level for this barangay: ${data.thresholds.discharge_threshold} m³/s. Values near 0 mean no major river cell at this point.</p>
      </div>
      <div class="card">
        <h2>3-day rain totals</h2>
        <table><thead><tr><th>Date</th><th class="num">Rain (mm)</th><th class="num">Chance</th></tr></thead><tbody>
        ${data.daily.time.map((d, i) => `<tr><td>${formatDate(`${d}T00:00:00+08:00`, false)}</td>
          <td class="num mono">${fmt(data.daily.precipitation_sum[i])}</td>
          <td class="num mono">${data.daily.precipitation_probability_max[i] ?? '—'}%</td></tr>`).join('')}
        </tbody></table>
        <p class="muted" style="font-size:.82rem;margin-top:.75rem">Source: Open-Meteo · fetched ${formatDate(data.source.fetchedAt)} ${data.source.cached ? '(from cache)' : '(fresh)'}</p>
      </div>
    </div>`;
  drawCharts(data);
}

function drawCharts(data) {
  if (typeof Chart === 'undefined') return;
  rainChart?.destroy();
  riverChart?.destroy();
  const text = css('--muted');
  const grid = css('--border');
  Chart.defaults.color = text;
  Chart.defaults.font.family = 'IBM Plex Sans, system-ui, sans-serif';

  rainChart = new Chart($('#rain-chart'), {
    data: {
      labels: data.hourly.map((h) => h.time.slice(11, 16)),
      datasets: [
        { type: 'bar', label: 'Rain (mm/h)', data: data.hourly.map((h) => h.rain), backgroundColor: '#1d7bd8', yAxisID: 'y', borderRadius: 3 },
        { type: 'line', label: 'Chance of rain (%)', data: data.hourly.map((h) => h.probability), borderColor: '#f07c00', pointRadius: 0, tension: .3, yAxisID: 'y1' }
      ]
    },
    options: {
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      scales: {
        y: { beginAtZero: true, suggestedMax: 10, title: { display: true, text: 'mm per hour' }, grid: { color: grid } },
        y1: { beginAtZero: true, max: 100, position: 'right', grid: { display: false }, title: { display: true, text: '%' } },
        x: { grid: { display: false } }
      }
    }
  });

  if (data.river) {
    riverChart = new Chart($('#river-chart'), {
      type: 'line',
      data: {
        labels: data.river.time.map((d) => d.slice(5)),
        datasets: [
          { label: 'River discharge (m³/s)', data: data.river.river_discharge, borderColor: '#0b5cad', backgroundColor: 'rgba(11,92,173,.12)', fill: true, tension: .3 },
          { label: 'Safe level', data: data.river.time.map(() => data.thresholds.discharge_threshold), borderColor: '#d62828', borderDash: [6, 4], pointRadius: 0 }
        ]
      },
      options: { maintainAspectRatio: false, scales: { y: { beginAtZero: true, grid: { color: grid } }, x: { grid: { display: false } } } }
    });
  } else {
    $('#river-chart').replaceWith(Object.assign(document.createElement('div'), { className: 'state', textContent: 'River data is not available right now.' }));
  }
}

async function load(id) {
  $('#fc-content').innerHTML = loadingState('Getting the latest forecast from Open-Meteo…');
  try {
    render(await api(`/weather/${id}`));
  } catch (err) {
    $('#fc-content').innerHTML = errorState(err.message);
  }
}

export function initForecast({ user, barangays }) {
  const select = $('#fc-barangay');
  select.innerHTML = barangays.map((b) => `<option value="${b.id}">${esc(barangayLabel(b))}</option>`).join('');
  select.value = String(user.barangay_id ?? barangays[0]?.id);
  select.addEventListener('change', () => load(select.value));
  $('#fc-refresh').addEventListener('click', () => load(select.value));
  load(select.value);
}
