import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { compileContentDir, contentDir } from './content.ts';

const dir = contentDir(process.argv[2]);
const bundle = compileContentDir(dir);
const target = new URL('bundle.json', dir);

writeFileSync(target, `${JSON.stringify(bundle, null, 2)}\n`);
console.info(
  `Wrote ${fileURLToPath(target)}: ${bundle.categories.length} categories, ${bundle.categories.reduce((n, c) => n + c.pages.length, 0)} pages.`,
);
