import { FetchError } from '@nhost/nhost-js/fetch';
import { describe, expect, it } from 'vitest';
import { signInErrorMessage } from './signIn';

function authError(status: number, error: string, message = 'from Auth') {
  return new FetchError({ status, error, message }, status, new Headers());
}

describe('signInErrorMessage', () => {
  it('explains a refused address with the configured domain', () => {
    const err = authError(401, 'invalid-email-password');

    expect(signInErrorMessage(err, 'example.com')).toBe(
      'Only @example.com addresses can sign in here.',
    );
    expect(signInErrorMessage(err, undefined)).toBe(
      'This address cannot sign in here.',
    );
  });

  it('tells the user what to do about a wrong, burned or blocked code', () => {
    expect(
      signInErrorMessage(authError(401, 'invalid-otp'), 'example.com'),
    ).toMatch(/wrong or has expired/);
    expect(
      signInErrorMessage(authError(401, 'otp-too-many-attempts'), undefined),
    ).toMatch(/Send a new code/);
    expect(
      signInErrorMessage(authError(429, 'too-many-requests'), undefined),
    ).toMatch(/Wait a few minutes/);
    expect(
      signInErrorMessage(authError(409, 'disabled-endpoint'), undefined),
    ).toMatch(/turned off/);
  });

  it('falls back to the server message or the error itself', () => {
    expect(
      signInErrorMessage(authError(500, 'internal-server-error', 'Boom'), ''),
    ).toBe('Boom');
    expect(signInErrorMessage(new Error('offline'), undefined)).toBe('offline');
  });
});
