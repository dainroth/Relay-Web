// Where to go after logging in. Only paths on this site, so ?next= can't send people elsewhere
// ("//evil.com" and "/\evil.com" are other sites to a browser).
export function safeNext(value: unknown): string {
  return typeof value === "string" && /^\/(?![/\\])/.test(value) ? value : "/";
}
