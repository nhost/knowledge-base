import { describe, expect, it } from 'vitest';
import {
  type JwtKeys,
  mergeSecrets,
  parseSecrets,
  setSecret,
  withJwtKeys,
} from './secrets.ts';

const KEYS: JwtKeys = {
  NHOST_JWT_KID: 'KID',
  NHOST_JWT_PRIVATE_KEY:
    '-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----',
  NHOST_JWT_PUBLIC_KEY:
    '-----BEGIN PUBLIC KEY-----\ndef\n-----END PUBLIC KEY-----',
};

describe('parseSecrets', () => {
  it('reads single-quoted, double-quoted and bare values and skips comments', () => {
    const secrets = parseSecrets(
      '# comment\nA = \'one\'\nB = "two\\nlines"\nC = three\n',
    );

    expect([...secrets]).toEqual([
      ['A', 'one'],
      ['B', 'two\nlines'],
      ['C', 'three'],
    ]);
  });
});

describe('setSecret', () => {
  it('replaces an existing line and appends a missing one', () => {
    const text = "A = 'one'\n";

    expect(setSecret(text, 'A', 'uno')).toBe("A = 'uno'\n");
    expect(setSecret(text, 'B', 'two')).toBe("A = 'one'\nB = 'two'\n");
  });

  it('writes multi-line values as JSON strings that parse back', () => {
    const text = setSecret('', 'KEY', 'line 1\nline 2');

    expect(parseSecrets(text).get('KEY')).toBe('line 1\nline 2');
  });
});

describe('mergeSecrets', () => {
  it('keeps existing values and adds new names from the example', () => {
    const merged = mergeSecrets("A = 'a'\nB = 'b'\n", "A = 'kept'\n");

    expect(parseSecrets(merged).get('A')).toBe('kept');
    expect(parseSecrets(merged).get('B')).toBe('b');
  });
});

describe('withJwtKeys', () => {
  it('generates all three values when any is missing', () => {
    const { text, generated } = withJwtKeys(
      "NHOST_JWT_KID = 'old'\nNHOST_JWT_PRIVATE_KEY = ''\n",
      () => KEYS,
    );

    expect(generated).toBe(true);
    expect(Object.fromEntries(parseSecrets(text))).toEqual(KEYS);
  });

  it('keeps a complete pair', () => {
    const complete = Object.entries(KEYS).reduce(
      (text, [name, value]) => setSecret(text, name, value),
      '',
    );
    const { text, generated } = withJwtKeys(complete, () => {
      throw new Error('should not generate');
    });

    expect(generated).toBe(false);
    expect(text).toBe(complete);
  });
});
