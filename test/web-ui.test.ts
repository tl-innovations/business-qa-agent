/**
 * The web UI server routes: GET /tools, static files from the web build, client-route fallback,
 * cache and CSP headers, and that the API routes and the file system stay out of the UI's reach.
 */

import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { buildCatalog, type Catalog } from '../src/server/catalog.ts';
import { createHttpServer, resolveInside, type AskHandler } from '../src/server/http.ts';
import { validateTools } from '../src/tools/database/definitions.ts';

const TOKEN = 'ui-token';
const FORMAT = { locale: 'en-US', currency: 'USD', timeZone: 'America/Chicago' };

const toolSet = validateTools({
  sources: [{ name: 'sales', engine: 'postgres', connectionEnv: 'SALES_DATABASE_URL' }],
  tools: [
    {
      name: 'revenue_total',
      description: 'Total revenue between two dates.',
      source: 'sales',
      parameters: [{ name: 'start_date', type: 'date', description: 'First day.' }],
      sql: '  SELECT SUM(total) AS revenue FROM v WHERE d >= :start_date  ',
      output: [{ name: 'revenue', description: 'Revenue.', format: 'currency' }],
      questions: ['What was revenue this year?'],
    },
  ],
});

const neverAsked: AskHandler = {
  ask: () => Promise.reject(new Error('not used')),
};

let dir: string;
let server: Server;
let base: string;

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'bqa-web-'));
  await mkdir(join(dir, 'assets'));
  await writeFile(join(dir, 'index.html'), '<!doctype html><div id="root"></div>');
  await writeFile(join(dir, 'assets', 'index-abc123.js'), 'console.log(1)');
  await writeFile(join(dir, 'favicon.svg'), '<svg/>');
  await writeFile(join(tmpdir(), 'bqa-outside.txt'), 'secret');
  server = createHttpServer({
    agent: neverAsked,
    apiToken: TOKEN,
    status: { database: true, documents: false },
    indexHtmlPath: null,
    webRoot: dir,
    catalog: buildCatalog(toolSet, {
      format: FORMAT,
      showSql: false,
      documents: { enabled: false, description: 'policies' },
    }),
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  server.closeAllConnections();
  await new Promise<void>((done) => server.close(() => done()));
  await rm(dir, { recursive: true, force: true });
  await rm(join(tmpdir(), 'bqa-outside.txt'), { force: true });
});

describe('GET /tools', () => {
  it('needs the token', async () => {
    assert.equal((await fetch(`${base}/tools`)).status, 401);
  });

  it('describes the tools without SQL or connection details', async () => {
    const res = await fetch(`${base}/tools`, { headers: { Authorization: `Bearer ${TOKEN}` } });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    const body = (await res.json()) as Catalog;
    assert.deepEqual(body.format, FORMAT);
    assert.equal(body.showSql, false);
    const [tool] = body.tools;
    assert.equal(tool?.name, 'revenue_total');
    assert.equal(tool?.engine, 'postgres');
    assert.deepEqual(tool?.questions, ['What was revenue this year?']);
    assert.equal(tool?.sql, undefined);
    assert.doesNotMatch(JSON.stringify(body), /SALES_DATABASE_URL|SELECT/);
  });

  it('includes trimmed SQL only when SHOW_SQL is on', () => {
    const catalog = buildCatalog(toolSet, {
      format: FORMAT,
      showSql: true,
      documents: { enabled: true, description: 'policies' },
    });
    assert.equal(catalog.tools[0]?.sql, 'SELECT SUM(total) AS revenue FROM v WHERE d >= :start_date');
    assert.deepEqual(buildCatalog(null, { format: FORMAT, showSql: false, documents: catalog.documents }).tools, []);
  });
});

describe('web UI files', () => {
  it('serves index.html at / with a strict CSP and no caching', async () => {
    const res = await fetch(`${base}/`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'text/html; charset=utf-8');
    assert.equal(res.headers.get('cache-control'), 'no-cache');
    const csp = res.headers.get('content-security-policy') ?? '';
    assert.match(csp, /script-src 'self';/);
    assert.match(csp, /frame-ancestors 'none'/);
    assert.match(await res.text(), /id="root"/);
  });

  it('serves hashed assets as immutable', async () => {
    const res = await fetch(`${base}/assets/index-abc123.js`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'text/javascript; charset=utf-8');
    assert.match(res.headers.get('cache-control') ?? '', /immutable/);
    assert.equal((await fetch(`${base}/favicon.svg`)).headers.get('content-type'), 'image/svg+xml');
  });

  it('answers client-side routes with index.html, but missing files with 404', async () => {
    const route = await fetch(`${base}/run/0f1e2d3c`);
    assert.equal(route.status, 200);
    assert.match(await route.text(), /id="root"/);
    assert.equal((await fetch(`${base}/assets/missing.js`)).status, 404);
  });

  it('leaves the API routes alone', async () => {
    assert.equal((await fetch(`${base}/ask`)).status, 405);
    const health = await fetch(`${base}/health`);
    assert.equal(health.headers.get('content-type'), 'application/json; charset=utf-8');
  });

  it('never serves files outside the build', async () => {
    const paths = ['/../bqa-outside.txt', '/%2e%2e/bqa-outside.txt', '/assets/..%2f..%2fbqa-outside.txt'];
    const bodies = await Promise.all(paths.map(async (path) => (await fetch(`${base}${path}`)).text()));
    bodies.forEach((body, i) => assert.doesNotMatch(body, /secret/, paths[i]));
    const root = resolve(dir);
    assert.equal(resolveInside(root, '/%2e%2e/%2e%2e/etc/passwd'), join(root, 'etc', 'passwd'));
    assert.equal(resolveInside(root, '/%E0%A4%A'), null);
    assert.equal(resolveInside(root, '/a%00b'), null);
    assert.equal(resolveInside(root, '/'), null);
  });
});
