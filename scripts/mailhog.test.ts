import { describe, expect, it } from 'vitest';
import { type MailhogMessage, signInCode } from './mailhog.ts';

// Trimmed from nhost/emails/en/signin-otp/body.html as Auth renders it: the
// inline colors include six-digit runs that are not the code.
const BODY = `<body style="background-color: #f5f5f5">
  <h1 style="color: #484848">One-time Password</h1>
  <p style="color: #3c4149">To sign in, use the following one-time password:</p>
  <td><p style="font-size: 24px; color: #0052cd; font-weight: 600">406788</p></td>
</body>`;

function message(
  body: string,
  headers: Record<string, string> = {},
): MailhogMessage {
  return {
    Content: {
      Headers: Object.fromEntries(
        Object.entries({ 'X-Email-Template': 'signin-otp', ...headers }).map(
          ([name, value]) => [name, [value]],
        ),
      ),
      Body: body,
    },
  };
}

describe('signInCode', () => {
  it('reads the code from the sign-in email body', () => {
    expect(signInCode(message(BODY))).toBe('406788');
  });

  it('decodes a quoted-printable body first', () => {
    const encoded = BODY.replaceAll('=', '=3D').replace(
      '406788',
      '40=\r\n6788',
    );

    expect(
      signInCode(
        message(encoded, { 'Content-Transfer-Encoding': 'quoted-printable' }),
      ),
    ).toBe('406788');
  });

  it('ignores other templates and bodies without a code', () => {
    expect(
      signInCode(message(BODY, { 'X-Email-Template': 'email-verify' })),
    ).toBeNull();
    expect(signInCode(message('<p>No code here, #484848</p>'))).toBeNull();
  });
});
