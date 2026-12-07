// POST /api/auth/register, POST /api/auth/login, GET /api/auth/me
import { hashPassword, verifyPassword, createToken } from '../services/authService.js';
import { findUserByEmail, createUser, findUserById } from '../models/userModel.js';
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

export async function login(req, res) {
  const email = requireEmail(req.body.email);
  const password = requireString(req.body.password, 'Password', { max: 200 });
  const record = await findUserByEmail(email);
  // Same message for "no such email" and "wrong password" so attackers cannot probe emails.
  if (!record || !(await verifyPassword(password, record.password_hash))) {
    throw new HttpError(401, 'Email or password is incorrect');
  }
  const user = await findUserById(record.id);
  res.json({ token: createToken(user), user });
}

export async function me(req, res) {
  res.json({ user: req.user });
}
