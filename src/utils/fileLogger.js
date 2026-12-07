// Writes log lines to logs/<name>.log using the Node.js callback API fs.appendFile(path, data, cb).
// The callback style is non-blocking: the request handler never waits for the disk write.
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';

let dirReady = false;

export function writeLog(name, line) {
  if (config.env === 'test') return; // keep test runs quiet and side-effect free
  if (!dirReady) {
    fs.mkdirSync(config.logDir, { recursive: true }); // sync once at first use, never per request
    dirReady = true;
  }
  const file = path.join(config.logDir, `${name}.log`);
  fs.appendFile(file, `${new Date().toISOString()} ${line}\n`, (err) => {
    if (err) console.error(`[log] could not write ${file}:`, err.message);
  });
}
