// Tests the sealed-blob format by running the real send.js, unchanged, in a
// tiny fake DOM. The test seals content the way the app does
// (0x01 ‖ nonce(12) ‖ AES-256-GCM, AAD = "argon-lock send v1:" + id) and
// checks what the page shows after Reveal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
import vm from 'node:vm';

const SOURCE = readFileSync(new URL('../send.js', import.meta.url), 'utf8');
const subtle = webcrypto.subtle;
const b64url = (bytes) => Buffer.from(bytes).toString('base64url');

const newId = () => b64url(webcrypto.getRandomValues(new Uint8Array(16))); // 22 chars
const newKey = () => webcrypto.getRandomValues(new Uint8Array(32)); // 43 chars in base64url

// Seals like the Argon Lock app: returns the base64 string the server returns.
async function seal(content, keyBytes, id, { version = 1 } = {}) {
  const key = await subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['encrypt']);
  const nonce = webcrypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await subtle.encrypt(
    { name: 'AES-GCM', iv: nonce, additionalData: new TextEncoder().encode('argon-lock send v1:' + id), tagLength: 128 },
    key,
    new TextEncoder().encode(JSON.stringify(content)),
  );
  return Buffer.concat([Buffer.from([version]), nonce, Buffer.from(ciphertext)]).toString('base64');
}

function fakeElement() {
  const el = {
    hidden: false, disabled: false, textContent: '', className: '', children: [], listeners: {},
    append(...kids) { el.children.push(...kids); },
    addEventListener(type, fn) { el.listeners[type] = fn; },
  };
  return el;
}

// Runs send.js against a link and a fake server answer; returns the page state.
async function openLink({ id, keyBytes, sealed, hash }) {
  // Elements that index.html marks `hidden` start hidden here too.
  const elements = {};
  const startsHidden = new Set(['reveal', 'content', 'file', 'error']);
  const byId = (name) => (elements[name] ??= Object.assign(fakeElement(), { hidden: startsHidden.has(name) }));
  const requests = [];
  const context = {
    document: { documentElement: {}, getElementById: byId, createElement: () => fakeElement() },
    navigator: { language: 'en-US' },
    location: { search: '?p=demo.supabase.co&k=publishable', hash: hash ?? `#${id}.${b64url(keyBytes)}`, pathname: '/argon-lock-send/' },
    history: { replaceState() {} },
    fetch: async (url, init) => {
      requests.push({ url, body: init.body });
      return { ok: true, json: async () => sealed };
    },
    crypto: webcrypto, URLSearchParams, TextEncoder, TextDecoder, atob, setTimeout,
  };
  vm.runInNewContext(SOURCE, context);
  const reveal = byId('reveal');
  if (!reveal.hidden && reveal.listeners.click) await reveal.listeners.click();
  const fields = byId('fields').children.map((li) => ({
    label: li.children[0].textContent,
    value: li.children[1].children[0].textContent,
  }));
  return {
    shown: !byId('content').hidden,
    title: byId('title').textContent,
    fields,
    error: byId('error').hidden ? null : byId('error').textContent,
    requests,
  };
}

const CONTENT = {
  v: 1,
  title: 'Office Wi-Fi',
  fields: [{ label: 'Network', value: 'Example-Guest' }, { label: 'Password', value: 'hunter2', secret: true }],
};

test('round trip: a blob sealed for this id and key opens and renders', async () => {
  const id = newId();
  const keyBytes = newKey();
  const page = await openLink({ id, keyBytes, sealed: await seal(CONTENT, keyBytes, id) });
  assert.equal(page.error, null);
  assert.equal(page.shown, true);
  assert.equal(page.title, 'Office Wi-Fi');
  assert.deepEqual(page.fields, [
    { label: 'Network', value: 'Example-Guest' },
    { label: 'Password', value: '••••••••' }, // secret stays masked until Show
  ]);
  assert.equal(page.requests.length, 1);
  assert.equal(page.requests[0].url, 'https://demo.supabase.co/rest/v1/rpc/open_send');
  assert.deepEqual(JSON.parse(page.requests[0].body), { send_id: id }); // the key is never sent
});

test('AAD binding: a blob sealed under another id does not open', async () => {
  const keyBytes = newKey();
  const page = await openLink({ id: newId(), keyBytes, sealed: await seal(CONTENT, keyBytes, newId()) });
  assert.equal(page.shown, false);
  assert.match(page.error, /could not be opened/);
});

test('wrong key: decryption fails closed', async () => {
  const id = newId();
  const page = await openLink({ id, keyBytes: newKey(), sealed: await seal(CONTENT, newKey(), id) });
  assert.equal(page.shown, false);
  assert.match(page.error, /could not be opened/);
});

test('tampered ciphertext or unknown version byte is rejected', async () => {
  const id = newId();
  const keyBytes = newKey();
  const raw = Buffer.from(await seal(CONTENT, keyBytes, id), 'base64');
  raw[raw.length - 1] ^= 1;
  const tampered = await openLink({ id, keyBytes, sealed: raw.toString('base64') });
  assert.match(tampered.error, /could not be opened/);
  const v2 = await openLink({ id, keyBytes, sealed: await seal(CONTENT, keyBytes, id, { version: 2 }) });
  assert.match(v2.error, /could not be opened/);
});

test('a malformed link fails before any network request', async () => {
  const page = await openLink({ hash: '#short.key', sealed: '' });
  assert.match(page.error, /incomplete/);
  assert.equal(page.requests.length, 0);
});

test('an empty server answer means the link is spent', async () => {
  const page = await openLink({ id: newId(), keyBytes: newKey(), sealed: '' });
  assert.match(page.error, /expired or was already opened/);
});
