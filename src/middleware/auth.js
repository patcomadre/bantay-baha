// Authentication and role-check middleware.
import { verifyToken } from '../services/authService.js';
import { findUserById } from '../models/userModel.js';
import { unauthorized, forbidden } from '../utils/httpError.js';

// Reads "Authorization: Bearer <token>" and attaches req.user when the token is valid.
// Does not reject: public routes can still run for guests.
export async function authenticate(req, res, next) {
  const header = req.get('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  const payload = token ? verifyToken(token) : null;
  req.user = payload ? await findUserById(payload.sub) : null;
  next();
}

export function requireAuth(req, res, next) {
  if (!req.user) return next(unauthorized());
  next();
}

// Usage: requireRole('mdrrmo') or requireRole('official', 'mdrrmo')
export const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return next(unauthorized());
  if (!roles.includes(req.user.role)) {
    return next(forbidden(`Only ${roles.join(' or ')} accounts can do this`));
  }
  next();
};
