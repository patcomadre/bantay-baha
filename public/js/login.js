// Log in and resident sign-up.
import { api, session } from './api.js';
import { $, esc, showFormError, withBusy, formData } from './ui.js';
import { initNav } from './nav.js';

initNav();
if (new URLSearchParams(location.search).has('expired')) $('#expired').hidden = false;

// One card, two views: log in and create a resident account.
function showView(name) {
  $('#login-view').hidden = name !== 'login';
  $('#register-view').hidden = name !== 'register';
  $(name === 'login' ? '#login-email' : '#reg-name').focus();
}
$('#show-register').addEventListener('click', () => showView('register'));
$('#show-login').addEventListener('click', () => showView('login'));

$('#toggle-password').addEventListener('click', (e) => {
  const input = $('#login-password');
  const show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  e.currentTarget.setAttribute('aria-pressed', String(show));
  e.currentTarget.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
});

$('#forgot').addEventListener('click', (e) => {
  const help = $('#forgot-help');
  help.hidden = !help.hidden;
  e.currentTarget.setAttribute('aria-expanded', String(!help.hidden));
});

// Client-side checks give instant feedback; the server validates again (never trust the browser).
function validateRegister(data) {
  if (data.fullName.trim().length < 3) return ['fullName', 'Full name must be at least 3 characters'];
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.email)) return ['email', 'Enter a valid email address'];
  if (!data.barangayId) return ['barangayId', 'Choose your barangay'];
  if (data.phone && !/^(09|\+639)\d{9}$/.test(data.phone.replace(/[\s-]/g, ''))) return ['phone', 'Mobile must look like 09171234567'];
  if (data.password.length < 8 || !/[A-Za-z]/.test(data.password) || !/\d/.test(data.password)) {
    return ['password', 'Password needs 8+ characters with letters and numbers'];
  }
  return null;
}

function markInvalid(form, name, message) {
  showFormError(form, message);
  const input = form.elements[name];
  if (input) { input.setAttribute('aria-invalid', 'true'); input.focus(); }
}

function finish({ token, user }, remember = false) {
  session.save(token, user, remember);
  try { sessionStorage.removeItem('bantaybaha.tab'); } catch { /* ignore */ } // open on the overview
  location.href = '/dashboard';
}

$('#login-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = formData(form);
  if (!data.email || !data.password) return markInvalid(form, data.email ? 'password' : 'email', 'Enter your email or username and password');
  showFormError(form, '');
  await withBusy(form.querySelector('button[type=submit]'), async () => {
    try {
      finish(await api('/auth/login', { method: 'POST', body: { email: data.email, password: data.password } }), $('#remember').checked);
    } catch (err) {
      showFormError(form, err.message);
    }
  });
});

$('#register-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = formData(form);
  const problem = validateRegister(data);
  if (problem) return markInvalid(form, ...problem);
  showFormError(form, '');
  await withBusy(form.querySelector('button[type=submit]'), async () => {
    try {
      finish(await api('/auth/register', { method: 'POST', body: { ...data, barangayId: Number(data.barangayId) } }));
    } catch (err) {
      showFormError(form, err.message);
    }
  });
});

api('/barangays')
  .then(({ barangays }) => {
    $('#reg-barangay').innerHTML = '<option value="">Choose barangay…</option>' +
      barangays.map((b) => `<option value="${b.id}">${esc(b.name)}, ${esc(b.municipality)}</option>`).join('');
  })
  .catch(() => { $('#reg-barangay').innerHTML = '<option value="">Could not load barangays</option>'; });
