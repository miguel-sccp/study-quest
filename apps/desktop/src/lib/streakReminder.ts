/**
 * Lembrete do fim do dia: "falta pouco pra não perder sua ofensiva".
 * Aparece a partir das 20h para quem tem ofensiva acesa e ainda não cumpriu a meta de hoje.
 * Aqui é o aviso dentro do app (Início). A notificação do sistema usa o mesmo texto (veja lib/notifications.ts).
 */
import { tn } from './i18n';

export const REMINDER_HOUR = 20;

export function streakReminder(hour: number, fire: { count: number; daysLeft: number }, goalMetToday: boolean): string | null {
  if (hour < REMINDER_HOUR || goalMetToday || fire.count <= 0) return null;
  return fire.daysLeft === 0
    ? tn(fire.count, 'Falta pouco pra não perder sua ofensiva de {n} dia. Estude hoje para manter o foguinho aceso.', 'Falta pouco pra não perder sua ofensiva de {n} dias. Estude hoje para manter o foguinho aceso.')
    : tn(fire.count, 'Falta pouco pra fechar o dia. Cumpra a meta de hoje e sua ofensiva de {n} dia continua firme.', 'Falta pouco pra fechar o dia. Cumpra a meta de hoje e sua ofensiva de {n} dias continua firme.');
}
