import { isTauri } from '../platform/env';

/**
 * Escolher um contato para achar um amigo. Quem mostra a agenda é o próprio Android; o app recebe só o NOME
 * do contato escolhido, usa na busca e não guarda. No iPhone e no computador não existe: fica a busca pelo nome.
 */
interface ContactsApi { select(props: string[], opts?: { multiple?: boolean }): Promise<{ name?: string[] }[]> }

const isAndroid = () => typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
const webContacts = (): ContactsApi | null => (typeof navigator !== 'undefined' && (navigator as { contacts?: ContactsApi }).contacts) || null;

export const canPickContact = () => isAndroid() && (isTauri || !!webContacts()?.select);

/** Nome do contato escolhido, ou null se a pessoa fechou a lista sem escolher. */
export async function pickContactName(): Promise<string | null> {
  if (isTauri) {
    const { invoke } = await import('@tauri-apps/api/core');
    const res = await invoke<{ name?: string }>('plugin:contatos|pick');
    return cleanName(res?.name);
  }
  const [c] = await webContacts()!.select(['name'], { multiple: false });
  return cleanName(c?.name?.[0]);
}

/** Tira emoji e símbolo que muita gente põe no nome do contato. */
export function cleanName(raw: string | null | undefined): string | null {
  const s = (raw ?? '').replace(/[^\p{L}\p{M}\p{N}' .-]/gu, ' ').replace(/\s+/g, ' ').trim();
  return s || null;
}

/** O que procurar, na ordem: o nome inteiro e, se ninguém aparecer, só o primeiro nome. */
export function namesToSearch(name: string): string[] {
  const first = name.split(' ')[0]!;
  return [...new Set([name, first])].filter((n) => n.length >= 3);
}
