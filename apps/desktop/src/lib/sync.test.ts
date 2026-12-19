import { describe, expect, it } from 'vitest';
import { decide, hashText, isEmptyProgress } from './sync';

const m = (lastRemoteAt: string | null, lastHash: string | null) => ({ lastRemoteAt, lastHash });

describe('sincronização do progresso', () => {
  it('sem cópia na conta: envia, a não ser que o aparelho esteja vazio', () => {
    expect(decide({ localHash: 'a', localEmpty: false, remoteAt: null, marker: m(null, null) })).toBe('push');
    expect(decide({ localHash: 'a', localEmpty: true, remoteAt: null, marker: m(null, null) })).toBe('none');
  });
  it('aparelho novo e vazio traz da conta', () => {
    expect(decide({ localHash: 'a', localEmpty: true, remoteAt: 't1', marker: m(null, null) })).toBe('pull');
  });
  it('só a conta mudou: traz; só o aparelho mudou: envia', () => {
    expect(decide({ localHash: 'a', localEmpty: false, remoteAt: 't2', marker: m('t1', 'a') })).toBe('pull');
    expect(decide({ localHash: 'b', localEmpty: false, remoteAt: 't1', marker: m('t1', 'a') })).toBe('push');
    expect(decide({ localHash: 'a', localEmpty: false, remoteAt: 't1', marker: m('t1', 'a') })).toBe('none');
  });
  it('os dois mudaram: conflito (nada é sobrescrito sozinho)', () => {
    expect(decide({ localHash: 'b', localEmpty: false, remoteAt: 't2', marker: m('t1', 'a') })).toBe('conflict');
    // Aparelho com progresso que nunca sincronizou e conta com outra cópia.
    expect(decide({ localHash: 'b', localEmpty: false, remoteAt: 't2', marker: m(null, null) })).toBe('conflict');
  });
  it('hash muda quando o texto muda', () => {
    expect(hashText('abc')).toBe(hashText('abc'));
    expect(hashText('abc')).not.toBe(hashText('abd'));
  });
  it('progresso vazio', () => {
    expect(isEmptyProgress({ tables: { subject: [], xp_event: [] } })).toBe(true);
    expect(isEmptyProgress({ tables: { subject: [{ id: 's' }] } })).toBe(false);
  });
});
