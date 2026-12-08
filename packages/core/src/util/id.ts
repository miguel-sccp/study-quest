/** Random, sortable-enough ids (time prefix + random suffix). */
export function newId(prefix = ''): string {
  const t = Date.now().toString(36);
  const r = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}${t}${r}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}
