/**
 * Servidor das turmas (Supabase). A chave abaixo é a "publishable key": ela é feita para ficar
 * dentro do app e só dá o acesso que as regras de segurança do banco (RLS) permitem.
 * Vazio = turmas desligadas (o resto do app funciona normalmente).
 */
export const CLOUD_URL: string = import.meta.env.VITE_SUPABASE_URL ?? '';
export const CLOUD_KEY: string = import.meta.env.VITE_SUPABASE_KEY ?? '';
