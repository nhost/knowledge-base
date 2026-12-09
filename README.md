# Knowledge base

A knowledge base app on Nhost: categories and pages in Markdown, search,
"was this helpful" feedback, and an editor for drafting and publishing. Pages
are living documents. They live in the deployment's database, the app reads
them at runtime, and editors change them in the app; nothing is generated at
build time.

The repository holds the app only. A deployment's pages, site title and URLs
come from its own database and configuration, never from Git.

## Layout

| Path | Contents |
| --- | --- |
| `nhost/` | `nhost.toml`, migrations, metadata, local seeds and the local overlay |
| `frontend/` | The reading and editing UI, a Vite and React single-page app |
| `shared/` | The runtime config and content bundle schemas the app and scripts share |
| `scripts/` | Local secrets, the content compiler and loader, seeding and stack checks |
| `samples/` | Generic sample pages for local development and tests |
| `content/` | Ignored. Put a deployment's real pages here; `make check` fails if Git tracks anything in it |

## Access model

Every category and page has a visibility level, and may have a scope:

| Role | Reads | Writes |
| --- | --- | --- |
| `public` (not signed in) | Published public pages | Nothing |
| `reader` | Published public and external pages, within their scopes | Their own feedback |
| `staff` | Every published page | Their own feedback |
| `editor` | Everything, drafts included | Categories, pages and sources, and their own feedback |

A page is never less restricted than its category.

People sign in with a one-time code that Auth emails them, and only addresses
in the domain set by the `AUTH_EMAIL_DOMAIN` secret can get one. A first sign-in
creates the account, and Auth gives every account `editor` and `me`, so anyone
signed in edits and visitors read published public pages. `reader` and `staff`
stay in the metadata for deployments whose `config.json` maps other roles to
them.

Passwords are disabled in the database. Auth has no switch for password sign-up
alone, and turning sign-up off would also stop a first code sign-in from
creating the account. Left alone, anyone could sign up an unused address in the
domain with a password, and once its owner signed in by code, which verifies
the address, that password would sign in as the owner. The
`1797000000010_kb_no_password_hashes` migration adds a trigger that clears
`auth.users.password_hash` on every insert and update, so no password is ever
stored and password sign-in always fails. `nhost.toml` also requires a verified
address for password sign-in, so a password sign-up gets no session.

## Local setup

Requirements: Node 24, pnpm 12, Docker and the Nhost CLI.

```sh
make install          # pnpm install
make up               # write .secrets, start the stack
make seed             # roles, the pro scope and the site title
make load-content     # load samples/ into the database
make frontend         # http://localhost:4200
```

`make up` writes `.secrets` (ignored) from `.secrets.example` and generates
an RS256 key pair on its first run. `nhost up` applies seeds only on a
project's first start, so `make seed` applies them itself; seeds and content
loads are idempotent.

`nhost.toml` is what a cloud project gets: Hasura's dev mode and console are
off. `nhost up` applies `nhost/overlays/local.json` on top of it locally, which
turns both on, raises Auth's brute-force and email limits so the permission
check can run several times in a row, and names Mailhog as the SMTP server,
which Nhost requires before the email limit can change.

### Ports

| Service | Port |
| --- | --- |
| Backend (`nhost --project-name knowledge-base`) | 9543 |
| Postgres | 5437 |
| Frontend | 4200 |

### Signing in locally

`.secrets` sets `AUTH_EMAIL_DOMAIN` to `example.com` and `APP_URL`, where
Auth redirects to, to `http://localhost:4200`. Sign in with any
`@example.com` address and read the code in Mailhog at
<https://local.mailhog.local.nhost.run:9543>. The seeds create no accounts.

## Commands

| Target | What it does |
| --- | --- |
| `check` | Biome, type checks, tests and the `content/` guard; needs no stack |
| `up`, `down` | Start the local stack, or stop it and delete its volumes |
| `seed` | Apply `nhost/seeds/default/*.sql` to the running stack: roles, the `pro` scope and the site title |
| `content` | Compile `CONTENT` (default `samples`) into its `bundle.json` |
| `load-content` | Load `CONTENT` (default `samples`) into the running stack |
| `check-metadata` | Fail when Hasura reports inconsistent metadata |
| `check-permissions` | Sign in with emailed codes read from Mailhog, check that other domains get no code and that a password never signs in, and check what anonymous visitors and every role read and write; needs `seed` and the samples loaded |
| `frontend` | Start the frontend dev server on 4200 |

