import { isDeepStrictEqual } from 'node:util';
import {
  type KbAppRole,
  type KbRoles,
  requestRole,
} from '@knowledge-base/shared/kb-runtime';
import { messagesTo, waitForSignInCode } from './mailhog.ts';
import { adminSecret, localSecret, stack } from './stack.ts';
import {
  canReadCategory,
  canReadPage,
  type PageRow,
  type Persona,
  type Restricted,
} from './visibility.ts';

const CLAIMS = 'https://hasura.io/jwt/claims';
const CHECK_CATEGORY = 'permissions-check';
// Every account the check creates starts with this, so a later run can remove
// what an interrupted one left behind.
const CHECK_PREFIX = 'kb-check-';
const RUN = Date.now().toString(36);

// It signs in through Auth and reads codes from Mailhog, which only the local
// stack has.
if (stack.remote) {
  throw new Error('check-permissions runs against the local stack only.');
}

const DOMAIN = localSecret('AUTH_EMAIL_DOMAIN');
if (!/^[a-z0-9.-]+$/i.test(DOMAIN)) {
  throw new Error('AUTH_EMAIL_DOMAIN in .secrets is not a domain.');
}

function address(persona: string, domain = DOMAIN): string {
  return `${CHECK_PREFIX}${persona}-${RUN}@${domain}`;
}

// The local config.json mapping: every app role acts as itself.
const ROLES: KbRoles = {
  editor: ['editor'],
  staff: ['staff'],
  reader: ['reader'],
};

interface GraphqlResult {
  data?: Record<string, unknown>;
  errors?: { message: string }[];
}

interface Session {
  name: string;
  persona: Persona;
  userId: string | null;
  headers: Record<string, string>;
}

interface Page extends PageRow {
  id: string;
  slug: string;
  category: { slug: string };
}

interface Category extends Restricted {
  id: string;
  slug: string;
}

const failures: string[] = [];

async function check(name: string, fn: () => Promise<void>): Promise<void> {
  try {
    await fn();
    console.info(`ok    ${name}`);
  } catch (error) {
    failures.push(name);
    console.error(
      `FAIL  ${name}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

function assert(condition: boolean, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

function assertEqual(actual: unknown, expected: unknown, what: string): void {
  assert(
    isDeepStrictEqual(actual, expected),
    `${what}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
  );
}

async function graphql(
  headers: Record<string, string>,
  query: string,
  variables: Record<string, unknown> = {},
): Promise<GraphqlResult> {
  const response = await fetch(stack.graphqlUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify({ query, variables }),
  });
  return (await response.json()) as GraphqlResult;
}

async function data<T>(
  headers: Record<string, string>,
  query: string,
  variables: Record<string, unknown> = {},
): Promise<T> {
  const result = await graphql(headers, query, variables);
  if (result.errors || !result.data) {
    throw new Error(JSON.stringify(result.errors ?? result));
  }
  return result.data as T;
}

async function denied(
  headers: Record<string, string>,
  query: string,
  variables: Record<string, unknown> = {},
): Promise<void> {
  const result = await graphql(headers, query, variables);
  assert(
    (result.errors?.length ?? 0) > 0,
    `expected an error, got ${JSON.stringify(result.data)}`,
  );
}

const admin = { 'x-hasura-admin-secret': adminSecret() };

function decodeClaims(accessToken: string): Record<string, unknown> {
  const payload = accessToken.split('.')[1] ?? '';
  const claims = JSON.parse(Buffer.from(payload, 'base64url').toString())[
    CLAIMS
  ] as Record<string, unknown> | undefined;
  if (!claims) {
    throw new Error('the access token has no Hasura claims');
  }
  return claims;
}

interface AuthResponse {
  status: number;
  body: Record<string, unknown>;
}

