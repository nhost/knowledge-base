// Runs after vite build. Replaces dist/config.json, Vite's copy of
// public/config.json, with one built from the KB_* variables when they are
// set. --require fails the build when they are not.
import { writeFileSync } from 'node:fs';
import { REQUIRED_ENV, runtimeConfigFromEnv } from './runtime-config.ts';

const target = new URL('../dist/config.json', import.meta.url);
const config = runtimeConfigFromEnv(process.env);

if (config) {
  writeFileSync(target, `${JSON.stringify(config, null, 2)}\n`);
  console.info(`Wrote dist/config.json for ${config.graphqlUrl}.`);
} else if (process.argv.includes('--require')) {
  console.error(`Set ${REQUIRED_ENV.join(', ')} to build for a deployment.`);
  process.exit(1);
} else {
  console.info(
    'No KB_* variables set; dist/config.json is public/config.json.',
  );
}
