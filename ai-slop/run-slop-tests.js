// Runs our real advisory-rule tests against the AI slop implementation.
// Usage: npm run test:slop   (output also saved to docs/slop-test-results.txt)
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const slopModule = pathToFileURL(path.join(root, 'ai-slop', 'advisoryRules.js')).href;

const result = spawnSync(process.execPath, ['--test', '--test-reporter=spec', 'test/advisoryRules.test.js'], {
  cwd: root,
  env: { ...process.env, ADVISORY_RULES_MODULE: slopModule, FORCE_COLOR: '0', NO_COLOR: '1' },
  encoding: 'utf8'
});

const output = `${result.stdout}${result.stderr}`;
process.stdout.write(output);
fs.writeFileSync(path.join(root, 'docs', 'slop-test-results.txt'), output);
console.log('\nSaved to docs/slop-test-results.txt');
// Exit 0 on purpose: failures are the expected result of this comparison.
