import { emailInDomain } from '@knowledge-base/shared/kb-runtime';
import { type FormEvent, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/fields';
import { useKb } from '@/lib/kb';
import { domainHint } from '@/lib/signIn';
import { safeNext } from './auth';

type Busy = 'send' | 'resend' | 'verify' | null;

export function SignInPage() {
  const { config, viewer, sendSignInCode, verifySignInCode } = useKb();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const { emailDomain } = config.signIn;
  const [email, setEmail] = useState('');
  // The address the latest code went to; null until one is sent.
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy>(null);

  if (viewer.signedIn) {
    return <Navigate to={next} replace />;
  }

  const send = async (to: string, kind: 'send' | 'resend') => {
    setBusy(kind);
    setError(null);
    setNotice(null);
    try {
      await sendSignInCode(to);
      setSentTo(to);
      setCode('');
      if (kind === 'resend') {
        setNotice(`We sent a new code to ${to}.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  };

  const submitEmail = (event: FormEvent) => {
    event.preventDefault();
    const to = email.trim();
    if (emailDomain && !emailInDomain(to, emailDomain)) {
      setError(domainHint(emailDomain));
      return;
    }
    void send(to, 'send');
  };

  const submitCode = async (event: FormEvent) => {
    event.preventDefault();
    if (!sentTo) {
      return;
    }
    setBusy('verify');
    setError(null);
    setNotice(null);
    try {
      await verifySignInCode(sentTo, code);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(null);
    }
  };

  const changeEmail = () => {
    setSentTo(null);
    setCode('');
    setError(null);
    setNotice(null);
  };

  return (
    <div className="w-full max-w-sm">
      <div className="mb-8 text-center">
        <h1 className="text-2xl font-bold tracking-tight">Sign in</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {sentTo
            ? `Enter the 6-digit code we sent to ${sentTo}.`
            : `We will email you a code to sign in to ${config.siteTitle}.`}
        </p>
      </div>
      {sentTo ? (
        <form
          onSubmit={submitCode}
          className="grid gap-5 rounded-xl border bg-card p-6 shadow-sm"
        >
          {error ? (
            <Alert tone="error" title="Could not sign in">
              {error}
            </Alert>
          ) : null}
          {notice ? <Alert tone="success">{notice}</Alert> : null}
          <Field
            label="Code"
            htmlFor="code"
            hint="The code expires after 10 minutes."
          >
            <Input
              id="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              pattern="[0-9]{6}"
              value={code}
              onChange={(event) =>
                setCode(event.target.value.replace(/\D/g, '').slice(0, 6))
              }
            />
          </Field>
          <Button type="submit" disabled={busy !== null} className="w-full">
            {busy === 'verify' ? 'Signing in…' : 'Sign in'}
          </Button>
          <div className="flex items-center justify-between text-sm">
            <Button
              type="button"
              variant="link"
              className="h-auto p-0"
              disabled={busy !== null}
              onClick={() => void send(sentTo, 'resend')}
            >
              {busy === 'resend' ? 'Sending…' : 'Send a new code'}
            </Button>
            <Button
              type="button"
              variant="link"
              className="h-auto p-0 text-muted-foreground"
              disabled={busy !== null}
              onClick={changeEmail}
            >
              Use another email
            </Button>
          </div>
        </form>
      ) : (
        <form
          onSubmit={submitEmail}
          className="grid gap-5 rounded-xl border bg-card p-6 shadow-sm"
        >
          {error ? (
            <Alert tone="error" title="Could not send a code">
              {error}
            </Alert>
          ) : null}
          <Field
            label="Email"
            htmlFor="email"
            hint={emailDomain ? `Your @${emailDomain} address.` : undefined}
          >
            <Input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </Field>
          <Button type="submit" disabled={busy !== null} className="w-full">
            {busy === 'send' ? 'Sending…' : 'Email me a code'}
          </Button>
        </form>
      )}
      <p className="mt-6 text-center text-sm">
        <Link to={next} className="text-muted-foreground hover:text-foreground">
          Continue without signing in
        </Link>
      </p>
    </div>
  );
}
