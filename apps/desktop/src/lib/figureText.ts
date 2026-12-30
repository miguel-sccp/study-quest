import { describeFigure, type Figure, type FigurePhrase } from '@sq/core';
import { locale, t, tk } from './i18n';

/** As mesmas frases de FIGURE_PHRASES (packages/core/src/ai/figure.ts), aqui para entrar nos dicionários. */
export const FIGURE_LABELS: string[] = [
  tk('Gráfico de barras: {titulo}. {dados}.'),
  tk('Gráfico de linha: {titulo}. {dados}.'),
  tk('Gráfico de uma reta que passa pelos pontos {pontos}.'),
  tk('Gráfico de uma parábola que passa pelos pontos {pontos}.'),
  tk('Triângulo retângulo com catetos {a} e {b} e hipotenusa {c}.'),
  tk('Triângulo com ângulos {a}, {b} e {c}.'),
  tk('Retângulo com base {a} e altura {b}.'),
  tk('Círculo com raio {a}.'),
  tk('Círculo com diâmetro {a}.'),
  tk('Figura dividida em {a} partes iguais, com {b} pintadas.'),
  tk('Reta numérica de {a} a {b}, com os pontos {pontos}.'),
  tk('Circuito com os resistores {a} em série.'),
  tk('Circuito com os resistores {a} em paralelo.'),
  tk('Circuito com um resistor de {a}.'),
  tk('A fonte é de {a}.'),
  tk('Bloco puxado para a direita com {a} e para a esquerda com {b}.'),
  tk('A massa é {a}.'),
  tk('Esquema: {itens}.'),
  tk('Ciclo: {itens}, e volta ao começo.'),
  tk('Linha do tempo: {itens}.'),
  tk('Átomo de {a} com {b} elétrons nas camadas, de dentro para fora.'),
  tk('Átomo sem nome com {b} elétrons nas camadas, de dentro para fora.'),
];

/** Número como se escreve no idioma da tela ("3,5" ou "3.5"), sem ponto de milhar em número curto. */
export const figureNumber = (n: number): string => n.toLocaleString(locale(), { maximumFractionDigits: 2, useGrouping: Math.abs(n) >= 10_000 }).replace('-', '−');

/** A imagem em palavras, para quem usa leitor de tela. O que está escondido continua sendo "?". */
export const figureAlt = (f: Figure): string => describeFigure(f, (k: FigurePhrase, vars) => t(k, vars), figureNumber);
