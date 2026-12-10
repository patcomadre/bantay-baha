// POST /api/auth/register, POST /api/auth/login, GET /api/auth/me
import { hashPassword, verifyPassword, createToken } from '../services/authService.js';
import { findUserByEmail, findUsersByUsername, createUser, findUserById } from '../models/userModel.js';
import { findBarangay } from '../models/barangayModel.js';
import { requireString, requireEmail, requirePassword, optionalPhone, requireId } from '../utils/validators.js';
import { HttpError, conflict, badRequest } from '../utils/httpError.js';

// Public sign-up always creates a RESIDENT account. Officials and MDRRMO staff are created by MDRRMO.
export async function register(req, res) {
  const fullName = requireString(req.body.fullName, 'Full name', { min: 3, max: 80 });
  const email = requireEmail(req.body.email);
  const password = requirePassword(req.body.password);
  const phone = optionalPhone(req.body.phone);
  const barangayId = requireId(req.body.barangayId, 'Barangay');

  if (!(await findBarangay(barangayId))) throw badRequest('Selected barangay does not exist');
  if (await findUserByEmail(email)) throw conflict('An account with this email already exists');

  const user = await createUser({
    full_name: fullName, email, password_hash: await hashPassword(password),
    role: 'resident', barangay_id: barangayId, phone
  });
  res.status(201).json({ token: createToken(user), user });
}

// Log in with the email, or with the username (the part before "@"). A username shared by
// two accounts is refused, so it can never pick the wrong person.
async function findLoginRecord(identifier) {
  if (identifier.includes('@')) return findUserByEmail(requireEmail(identifier));
  const matches = await findUsersByUsername(identifier.toLowerCase());
  return matches.length === 1 ? matches[0] : null;
}

export async function login(req, res) {
  const identifier = requireString(req.body.email, 'Email or username', { max: 120 });
  const password = requireString(req.body.password, 'Password', { max: 200 });
  const record = await findLoginRecord(identifier);
  // Same message for "no such account" and "wrong password" so attackers cannot probe accounts.
  if (!record || !(await verifyPassword(password, record.password_hash))) {
    throw new HttpError(401, 'Email/username or password is incorrect');
  }
  const user = await findUserById(record.id);
  res.json({ token: createToken(user), user });
}

export async function me(req, res) {
  res.json({ user: req.user });
}
