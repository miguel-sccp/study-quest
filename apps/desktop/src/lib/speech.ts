import { useEffect, useState } from 'react';
import type { LessonSection } from '@sq/core';

/**
 * "Ouvir a lição": usa a voz do próprio sistema (Web Speech), sem internet e sem gastar IA.
 * No Windows funciona com as vozes do Windows; alguns Android não oferecem voz para o app.
 */
export const speechSupported = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';

/** Markdown e LaTeX viram texto falável. */
export function speakable(md: string): string {
  return md
    .replace(/\$\$([\s\S]*?)\$\$|\$([^$]+)\$/g, (_m, a, b) => latexToWords(String(a ?? b)))
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`#>|~]+/g, ' ')
    .replace(/^\s*[-+]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function latexToWords(t: string): string {
  return t
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '$1 sobre $2')
    .replace(/\\sqrt\{([^}]*)\}/g, 'raiz de $1')
    .replace(/\^\{?2\}?/g, ' ao quadrado').replace(/\^\{?3\}?/g, ' ao cubo').replace(/\^\{?([^}\s]+)\}?/g, ' elevado a $1')
    .replace(/_\{?([^}\s]+)\}?/g, ' $1')
    .replace(/\\cdot|\\times/g, ' vezes ').replace(/\\div/g, ' dividido por ').replace(/=/g, ' igual a ')
    .replace(/\\Delta\s*/g, 'delta ').replace(/\\pi/g, 'pi').replace(/\\(?:left|right|,|;|!|quad)/g, ' ')
    .replace(/\\[a-zA-Z]+/g, ' ').replace(/[{}]/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

export function sectionText(s: LessonSection): string {
  const parts = [s.title ?? '', s.body];
  if (s.formula) parts.push(`Fórmula: ${latexToWords(s.formula)}.`);
  for (const v of s.variables ?? []) parts.push(`${latexToWords(v.symbol)}: ${v.meaning}.`);
  (s.steps ?? []).forEach((st, i) => parts.push(`Passo ${i + 1}. ${st}`));
  if (s.check) parts.push(`Pergunta: ${s.check.prompt}`, ...s.check.options.map((o, i) => `${'ABCDE'[i] ?? ''}: ${o}.`));
  return speakable(parts.filter(Boolean).join('. '));
}

function ptVoice(): SpeechSynthesisVoice | null {
  const voices = speechSynthesis.getVoices();
  return voices.find((v) => /^pt[-_]BR/i.test(v.lang)) ?? voices.find((v) => /^pt/i.test(v.lang)) ?? null;
}

/** Fala o texto em pedaços (vozes do sistema cortam textos longos). */
export function speak(text: string, onEnd: () => void): void {
  speechSynthesis.cancel();
  const chunks = text.match(/[^.!?]+[.!?]*\s*/g)?.reduce<string[]>((acc, s) => {
    const last = acc.at(-1);
    if (last && last.length + s.length < 220) acc[acc.length - 1] = last + s;
    else acc.push(s);
    return acc;
  }, []) ?? [text];
  const voice = ptVoice();
  chunks.forEach((c, i) => {
    const u = new SpeechSynthesisUtterance(c);
    u.lang = voice?.lang ?? 'pt-BR';
    if (voice) u.voice = voice;
    u.rate = 1;
    if (i === chunks.length - 1) {
      u.onend = onEnd;
      u.onerror = onEnd;
    }
    speechSynthesis.speak(u);
  });
}

export function stopSpeaking(): void {
  if (speechSupported) speechSynthesis.cancel();
}

/** Estado "falando" que para sozinho ao sair da tela. */
export function useSpeaker() {
  const [speaking, setSpeaking] = useState(false);
  useEffect(() => () => stopSpeaking(), []);
  return {
    speaking,
    toggle(text: string) {
      if (speaking) {
        stopSpeaking();
        setSpeaking(false);
        return;
      }
      if (!text) return;
      setSpeaking(true);
      speak(text, () => setSpeaking(false));
    },
    stop() {
      stopSpeaking();
      setSpeaking(false);
    },
  };
}
