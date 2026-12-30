import type { ReactNode } from 'react';

/**
 * Desenhinhos dos esquemas (cadeia alimentar, ciclo da água…), feitos para o app, numa área de 64×64.
 * Só entram quando o nome é exatamente o do desenho: na dúvida, o esquema fica só com o texto.
 */
const P = { folha: '#3f9d5a', folha2: '#2c7a45', terra: '#a8703f', escuro: '#26322c', branco: '#ffffff', agua: '#3f93d6', agua2: '#8cc4ee', sol: '#f5b52e', cinza: '#9aa8a1', creme: '#f0d9b0', laranja: '#e0823a', verm: '#d9534a' };
const eye = (x: number, y: number, r = 2.2) => <circle cx={x} cy={y} r={r} fill={P.escuro} />;

const ART: Record<string, ReactNode> = {
  capim: <><path d="M10 56h44" stroke={P.terra} strokeWidth="5" strokeLinecap="round" /><path d="M32 55C31 38 30 22 34 8c3 16 2 32 0 47zM26 55C24 42 17 31 9 26c4 11 9 22 13 29zM39 55c2-13 8-23 16-28-3 11-8 21-12 28z" fill={P.folha} /><path d="M29 55c-1-12-5-24-10-34 9 8 13 21 14 34zM36 55c1-10 5-22 11-31 0 12-4 23-8 31z" fill={P.folha2} /></>,
  arvore: <><path d="M28 38h8v20h-8z" fill={P.terra} /><circle cx="32" cy="24" r="17" fill={P.folha} /><circle cx="20" cy="31" r="10" fill={P.folha2} /><circle cx="44" cy="31" r="10" fill={P.folha} /></>,
  alga: <><path d="M20 58c-6-10 6-15 0-26s4-14 1-22c10 8 4 16 8 23s-4 15-2 25zM40 58c6-9-5-14 1-24s-3-12 1-20c-11 6-7 15-10 21s4 14 1 23z" fill={P.folha2} /><path d="M29 58c-3-9 6-13 2-22s3-10 1-16c8 7 2 13 6 20s-5 10-3 18z" fill={P.folha} /></>,
  gafanhoto: <><path d="M8 40c8-8 26-12 42-10 6 1 8 5 6 9-3 5-12 7-22 7-12 0-22-1-26-6z" fill={P.folha} /><path d="M12 38c10-8 22-10 32-8-8 6-20 10-32 8z" fill={P.folha2} /><path d="M26 42 18 20 10 54M38 45l4 10M46 44l7 10" fill="none" stroke={P.folha2} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /><path d="M53 31c1-6 4-11 8-13M50 30c-1-6 0-12 3-16" fill="none" stroke={P.folha2} strokeWidth="2" strokeLinecap="round" />{eye(51, 35)}</>,
  lagarta: <><circle cx="14" cy="44" r="8" fill={P.folha2} /><circle cx="25" cy="40" r="9" fill={P.folha} /><circle cx="37" cy="42" r="9" fill={P.folha2} /><circle cx="49" cy="36" r="11" fill={P.folha} /><path d="M46 26l-3-8M53 26l4-8" stroke={P.escuro} strokeWidth="2" strokeLinecap="round" />{eye(52, 35)}</>,
  sapo: <><path d="M10 54c0-8 5-13 10-14h24c5 1 10 6 10 14z" fill={P.folha2} /><path d="M12 36c0-10 9-16 20-16s20 6 20 16-9 14-20 14-20-4-20-14z" fill={P.folha} /><circle cx="20" cy="18" r="8" fill={P.folha} /><circle cx="44" cy="18" r="8" fill={P.folha} /><circle cx="20" cy="17" r="4.6" fill={P.branco} /><circle cx="44" cy="17" r="4.6" fill={P.branco} />{eye(20.5, 17.5)}{eye(43.5, 17.5)}<path d="M20 36c7 6 17 6 24 0" fill="none" stroke={P.escuro} strokeWidth="2.2" strokeLinecap="round" /></>,
  cobra: <><path d="M12 52h30c10 0 10-14 0-14H26c-10 0-10-14 0-14h16" fill="none" stroke={P.laranja} strokeWidth="9" strokeLinecap="round" /><path d="M17 52h3M28 52h3M40 38h-3M29 38h-3M30 24h3" stroke="#a9521f" strokeWidth="9" /><ellipse cx="46" cy="22" rx="10" ry="7.5" fill={P.laranja} /><path d="M56 23l6 1M59 23.600l3-2.600" stroke={P.verm} strokeWidth="1.800" strokeLinecap="round" />{eye(48, 20)}</>,
  gaviao: <><path d="M32 20C22 12 10 14 3 22c10 0 16 5 20 13zM32 20c10-8 22-6 29 2-10 0-16 5-20 13z" fill={P.terra} /><path d="M22 28c0-9 4-15 10-15s10 6 10 15-4 20-10 20-10-11-10-20z" fill="#7d5130" /><path d="M26 46l-4 12 10-4 10 4-4-12z" fill={P.terra} /><circle cx="32" cy="17" r="8.500" fill={P.creme} /><path d="M29 19l3 7 3-7z" fill={P.sol} />{eye(28.500, 16, 1.800)}{eye(35.500, 16, 1.800)}</>,
  passaro: <><path d="M10 36c0-12 10-19 21-19 13 0 19 9 19 18 0 11-9 18-21 18-11 0-19-7-19-17z" fill={P.agua} /><path d="M12 38 2 32l3 13z" fill={P.agua} /><path d="M18 36c8-4 16-3 21 3-6 7-15 7-21-3z" fill="#2a6fa8" /><path d="M49 29l11 3-10 5z" fill={P.sol} />{eye(42, 28)}<path d="M26 53v7M33 53v7" stroke={P.laranja} strokeWidth="2.400" strokeLinecap="round" /></>,
  coelho: <><path d="M22 26C16 14 17 4 22 4s7 10 7 21zM42 26c6-12 5-22 0-22s-7 10-7 21z" fill={P.cinza} /><path d="M24 22c-3-7-3-13-1-14s3 7 3 14zM40 22c3-7 3-13 1-14s-3 7-3 14z" fill="#f0b6b0" /><circle cx="32" cy="38" r="18" fill={P.cinza} /><ellipse cx="32" cy="45" rx="9" ry="7" fill={P.branco} />{eye(25, 36)}{eye(39, 36)}<path d="M30 42h4l-2 2.500z" fill={P.verm} /></>,
  rato: <><path d="M12 48C2 48 2 34 10 34" fill="none" stroke="#d99a94" strokeWidth="3" strokeLinecap="round" /><path d="M10 48c0-13 10-20 24-20 12 0 24 10 26 18 0 4-4 4-8 4H14c-3 0-4-1-4-2z" fill={P.cinza} /><circle cx="36" cy="25" r="8" fill={P.cinza} /><circle cx="36" cy="25" r="4.500" fill="#f0b6b0" />{eye(48, 38)}<circle cx="60" cy="46" r="2.500" fill={P.verm} /></>,
  peixe: <><path d="M6 32c8-14 30-18 42-2l12-10v26L48 35C36 50 14 46 6 32z" fill={P.laranja} /><path d="M26 21c4 7 4 16 0 23M36 21c3 6 3 16 0 22" fill="none" stroke={P.creme} strokeWidth="3" strokeLinecap="round" />{eye(15, 30)}</>,
  onca: <><circle cx="18" cy="18" r="7" fill={P.laranja} /><circle cx="46" cy="18" r="7" fill={P.laranja} /><circle cx="32" cy="34" r="21" fill={P.sol} /><path d="M18 26l4-2M46 26l-4-2M32 15v5M25 17l1 4M39 17l-1 4M14 36h4M50 36h-4M17 44l3-1M47 44l-3-1" stroke={P.escuro} strokeWidth="3" strokeLinecap="round" /><ellipse cx="32" cy="43" rx="10" ry="8" fill={P.creme} />{eye(24, 33, 2.600)}{eye(40, 33, 2.600)}<path d="M29 38h6l-3 4zM32 42v3c-2 3-5 3-6 1M32 45c2 3 5 3 6 1" fill={P.escuro} stroke={P.escuro} strokeWidth="1.500" strokeLinecap="round" /></>,
  cogumelo: <><path d="M26 34h12l2 20c0 4-16 4-16 0z" fill={P.creme} /><path d="M8 36C8 20 18 10 32 10s24 10 24 26c0 4-48 4-48 0z" fill={P.verm} /><circle cx="22" cy="24" r="4" fill={P.branco} /><circle cx="38" cy="19" r="3.500" fill={P.branco} /><circle cx="45" cy="29" r="3.500" fill={P.branco} /></>,
  sol: <><circle cx="32" cy="32" r="14" fill={P.sol} /><path d="M32 4v8M32 52v8M4 32h8M52 32h8M12 12l6 6M46 46l6 6M52 12l-6 6M18 46l-6 6" stroke={P.sol} strokeWidth="4.500" strokeLinecap="round" /></>,
  nuvem: <><path d="M18 48c-8 0-13-5-13-12s6-12 13-11c3-8 9-12 17-12 10 0 16 7 17 15 5 1 8 5 8 10 0 6-5 10-11 10z" fill={P.agua2} /><path d="M18 48c-8 0-13-5-13-12 6 5 14 6 24 6s22 0 31-4c0 6-5 10-11 10z" fill={P.agua} opacity=".45" /></>,
  chuva: <><path d="M18 36c-7 0-12-4-12-11s6-10 12-9C21 9 27 6 34 6c9 0 15 6 16 13 5 1 8 4 8 9 0 5-4 8-10 8z" fill={P.cinza} /><path d="M18 43l-3 7M31 43l-3 7M44 43l-3 7M24 52l-3 7M37 52l-3 7" stroke={P.agua} strokeWidth="4" strokeLinecap="round" /></>,
  mar: <><path d="M4 30c5-6 10-6 14 0s9 6 14 0 9-6 14 0 9 6 14 0v26H4z" fill={P.agua2} /><path d="M4 42c5-6 10-6 14 0s9 6 14 0 9-6 14 0 9 6 14 0v16H4z" fill={P.agua} /></>,
  vapor: <><path d="M4 50c5-5 10-5 14 0s9 5 14 0 9-5 14 0 9 5 14 0v10H4z" fill={P.agua} /><path d="M18 40c-6-7 6-10 0-17s4-9 2-14M33 40c-6-7 6-10 0-17s4-9 2-14M48 40c-6-7 6-10 0-17s4-9 2-14" fill="none" stroke={P.agua2} strokeWidth="4" strokeLinecap="round" /></>,
  gelo: <><path d="M12 22 32 12l20 10v22L32 54 12 44z" fill={P.agua2} /><path d="M12 22l20 10v22L12 44z" fill={P.agua} opacity=".55" /><path d="M18 30v8M24 33v5" stroke={P.branco} strokeWidth="3" strokeLinecap="round" /></>,
  montanha: <><path d="M4 56 26 16l12 22 6-9 16 27z" fill={P.cinza} /><path d="M26 16l-8 15 6-2 4 4 6-3z" fill={P.branco} /></>,
};

