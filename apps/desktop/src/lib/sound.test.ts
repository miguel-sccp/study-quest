import { describe, expect, it } from 'vitest';
import { OPENING_WAIT_MS, openingPimAt } from './sound';

describe('som de abertura', () => {
  it('toca na hora quando o som já está liberado', () => {
    expect(openingPimAt(true, 0, 1.1)).toBe(1.1);
  });
  it('liberou rapidinho: toca e o pim continua junto com o gatinho', () => {
    expect(openingPimAt(true, 100, 1.1)).toBeCloseTo(1.0);
  });
  it('não toca atrasado: bloqueado ou liberado tarde demais fica mudo', () => {
    expect(openingPimAt(false, 0, 1.1)).toBeNull();
    expect(openingPimAt(false, OPENING_WAIT_MS, 1.1)).toBeNull();
    expect(openingPimAt(true, OPENING_WAIT_MS + 1, 1.1)).toBeNull();
    expect(openingPimAt(true, 5000, 1.1)).toBeNull();
  });
  it('sem tempo para o crescendo, não toca', () => {
    expect(openingPimAt(true, 200, 0.4)).toBeNull();
  });
});
