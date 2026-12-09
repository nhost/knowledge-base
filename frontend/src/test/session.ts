export const SESSION_USER_ID = '00000000-0000-4000-8000-000000000003';

function base64Url(value: unknown): string {
  return btoa(JSON.stringify(value))
    .replace(/=+$/, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

export function storeSession() {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const claims = {
    sub: SESSION_USER_ID,
    'https://hasura.io/jwt/claims': {
      'x-hasura-allowed-roles': ['reader', 'editor'],
      'x-hasura-default-role': 'reader',
      'x-hasura-user-id': SESSION_USER_ID,
    },
  };
  const accessToken = [
    base64Url({ alg: 'none' }),
    base64Url({ ...claims, exp }),
    'signature',
  ].join('.');
  localStorage.setItem(
    'nhostSession',
    JSON.stringify({
      accessToken,
      accessTokenExpiresIn: 3600,
      refreshToken: 'refresh',
      refreshTokenId: 'refresh-id',
      user: { id: SESSION_USER_ID, email: 'e@example.com' },
      decodedToken: { ...claims, exp: exp * 1000 },
    }),
  );
  return accessToken;
}
