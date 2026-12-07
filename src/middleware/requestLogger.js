// Custom middleware: logs every request after the response is sent.
// res.on('finish', callback) is an event-handler callback (EventEmitter on the response object).
import { writeLog } from '../utils/fileLogger.js';
import { config } from '../config.js';

export function requestLogger(req, res, next) {
  const started = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - started) / 1e6;
    const line = `${req.method} ${req.originalUrl} ${res.statusCode} ${ms.toFixed(1)}ms`;
    writeLog('access', line);
    if (config.env === 'development') console.log(line);
  });
  next();
}
