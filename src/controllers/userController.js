// User management (MDRRMO only).
import * as Users from '../models/userModel.js';
import { findBarangay } from '../models/barangayModel.js';
import { hashPassword } from '../services/authService.js';
import { requireString, requireEmail, requirePassword, optionalPhone, requireId, requireOneOf } from '../utils/validators.js';
import { notFound, conflict, badRequest } from '../utils/httpError.js';

export const ROLES = ['resident', 'official', 'mdrrmo'];

async function checkBarangay(role, barangayId) {
  if (role === 'mdrrmo' && (barangayId === undefined || barangayId === null || barangayId === '')) return null;
  const id = requireId(barangayId, 'Barangay');
  if (!(await findBarangay(id))) throw badRequest('Selected barangay does not exist');
  return id;
}

export async function list(req, res) {
  const role = req.query.role ? requireOneOf(req.query.role, 'role', ROLES) : undefined;
  const [users, counts] = await Promise.all([Users.listUsers({ role }), Users.countUsersByRole()]);
  res.json({ users, counts });
}

export async function getOne(req, res) {
  const user = await Users.findUserById(requireId(req.params.id));
  if (!user) throw notFound('User');
  res.json({ user });
}

export async function create(req, res) {
  const role = requireOneOf(req.body.role, 'Role', ROLES);
  const email = requireEmail(req.body.email);
  if (await Users.findUserByEmail(email)) throw conflict('An account with this email already exists');
  const user = await Users.createUser({
    full_name: requireString(req.body.fullName, 'Full name', { min: 3, max: 80 }),
    email,
    password_hash: await hashPassword(requirePassword(req.body.password)),
    role,
    barangay_id: await checkBarangay(role, req.body.barangayId),
    phone: optionalPhone(req.body.phone)
  });
  res.status(201).json({ user });
}

export async function update(req, res) {
  const id = requireId(req.params.id);
  const existing = await Users.findUserById(id);
  if (!existing) throw notFound('User');
  const changes = {};
  if (req.body.fullName !== undefined) changes.full_name = requireString(req.body.fullName, 'Full name', { min: 3, max: 80 });
  if (req.body.phone !== undefined) changes.phone = optionalPhone(req.body.phone);
  if (req.body.role !== undefined) changes.role = requireOneOf(req.body.role, 'Role', ROLES);
  if (req.body.barangayId !== undefined || changes.role) {
    changes.barangay_id = await checkBarangay(changes.role ?? existing.role, req.body.barangayId ?? existing.barangay_id);
  }
  if (req.body.password !== undefined) changes.password_hash = await hashPassword(requirePassword(req.body.password));
  if (Object.keys(changes).length === 0) throw badRequest('Send at least one field to update');
  if (id === req.user.id && changes.role && changes.role !== 'mdrrmo') throw conflict('You cannot remove your own MDRRMO role');
  res.json({ user: await Users.updateUser(id, changes) });
}

export async function remove(req, res) {
  const id = requireId(req.params.id);
  if (id === req.user.id) throw conflict('You cannot delete your own account while logged in');
  if (!(await Users.deleteUser(id))) throw notFound('User');
  res.status(204).end();
}