`make help` lists every target.

`seed`, `load-content` and `check-metadata` target another project's Hasura
when `KB_HASURA_URL` is set, for example
`https://<subdomain>.hasura.<region>.nhost.run`, with that project's admin
secret in `HASURA_GRAPHQL_ADMIN_SECRET`; they never send the local secret
there, and they print the Hasura host they target before writing.
`check-permissions` and `pnpm -C frontend schema` run against the local stack
only and refuse to start while `KB_HASURA_URL` is set.

## Content folders

A content folder holds one bundle:

- `index.yaml` with the bundle's `id`, `title` and `contractVersion`, and the
  categories in order, each with `slug`, `title`, `description`,
  `visibility`, an optional `scopeId` and its page slugs in order.
- `<category>/<page>.md` for each page; the file name is the page slug. Front
  matter takes `title`, `summary`, `kind`, `visibility`, `scopeId`, `status`
  (`published` by default) and `sources`; any other key fails the build. The
  body must not start with a level-1 heading.

Loading a folder upserts its categories and pages by slug and replaces their
sources; pages added in the editor are kept. To load your own pages:

```sh
make load-content CONTENT=content/my-pages
```

## Frontend

The app fetches `/config.json` at startup and validates it with
`KbRuntimeConfigSchema` from `shared/src/kbRuntime.ts`. The committed
`frontend/public/config.json` points at the local stack:

| Field | Use |
| --- | --- |
| `mode` | `standalone` with this project's Auth, or `companion` with another app's |
| `graphqlUrl` | The GraphQL endpoint |
| `authUrl` | The Auth service users sign in with |
| `siteTitle` | Header, home page and document title |
| `roles` | The request roles that act as each app role |
| `signIn` | `method` is `email-code`; the optional `emailDomain` is shown on the sign-in page, which refuses other addresses before asking Auth |

`pnpm -C frontend build` runs `frontend/scripts/write-config.ts` after Vite.
When any of `KB_GRAPHQL_URL`, `KB_AUTH_URL`, `KB_SITE_TITLE` or
`KB_EMAIL_DOMAIN` is set, it replaces `dist/config.json` with a standalone,
email-code config built from them and validated with the same schema; the
first three are then required. Without them, `dist/config.json` stays the
committed local one.

Every GraphQL operation is a named document in `frontend/src/graphql/` and is
validated against per-role schema snapshots in `frontend/schema/`. After
changing the metadata, regenerate them from the running stack with
`pnpm -C frontend schema`.

## Deploying your own

1. Create an Nhost project. Before connecting it to your fork, add two
   secrets besides the ones Nhost creates: `AUTH_EMAIL_DOMAIN`, the one
   domain whose addresses can sign in, and `APP_URL`, your frontend's URL,
   which Auth redirects to. A deployment fails to render `nhost.toml` while
   either is missing. Without custom SMTP settings, Auth sends at most 10
   emails an hour for the whole project, codes included.
2. Connect the project to your fork. The Nhost GitHub integration applies
   `nhost.toml`, the migrations and the metadata on every push; the overlay is
   local only, so the project runs without dev mode or the console. The
   service versions in `nhost.toml` replace the project's, and Storage does
   not start on a version older than its schema, so if a new project starts
   on newer versions, raise them in `nhost.toml` rather than lower the project.
3. Deploy `frontend/` to Vercel with `frontend` as the root directory.
   `frontend/vercel.json` builds with `write-config.ts --require`, which fails
   the build unless `KB_GRAPHQL_URL`, `KB_AUTH_URL` and `KB_SITE_TITLE` are
   set, and rewrites every path that is not a file to `index.html`. Set those
   three and `KB_EMAIL_DOMAIN` as environment variables on the Vercel project.
   On another host, build with the same variables and serve `dist/` as a
   single-page app.
4. Seeds are not applied to cloud projects. After the first deploy, add the
   roles and the `pro` scope and load your pages from the ignored `content/`
   folder:

   ```sh
   (
     export KB_HASURA_URL=https://<subdomain>.hasura.<region>.nhost.run
     export HASURA_GRAPHQL_ADMIN_SECRET=<the project's admin secret>
     make content seed load-content check-metadata CONTENT=content
   )
   ```

   The subshell keeps both variables out of your shell, so a later local
   `make seed` or `make load-content` cannot write to the cloud project.

   Or write the pages in the editor.
5. Everyone who signs in is an editor.
