// Rode com: node --experimental-strip-types supabase/functions/kiwify/verify.test.ts
import assert from 'node:assert/strict';
import { kiwifySignature, verifyEd25519, verifyLegacy } from './verify.ts';

const enc = new TextEncoder();
const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const pair = (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify'])) as CryptoKeyPair;
const spki = new Uint8Array(await crypto.subtle.exportKey('spki', pair.publicKey));
const pem = `-----BEGIN PUBLIC KEY-----\n${btoa(String.fromCharCode(...spki))}\n-----END PUBLIC KEY-----`;
const raw = enc.encode('{"webhook_event_type":"order_approved","order_status":"paid"}');
const now = 1_705_423_200_000;
const ts = String(now);
const path = '/functions/v1/kiwify';
const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(`${path}:POST:${new TextDecoder().decode(raw)}:${ts}`)));
const sig = b64url(new Uint8Array(await crypto.subtle.sign({ name: 'Ed25519' }, pair.privateKey, digest)));

const base = { publicKeyPem: pem, raw, signature: sig, timestamp: ts, paths: ['/kiwify', path], now };
assert.equal(await verifyEd25519(base), true, 'assinatura certa passa');
assert.equal(await verifyEd25519({ ...base, raw: enc.encode('{"order_status":"paid","x":1}') }), false, 'corpo mexido falha');
assert.equal(await verifyEd25519({ ...base, now: now + 6 * 60_000 }), false, 'fora dos 5 minutos falha');
assert.equal(await verifyEd25519({ ...base, paths: ['/kiwify'] }), false, 'caminho errado falha');
assert.equal(await verifyEd25519({ ...base, publicKeyPem: pem.replace(/\n/g, '\\n') }), true, 'PEM colado com \\n literal passa');
assert.equal(await verifyEd25519({ ...base, signature: 'abc' }), false, 'assinatura lixo falha');

const token = 'token-de-teste';
const legacy = await kiwifySignature(token, raw);
assert.equal(await verifyLegacy(token, raw, legacy), true);
assert.equal(await verifyLegacy(token, raw, legacy.toUpperCase()), true);
assert.equal(await verifyLegacy('outro', raw, legacy), false);
assert.equal(await verifyLegacy(token, raw, ''), false);
console.log('verify ok');
