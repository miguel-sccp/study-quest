import { afterEach, describe, expect, it } from 'vitest';
import { ACHIEVEMENTS } from '@sq/core';
import { checkLocale, extractKeys } from '../../scripts/i18n-extract.mjs';
import { fmtDate, fmtNum, setDictForTests, systemLang, t, tn } from './i18n';

afterEach(() => setDictForTests('pt', {}));

describe('i18n', () => {
  it('sem tradução, mostra o português; com tradução, o idioma escolhido', () => {
    expect(t('Configurações')).toBe('Configurações');
    setDictForTests('en', { Configurações: 'Settings', 'Olá, {nome}!': 'Hi, {nome}!' });
    expect(t('Configurações')).toBe('Settings');
    expect(t('Olá, {nome}!', { nome: 'Ana' })).toBe('Hi, Ana!');
    expect(t('Frase nova')).toBe('Frase nova');
  });

  it('plural e números no formato do idioma', () => {
    expect(tn(1, '{n} questão', '{n} questões')).toBe('1 questão');
    expect(tn(1200, '{n} questão', '{n} questões')).toBe('1.200 questões');
    expect(fmtNum(2.5)).toBe('2,5');
    setDictForTests('en', {});
    expect(fmtNum(1200.5)).toBe('1,200.5');
    expect(fmtDate('2026-12-24', { day: 'numeric', month: 'long' })).toBe('December 24');
  });

  it('idioma do sistema: só os que o app tem', () => {
    expect(systemLang(['en-GB'])).toBe('en');
    expect(systemLang(['es-MX', 'en'])).toBe('es');
    expect(systemLang(['fr-FR', 'pt-PT'])).toBe('pt');
    expect(systemLang(['ja'])).toBeNull();
  });

  it('as conquistas (que vêm do core) também têm tradução', () => {
    const keys = new Set(extractKeys());
    for (const a of ACHIEVEMENTS) for (const text of [a.title, a.description]) expect(keys).toContain(text);
  });

  it('os dicionários têm todas as frases da interface, com as mesmas {variáveis}', () => {
    const keys = extractKeys();
    expect(keys.length).toBeGreaterThan(1000);
    for (const lang of ['en', 'es']) {
      const r = checkLocale(lang, keys);
      expect({ lang, missing: r.missing, badVars: r.badVars }).toEqual({ lang, missing: [], badVars: [] });
    }
  });
});
