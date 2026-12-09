import { readdirSync, readFileSync } from 'node:fs';
import { runSql } from './stack.ts';

const SEEDS = new URL('../nhost/seeds/default/', import.meta.url);

for (const file of readdirSync(SEEDS)
  .filter((f) => f.endsWith('.sql'))
  .sort()) {
  await runSql(readFileSync(new URL(file, SEEDS), 'utf8'));
  console.info(`Applied seed ${file}.`);
}
