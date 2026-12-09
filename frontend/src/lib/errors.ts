import { FetchError } from '@nhost/nhost-js/fetch';

interface ErrorBody {
  errors?: { message?: string }[];
  message?: string;
}

export function errorMessage(err: unknown): string {
  if (err instanceof FetchError) {
    const body = err.body as ErrorBody | undefined;
    return (
      body?.errors?.[0]?.message ??
      body?.message ??
      `The server answered HTTP ${err.status}.`
    );
  }
  return err instanceof Error ? err.message : String(err);
}
