// MDRRMO panel: user accounts per role.
import { api } from '../api.js';
import { $, esc, formatDate, loadingState, errorState, emptyState, toast, barangayLabel } from '../ui.js';
import { openFormDialog, confirmDialog } from '../dialog.js';

let ctx;
const ROLE_NAMES = { resident: 'Residents', official: 'Barangay officials', mdrrmo: 'MDRRMO staff' };

async function load() {
  const box = $('#usr-table');
  box.innerHTML = loadingState();
  try {
    const role = $('#usr-filter').value;
    const { users, counts } = await api(`/users${role ? `?role=${role}` : ''}`);
    $('#usr-counts').innerHTML = Object.keys(ROLE_NAMES).map((r) => `
      <div class="stat"><div class="k">${ROLE_NAMES[r]}</div><div class="v">${counts.find((c) => c.role === r)?.total ?? 0}</div></div>`).join('');
    if (!users.length) { box.innerHTML = emptyState('No users.'); return; }
    box.innerHTML = `<table class="responsive"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Barangay</th><th>Joined</th><th></th></tr></thead><tbody>
      ${users.map((u) => `<tr>
        <td data-label="Name">${esc(u.full_name)}</td>
        <td data-label="Email" class="mono" style="font-size:.82rem">${esc(u.email)}</td>
        <td data-label="Role">${esc(u.role)}</td>
        <td data-label="Barangay">${u.barangay_name ? `${esc(u.barangay_name)}, ${esc(u.municipality)}` : '—'}</td>
        <td data-label="Joined">${formatDate(u.created_at, false)}</td>
        <td data-label="Actions">${u.id === ctx.user.id ? '<span class="muted">You</span>' : `<span class="actions"><button class="btn small" data-reset="${u.id}">Reset password</button><button class="btn small danger" data-delete="${u.id}">Delete</button></span>`}</td>
      </tr>`).join('')}</tbody></table>`;
    box.querySelectorAll('[data-reset]').forEach((b) => b.addEventListener('click', () => resetPassword(users.find((u) => u.id === Number(b.dataset.reset)))));
    box.querySelectorAll('[data-delete]').forEach((b) => b.addEventListener('click', () => remove(users.find((u) => u.id === Number(b.dataset.delete)))));
  } catch (err) {
    box.innerHTML = errorState(err.message);
  }
}

function create() {
  openFormDialog({
    title: 'Add user',
    submitLabel: 'Create account',
    body: `
      <div class="field"><label for="u-name">Full name</label><input id="u-name" name="fullName" required></div>
      <div class="field"><label for="u-email">Email</label><input id="u-email" name="email" type="email" required></div>
      <div class="form-row">
        <div class="field"><label for="u-role">Role</label><select id="u-role" name="role"><option value="official">Barangay official</option><option value="mdrrmo">MDRRMO staff</option><option value="resident">Resident</option></select></div>
        <div class="field"><label for="u-bgy">Barangay</label><select id="u-bgy" name="barangayId"><option value="">None (MDRRMO only)</option>${ctx.barangays.map((b) => `<option value="${b.id}">${esc(barangayLabel(b))}</option>`).join('')}</select></div>
      </div>
      <div class="field"><label for="u-pass">Temporary password</label><input id="u-pass" name="password" type="password" autocomplete="new-password" required><p class="hint">8+ characters with letters and numbers.</p></div>`,
    onSubmit: async (data) => {
      await api('/users', { method: 'POST', body: { ...data, barangayId: data.barangayId ? Number(data.barangayId) : null } });
      toast('User created');
      load();
    }
  });
}

// Sets a temporary password for a user who forgot theirs (PUT /api/users/:id).
function resetPassword(u) {
  openFormDialog({
    title: `Reset password for ${u.full_name}`,
    submitLabel: 'Set new password',
    body: `
      <p class="muted">Give the new temporary password to the user in person or by phone. They can log in with it right away.</p>
      <div class="field"><label for="u-newpass">New temporary password</label><input id="u-newpass" name="password" type="password" autocomplete="new-password" required><p class="hint">8+ characters with letters and numbers.</p></div>`,
    onSubmit: async (data) => {
      await api(`/users/${u.id}`, { method: 'PUT', body: { password: data.password } });
      toast('Password reset');
    }
  });
}

function remove(u) {
  confirmDialog('Delete user?', `${u.full_name} (${u.email}) and their flood reports will be deleted.`, async () => {
    await api(`/users/${u.id}`, { method: 'DELETE' });
    toast('User deleted');
    load();
  });
}

export function initUsers(context) {
  ctx = context;
  $('#usr-new').addEventListener('click', create);
  $('#usr-filter').addEventListener('change', load);
  load();
}
