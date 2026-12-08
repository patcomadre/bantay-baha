// Small UI helpers shared by every page.
export const LEVELS = ['NORMAL', 'YELLOW', 'ORANGE', 'RED'];
export const LEVEL_COLORS = { NORMAL: '#2e7d5b', YELLOW: '#f2c200', ORANGE: '#f07c00', RED: '#d62828' };

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c]);

export const levelChip = (level) =>
  level ? `<span class="chip lv-${esc(level)}">${esc(level)}</span>` : '<span class="chip neutral">No data</span>';

// SQLite stores "YYYY-MM-DD HH:MM:SS" in UTC; show it in Philippine time.
export function formatDate(value, withTime = true) {
  if (!value) return '—';
  const iso = value.includes('T') ? value : `${value.replace(' ', 'T')}Z`;
  const date = new Date(iso);
  return date.toLocaleString('en-PH', {
    timeZone: 'Asia/Manila', month: 'short', day: 'numeric', year: 'numeric',
    ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {})
  });
}

export const fmt = (n, digits = 1) => (n === null || n === undefined ? '—' : Number(n).toFixed(digits));

export function toast(message, type = 'info') {
  let region = $('.toast-region');
  if (!region) {
    region = document.createElement('div');
    region.className = 'toast-region';
    region.setAttribute('role', 'status');
    region.setAttribute('aria-live', 'polite');
    document.body.append(region);
  }
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  region.append(el);
  setTimeout(() => el.remove(), 4500);
}

export const loadingState = (text = 'Loading…') => `<div class="state" role="status">${esc(text)}</div>`;
export const errorState = (text) => `<div class="state error" role="alert">${esc(text)}</div>`;
export const emptyState = (text) => `<div class="state">${esc(text)}</div>`;

// Shows a field-level error under a form (and marks the first invalid field).
export function showFormError(form, message) {
  const box = form.querySelector('.form-error');
  if (box) box.textContent = message ?? '';
  $$('[aria-invalid]', form).forEach((el) => el.removeAttribute('aria-invalid'));
}

// Disables the submit button while an async action runs.
export async function withBusy(button, task) {
  const label = button.textContent;
  button.disabled = true;
  button.textContent = 'Please wait…';
  try {
    return await task();
  } finally {
    button.disabled = false;
    button.textContent = label;
  }
}

export const formData = (form) => Object.fromEntries(new FormData(form).entries());

export const barangayLabel = (b) => `${b.name}, ${b.municipality}`;
