/**
 * Avatar do aluno (fica só neste aparelho, junto do perfil). Todo mundo escolhe entre os básicos;
 * os do Premium e a moldura dourada são benefício do Premium. Se o Premium acabar, volta para o básico
 * sem apagar a escolha: quando o Premium voltar, o avatar escolhido volta junto.
 */
import { tk } from './i18n';

export interface AvatarOption { id: string; emoji: string; label: string; premium: boolean }

export const AVATARS: AvatarOption[] = [
  { id: 'raposa', emoji: '🦊', label: tk('Raposa'), premium: false },
  { id: 'coruja', emoji: '🦉', label: tk('Coruja'), premium: false },
  { id: 'panda', emoji: '🐼', label: tk('Panda'), premium: false },
  { id: 'gato', emoji: '🐱', label: tk('Gato'), premium: false },
  { id: 'cachorro', emoji: '🐶', label: tk('Cachorro'), premium: false },
  { id: 'tartaruga', emoji: '🐢', label: tk('Tartaruga'), premium: false },
  { id: 'dragao', emoji: '🐉', label: tk('Dragão'), premium: true },
  { id: 'unicornio', emoji: '🦄', label: tk('Unicórnio'), premium: true },
  { id: 'leao', emoji: '🦁', label: tk('Leão'), premium: true },
  { id: 'lobo', emoji: '🐺', label: tk('Lobo'), premium: true },
  { id: 'robo', emoji: '🤖', label: tk('Robô'), premium: true },
  { id: 'astronauta', emoji: '🧑‍🚀', label: tk('Astronauta'), premium: true },
  { id: 'mago', emoji: '🧙', label: tk('Mago'), premium: true },
  { id: 'foguete', emoji: '🚀', label: tk('Foguete'), premium: true },
];

export const DEFAULT_AVATAR = AVATARS[0]!;

/** Avatar que aparece agora: o escolhido, se for básico ou se a pessoa é Premium; senão, o padrão. */
export function avatarFor(id: string | undefined, premium: boolean): AvatarOption {
  const a = AVATARS.find((x) => x.id === id);
  if (!a || (a.premium && !premium)) return DEFAULT_AVATAR;
  return a;
}

/**
 * Molduras do avatar: todas são do Premium. Com Premium, a dourada está sempre liberada; a "explosiva de testador"
 * é de quem ativou o Premium no checkout de teste (começo do app); a "explosiva de 30 dias", de quem estudou em
 * 30 dias diferentes. Sem Premium, nenhuma moldura aparece (a escolha fica guardada para quando voltar).
 */
export type FrameId = 'nenhuma' | 'dourada' | 'explosiva' | 'explosiva-30' | 'coroa' | 'professor' | 'coracao';
export interface FrameOption { id: FrameId; label: string; how: string }
export const FRAMES: FrameOption[] = [
  { id: 'nenhuma', label: tk('Sem moldura'), how: '' },
  { id: 'dourada', label: tk('Dourada'), how: 'Premium' },
  { id: 'explosiva', label: tk('Explosiva de testador'), how: tk('Premium, para quem testou no começo') },
  { id: 'explosiva-30', label: tk('Explosiva de 30 dias'), how: tk('Premium, estudando em 30 dias diferentes') },
  { id: 'coroa', label: tk('Coroa do dono'), how: tk('Só do dono do Study Quest') },
  { id: 'professor', label: tk('Professor'), how: tk('Plano Professor') },
  { id: 'coracao', label: tk('Coração'), how: tk('Moldura especial') },
];
/** Molduras que só aparecem na lista para quem pode usar (não mostram cadeado para os outros). */
export const HIDDEN_FRAMES: FrameId[] = ['coroa', 'professor', 'coracao'];
export const STUDY_DAYS_FOR_FRAME = 30;

export interface FrameUnlocks { premium: boolean; tester: boolean; studyDays: number; owner?: boolean; teacher?: boolean; special?: boolean }
export function unlockedFrames(u: FrameUnlocks): Set<FrameId> {
  const s = new Set<FrameId>(['nenhuma']);
  if (u.owner) s.add('coroa'); // exclusiva do dono, com ou sem Premium
  if (u.teacher) s.add('professor'); // exclusiva do plano Professor
  if (u.special) s.add('coracao'); // exclusiva da conta especial, com ou sem Premium
  if (!u.premium) return s;
  s.add('dourada');
  if (u.tester) s.add('explosiva');
  if (u.studyDays >= STUDY_DAYS_FOR_FRAME) s.add('explosiva-30');
  return s;
}
/** Moldura que aparece: a escolhida, se ganha; senão a coroa (dono), o coração (especial), a de professor, a dourada (Premium) ou nenhuma. */
export function frameFor(choice: string | undefined, u: FrameUnlocks): FrameId {
  const open = unlockedFrames(u);
  if (choice && open.has(choice as FrameId)) return choice as FrameId;
  return u.owner ? 'coroa' : u.special ? 'coracao' : u.teacher ? 'professor' : u.premium ? 'dourada' : 'nenhuma';
}
