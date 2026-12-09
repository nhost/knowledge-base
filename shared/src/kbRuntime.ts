import { z } from 'zod';
import { RoleNameSchema } from './schemas.ts';

export const KB_RUNTIME_CONFIG_PATH = '/config.json';

export const KbModeSchema = z.enum(['standalone', 'companion']);
export type KbMode = z.infer<typeof KbModeSchema>;

// The app's signed-in roles, most capable first. Anonymous requests use
// `public`, which is never mapped.
export const KB_APP_ROLES = ['editor', 'staff', 'reader'] as const;
export const KbAppRoleSchema = z.enum(KB_APP_ROLES);
export type KbAppRole = z.infer<typeof KbAppRoleSchema>;

// The request roles that act as each app role: the app role itself standalone,
// another Auth service's role names in companion mode.
export const KbRolesSchema = z.object({
  editor: z.array(RoleNameSchema),
  staff: z.array(RoleNameSchema),
  reader: z.array(RoleNameSchema),
});
export type KbRoles = z.infer<typeof KbRolesSchema>;

// `email-code`: Auth emails a one-time code that the user types in.
export const KbSignInMethodSchema = z.enum(['email-code']);
export type KbSignInMethod = z.infer<typeof KbSignInMethodSchema>;

// `emailDomain` only shapes the sign-in page; Auth's allowed email domains
// are what actually refuse other addresses.
export const KbSignInSchema = z.object({
  method: KbSignInMethodSchema,
  emailDomain: z.hostname().toLowerCase().optional(),
});
export type KbSignIn = z.infer<typeof KbSignInSchema>;

export const KbRuntimeConfigSchema = z.object({
  mode: KbModeSchema,
  graphqlUrl: z.url(),
  authUrl: z.url(),
  siteTitle: z.string().min(1),
  roles: KbRolesSchema,
  signIn: KbSignInSchema,
});
export type KbRuntimeConfig = z.infer<typeof KbRuntimeConfigSchema>;

export function parseKbRuntimeConfig(value: unknown): KbRuntimeConfig {
  return KbRuntimeConfigSchema.parse(value);
}

export async function loadKbRuntimeConfig(
  fetchImpl: typeof fetch = fetch,
  url: string = KB_RUNTIME_CONFIG_PATH,
): Promise<KbRuntimeConfig> {
  const response = await fetchImpl(url, { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`Could not load ${url}: HTTP ${response.status}`);
  }
  return parseKbRuntimeConfig(await response.json());
}

// Whether Auth would accept the address for the configured domain, compared
// the way Auth compares it: the whole domain, ignoring case.
export function emailInDomain(email: string, domain: string): boolean {
  const parts = email.trim().split('@');
  return parts.length === 2 && parts[1]?.toLowerCase() === domain.toLowerCase();
}

export interface RequestRoleInput {
  roles: KbRoles;
  allowedRoles: readonly string[];
}

export interface RequestRole {
  appRole: KbAppRole;
  role: string;
}

// The x-hasura-role a signed-in user's requests carry: the first allowed role
// mapped to the most capable app role. Null when none of the allowed roles is
// mapped, in which case the user reads as anonymous.
export function requestRole({
  roles,
  allowedRoles,
}: RequestRoleInput): RequestRole | null {
  for (const appRole of KB_APP_ROLES) {
    const role = roles[appRole].find((r) => allowedRoles.includes(r));
    if (role) {
      return { appRole, role };
    }
  }
  return null;
}
