/**
 * Lembrete do fim do dia: "falta pouco pra não perder sua ofensiva".
 * Aparece a partir das 20h para quem tem ofensiva acesa e ainda não cumpriu a meta de hoje.
 * Aqui é o aviso dentro do app (Início). A notificação do sistema usa o mesmo texto (veja lib/notifications.ts).
 */
export const REMINDER_HOUR = 20;

export function streakReminder(hour: number, fire: { count: number; daysLeft: number }, goalMetToday: boolean): string | null {
  if (hour < REMINDER_HOUR || goalMetToday || fire.count <= 0) return null;
  const dias = `${fire.count} ${fire.count === 1 ? 'dia' : 'dias'}`;
  return fire.daysLeft === 0
    ? `Falta pouco pra não perder sua ofensiva de ${dias}. Estude hoje para manter o foguinho aceso.`
    : `Falta pouco pra fechar o dia. Cumpra a meta de hoje e sua ofensiva de ${dias} continua firme.`;
}
