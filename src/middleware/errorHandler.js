// Error-handling middleware (4 arguments). Every error in the app ends here and is returned
// in one consistent JSON format: { "error": "message" }.
import { writeLog } from '../utils/fileLogger.js';
import { config } from '../config.js';
import { HttpError } from '../utils/httpError.js';

export function notFoundHandler(req, res, next) {
  const err = new Error(`No API endpoint for ${req.method} ${req.originalUrl}`);
  err.status = 404;
  next(err);
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  let status = err.status ?? err.statusCode ?? 500;
  let message = err.message;

  if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Request body is not valid JSON';
  } else if (err.code === 'ERR_SQLITE_ERROR' && /UNIQUE constraint/.test(err.message)) {
    status = 409;
    message = 'A record with the same unique value already exists';
  } else if (err.code === 'ERR_SQLITE_ERROR' && /FOREIGN KEY constraint/.test(err.message)) {
    status = 409;
    message = 'This record is still used by other records';
  }

  if (status >= 500) {
    writeLog('error', `${req.method} ${req.originalUrl} ${err.stack ?? err.message}`);
    if (config.env !== 'test') console.error(err);
    if (config.env === 'production' && !(err instanceof HttpError)) message = 'Something went wrong on our side. Please try again.';
  }

  const body = { error: message };
  if (err.details) body.details = err.details;
  res.status(status).json(body);
}
