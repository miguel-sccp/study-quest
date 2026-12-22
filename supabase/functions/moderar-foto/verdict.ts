// Resposta do Llama Guard: a decisão é só da IA.
/** "safe" = aprovada; "unsafe..." ou qualquer outra resposta = recusada (a pessoa pode mandar outra foto). */
export function verdictToStatus(text: string): 'aprovada' | 'recusada' {
  const t = text.trim().toLowerCase();
  if (t === 'safe' || t.startsWith('safe\n') || t.startsWith('safe ')) return 'aprovada';
  return 'recusada';
}
