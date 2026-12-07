// Application events (Node.js EventEmitter). Other modules subscribe with .on(event, callback).
import { EventEmitter } from 'node:events';
import { writeLog } from '../utils/fileLogger.js';

export const advisoryEvents = new EventEmitter();

// Listener (callback) runs every time an advisory is issued: writes it to logs/advisories.log.
advisoryEvents.on('advisory:issued', (advisory) => {
  writeLog('advisories', `${advisory.reference_code} ${advisory.level} ${advisory.barangay_name} (${advisory.source})`);
});

advisoryEvents.on('evaluation:done', (summary) => {
  writeLog('advisories', `evaluation evaluated=${summary.evaluated} issued=${summary.issued} failed=${summary.failed}`);
});
