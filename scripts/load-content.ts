import { contentToSql } from '@knowledge-base/shared/content';
import { compileContentDir, contentDir } from './content.ts';
import { runSql } from './stack.ts';

const bundle = compileContentDir(contentDir(process.argv[2]));

await runSql(contentToSql(bundle));

console.info(
  `Loaded content bundle ${bundle.id}: ${bundle.categories.reduce((n, c) => n + c.pages.length, 0)} pages in ${bundle.categories.length} categories.`,
);