async function auth(
  path: string,
  payload: unknown,
  headers: Record<string, string> = {},
): Promise<AuthResponse> {
  const response = await fetch(`${stack.authUrl}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(payload),
  });
  const text = await response.text();
  return {
    status: response.status,
    body: text ? (JSON.parse(text) as Record<string, unknown>) : {},
  };
}

async function sendCode(email: string): Promise<string> {
  const sent = await auth('/signin/otp/email', { email });
  assertEqual(sent.status, 200, `sending a code: ${JSON.stringify(sent.body)}`);
  return waitForSignInCode(email);
}

// Signs in the way the app does: an emailed code, read from Mailhog.
async function signInWithCode(
  name: string,
  email: string,
  expected: KbAppRole,
  code?: string,
): Promise<Session & { accessToken: string }> {
  const verified = await auth('/signin/otp/email/verify', {
    email,
    otp: code ?? (await sendCode(email)),
  });
  const session = verified.body['session'] as
    | { accessToken: string }
    | undefined;
  if (verified.status !== 200 || !session) {
    throw new Error(
      `code sign-in as ${name} failed: HTTP ${verified.status} ${JSON.stringify(verified.body)}`,
    );
  }

  const claims = decodeClaims(session.accessToken);
  const allowedRoles = claims['x-hasura-allowed-roles'] as string[];
  const role = requestRole({ roles: ROLES, allowedRoles });
  assertEqual(role?.appRole, expected, `${name} app role`);

  return {
    name,
    persona: expected,
    accessToken: session.accessToken,
    userId: claims['x-hasura-user-id'] as string,
    headers: {
      authorization: `Bearer ${session.accessToken}`,
      'x-hasura-role': role?.role ?? '',
    },
  };
}

async function usersLike(pattern: string): Promise<
  {
    id: string;
    email: string;
    defaultRole: string;
    roles: { role: string }[];
  }[]
> {
  const { users } = await data<{
    users: {
      id: string;
      email: string;
      defaultRole: string;
      roles: { role: string }[];
    }[];
  }>(
    admin,
    `query CheckUsers($pattern: citext!) {
      users(where: { email: { _like: $pattern } }) { id email defaultRole roles { role } }
    }`,
    { pattern },
  );
  return users;
}

async function removeUsers(pattern: string): Promise<void> {
  const ids = (await usersLike(pattern)).map((u) => u.id);
  await data(
    admin,
    `mutation RemoveCheckUsers($ids: [uuid!]!) {
      delete_page_feedback(where: { user_id: { _in: $ids } }) { affected_rows }
      delete_userScopes(where: { user_id: { _in: $ids } }) { affected_rows }
      deleteUsers(where: { id: { _in: $ids } }) { affected_rows }
    }`,
    { ids },
  );
}

// The app's reader and staff roles, which a deployment that maps every
// account to editor never hands out, still have metadata to check. Accounts
// with those roles are created here and then sign in with a code like anyone.
async function createUser(
  email: string,
  roles: string[],
  scopes: string[],
): Promise<void> {
  const { insertUser } = await data<{ insertUser: { id: string } }>(
    admin,
    `mutation CreateCheckUser($email: citext!, $roles: [authUserRoles_insert_input!]!) {
      insertUser(object: {
        email: $email, locale: "en", defaultRole: "reader", emailVerified: true,
        roles: { data: $roles }
      }) { id }
    }`,
    { email, roles: roles.map((role) => ({ role })) },
  );
  if (scopes.length > 0) {
    await data(
      admin,
      `mutation GrantScopes($objects: [userScopes_insert_input!]!) {
        insert_userScopes(objects: $objects) { affected_rows }
      }`,
      {
        objects: scopes.map((scope_id) => ({
          user_id: insertUser.id,
          scope_id,
        })),
      },
    );
  }
}

const PAGE_FIELDS = 'id slug status visibility scope_id category { slug }';

async function snapshot() {
  return data<{
    pages: Page[];
    categories: Category[];
    page_sources: { id: string; page_id: string }[];
    userScopes: { user_id: string; scope_id: string }[];
  }>(
    admin,
    `query Snapshot {
      pages { ${PAGE_FIELDS} }
      categories { id slug visibility scope_id }
      page_sources { id page_id }
      userScopes { user_id scope_id }
    }`,
  );
}

const sorted = (ids: string[]): string[] => [...ids].sort();
const pageRef = (p: Page): string => `${p.category.slug}/${p.slug}`;

await removeUsers(`${CHECK_PREFIX}%`);
await data(
  admin,
  `mutation Cleanup($slug: String!) {
    delete_categories(where: { slug: { _eq: $slug } }) { affected_rows }
  }`,
  { slug: CHECK_CATEGORY },
);

const anonymous: Session = {
  name: 'anonymous',
  persona: 'public',
  userId: null,
  headers: {},
};

const editorEmail = address('editor');
let signedInEditor: Session | undefined;

await check('auth: a first code sign-in creates an editor', async () => {
  assertEqual(await usersLike(editorEmail), [], 'accounts before sign-in');
  const code = await sendCode(editorEmail);

  const wrong = await auth('/signin/otp/email/verify', {
    email: editorEmail,
    otp: code === '000000' ? '111111' : '000000',
  });
  assertEqual(
    [wrong.status, wrong.body['error']],
    [400, 'invalid-otp'],
    'a wrong code',
  );

  signedInEditor = await signInWithCode('editor', editorEmail, 'editor', code);
  const [account] = await usersLike(editorEmail);
  assertEqual(account?.defaultRole, 'editor', 'default role');
  assertEqual(
    sorted(account?.roles.map((r) => r.role) ?? []),
    ['editor', 'me'],
    'roles',
  );
});

await check('auth: an address outside the domain gets no code', async () => {
  const outsider = address('outsider', `outside-${DOMAIN}`);
  const sent = await auth('/signin/otp/email', { email: outsider });
  assertEqual(
    [sent.status, sent.body['error']],
    [401, 'invalid-email-password'],
    'sending a code',
  );
  await new Promise((resolve) => setTimeout(resolve, 1000));
  assertEqual((await messagesTo(outsider)).length, 0, 'emails sent');
  assertEqual(await usersLike(outsider), [], 'accounts created');
});

async function storesPassword(email: string): Promise<boolean> {
  const { users } = await data<{ users: { passwordHash: string | null }[] }>(
    admin,
    `query PasswordHash($email: citext!) {
      users(where: { email: { _eq: $email } }) { passwordHash }
    }`,
    { email },
  );
  assertEqual(users.length, 1, `accounts for ${email}`);
  return (users[0]?.passwordHash ?? null) !== null;
}

// Someone signs up an unused address in the domain with a password. Once the
// owner signs in by code, which verifies the address, that password must still
// not sign in: the database never keeps a password hash.
await check('auth: a password set by someone else never signs in', async () => {
  const email = address('password');
  const password = `${RUN}-not-a-real-password`;
  const signedUp = await auth('/signup/email-password', { email, password });
  assertEqual(signedUp.status, 200, 'sign-up status');
  assertEqual(signedUp.body['session'] ?? null, null, 'sign-up session');
  assertEqual(
    await storesPassword(email),
    false,
    'stores a password after sign-up',
  );
  const unverified = await auth('/signin/email-password', {
    email,
    password,
  });
  assertEqual(
    [unverified.status, unverified.body['error']],
    [401, 'unverified-user'],
    'password sign-in before the owner signs in',
  );

  const owner = await signInWithCode('owner', email, 'editor');
  const verified = await auth('/signin/email-password', { email, password });
  assertEqual(
    [verified.status, verified.body['error']],
    [401, 'invalid-email-password'],
    'password sign-in after the owner signs in',
  );

  const newPassword = `${RUN}-another-password`;
  const changed = await auth(
    '/user/password',
    { newPassword },
    { authorization: `Bearer ${owner.accessToken}` },
  );
  assertEqual(changed.status, 200, 'password change status');
  assertEqual(
    await storesPassword(email),
    false,
    'stores a password after a change',
  );
  const afterChange = await auth('/signin/email-password', {
    email,
    password: newPassword,
  });
  assertEqual(
    [afterChange.status, afterChange.body['error']],
    [401, 'invalid-email-password'],
    'password sign-in after a change',
  );
});

if (!signedInEditor) {
  console.error('The editor could not sign in; the other checks need it.');
  await removeUsers(`${CHECK_PREFIX}%-${RUN}@%`);
  process.exit(1);
}
const editor: Session = signedInEditor;

await createUser(address('reader'), ['reader', 'me'], []);
await createUser(address('pro'), ['reader', 'me'], ['pro']);
await createUser(address('staff'), ['reader', 'me', 'staff'], []);
const reader = await signInWithCode(
  'reader without the scope',
  address('reader'),
  'reader',
);
const pro = await signInWithCode(
  'reader with the pro scope',
  address('pro'),
  'reader',
);
const staff = await signInWithCode('staff', address('staff'), 'staff');
const sessions = [anonymous, reader, pro, staff, editor];

const base = await snapshot();
const pageById = new Map(base.pages.map((p) => [p.id, p]));

function scopesOf(session: Session): Set<string> {
  return new Set(
    base.userScopes
      .filter((g) => g.user_id === session.userId)
      .map((g) => g.scope_id),
  );
}

function expectedPages(session: Session): Page[] {
  return base.pages.filter((p) =>
    canReadPage(session.persona, p, scopesOf(session)),
  );
}

const EXPECTED_REFS: Record<string, { sees: string[]; hidden: string[] }> = {
  anonymous: {
    sees: ['getting-started/welcome', 'getting-started/writing-pages'],
    hidden: [
      'guides/visibility-levels',
      'guides/scoped-pages',
      'guides/editing-access',
      'operations/restoring-a-page',
      'getting-started/page-templates',
    ],
  },
  'reader without the scope': {
    sees: ['getting-started/welcome', 'guides/visibility-levels'],
    hidden: [
      'guides/scoped-pages',
      'guides/editing-access',
      'operations/restoring-a-page',
      'getting-started/page-templates',
    ],
  },
  'reader with the pro scope': {
    sees: ['guides/visibility-levels', 'guides/scoped-pages'],
    hidden: [
      'guides/editing-access',
      'operations/restoring-a-page',
      'getting-started/page-templates',
    ],
  },
  staff: {
    sees: [
      'guides/scoped-pages',
      'guides/editing-access',
      'operations/restoring-a-page',
    ],
    hidden: ['getting-started/page-templates'],
  },
  editor: {
    sees: ['operations/restoring-a-page', 'getting-started/page-templates'],
    hidden: [],
  },
};

for (const session of sessions) {
  const scopes = scopesOf(session);

  await check(`${session.name}: pages match the visibility rules`, async () => {
    const { pages } = await data<{ pages: Page[] }>(
      session.headers,
      `query Pages { pages { ${PAGE_FIELDS} } }`,
    );
    assertEqual(
      sorted(pages.map((p) => p.id)),
      sorted(expectedPages(session).map((p) => p.id)),
      'page ids',
    );

    const refs = new Set(pages.map(pageRef));
    const expected = EXPECTED_REFS[session.name];
    assert(expected !== undefined, `no expected pages for ${session.name}`);
    for (const ref of expected.sees) {
      assert(refs.has(ref), `expected to see ${ref}`);
    }
    for (const ref of expected.hidden) {
      assert(!refs.has(ref), `expected ${ref} to be hidden`);
    }
    if (session.persona !== 'editor') {
      assert(
        pages.every((p) => p.status === 'published'),
        'a draft is visible',
      );
    }
  });

  await check(
    `${session.name}: categories match the visibility rules`,
    async () => {
      const { categories } = await data<{ categories: Category[] }>(
        session.headers,
        'query Categories { categories { id slug visibility scope_id } }',
      );
      assertEqual(
        sorted(categories.map((c) => c.id)),
        sorted(
          base.categories
            .filter((c) => canReadCategory(session.persona, c, scopes))
            .map((c) => c.id),
        ),
        'category ids',
      );
      assert(categories.length > 0, 'no categories visible');
    },
  );

  await check(`${session.name}: page sources follow their page`, async () => {
    const { page_sources } = await data<{ page_sources: { id: string }[] }>(
      session.headers,
      'query Sources { page_sources { id } }',
    );
    const visible = new Set(expectedPages(session).map((p) => p.id));
    assertEqual(
      sorted(page_sources.map((s) => s.id)),
      sorted(
        base.page_sources
          .filter((s) => visible.has(s.page_id))
          .map((s) => s.id),
      ),
      'page source ids',
    );
  });

  await check(
    `${session.name}: search_pages returns only visible pages`,
    async () => {
      for (const q of ['page', 'scope', 'draft']) {
        const query = `query Search($q: String!) { search_pages(args: { q: $q }) { id } }`;
        const all = await data<{ search_pages: { id: string }[] }>(
          admin,
          query,
          {
            q,
          },
        );
        assert(all.search_pages.length > 0, `search "${q}" found nothing`);
        const mine = await data<{ search_pages: { id: string }[] }>(
          session.headers,
          query,
          { q },
        );
        const expected = all.search_pages
          .map((p) => pageById.get(p.id))
          .filter(
            (p): p is Page =>
              p !== undefined && canReadPage(session.persona, p, scopes),
          );
        assertEqual(
          mine.search_pages.map((p) => p.id),
          expected.map((p) => p.id),
          `search "${q}"`,
        );
      }
    },
  );

  await check(`${session.name}: reads the site title`, async () => {
    const { settings } = await data<{ settings: { site_title: string }[] }>(
      session.headers,
      'query Settings { settings { site_title } }',
    );
    assertEqual(
      settings.map((s) => s.site_title),
      ['Knowledge base'],
      'site title',
    );
  });

  await check(`${session.name}: scopes and userScopes`, async () => {
    const query =
      'query Scopes { scopes { id name } userScopes { user_id scope_id } }';
    if (session.persona === 'public') {
      await denied(session.headers, query);
      return;
    }
    const result = await data<{
      scopes: { id: string; name: string }[];
      userScopes: { user_id: string; scope_id: string }[];
    }>(session.headers, query);
    assertEqual(result.scopes, [{ id: 'pro', name: 'Pro' }], 'scopes');
    const expected =
      session.persona === 'editor'
        ? base.userScopes
        : base.userScopes.filter((g) => g.user_id === session.userId);
    assertEqual(
      sorted(result.userScopes.map((g) => `${g.user_id}:${g.scope_id}`)),
      sorted(expected.map((g) => `${g.user_id}:${g.scope_id}`)),
      'userScopes',
    );
  });
}

const welcome = base.pages.find(
  (p) => pageRef(p) === 'getting-started/welcome',
);
assert(welcome !== undefined, 'getting-started/welcome is not loaded');

const INSERT_FEEDBACK = `mutation Feedback($pageId: uuid!, $comment: String) {
  insert_page_feedback_one(object: { page_id: $pageId, helpful: true, comment: $comment }) { id user_id }
}`;
const feedbackIds = new Map<string, string>();

await check('anonymous: cannot leave feedback', async () => {
  await denied(anonymous.headers, INSERT_FEEDBACK, { pageId: welcome.id });
});

for (const session of [reader, pro, staff, editor]) {
  await check(`${session.name}: leaves feedback as themselves`, async () => {
    const { insert_page_feedback_one: row } = await data<{
      insert_page_feedback_one: { id: string; user_id: string };
    }>(session.headers, INSERT_FEEDBACK, {
      pageId: welcome.id,
      comment: session.name,
    });
    assertEqual(row.user_id, session.userId, 'feedback user_id');
    feedbackIds.set(session.name, row.id);
  });
}

await check('reader: cannot set user_id on feedback', async () => {
  await denied(
    reader.headers,
    `mutation Spoof($pageId: uuid!, $userId: uuid!) {
      insert_page_feedback_one(object: { page_id: $pageId, helpful: false, user_id: $userId }) { id }
    }`,
    { pageId: welcome.id, userId: editor.userId },
  );
});

for (const session of [reader, pro, staff]) {
  await check(`${session.name}: reads only their own feedback`, async () => {
    const { page_feedback } = await data<{
      page_feedback: { user_id: string }[];
    }>(session.headers, 'query Feedback { page_feedback { user_id } }');
    assertEqual(
      page_feedback.map((f) => f.user_id),
      [session.userId],
      'feedback authors',
    );
    await denied(
      session.headers,
      'query Count { page_feedback_aggregate { aggregate { count } } }',
    );
  });
}

await check('reader: updates only their own feedback', async () => {
  const query = `mutation Update($id: uuid!) {
    update_page_feedback(where: { id: { _eq: $id } }, _set: { helpful: false }) { affected_rows }
  }`;
  const own = await data<{ update_page_feedback: { affected_rows: number } }>(
    reader.headers,
    query,
    { id: feedbackIds.get(reader.name) },
  );
  assertEqual(own.update_page_feedback.affected_rows, 1, 'own feedback');
  const other = await data<{ update_page_feedback: { affected_rows: number } }>(
    reader.headers,
    query,
    { id: feedbackIds.get(editor.name) },
  );
  assertEqual(other.update_page_feedback.affected_rows, 0, "editor's feedback");
});

await check('editor: reads all feedback with aggregates', async () => {
  const result = await data<{
    page_feedback: { id: string }[];
    page_feedback_aggregate: { aggregate: { count: number } };
  }>(
    editor.headers,
    `query AllFeedback($ids: [uuid!]!) {
      page_feedback(where: { id: { _in: $ids } }) { id }
      page_feedback_aggregate { aggregate { count } }
    }`,
    { ids: [...feedbackIds.values()] },
  );
  assertEqual(
    sorted(result.page_feedback.map((f) => f.id)),
    sorted([...feedbackIds.values()]),
    'feedback ids',
  );
  assert(
    result.page_feedback_aggregate.aggregate.count >= feedbackIds.size,
    'aggregate count is too low',
  );
});

for (const session of [anonymous, reader, staff]) {
  await check(`${session.name}: cannot write categories or pages`, async () => {
    await denied(
      session.headers,
      `mutation Category($slug: String!) {
        insert_categories_one(object: { slug: $slug, title: "Nope", visibility: public }) { id }
      }`,
      { slug: CHECK_CATEGORY },
    );
    await denied(
      session.headers,
      `mutation Page($id: uuid!) {
        update_pages_by_pk(pk_columns: { id: $id }, _set: { title: "Nope" }) { id }
      }`,
      { id: welcome.id },
    );
  });
}

async function visibleRefs(session: Session): Promise<{
  pages: Set<string>;
  categories: Set<string>;
  sources: Set<string>;
}> {
  const result = await data<{
    pages: Page[];
    categories: { slug: string }[];
    page_sources: { ref: string }[];
  }>(
    session.headers,
    `query Visible($slug: String!) {
      pages(where: { category: { slug: { _eq: $slug } } }) { ${PAGE_FIELDS} }
      categories(where: { slug: { _eq: $slug } }) { slug }
      page_sources(where: { page: { category: { slug: { _eq: $slug } } } }) { ref }
    }`,
    { slug: CHECK_CATEGORY },
  );
  return {
    pages: new Set(result.pages.map(pageRef)),
    categories: new Set(result.categories.map((c) => c.slug)),
    sources: new Set(result.page_sources.map((s) => s.ref)),
  };
}

const PAGE_REF = `${CHECK_CATEGORY}/scoped-page`;

await check('editor: creates, publishes, edits and deletes', async () => {
  const { insert_categories_one: category } = await data<{
    insert_categories_one: { id: string };
  }>(
    editor.headers,
    `mutation Category($slug: String!) {
      insert_categories_one(object: {
        slug: $slug, title: "Permissions check", visibility: external, scope_id: "pro"
      }) { id }
    }`,
    { slug: CHECK_CATEGORY },
  );

  const { insert_pages_one: page } = await data<{
    insert_pages_one: { id: string; author_id: string; published_at: null };
  }>(
    editor.headers,
    `mutation Page($categoryId: uuid!) {
      insert_pages_one(object: {
        category_id: $categoryId, slug: "scoped-page", title: "Scoped page",
        body_md: "Only for the Pro scope.", visibility: external, scope_id: "pro", status: "draft"
      }) { id author_id published_at }
    }`,
    { categoryId: category.id },
  );
  assertEqual(page.author_id, editor.userId, 'author_id');
  assertEqual(page.published_at, null, 'published_at of a draft');

  await data(
    editor.headers,
    `mutation Source($pageId: uuid!) {
      insert_page_sources_one(object: { page_id: $pageId, kind: "manual", ref: "permissions-check" }) { id }
    }`,
    { pageId: page.id },
  );

  const draft = await visibleRefs(pro);
  assert(!draft.pages.has(PAGE_REF), 'pro reader sees the draft');
  assert(
    draft.categories.has(CHECK_CATEGORY),
    'pro reader misses the category',
  );
  assert(
    (await visibleRefs(editor)).pages.has(PAGE_REF),
    'editor misses the draft',
  );

  const { update_pages_by_pk: published } = await data<{
    update_pages_by_pk: { published_at: string | null; updated_by: string };
  }>(
    editor.headers,
    `mutation Publish($id: uuid!) {
      update_pages_by_pk(pk_columns: { id: $id }, _set: { status: "published" }) { published_at updated_by }
    }`,
    { id: page.id },
  );
  assert(published.published_at !== null, 'publishing set no published_at');
  assertEqual(published.updated_by, editor.userId, 'updated_by');

  const expectations: [Session, boolean][] = [
    [anonymous, false],
    [reader, false],
    [pro, true],
    [staff, true],
    [editor, true],
  ];
  for (const [session, sees] of expectations) {
    const visible = await visibleRefs(session);
    assertEqual(
      visible.pages.has(PAGE_REF),
      sees,
      `${session.name} sees the page`,
    );
    assertEqual(
      visible.categories.has(CHECK_CATEGORY),
      sees,
      `${session.name} sees the category`,
    );
    assertEqual(
      visible.sources.has('permissions-check'),
      sees,
      `${session.name} sees the page source`,
    );
  }

  await data(
    editor.headers,
    `mutation Edit($id: uuid!) {
      update_pages_by_pk(pk_columns: { id: $id }, _set: { title: "Scoped page, edited" }) { id }
      update_page_sources(where: { page_id: { _eq: $id } }, _set: { ref: "permissions-check-edited" }) { affected_rows }
    }`,
    { id: page.id },
  );

  const deleted = await data<{
    delete_pages_by_pk: { id: string } | null;
    delete_categories_by_pk: { id: string } | null;
  }>(
    editor.headers,
    `mutation Delete($pageId: uuid!, $categoryId: uuid!) {
      delete_pages_by_pk(id: $pageId) { id }
      delete_categories_by_pk(id: $categoryId) { id }
    }`,
    { pageId: page.id, categoryId: category.id },
  );
  assert(deleted.delete_pages_by_pk !== null, 'the page was not deleted');
  assert(
    deleted.delete_categories_by_pk !== null,
    'the category was not deleted',
  );
});

await data(
  admin,
  `mutation Cleanup($ids: [uuid!]!, $slug: String!) {
    delete_page_feedback(where: { id: { _in: $ids } }) { affected_rows }
    delete_categories(where: { slug: { _eq: $slug } }) { affected_rows }
  }`,
  { ids: [...feedbackIds.values()], slug: CHECK_CATEGORY },
);
await removeUsers(`${CHECK_PREFIX}%-${RUN}@%`);

if (failures.length > 0) {
  console.error(`${failures.length} permission check(s) failed.`);
  process.exit(1);
}
console.info('Every permission check passed.');
