import type { ErrorResponse } from '@nhost/nhost-js/auth';
import { FetchError } from '@nhost/nhost-js/fetch';
import { errorMessage } from './errors';

export function domainHint(emailDomain: string | undefined): string {
  return emailDomain
    ? `Only @${emailDomain} addresses can sign in here.`
    : 'This address cannot sign in here.';
}

// Auth's error codes for the emailed-code endpoints, in words a reader can
// act on.
export function signInErrorMessage(
  err: unknown,
  emailDomain: string | undefined,
): string {
  if (!(err instanceof FetchError)) {
    return errorMessage(err);
  }
  const body = err.body as Partial<ErrorResponse> | undefined;
  switch (body?.error) {
    // What Auth answers for an address outside its allowed email domains.
    case 'invalid-email-password':
      return domainHint(emailDomain);
    case 'invalid-otp':
      return 'That code is wrong or has expired. Use the code from the latest email, or send a new one.';
    case 'otp-too-many-attempts':
      return 'Too many wrong codes. Send a new code and try again.';
    case 'disabled-endpoint':
      return 'Signing in with an emailed code is turned off for this site.';
    case 'signup-disabled':
      return 'This site does not create new accounts.';
    case 'disabled-user':
      return 'This account is disabled.';
  }
  if (err.status === 429) {
    return 'Too many attempts. Wait a few minutes and try again.';
  }
  return errorMessage(err);
}
