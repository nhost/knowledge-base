import { adminSecret, stack } from './stack.ts';

const response = await fetch(stack.metadataUrl, {
  method: 'POST',
  headers: {
    'content-type': 'application/json',
    'x-hasura-admin-secret': adminSecret(),
  },
  body: JSON.stringify({ type: 'get_inconsistent_metadata', args: {} }),
});
const body = (await response.json()) as {
  is_consistent?: boolean;
  inconsistent_objects?: unknown[];
};

if (!response.ok || body.is_consistent !== true) {
  console.error(`Hasura metadata at ${stack.metadataUrl} is inconsistent:`);
  console.error(JSON.stringify(body.inconsistent_objects ?? body, null, 2));
  process.exit(1);
}

console.info(`Hasura metadata at ${stack.metadataUrl} is consistent.`);
