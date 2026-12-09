import type { KbRuntimeConfig } from '@knowledge-base/shared/kb-runtime';
import type { StoredSession } from '@nhost/nhost-js/session';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { Operation } from '@/graphql/operations';
import { type Access, accessFor } from './access';
import { type KbClient, runOperation } from './client';
import { errorMessage } from './errors';
import { signInErrorMessage } from './signIn';

export interface Viewer {
  signedIn: boolean;
  email: string | null;
  displayName: string | null;
  // Null for anonymous visitors and for users whose roles map to no app role.
  access: Access | null;
}

export interface Kb {
  config: KbRuntimeConfig;
  viewer: Viewer;
  request<TData, TVariables>(
    operation: Operation<TData, TVariables>,
    variables?: TVariables,
  ): Promise<TData>;
  // Emails a one-time code; Auth creates the account on a first sign-in.
  sendSignInCode(email: string): Promise<void>;
  verifySignInCode(email: string, code: string): Promise<void>;
  signOut(): Promise<void>;
}

export const KbContext = createContext<Kb | null>(null);

export function useKb(): Kb {
  const kb = useContext(KbContext);
  if (!kb) {
    throw new Error('useKb must be used inside a KbProvider.');
  }
  return kb;
}

export function viewerOf(
  config: KbRuntimeConfig,
  session: StoredSession | null,
): Viewer {
  return {
    signedIn: session !== null,
    email: session?.user?.email ?? null,
    displayName: session?.user?.displayName || null,
    access: accessFor(config.roles, session),
  };
}

export function KbProvider({
  client,
  children,
}: {
  client: KbClient;
  children: ReactNode;
}) {
  const { config, nhost } = client;
  // getUserSession parses storage on every call, so keep the session in state
  // and update it from the storage's change events.
  const [session, setSession] = useState<StoredSession | null>(() =>
    nhost.getUserSession(),
  );
  useEffect(() => {
    setSession(nhost.getUserSession());
    return nhost.sessionStorage.onChange(setSession);
  }, [nhost]);
  const current = useMemo(() => viewerOf(config, session), [config, session]);
  // A token refresh replaces the session; keep access stable across it so
  // mounted queries do not refetch.
  const { appRole, role, userId } = current.access ?? {};
  const access = useMemo<Access | null>(
    () => (appRole && role && userId ? { appRole, role, userId } : null),
    [appRole, role, userId],
  );
  const viewer = useMemo(() => ({ ...current, access }), [current, access]);

  const request = useCallback(
    <TData, TVariables>(
      operation: Operation<TData, TVariables>,
      variables?: TVariables,
    ) => runOperation(client, access, operation, variables),
    [client, access],
  );

  const emailDomain = config.signIn.emailDomain;

  const sendSignInCode = useCallback(
    async (email: string) => {
      try {
        await nhost.auth.signInOTPEmail({ email });
      } catch (err) {
        throw new Error(signInErrorMessage(err, emailDomain));
      }
    },
    [nhost, emailDomain],
  );

  const verifySignInCode = useCallback(
    async (email: string, code: string) => {
      const verified = await nhost.auth
        .verifySignInOTPEmail({ email, otp: code })
        .catch((err: unknown) => {
          throw new Error(signInErrorMessage(err, emailDomain));
        });
      if (!verified.body.session) {
        throw new Error('Sign-in did not return a session.');
      }
    },
    [nhost, emailDomain],
  );

  const signOut = useCallback(async () => {
    const current = nhost.getUserSession();
    if (current) {
      try {
        await nhost.auth.signOut({ refreshToken: current.refreshToken });
      } catch (err) {
        console.warn('Could not revoke the session:', errorMessage(err));
      }
    }
    nhost.clearSession();
  }, [nhost]);

  const kb = useMemo<Kb>(
    () => ({
      config,
      viewer,
      request,
      sendSignInCode,
      verifySignInCode,
      signOut,
    }),
    [config, viewer, request, sendSignInCode, verifySignInCode, signOut],
  );

  return <KbContext.Provider value={kb}>{children}</KbContext.Provider>;
}

export interface OperationState<TData> {
  data: TData | undefined;
  error: string | null;
  loading: boolean;
  reload: () => void;
}

export function useOperation<TData, TVariables>(
  operation: Operation<TData, TVariables>,
  variables?: TVariables,
  { skip = false }: { skip?: boolean } = {},
): OperationState<TData> {
  const { request } = useKb();
  const variablesKey = JSON.stringify(variables ?? null);
  const [nonce, setNonce] = useState(0);
  const lastKey = useRef<string | null>(null);
  const [state, setState] = useState<{
    data: TData | undefined;
    error: string | null;
    loading: boolean;
  }>({ data: undefined, error: null, loading: !skip });

  // biome-ignore lint/correctness/useExhaustiveDependencies: nonce triggers a reload
  useEffect(() => {
    if (skip) {
      setState({ data: undefined, error: null, loading: false });
      return;
    }
    let current = true;
    const key = `${operation.name}:${variablesKey}`;
    const sameRequest = lastKey.current === key;
    lastKey.current = key;
    setState((previous) => ({
      data: sameRequest ? previous.data : undefined,
      error: null,
      loading: true,
    }));
    const parsed = JSON.parse(variablesKey) as TVariables | null;
    request(operation, parsed ?? undefined).then(
      (data) => {
        if (current) {
          setState({ data, error: null, loading: false });
        }
      },
      (err: unknown) => {
        if (current) {
          setState({
            data: undefined,
            error: errorMessage(err),
            loading: false,
          });
        }
      },
    );
    return () => {
      current = false;
    };
  }, [request, operation, variablesKey, skip, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return { ...state, reload };
}
