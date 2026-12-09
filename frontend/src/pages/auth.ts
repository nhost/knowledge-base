// Only same-site paths, so a crafted link cannot send the user elsewhere.
export function safeNext(value: string | null): string {
  if (!value?.startsWith('/') || value.startsWith('//')) {
    return '/';
  }
  return value.startsWith('/signin') ? '/' : value;
}
