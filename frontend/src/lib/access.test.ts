import type { KbRoles } from '@knowledge-base/shared/kb-runtime';
import type { StoredSession } from '@nhost/nhost-js/session';
import { describe, expect, it } from 'vitest';
import { accessFor } from './access';

const STANDALONE: KbRoles = {
  editor: ['editor'],
  staff: ['staff'],
  reader: ['reader'],
};

const MAPPED: KbRoles = {
  editor: ['admin'],
  staff: ['admin'],
  reader: ['customer'],
};

const USER_ID = '00000000-0000-4000-8000-00000000000a';

function session(allowedRoles: string[], defaultRole = 'reader') {
  return {
    user: { id: USER_ID },
    decodedToken: {
      'https://hasura.io/jwt/claims': {
        'x-hasura-allowed-roles': allowedRoles,
        'x-hasura-default-role': defaultRole,
        'x-hasura-user-id': USER_ID,
      },
    },
  } as unknown as StoredSession;
}

describe('accessFor', () => {
  it('is null without a session', () => {
    expect(accessFor(STANDALONE, null)).toBeNull();
  });

  it('requests the most capable mapped role, not the default role', () => {
    expect(
      accessFor(STANDALONE, session(['reader', 'me', 'editor'], 'reader')),
    ).toEqual({ appRole: 'editor', role: 'editor', userId: USER_ID });
  });

  it('gives a plain reader the reader role', () => {
    expect(accessFor(STANDALONE, session(['reader', 'me']))).toEqual({
      appRole: 'reader',
      role: 'reader',
      userId: USER_ID,
    });
  });

  it('maps other role names through config.json', () => {
    expect(accessFor(MAPPED, session(['customer', 'admin']))).toEqual({
      appRole: 'editor',
      role: 'admin',
      userId: USER_ID,
    });
    expect(accessFor(MAPPED, session(['customer']))).toEqual({
      appRole: 'reader',
      role: 'customer',
      userId: USER_ID,
    });
  });

  it('is null when no allowed role is mapped, so the user reads as anonymous', () => {
    expect(accessFor(MAPPED, session(['reader', 'me']))).toBeNull();
  });

  it('skips app roles nobody acts as', () => {
    const roles: KbRoles = { editor: [], staff: ['admin'], reader: ['user'] };
    expect(accessFor(roles, session(['user', 'admin']))?.appRole).toBe('staff');
  });
});
