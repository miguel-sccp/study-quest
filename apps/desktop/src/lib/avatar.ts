/**
 * Avatar do aluno (fica só neste aparelho, junto do perfil). Todo mundo escolhe entre os básicos;
 * os do Premium e a moldura dourada são benefício do Premium. Se o Premium acabar, volta para o básico
 * sem apagar a escolha: quando o Premium voltar, o avatar escolhido volta junto.
 */
export interface AvatarOption { id: string; emoji: string; label: string; premium: boolean }

export const AVATARS: AvatarOption[] = [
  { id: 'raposa', emoji: '🦊', label: 'Raposa', premium: false },
  { id: 'coruja', emoji: '🦉', label: 'Coruja', premium: false },
  { id: 'panda', emoji: '🐼', label: 'Panda', premium: false },
  { id: 'gato', emoji: '🐱', label: 'Gato', premium: false },
  { id: 'cachorro', emoji: '🐶', label: 'Cachorro', premium: false },
  { id: 'tartaruga', emoji: '🐢', label: 'Tartaruga', premium: false },
  { id: 'dragao', emoji: '🐉', label: 'Dragão', premium: true },
  { id: 'unicornio', emoji: '🦄', label: 'Unicórnio', premium: true },
  { id: 'leao', emoji: '🦁', label: 'Leão', premium: true },
  { id: 'lobo', emoji: '🐺', label: 'Lobo', premium: true },
  { id: 'robo', emoji: '🤖', label: 'Robô', premium: true },
  { id: 'astronauta', emoji: '🧑‍🚀', label: 'Astronauta', premium: true },
  { id: 'mago', emoji: '🧙', label: 'Mago', premium: true },
  { id: 'foguete', emoji: '🚀', label: 'Foguete', premium: true },
];

export const DEFAULT_AVATAR = AVATARS[0]!;

/** Avatar que aparece agora: o escolhido, se for básico ou se a pessoa é Premium; senão, o padrão. */
export function avatarFor(id: string | undefined, premium: boolean): AvatarOption {
  const a = AVATARS.find((x) => x.id === id);
  if (!a || (a.premium && !premium)) return DEFAULT_AVATAR;
  return a;
}
