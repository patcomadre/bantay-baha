import './setup-env.js';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword, createToken, verifyToken, generateReferenceCode } from '../src/services/authService.js';

describe('password hashing (async, crypto.scrypt)', () => {
  test('resolves to a salted hash that verifies', async () => {
    const hash = await hashPassword('Baha2026!');
    assert.match(hash, /^[0-9a-f]{32}:[0-9a-f]{128}$/);
    assert.equal(await verifyPassword('Baha2026!', hash), true);
  });
  test('wrong password resolves to false', async () => {
    const hash = await hashPassword('Baha2026!');
    assert.equal(await verifyPassword('wrong-pass1', hash), false);
  });
  test('same password gives different hashes (random salt)', async () => {
    assert.notEqual(await hashPassword('same1234'), await hashPassword('same1234'));
  });
  test('boundary: a malformed stored hash is rejected safely', async () => {
    assert.equal(await verifyPassword('x', 'not-a-hash'), false);
  });
});

describe('login tokens (HMAC-SHA256)', () => {
  const user = { id: 5, role: 'official' };
  test('a fresh token verifies and carries the user id and role', () => {
    const payload = verifyToken(createToken(user));
    assert.equal(payload.sub, 5);
    assert.equal(payload.role, 'official');
  });
  test('a tampered token is rejected', () => {
    const [body, sig] = createToken(user).split('.');
    const forged = Buffer.from(JSON.stringify({ sub: 1, role: 'mdrrmo', exp: Date.now() + 1e9 })).toString('base64url');
    assert.equal(verifyToken(`${forged}.${sig}`), null);
    // Change the first signature character to a different one (it may already be 'x').
    const changed = sig[0] === 'x' ? 'y' : 'x';
    assert.equal(verifyToken(`${body}.${changed}${sig.slice(1)}`), null);
  });
  test('boundary: an expired token is rejected', () => {
    const token = createToken(user, Date.now() - 13 * 3600_000);
    assert.equal(verifyToken(token), null);
  });
  test('reference codes look like ADV-YYYYMMDD-XXXXXX', () => {
    assert.match(generateReferenceCode(new Date('2026-12-08T00:00:00Z')), /^ADV-20261208-[0-9A-F]{6}$/);
  });
});
