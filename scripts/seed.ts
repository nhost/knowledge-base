import { readdirSync, readFileSync } from 'node:fs';
import { describeTarget, runSql, stack } from './stack.ts';

const SEEDS = new URL('../nhost/seeds/default/', import.meta.url);

console.info(`Seeding the ${describeTarget(stack)}.`);

for (const file of readdirSync(SEEDS)
  .filter((f) => f.endsWith('.sql'))
  .sort()) {
  await runSql(readFileSync(new URL(file, SEEDS), 'utf8'));
  console.info(`Applied seed ${file}.`);
}
