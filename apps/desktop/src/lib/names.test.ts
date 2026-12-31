import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { cloudError } from './cloud';
import { isOffensiveName, LONG, nameReadings, REAL_NAMES, SHORT } from './names';

const refused = (names: string[]) => names.filter((n) => isOffensiveName(n));
const accepted = (names: string[]) => names.filter((n) => !isOffensiveName(n));

describe('nomes ofensivos', () => {
  it('aceita nomes e apelidos comuns', () => {
    expect(refused(['Miguel', 'MiguelSQ', 'Ana Clara', 'Cucamonga', 'Paulinho', 'Picachu', 'xX_Sniper_Xx', 'Rolando', 'Mapinguari', 'Catarina', 'João Pinto', 'Bichara', 'Cornélio', 'Macacão Azul'])).toEqual([]);
  });

  it('recusa palavrões e xingamentos, também disfarçados', () => {
    expect(accepted(['caralho', 'C4R4LH0', 'joaoidiota', 'Filho da Puta', 'vsf', 'Heil Hitler', 'm3rdaaaa', 'puta', 'porrad', 'PORRAAA', 'kkk'])).toEqual([]);
  });

  it('recusa as siglas de xingamento e as variações', () => {
    expect(accepted([
      'vtnc', 'VTNC', 'Vtmnc', 'vtncd', 'vtnccc', 'vvttnncc', 'vtnc123', '123vtnc', 'v7nc', 'v.t.n.c', 'V T N C', 'v_t_m_n_c', 'joaovtnc', 'vtnc_joao', 'Vtnc Silva', 'tmnc', 'vsfd',
      'fdp10', 'vsf123', 'pqp2026', 'tnc_', 'krl7', 'crlh', 'vaitomarnocu', 'vai tomar no cu', 'vai se foder', 'vaisefuder', 'putaquepariu', 'ｖｔｎｃ', '𝓿𝓽𝓷𝓬', 'vtńc',
    ])).toEqual([]);
  });

  it('não junta palavras vizinhas: nome e sobrenome de verdade passam', () => {
    expect(refused([
      'Flávia dos Santos', 'Sílvia dos Santos', 'Lívia do Nascimento', 'Olivia dos Anjos', 'Otávia dos Reis', 'Maria Silva Dias', 'Eva Dias', 'Paiva Dias', 'Elmer da Silva', 'Fernandes Graça',
      'Filipo Rafael', 'Campo Ramos', 'Rodolfo Derli', 'Shapiro Carvalho', 'Cota Rios', 'flavia_dos_santos', 'silva.dias',
    ])).toEqual([]);
  });

  it('nome de verdade parecido com palavrão passa', () => {
    expect(refused([
      'Lotário Souza', 'Clotário', 'Zuniga', 'Suñiga', 'Porangaba', 'Caporal', 'Gazaniga', 'Fagotti', 'Zípora', 'Tanigawa', 'Liporace', 'Schittler', 'Notario', 'Rolla', 'Picca', 'Nazzi', 'Alvadia', 'Babacar',
      'Foderaro', 'Ana K. Souza', 'Kk', 'João C. U. Silva', 'Ana F. D. P. Lima', 'Carvalho', 'Bossa', 'Mércia', 'Melda', 'Vitinho', 'Vítor Nunes Costa', 'VTN', 'Karl', 'Cuca', 'Paula', 'Picasso', 'Cunha',
      'Prof. Tânia', 'Turma 2º C', 'João 2026', 'Ana1000', '名前', 'Иван', '',
    ])).toEqual([]);
  });

  it('nomes e sobrenomes mais comuns do Brasil passam, em todas as combinações', () => {
    const first = 'Maria José Ana João Antônio Francisco Carlos Paulo Pedro Lucas Luiz Marcos Luís Gabriel Rafael Francisca Daniel Marcelo Bruno Eduardo Felipe Raimundo Rodrigo Antônia Manoel Mateus André Fernando Fábio Leonardo Gustavo Guilherme Leandro Tiago Anderson Ricardo Márcio Jorge Sebastião Alexandre Roberto Edson Diego Vítor Sérgio Cláudio Adriana Juliana Márcia Fernanda Patrícia Aline Sandra Camila Amanda Bruna Jéssica Letícia Júlia Luciana Vanessa Mariana Vera Vitória Larissa Cláudia Beatriz Rita Luana Sônia Renata Eliane Josefa Simone Natália Cristiane Carla Débora Rosângela Jaqueline Rosa Daniela Aparecida Marlene Terezinha Raimunda Andréia Fabiana Lúcia Raquel Ângela Rafaela Joana Luzia Elaine Daniele Regina Daiane Alessandra Isabel Sílvia Flávia Lívia Olívia Otávia Elmer Rodolfo Filipo Miguel Arthur Heitor Theo Enzo Valentina Helena Alice Laura Sophia'.split(' ');
    const last = 'Silva Santos Oliveira Souza Pereira Ferreira Lima Alves Rodrigues Costa Sousa Gomes Nascimento Araújo Ribeiro Almeida Jesus Barbosa Soares Carvalho Martins Lopes Vieira Rocha Dias Gonçalves Fernandes Santana Andrade Batista Freitas Moreira Campos Cardoso Cruz Melo Teixeira Nunes Moura Mendes Marques Reis Machado Miranda Castro Barros Pinto Correia Ramos Rios Cunha Coutinho Bossa Caputo Pacheco Paiva Peixoto Pires Veado Buratto Rabelo Derli Graça'.split(' ');
    const wrong: string[] = [];
    for (const f of first) for (const a of last) for (const link of ['', 'da ', 'do ', 'dos ', 'de ']) if (isOffensiveName(`${f} ${link}${a}`)) wrong.push(`${f} ${link}${a}`);
    for (const a of last) for (const b of last) if (isOffensiveName(`Ana ${a} ${b}`)) wrong.push(`Ana ${a} ${b}`);
    expect(wrong).toEqual([]);
  });

  it('lê o nome sem acento, com número no lugar de letra e com número solto', () => {
    expect(nameReadings('Ãn4!')).toEqual(['anai', 'an']);
  });
});

describe('nome recusado pelo servidor', () => {
  it('mostra uma mensagem clara no cadastro e no ranking', () => {
    expect(cloudError({ message: 'Database error saving new user' }).message).toMatch(/^Não deu para criar a conta\. Tente com outro nome/);
    expect(cloudError({ message: 'Esse nome tem palavras ofensivas. Escolha outro nome ou apelido.' }).message).toMatch(/palavras ofensivas/);
  });
});

describe('o servidor confere com as mesmas listas', () => {
  const dir = join(dirname(fileURLToPath(import.meta.url)), '../../../../supabase/migrations');
  // A versão que vale é a da última migração que cria a função.
  const sql = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort().map((f) => readFileSync(join(dir, f), 'utf8'))
    .filter((s) => /create or replace function public\.is_offensive_name\(/i.test(s)).at(-1) ?? '';
  const list = (name: string) => [...(new RegExp(`${name} constant text\\[\\] := array\\[([^\\]]*)\\]`).exec(sql)?.[1] ?? '').matchAll(/'([^']*)'/g)].map((m) => m[1]);
  it.each([['short_words', SHORT], ['long_words', LONG], ['real_names', REAL_NAMES]] as const)('%s', (name, words) => {
    expect(list(name)).toEqual([...words]);
  });
  it('as listas só têm letras sem acento, como o nome depois de lido', () => {
    expect([...SHORT, ...LONG, ...REAL_NAMES].filter((w) => !/^[a-z]+$/.test(w))).toEqual([]);
  });
});
