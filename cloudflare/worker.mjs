// Worker da Cloudflare que faz o papel da Vercel: serve public/ (assets) e as funções de api/
// nos mesmos caminhos, com os rewrites e headers do vercel.json. As funções continuam
// escritas no formato (req, res) do Node/Vercel; aqui elas recebem um req/res compatível.
import vercel from '../vercel.json';
import apply from '../api/apply.js';
import cards from '../api/cards.js';
import check from '../api/check.js';
import contacts from '../api/contacts.js';
import login from '../api/login.js';
import lookup from '../api/lookup.js';
import n8n from '../api/n8n.js';
import portal from '../api/portal.js';
import preview from '../api/preview.js';
import prompt from '../api/prompt.js';
import rotativo from '../api/rotativo.js';

const API = { apply, cards, check, contacts, login, lookup, n8n, portal, preview, prompt, rotativo };
const MAX_BODY_BYTES = 4.5 * 1024 * 1024; // limite de body das funções da Vercel

// Headers do vercel.json: [{ re, headers }]
const HEADER_RULES = (vercel.headers ?? []).map((rule) => ({
  re: new RegExp(`^${rule.source.replace(/\(\.\*\)/g, '(.*)')}$`),
  headers: rule.headers,
}));
const REWRITES = new Map((vercel.rewrites ?? []).map((r) => [r.source, r.destination]));

function withHeaders(response, pathname) {
  const out = new Response(response.body, response);
  for (const rule of HEADER_RULES) {
    if (rule.re.test(pathname)) for (const { key, value } of rule.headers) out.headers.set(key, value);
  }
  return out;
}

async function readBody(request) {
  if (request.method === 'GET' || request.method === 'HEAD') return undefined;
  const buf = await request.arrayBuffer();
  if (buf.byteLength > MAX_BODY_BYTES) return { tooLarge: true };
  return new TextDecoder().decode(buf);
}

/** req no formato do Node/Vercel (o body chega como texto e o lib/http.js faz o parse). */
function nodeRequest(request, url, body) {
  const headers = {};
  for (const [k, v] of request.headers) headers[k.toLowerCase()] = v;
  const ip = request.headers.get('cf-connecting-ip') ?? '';
  if (ip) headers['x-forwarded-for'] = ip;
  headers['x-forwarded-host'] = url.host;
  headers['x-forwarded-proto'] = url.protocol.replace(':', '');
  return {
    method: request.method,
    url: url.pathname + url.search,
    headers,
    query: Object.fromEntries(url.searchParams),
    body: body ?? '',
    socket: { remoteAddress: ip },
    on() { return this; },
  };
}

/** res no formato do Node: aceita setHeader/write/end e também streaming (NDJSON do prompt). */
function nodeResponse() {
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();
  const listeners = {};
  let started;
  const head = new Promise((resolve) => { started = resolve; });
  const emit = (event) => (listeners[event] ?? []).forEach((fn) => { try { fn(); } catch { /* ignora */ } });

  const res = {
    statusCode: 200,
    headers: new Headers(),
    headersSent: false,
    writableEnded: false,
    readable,
    head,
    setHeader(key, value) { this.headers.set(key, Array.isArray(value) ? value.join(', ') : String(value)); return this; },
    getHeader(key) { return this.headers.get(key) ?? undefined; },
    removeHeader(key) { this.headers.delete(key); },
    writeHead(status, headers) {
      this.statusCode = status;
      if (headers) for (const [k, v] of Object.entries(headers)) this.setHeader(k, v);
      return this;
    },
    flushHeaders() { this.start(); },
    start() { if (!this.headersSent) { this.headersSent = true; started(); } },
    write(chunk) {
      if (this.writableEnded) return false;
      this.start();
      writer.write(typeof chunk === 'string' ? encoder.encode(chunk) : chunk).catch(() => {});
      return true;
    },
    end(chunk) {
      if (this.writableEnded) return this;
      if (chunk != null && chunk !== '') this.write(chunk);
      this.start();
      this.writableEnded = true;
      writer.close().catch(() => {});
      emit('finish');
      emit('close');
      return this;
    },
    on(event, fn) { (listeners[event] ??= []).push(fn); return this; },
    once(event, fn) { return this.on(event, fn); },
    abort() { if (!this.writableEnded) { emit('close'); writer.abort().catch(() => {}); } },
  };
  return res;
}

const json = (status, data) => new Response(JSON.stringify(data), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
});

async function runApi(handler, request, url, ctx) {
  const body = await readBody(request);
  if (body?.tooLarge) return json(413, { error: 'Requisição muito grande' });
  const req = nodeRequest(request, url, body);
  const res = nodeResponse();
  request.signal?.addEventListener?.('abort', () => res.abort());

  const done = Promise.resolve()
    .then(() => handler(req, res))
    .catch((err) => {
      console.error('Erro inesperado:', err?.name, err?.message);
      if (!res.headersSent) { res.statusCode = 500; res.setHeader('Content-Type', 'application/json; charset=utf-8'); }
      res.end(res.headersSent ? undefined : JSON.stringify({ error: 'Erro interno. Tente novamente.' }));
    })
    .finally(() => { if (!res.writableEnded) res.end(); });
  ctx.waitUntil(done);

  await res.head;
  return new Response(res.readable, { status: res.statusCode, headers: res.headers });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { pathname } = url;

    const apiMatch = pathname.match(/^\/api\/([a-z0-9-]+)$/);
    if (apiMatch) {
      const handler = Object.hasOwn(API, apiMatch[1]) ? API[apiMatch[1]] : null;
      if (!handler) return withHeaders(new Response('Not found', { status: 404 }), pathname);
      return withHeaders(await runApi(handler, request, url, ctx), pathname);
    }

    // Rewrites do vercel.json (/portal, /cadastro, /duda... abrem a página principal).
    const target = REWRITES.get(pathname) ?? (pathname === '/' ? '/index.html' : pathname);
    const assetUrl = new URL(target + url.search, url);
    const response = await env.ASSETS.fetch(new Request(assetUrl, { method: request.method === 'HEAD' ? 'HEAD' : 'GET', headers: request.headers }));
    return withHeaders(response, pathname);
  },
};