const NAMES: [string, string][] = [
  ['capim', 'capim grama planta plantas vegetacao vegetais grass plant plants pasto hierba'],
  ['arvore', 'arvore arvores tree trees arbol arboles'],
  ['alga', 'alga algas fitoplancton algae phytoplankton'],
  ['gafanhoto', 'gafanhoto gafanhotos grasshopper saltamontes'],
  ['lagarta', 'lagarta lagartas caterpillar oruga'],
  ['sapo', 'sapo sapos ra ras frog toad rana'],
  ['cobra', 'cobra cobras serpente snake serpiente culebra'],
  ['gaviao', 'gaviao aguia falcao hawk eagle aguila halcon'],
  ['passaro', 'passaro passaros ave aves bird birds pajaro'],
  ['coelho', 'coelho coelhos rabbit rabbits conejo'],
  ['rato', 'rato ratos camundongo mouse rat raton'],
  ['peixe', 'peixe peixes fish pez peces'],
  ['onca', 'onca onca-pintada jaguar'],
  ['cogumelo', 'cogumelo cogumelos fungo fungos fungi mushroom hongo hongos'],
  ['sol', 'sol sun luz-do-sol'],
  ['nuvem', 'nuvem nuvens condensacao cloud clouds condensation nube nubes condensacion'],
  ['chuva', 'chuva precipitacao rain precipitation lluvia precipitacion'],
  ['mar', 'mar oceano rio rios lago sea ocean river liquido agua water'],
  ['vapor', 'vapor evaporacao evaporation evaporacion'],
  ['gelo', 'gelo solido ice hielo'],
  ['montanha', 'montanha montanhas mountain montana'],
];
const BY_NAME = new Map(NAMES.flatMap(([id, names]) => names.split(' ').map((n) => [n, id] as const)));

/** Desenho de um item do esquema, ou null quando o nome não é exatamente o de um desenho. */
export function spriteFor(label: string): string | null {
  const key = label.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s*\([^)]*\)/g, '').replace(/^(?:o|a|os|as|the|el|la|los|las)\s+/, '').trim().replace(/\s+/g, '-');
  return BY_NAME.get(key) ?? null;
}

export function Sprite({ id, className }: { id: string; className?: string }) {
  return <svg viewBox="0 0 64 64" aria-hidden="true" className={className}>{ART[id]}</svg>;
}
