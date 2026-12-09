import { stack } from './stack.ts';

// The parts of a message that Mailhog's API returns and the checks read.
export interface MailhogMessage {
  Content: {
    Headers: Record<string, string[] | undefined>;
    Body: string;
  };
}

const SIGN_IN_TEMPLATE = 'signin-otp';

function header(message: MailhogMessage, name: string): string | undefined {
  return message.Content.Headers[name]?.[0];
}

function decodeQuotedPrintable(body: string): string {
  return body
    .replace(/=\r?\n/g, '')
    .replace(/=([0-9A-F]{2})/gi, (_, hex: string) =>
      String.fromCharCode(Number.parseInt(hex, 16)),
    );
}

// The code as the reader sees it: the six digits standing alone in an
// element of the sign-in email's body.
export function signInCode(message: MailhogMessage): string | null {
  if (header(message, 'X-Email-Template') !== SIGN_IN_TEMPLATE) {
    return null;
  }
  const encoding = header(message, 'Content-Transfer-Encoding');
  const body =
    encoding?.toLowerCase() === 'quoted-printable'
      ? decodeQuotedPrintable(message.Content.Body)
      : message.Content.Body;
  return />\s*(\d{6})\s*</.exec(body)?.[1] ?? null;
}

export async function messagesTo(email: string): Promise<MailhogMessage[]> {
  const url = new URL('/api/v2/search', stack.mailhogUrl);
  url.searchParams.set('kind', 'to');
  url.searchParams.set('query', email);
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Mailhog answered HTTP ${response.status}`);
  }
  const { items } = (await response.json()) as { items: MailhogMessage[] };
  return items;
}

// Mailhog lists the newest message first.
export async function waitForSignInCode(
  email: string,
  timeoutMs = 10_000,
): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    for (const message of await messagesTo(email)) {
      const code = signInCode(message);
      if (code) {
        return code;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`no sign-in code reached Mailhog within ${timeoutMs} ms`);
}
