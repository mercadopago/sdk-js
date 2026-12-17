const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const SDK_URL = 'https://sdk.mercadopago.com/js/v2';
const source = fs.readFileSync(path.join(__dirname, '../dist/index.js'), 'utf8');

function script(src = '') {
  const listeners = new Map();
  return {
    src,
    addEventListener(event, callback) {
      listeners.set(event, callback);
    },
    dispatch(event) {
      assert(listeners.has(event), `No listener registered for ${event}`);
      listeners.get(event)();
    },
  };
}

function loader(environment = {}) {
  const context = { exports: {}, console: { warn() {} }, ...environment };
  vm.runInNewContext(source, context, { filename: 'sdk-js/dist/index.js' });
  return context.exports.loadMercadoPago;
}

function browser(options = {}) {
  const appended = [];
  const container = { appendChild(element) { appended.push(element); } };
  const window = {};
  const document = {
    head: options.head === false ? null : container,
    body: options.body === false ? null : container,
    querySelectorAll() { return options.scripts || []; },
    createElement(tag) {
      assert.equal(tag, 'script');
      return script();
    },
  };
  return { window, document, appended, load: loader({ window, document }) };
}

test('server-side import resolves to null without accessing the DOM', async () => {
  const load = loader();
  assert.equal(await load(), null);
});

test('an already initialized SDK is returned without accessing the DOM', async () => {
  const sdk = function MercadoPago() {};
  const load = loader({ window: { MercadoPago: sdk } });
  assert.equal(await load(), sdk);
});

test('injects the production script and resolves when the SDK becomes available', async () => {
  const fixture = browser();
  const promise = fixture.load();
  assert.equal(fixture.appended.length, 1);
  assert.equal(fixture.appended[0].src, SDK_URL);
  const sdk = function MercadoPago() {};
  fixture.window.MercadoPago = sdk;
  fixture.appended[0].dispatch('load');
  assert.equal(await promise, sdk);
});

test('concurrent calls share the same promise and inject only one script', async () => {
  const fixture = browser();
  const first = fixture.load();
  assert.equal(fixture.load(), first);
  assert.equal(fixture.appended.length, 1);
  fixture.window.MercadoPago = function MercadoPago() {};
  fixture.appended[0].dispatch('load');
  await first;
  assert.equal(fixture.load(), first);
});

for (const url of [SDK_URL, `${SDK_URL}/`, `${SDK_URL}?locale=es-AR`]) {
  test(`reuses an existing SDK script: ${url}`, async () => {
    const existing = script(url);
    const fixture = browser({ scripts: [existing] });
    const promise = fixture.load();
    assert.equal(fixture.appended.length, 0);
    const sdk = function MercadoPago() {};
    fixture.window.MercadoPago = sdk;
    existing.dispatch('load');
    assert.equal(await promise, sdk);
  });
}

test('ignores a different SDK version that shares the URL prefix', async () => {
  const fixture = browser({ scripts: [script(`${SDK_URL}0`)] });
  const promise = fixture.load();
  assert.equal(fixture.appended.length, 1);
  assert.equal(fixture.appended[0].src, SDK_URL);
  fixture.window.MercadoPago = function MercadoPago() {};
  fixture.appended[0].dispatch('load');
  await promise;
});

test('falls back to document.body when document.head is unavailable', async () => {
  const fixture = browser({ head: false });
  const promise = fixture.load();
  assert.equal(fixture.appended.length, 1);
  fixture.window.MercadoPago = function MercadoPago() {};
  fixture.appended[0].dispatch('load');
  await promise;
});

test('rejects a script load that does not initialize MercadoPago', async () => {
  const fixture = browser();
  const promise = fixture.load();
  fixture.appended[0].dispatch('load');
  await assert.rejects(promise, { message: 'MercadoPago.js not available' });
});

test('rejects network failures and keeps subsequent calls on the same failed promise', async () => {
  const fixture = browser();
  const promise = fixture.load();
  fixture.appended[0].dispatch('error');
  await assert.rejects(promise, { message: 'Failed to load MercadoPago.js' });
  assert.equal(fixture.load(), promise);
  assert.equal(fixture.appended.length, 1);
});

test('rejects when neither document.head nor document.body exists', async () => {
  const fixture = browser({ head: false, body: false });
  await assert.rejects(fixture.load(), /Expected document.body or document.head not to be null/);
  assert.equal(fixture.appended.length, 0);
});

test('propagates a DOM exception to the caller', async () => {
  const failure = new Error('DOM query failed');
  const load = loader({
    window: {},
    document: { querySelectorAll() { throw failure; } },
  });
  await assert.rejects(load(), error => error === failure);
});
