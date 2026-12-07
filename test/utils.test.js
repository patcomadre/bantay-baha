import './setup-env.js';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { requireEmail, requirePassword, optionalPhone, requireNumber, requireId, requireOneOf, requireString } from '../src/utils/validators.js';
import { toCsv, escapeCsv } from '../src/utils/csv.js';
import { HttpError } from '../src/utils/httpError.js';

describe('validators', () => {
  test('requireEmail: lowercases a valid email', () => assert.equal(requireEmail(' Ana@Example.COM '), 'ana@example.com'));
  test('requireEmail: rejects a bad email with a 400 HttpError', () => {
    assert.throws(() => requireEmail('ana@'), (err) => err instanceof HttpError && err.status === 400);
  });
  test('requirePassword: boundary 8 characters with letters and numbers passes, 7 fails', () => {
    assert.equal(requirePassword('abcd1234'), 'abcd1234');
    assert.throws(() => requirePassword('abc1234'), /at least 8/);
    assert.throws(() => requirePassword('abcdefgh'), /letters and numbers/);
  });
  test('optionalPhone: accepts PH mobile formats, rejects others, allows blank', () => {
    assert.equal(optionalPhone('0917 123 4567'), '09171234567');
    assert.equal(optionalPhone(''), null);
    assert.throws(() => optionalPhone('12345'), /PH mobile/);
  });
  test('requireNumber: converts numeric strings and checks the range', () => {
    assert.equal(requireNumber('42.5', 'x', { min: 0, max: 100 }), 42.5);
    assert.throws(() => requireNumber('abc', 'x'), /must be a number/);
    assert.throws(() => requireNumber(101, 'x', { min: 0, max: 100 }), /between/);
    assert.equal(requireNumber(100, 'x', { min: 0, max: 100 }), 100);
  });
  test('requireId / requireOneOf / requireString', () => {
    assert.equal(requireId('7'), 7);
    assert.throws(() => requireId('0'), /positive/);
    assert.equal(requireOneOf('knee', 'Water', ['knee']), 'knee');
    assert.throws(() => requireOneOf('neck', 'Water', ['knee']), /must be one of/);
    assert.throws(() => requireString('  ', 'Name'), /at least 1/);
  });
});

describe('csv', () => {
  test('escapes commas, quotes and new lines', () => {
    assert.equal(escapeCsv('a,b'), '"a,b"');
    assert.equal(escapeCsv('say "hi"'), '"say ""hi"""');
    assert.equal(escapeCsv(null), '');
  });
  test('builds a header and one line per row', () => {
    const csv = toCsv([{ a: 1, b: 'x' }, { a: 2, b: 'y,z' }], [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }]);
    assert.equal(csv, 'A,B\r\n1,x\r\n2,"y,z"');
  });
  test('boundary: no rows gives only the header', () => {
    assert.equal(toCsv([], [{ key: 'a', label: 'A' }]), 'A');
  });
});
