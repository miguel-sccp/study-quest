export function extractKeys(root?: string): string[];
export function checkLocale(lang: string, keys?: string[], root?: string): { missing: string[]; extra: string[]; badVars: string[] };
