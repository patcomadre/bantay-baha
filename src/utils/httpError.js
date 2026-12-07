// A small Error subclass that carries an HTTP status code.
// Controllers and services `throw new HttpError(404, '...')`; the error-handling
// middleware turns it into a clean JSON response: { "error": "..." }.
export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    if (details) this.details = details;
  }
}

export const badRequest = (msg, details) => new HttpError(400, msg, details);
export const unauthorized = (msg = 'Please log in first') => new HttpError(401, msg);
export const forbidden = (msg = 'You are not allowed to do this') => new HttpError(403, msg);
export const notFound = (what = 'Record') => new HttpError(404, `${what} not found`);
export const conflict = (msg) => new HttpError(409, msg);
