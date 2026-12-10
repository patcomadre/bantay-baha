// Reusable modal form built on the native <dialog> element (keyboard and Esc support for free).
import { $, esc, showFormError, withBusy, formData } from './ui.js';

export function openFormDialog({ title, body, submitLabel = 'Save', danger = false, onSubmit }) {
  const dialog = $('#dialog');
  const form = $('#dialog-form');
  form.innerHTML = `
    <h2>${esc(title)}</h2>
    ${body}
    <p class="form-error" role="alert"></p>
    <div class="toolbar" style="justify-content:flex-end">
      <button class="btn" type="button" data-close>Cancel</button>
      <button class="btn ${danger ? 'danger' : 'primary'}" type="submit">${esc(submitLabel)}</button>
    </div>`;
  form.querySelector('[data-close]').addEventListener('click', () => dialog.close());
  form.onsubmit = async (event) => {
    event.preventDefault();
    showFormError(form, '');
    await withBusy(form.querySelector('button[type=submit]'), async () => {
      try {
        await onSubmit(formData(form));
        dialog.close();
      } catch (err) {
        showFormError(form, err.message);
      }
    });
  };
  dialog.showModal();
  form.querySelector('input, select, textarea, button[type=submit]')?.focus();
}

// Read-only details dialog: the caller supplies the whole (already escaped) content, one Close button.
export function openInfoDialog(html) {
  const dialog = $('#dialog');
  const form = $('#dialog-form');
  form.onsubmit = null;
  form.innerHTML = html;
  form.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => dialog.close()));
  dialog.showModal();
  form.querySelector('[data-close]')?.focus();
}

export function confirmDialog(title, message, onConfirm) {
  openFormDialog({ title, body: `<p>${esc(message)}</p>`, submitLabel: 'Delete', danger: true, onSubmit: onConfirm });
}
