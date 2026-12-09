import {
  type KbRuntimeConfig,
  loadKbRuntimeConfig,
} from '@knowledge-base/shared/kb-runtime';

export type ConfigResult =
  | { ok: true; config: KbRuntimeConfig }
  | { ok: false; message: string };

export async function loadConfig(
  fetchImpl: typeof fetch = fetch,
): Promise<ConfigResult> {
  try {
    return { ok: true, config: await loadKbRuntimeConfig(fetchImpl) };
  } catch (err) {
    return { ok: false, message: describeConfigError(err) };
  }
}

export function describeConfigError(err: unknown): string {
  if (isValidationError(err)) {
    const issues = err.issues.map(
      (issue) =>
        `${issue.path.map(String).join('.') || 'config'}: ${issue.message}`,
    );
    return `config.json is invalid. ${issues.join('; ')}`;
  }
  if (err instanceof SyntaxError) {
    return 'config.json is not valid JSON.';
  }
  return err instanceof Error ? err.message : String(err);
}

interface ValidationError {
  issues: { path: PropertyKey[]; message: string }[];
}

function isValidationError(err: unknown): err is ValidationError {
  return (
    typeof err === 'object' &&
    err !== null &&
    Array.isArray((err as Partial<ValidationError>).issues)
  );
}
