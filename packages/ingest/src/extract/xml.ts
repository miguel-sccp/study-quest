/** Tiny, dependency-free XML tag scanner (enough for OOXML text runs). Never evaluates anything. */
export interface Tag {
  name: string;
  attrs: Record<string, string>;
  /** Inner text for simple `<x>text</x>` elements. */
  text?: string;
}

export function* tags(xml: string): Generator<Tag> {
  const re = /<([a-zA-Z][\w:.-]*)((?:\s+[\w:.-]+="[^"]*")*)\s*(\/?)>(?:([^<]*)<\/\1>)?/g;
  for (const m of xml.matchAll(re)) {
    const attrs: Record<string, string> = {};
    for (const a of (m[2] ?? '').matchAll(/([\w:.-]+)="([^"]*)"/g)) attrs[a[1]!] = a[2]!;
    yield { name: m[1]!, attrs, text: m[3] ? undefined : m[4] };
  }
}

export function decodeEntities(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => safeChar(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => safeChar(Number(d)))
    .replace(/&amp;/g, '&');
}

function safeChar(code: number): string {
  try {
    return String.fromCodePoint(code);
  } catch {
    return '';
  }
}
