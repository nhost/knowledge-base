import { generateKeyPairSync, randomUUID } from 'node:crypto';

const LINE = /^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/;

function parseValue(raw: string): string {
  const value = raw.trim();

  if (value.startsWith("'")) {
    return value.slice(1, value.lastIndexOf("'"));
  }

  if (value.startsWith('"')) {
    return JSON.parse(value) as string;
  }

  return value;
}

function formatValue(value: string): string {
  if (/['\r\n]/.test(value)) {
    return JSON.stringify(value);
  }

  return `'${value}'`;
}

export function parseSecrets(text: string): Map<string, string> {
  const secrets = new Map<string, string>();

  for (const line of text.split('\n')) {
    const match = LINE.exec(line.trim());
    if (match?.[1] && match[2] !== undefined) {
      secrets.set(match[1], parseValue(match[2]));
    }
  }

  return secrets;
}

export function setSecret(text: string, name: string, value: string): string {
  const line = `${name} = ${formatValue(value)}`;
  const lines = text.split('\n');
  const index = lines.findIndex((l) => LINE.exec(l.trim())?.[1] === name);

  if (index === -1) {
    const body = text.endsWith('\n') ? text : `${text}\n`;
    return `${body}${line}\n`;
  }

  lines[index] = line;
  return lines.join('\n');
}

// Starts from the example so new secrets appear, then keeps what .secrets
// already holds.
export function mergeSecrets(
  example: string,
  existing: string | undefined,
): string {
  let text = example;

  for (const [name, value] of parseSecrets(existing ?? '')) {
    text = setSecret(text, name, value);
  }

  return text;
}

export interface JwtKeys {
  NHOST_JWT_KID: string;
  NHOST_JWT_PRIVATE_KEY: string;
  NHOST_JWT_PUBLIC_KEY: string;
}

export function generateJwtKeys(): JwtKeys {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });

  return {
    NHOST_JWT_KID: randomUUID().toUpperCase(),
    NHOST_JWT_PRIVATE_KEY: privateKey.trim(),
    NHOST_JWT_PUBLIC_KEY: publicKey.trim(),
  };
}

// A new pair replaces all three values together, so a key id never names a
// key it wasn't issued for.
export function withJwtKeys(
  text: string,
  generate: () => JwtKeys = generateJwtKeys,
): { text: string; generated: boolean } {
  const secrets = parseSecrets(text);
  const complete =
    secrets.get('NHOST_JWT_KID') &&
    secrets.get('NHOST_JWT_PRIVATE_KEY') &&
    secrets.get('NHOST_JWT_PUBLIC_KEY');

  if (complete) {
    return { text, generated: false };
  }

  let next = text;
  for (const [name, value] of Object.entries(generate())) {
    next = setSecret(next, name, value);
  }

  return { text: next, generated: true };
}
