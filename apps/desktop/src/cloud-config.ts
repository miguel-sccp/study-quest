/**
 * Servidor das turmas (Supabase, projeto "study quest"). A chave abaixo é a "publishable key":
 * ela é feita para ficar dentro do app e só dá o acesso que as regras de segurança do banco (RLS) permitem.
 * Pode ser trocada na hora do build com VITE_SUPABASE_URL / VITE_SUPABASE_KEY.
 */
export const CLOUD_URL: string = import.meta.env.VITE_SUPABASE_URL ?? 'https://kajvgoomxwnlutcnzrnc.supabase.co';
export const CLOUD_KEY: string = import.meta.env.VITE_SUPABASE_KEY ?? 'sb_publishable_QfG_Aaji7ioJ2lZSxyAHGw_os-Cje52';
