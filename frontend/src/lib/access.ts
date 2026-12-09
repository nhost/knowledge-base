import {
  type KbAppRole,
  type KbRoles,
  requestRole,
} from '@knowledge-base/shared/kb-runtime';
import type { StoredSession } from '@nhost/nhost-js/session';

const HASURA_CLAIMS = 'https://hasura.io/jwt/claims';

export interface Access {
  appRole: KbAppRole;
  role: string;
  userId: string;
}

function stringList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

export function allowedRolesOf(session: StoredSession): string[] {
  const claims = session.decodedToken?.[HASURA_CLAIMS];
  return stringList(claims?.['x-hasura-allowed-roles']);
}

// Null when the session's roles map to no app role: the user then reads as
// anonymous.
export function accessFor(
  roles: KbRoles,
  session: StoredSession | null,
): Access | null {
  if (!session) {
    return null;
  }
  const chosen = requestRole({
    roles,
    allowedRoles: allowedRolesOf(session),
  });
  const claims = session.decodedToken?.[HASURA_CLAIMS];
  const claimedId = claims?.['x-hasura-user-id'];
  const userId =
    typeof claimedId === 'string' ? claimedId : (session.user?.id ?? '');
  return chosen && userId ? { ...chosen, userId } : null;
}
