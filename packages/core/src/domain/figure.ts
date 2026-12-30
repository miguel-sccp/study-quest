/**
 * Imagem de uma questão. Não é foto nem arquivo: são só os dados, e o app desenha (apps/desktop/src/ui/Figure.tsx).
 * Assim a imagem não gasta outro pedido de IA, acompanha o tema claro e escuro, funciona sem internet e dá
 * para conferir se ela bate com a resposta (ai/figureCheck.ts).
 * `null` num valor é o que a questão pergunta: aparece como "?".
 */
export type Figure =
  | { kind: 'chart'; style: 'bars' | 'line'; title: string; unit?: string; data: { label: string; value: number }[] }
  | { kind: 'graph'; a: number; b: number; c: number }
  | { kind: 'right_triangle'; legs: [number | null, number | null]; hyp: number | null; unit?: string }
  | { kind: 'angles'; values: [number | null, number | null, number | null] }
  | { kind: 'rectangle'; width: number; height: number; unit?: string }
  | { kind: 'circle'; radius?: number; diameter?: number; unit?: string }
  | { kind: 'fraction'; total: number; filled: number }
  | { kind: 'number_line'; from: number; to: number; points: { label: string; value: number }[] }
  | { kind: 'circuit'; mode: 'series' | 'parallel'; volts: number | null; ohms: number[] }
  | { kind: 'forces'; right: number; left: number; mass: number | null }
  | { kind: 'chain'; loop: boolean; items: string[]; hide: number | null }
  | { kind: 'timeline'; events: { year: number; text: string }[]; hide: number; hideYear: boolean }
  | { kind: 'atom'; symbol: string; shells: number[]; hideName: boolean };
