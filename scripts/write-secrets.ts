import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { mergeSecrets, withJwtKeys } from './secrets.ts';

const examplePath = new URL('../.secrets.example', import.meta.url);
const secretsPath = new URL('../.secrets', import.meta.url);

const merged = mergeSecrets(
  readFileSync(examplePath, 'utf8'),
  existsSync(secretsPath) ? readFileSync(secretsPath, 'utf8') : undefined,
);
const { text, generated } = withJwtKeys(merged);

writeFileSync(secretsPath, text, { mode: 0o600 });
console.info(
  generated
    ? 'Wrote .secrets with a new JWT key pair.'
    : 'Wrote .secrets, keeping its JWT key pair.',
);
