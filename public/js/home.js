// Public advisory board: the shared board widgets plus the advisory history feed.
import { api } from './api.js';
import { $, esc, levelChip, formatDate, errorState, emptyState } from './ui.js';
import { startBoard, filterBarangays, bindSearchShortcut } from './board.js';
import { initNav } from './nav.js';

initNav();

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
          <p style="margin:.35rem 0 0">${esc(a.message)}</p>
        </li>`).join('')
      : `<li>${emptyState('No advisories at this level.')}</li>`;
  } catch (err) {
    feed.innerHTML = `<li>${errorState(err.message)}</li>`;
  }
}

const search = $('#search');
search.addEventListener('input', (e) => filterBarangays(e.target.value));
bindSearchShortcut(search);
$('#feed-level').addEventListener('change', loadFeed);
startBoard({ searchValue: search.value });
loadFeed();
