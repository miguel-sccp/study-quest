import { useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { myProfile } from './cloud';
import { useProfile } from './settings';
import { isOffensiveName } from './names';

/** Nome guardado na conta: o da tabela profiles ou o informado ao criar a conta. */
export function accountName(fromProfiles: string | null | undefined, session: Pick<Session, 'user'> | null): string {
  const meta = session?.user?.user_metadata as { display_name?: unknown } | undefined;
  const n = (fromProfiles ?? '').trim() || (typeof meta?.display_name === 'string' ? meta.display_name.trim() : '');
  return n.slice(0, 40);
}

/**
 * Cada e-mail é um usuário: num aparelho novo, sem progresso na conta, o perfil vem da conta
 * (nome) em vez de pedir de novo. Só abre o "Bem-vindo, informe seu nome" se a conta não tem nome.
 * Devolve true quando já pode decidir entre Início e boas-vindas.
 */
export function useAccountProfile(session: Session | null, ready: boolean): boolean {
  const { profile, save } = useProfile();
  const userId = session?.user.id ?? null;
  const [doneFor, setDoneFor] = useState<string | null>(null);
  const saveRef = useRef(save);
  saveRef.current = save;
  const needs = !!userId && ready && !profile.onboarded;
  useEffect(() => {
    if (!needs || !userId || doneFor === userId) return;
    let cancelled = false;
    void (async () => {
      let fromProfiles: string | null = null;
      try { fromProfiles = (await myProfile()).displayName; } catch { /* sem internet: usa o nome da sessão */ }
      const name = accountName(fromProfiles, session);
      if (!cancelled && name && !isOffensiveName(name)) await saveRef.current({ name, onboarded: true });
      if (!cancelled) setDoneFor(userId);
    })();
    return () => { cancelled = true; };
  }, [needs, userId, doneFor, session]);
  return !needs || doneFor === userId;
}
