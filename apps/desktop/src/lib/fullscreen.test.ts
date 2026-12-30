import { describe, expect, it } from 'vitest';
import { fullscreenKeyAction } from './fullscreen';

const key = (k: string, mods: Partial<Record<'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey', boolean>> = {}) =>
  ({ key: k, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...mods });

describe('tela cheia', () => {
  it('F11 liga e desliga', () => {
    expect(fullscreenKeyAction(key('F11'), false, false)).toBe('toggle');
    expect(fullscreenKeyAction(key('F11'), true, false)).toBe('toggle');
    expect(fullscreenKeyAction(key('F11'), false, true)).toBe('toggle');
  });

  it('Esc só sai quando está em tela cheia e sem diálogo aberto', () => {
    expect(fullscreenKeyAction(key('Escape'), true, false)).toBe('exit');
    expect(fullscreenKeyAction(key('Escape'), false, false)).toBeNull();
    expect(fullscreenKeyAction(key('Escape'), true, true)).toBeNull();
  });

  it('não mexe em outras teclas nem em combinações', () => {
    for (const k of ['Enter', 'ArrowRight', 'ArrowLeft', 'f', 'F10', ' '])
      expect(fullscreenKeyAction(key(k), true, false), k).toBeNull();
    expect(fullscreenKeyAction(key('F11', { ctrlKey: true }), false, false)).toBeNull();
    expect(fullscreenKeyAction(key('Escape', { shiftKey: true }), true, false)).toBeNull();
  });
});
