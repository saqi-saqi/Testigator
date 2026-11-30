/**
 * dashboard/public/app.js — Testigator QA control center client.
 *
 * Adapted to Testigator's live Node HTTP/SSE backend (`dashboard/server.js`)
 * with optional built-in demo fallback when the API server is unreachable
 * (e.g. static preview without `dashboard/server.js`).
 */
'use strict';

/* ============================== utilities ============================== */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));
const MIN = 60e3, HOUR = 3600e3, DAY = 86400e3;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const uid = n => Math.random().toString(36).slice(2, 2 + n);
const fmtN = n => (n || 0).toLocaleString('en-US');

const parseTs = v => {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : null;
};

const rel = v => {
  const ts = parseTs(v);
  if (!ts) return 'never';
  const d = Date.now() - ts;
  if (d < 45e3) return 'just now';
  if (d < HOUR) return Math.max(1, Math.round(d / MIN)) + 'm ago';
  if (d < DAY) return Math.round(d / HOUR) + 'h ago';
  return Math.round(d / DAY) + 'd ago';
};

const inRel = v => {
  const ts = parseTs(v);
  if (!ts) return '—';
  const d = ts - Date.now();
  if (d <= 0) return 'due now';
  if (d < HOUR) return 'in ' + Math.max(1, Math.round(d / MIN)) + 'm';
  if (d < DAY) return 'in ' + Math.round(d / HOUR) + 'h';
  return 'in ' + Math.round(d / DAY) + 'd';
};

const abs = v => {
  const ts = parseTs(v);
  if (!ts) return '—';
  return new Date(ts).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
};

const dateShort = v => {
  const ts = parseTs(v);
  if (!ts) return '';
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

const fmtDur = ms => {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return s + 's';
  const m = (s / 60) | 0;
  if (m < 60) return m + 'm ' + String(s % 60).padStart(2, '0') + 's';
  return ((m / 60) | 0) + 'h ' + String(m % 60).padStart(2, '0') + 'm';
};

const fmtClock = s => {
  s = Math.max(0, s | 0);
  const m = (s / 60) | 0, h = (m / 60) | 0;
  return (h ? h + ':' + String(m % 60).padStart(2, '0') : String(m).padStart(2, '0')) + ':' + String(s % 60).padStart(2, '0');
};

const host = u => { try { return new URL(u).host; } catch { return u || '—'; } };

const slugify = text => String(text).toLowerCase().replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || `monitor-${Date.now()}`;

const strSeed = s => [...String(s)].reduce((a, c) => (a * 33 + c.charCodeAt(0)) >>> 0, 5381);
function rand(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6D2B79F5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const clone = o => JSON.parse(JSON.stringify(o));
const store = {
  get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
};

async function copyText(t) {
  try {
    await navigator.clipboard.writeText(t);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = t;
    ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch {}
    ta.remove();
    return ok;
  }
}

function saveBlob(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/* ============================== icons ============================== */
const IC = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  play: '<path d="M7 4.8v14.4L19.5 12z" fill="currentColor" stroke="none"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  chevR: '<path d="m9 6 6 6-6 6"/>',
  chevD: '<path d="m6 9 6 6 6-6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
  external: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><path d="M15 3h6v6"/><path d="M10 14 21 3"/>',
  pencil: '<path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  rec: '<circle cx="12" cy="12" r="6" fill="currentColor" stroke="none"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  alert: '<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6l8-3 8 3z"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  terminal: '<path d="m4 17 6-6-6-6"/><path d="M12 19h8"/>',
  ban: '<circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/>',
  wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  key: '<path d="m21 2-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0 3 3L22 7l-3-3m-3.5 3.5L19 4"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a13.5 13.5 0 0 1 3.6 9 13.5 13.5 0 0 1-3.6 9 13.5 13.5 0 0 1-3.6-9A13.5 13.5 0 0 1 12 3z"/>',
  trendUp: '<path d="M22 7l-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>',
  trendDown: '<path d="M22 17l-8.5-8.5-5 5L2 7"/><path d="M16 17h6v-6"/>',
  history: '<path d="M3 3v5h5"/><path d="M3.05 13A9 9 0 1 0 6 5.3L3 8"/><path d="M12 7v5l4 2"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',
};
const I = (n, cls) => `<svg class="ic${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n] || ''}</svg>`;

/* ============================== theme ============================== */
function syncThemeMeta(theme) {
  const m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute('content', theme === 'light' ? '#F6F8F3' : '#0B0F0A');
}
function initTheme() {
  const saved = store.get('tg_theme', '');
  const initial = (saved === 'light' || saved === 'dark') ? saved : 'dark';
  document.documentElement.dataset.theme = initial;
  syncThemeMeta(initial);
  updateThemeBtn();
}
function updateThemeBtn() {
  const dark = document.documentElement.dataset.theme !== 'light';
  $('#theme-btn').innerHTML = I(dark ? 'sun' : 'moon');
  $('#theme-btn').setAttribute('aria-label', 'Switch to ' + (dark ? 'light' : 'dark') + ' theme');
}
$('#theme-btn').addEventListener('click', () => {
  const nx = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = nx;
  store.set('tg_theme', nx);
  syncThemeMeta(nx);
  updateThemeBtn();
});

/* ============================== toasts ============================== */
function toast(msg, type = 'info', o = {}) {
  const box = $('#toasts'), t = document.createElement('div');
  t.className = 'toast t-' + type;
  t.innerHTML = `<span class="ti">${I(type === 'success' ? 'check' : (type === 'error' || type === 'warn') ? 'alert' : 'info')}</span>
    <div class="tm">${msg}</div>
    ${o.actionLabel ? `<button type="button" class="btn btn-sm">${esc(o.actionLabel)}</button>` : ''}
    <button type="button" class="tx" aria-label="Dismiss notification">${I('x', 'sm')}</button>`;
  const kill = () => { t.classList.add('out'); setTimeout(() => t.remove(), 220); };
  t.querySelector('.tx').onclick = kill;
  if (o.actionLabel) t.querySelector('.btn').onclick = () => { o.fn?.(); kill(); };
  box.appendChild(t);
  while (box.children.length > 5) box.firstChild.remove();
  setTimeout(kill, o.timeout || (type === 'warn' || type === 'error' ? 6000 : 4200));
}

/* ============================== modal / drawer ============================== */
function openModal(o) {
  const ov = document.createElement('div');
  ov.className = 'modal-overlay' + (o.variant === 'drawer' ? ' drawer' : '');
  ov.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="m-title">
    <div class="modal-head"><h3 id="m-title">${esc(o.title)}</h3>
      <button type="button" class="btn icon-btn" data-close aria-label="Close dialog">${I('x')}</button></div>
    <div class="modal-body">${o.body || ''}</div>
    ${o.footer ? `<div class="modal-foot">${o.footer}</div>` : ''}</div>`;
  document.body.appendChild(ov);
  document.body.classList.add('modal-open');
  const modal = ov.querySelector('.modal'), prev = document.activeElement;
  const close = () => {
    ov.classList.add('closing');
    setTimeout(() => {
      ov.remove();
      if (!$$('.modal-overlay').length) document.body.classList.remove('modal-open');
      prev && prev.focus && prev.focus();
    }, 150);
    o.onClose && o.onClose();
  };
  ov.addEventListener('mousedown', e => { if (e.target === ov && !o.persistent) close(); });
  ov.querySelector('[data-close]').onclick = close;
  const focusables = () => [...modal.querySelectorAll('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')].filter(el => !el.disabled && el.offsetParent !== null);
  modal.tabIndex = -1;
  ov.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !o.persistent) { e.stopPropagation(); close(); return; }
    if (e.key === 'Tab') {
      const f = focusables();
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  requestAnimationFrame(() => {
    const inp = modal.querySelector('.modal-body input,.modal-body select');
    (inp || focusables()[0] || modal).focus();
  });
  o.onMount && o.onMount(modal, close);
  return { close, el: modal };
}

function confirmModal({ title, message, confirmLabel = 'Confirm', danger = false, onConfirm }) {
  openModal({
    title,
    body: `<p class="confirm-msg">${message}</p>`,
    footer: `<button type="button" class="btn" data-x>Cancel</button><button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok>${esc(confirmLabel)}</button>`,
    onMount(el, close) {
      el.querySelector('[data-x]').onclick = close;
      el.querySelector('[data-ok]').onclick = async () => { close(); await onConfirm(); };
    },
  });
}

/* ============================== API & normalization ============================== */
class ApiError extends Error { constructor(status, msg) { super(msg || ('HTTP ' + status)); this.status = status; } }
let API_BASE = (store.get('tg_api_base', '') || '').trim();
let TOKEN = store.get('sqa_token', store.get('tg_token', ''));
let MODE = null, demoToastShown = false, ticket = null, ticketAt = 0;

const apiUrl = p => API_BASE + p;
const authHeaders = () => TOKEN ? { Authorization: 'Bearer ' + TOKEN } : {};

function fetchT(url, opts = {}, ms = 6500) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  return fetch(url, { ...opts, signal: c.signal }).finally(() => clearTimeout(t));
}

function updateConn() {
  const c = $('#conn'), l = $('#conn-label');
  if (!c) return;
  if (MODE === 'live') { c.className = 'chip-btn live'; l.textContent = 'Live API'; }
  else if (MODE === 'demo') { c.className = 'chip-btn demo'; l.textContent = 'Preview data'; }
  else { c.className = 'chip-btn'; l.textContent = 'Connecting…'; }
}

function showSetupBanner() {
  const w = $('#setup-wrap');
  if (!w) return;
  $('#setup-body').innerHTML = location.protocol === 'file:'
    ? `<strong>Preview mode — sample data.</strong> Browsers block <span class="mono">file://</span> pages from calling any API. Start <span class="mono">npm run start:dashboard</span> and open <span class="mono">http://127.0.0.1:8080</span> to connect live.`
    : `<strong>Preview mode — sample data.</strong> No Testigator API answered at <span class="mono">${esc(apiUrl('/api'))}</span>${API_BASE ? '' : ' (same origin)'}. Start <span class="mono">dashboard/server.js</span> or click <em>Connect to my backend</em>.`;
  w.hidden = false;
}

function hideSetupBanner() {
  const w = $('#setup-wrap');
  if (w) w.hidden = true;
}

function enableDemo(msg) {
  if (MODE === 'demo') return;
  MODE = 'demo';
  Mock.init();
  updateConn();
  showSetupBanner();
  if (!demoToastShown) { demoToastShown = true; toast(msg, 'warn', { actionLabel: 'Connect', fn: openApiModal, timeout: 9000 }); }
}

async function ensureTicket(force) {
  if (!TOKEN || MODE === 'demo') return null;
  if (!force && ticket && Date.now() - ticketAt < 240000) return ticket;
  try {
    const r = await fetchT(apiUrl('/api/ticket'), {
      method: 'POST',
      headers: { ...authHeaders(), 'Content-Type': 'application/json' },
      body: '{}',
    });
    if (!r.ok) throw 0;
    const d = await r.json();
    ticket = d.ticket || null;
    ticketAt = Date.now();
  } catch {
    ticket = null;
  }
  return ticket;
}

const withTicket = u => ticket ? u + (u.includes('?') ? '&' : '?') + 'ticket=' + encodeURIComponent(ticket) : u;

async function api(method, path, body) {
  if (MODE === 'demo') return Mock.handle(method, path, body);
  try {
    const res = await fetchT(apiUrl(path), {
      method,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...authHeaders() },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 401) {
      openTokenModal();
      throw new ApiError(401, 'Authentication required — unlock the API to continue');
    }
    if (!res.ok) {
      if (res.status === 404 && MODE === null) {
        enableDemo('No Testigator API at this address — showing preview data.');
        return Mock.handle(method, path, body);
      }
      const txt = await res.text().catch(() => '');
      let msg = txt;
      try { const j = JSON.parse(txt); if (j && j.error) msg = j.error; } catch {}
      throw new ApiError(res.status, (msg || ('HTTP ' + res.status)).slice(0, 240));
    }
    if (MODE !== 'live') {
      MODE = 'live';
      updateConn();
      hideSetupBanner();
      if (demoToastShown) toast('Connected to the live API', 'success');
    }
    if (res.status === 204) return null;
    const ct = res.headers.get('content-type') || '';
    return ct.includes('json') ? res.json() : await res.text();
  } catch (e) {
    if (e instanceof ApiError) throw e;
    enableDemo('Backend not reachable' + (API_BASE ? ' at ' + esc(API_BASE) : ' on this origin') + ' — showing preview data.');
    return Mock.handle(method, path, body);
  }
}

async function apiDownload(path, filename) {
  let blob = null;
  if (MODE === 'demo') {
    blob = await Mock.download(path);
  } else {
    try {
      const res = await fetchT(apiUrl(path), { headers: authHeaders() }, 20000);
      if (res.status === 401) { openTokenModal(); return; }
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new ApiError(res.status, d.error || `HTTP ${res.status}`);
      }
      blob = await res.blob();
    } catch (e) {
      if (e instanceof ApiError) { toast('Download failed: ' + esc(e.message), 'error'); return; }
      if (e.name === 'AbortError') { toast('Download timed out — server took too long to respond', 'error'); return; }
      enableDemo('Backend not reachable — switching to preview data.');
      blob = await Mock.download(path);
    }
  }
  if (!blob) { toast('No file available for this download', 'error'); return; }
  saveBlob(blob, filename);
  toast('Downloaded <span class="mono">' + esc(filename) + '</span>', 'success');
}

const shotUrl = (runId, file) => {
  const p = `/api/runs/${encodeURIComponent(runId)}/screenshots/${encodeURIComponent(file)}`;
  return MODE === 'demo' ? Mock.asset(p) : withTicket(apiUrl(p));
};

async function openEventStream(runId, h) {
  if (MODE === 'demo') return Mock.stream(runId, h);
  await ensureTicket();
  const es = new EventSource(withTicket(apiUrl('/api/runs/' + encodeURIComponent(runId) + '/events')));
  es.onmessage = e => {
    let msg;
    try {
      const parsed = JSON.parse(e.data);
      msg = parsed.message || JSON.stringify(parsed);
    } catch {
      msg = e.data;
    }
    if (msg === '__DONE__') {
      es.close();
      h.onDone && h.onDone();
    } else {
      h.onEvent && h.onEvent(msg);
    }
  };
  es.onerror = () => { es.close(); h.onError && h.onError(); };
  return { close() { es.close(); } };
}

function openTokenModal() {
  if ($('.token-open')) return;
  openModal({
    title: 'Unlock API access',
    body: `<p class="sub" style="margin-bottom:14px">The Testigator API rejected the request <span class="mono">(HTTP 401)</span>. Enter the token configured via <span class="mono">SQA_API_TOKEN</span> on the server.</p>
      <label class="fld">API token<input id="tk" type="password" class="mono" autocomplete="off" value="${esc(TOKEN)}"></label>
      <label class="fld">API base URL <span class="sub">(empty = same origin)</span>
      <input id="tb" class="mono" placeholder="http://127.0.0.1:8080" value="${esc(API_BASE)}"></label>`,
    footer: `<button type="button" class="btn" data-x>Cancel</button><button type="button" class="btn btn-primary" data-ok>${I('key', 'sm')} Save &amp; retry</button>`,
    onMount(el, close) {
      el.classList.add('token-open');
      el.querySelector('[data-x]').onclick = close;
      el.querySelector('[data-ok]').onclick = () => {
        TOKEN = el.querySelector('#tk').value.trim();
        API_BASE = el.querySelector('#tb').value.trim();
        store.set('sqa_token', TOKEN);
        store.set('tg_token', TOKEN);
        store.set('tg_api_base', API_BASE);
        MODE = null; ticket = null; close(); hideSetupBanner();
        toast('Credentials saved — reconnecting', 'success');
        if (TOKEN) ensureTicket(true);
        handleRoute();
      };
    },
  });
}

function openApiModal() {
  openModal({
    title: 'API connection',
    body: `<p class="sub" style="margin-bottom:14px">Leave base empty when served by <span class="mono">dashboard/server.js</span>. If the server enforces <span class="mono">SQA_API_TOKEN</span>, enter it below.</p>
      <label class="fld">API base URL<input id="ab" class="mono" placeholder="(same origin)" value="${esc(API_BASE)}"></label>
      <label class="fld">Bearer token <span class="sub">(optional)</span><input id="at" type="password" class="mono" autocomplete="off" value="${esc(TOKEN)}"></label>`,
    footer: `<button type="button" class="btn" data-x>Cancel</button><button type="button" class="btn btn-primary" data-ok>${I('check', 'sm')} Save &amp; reconnect</button>`,
    onMount(el, close) {
      el.querySelector('[data-x]').onclick = close;
      el.querySelector('[data-ok]').onclick = () => {
        API_BASE = el.querySelector('#ab').value.trim();
        TOKEN = el.querySelector('#at').value.trim();
        store.set('tg_api_base', API_BASE);
        store.set('sqa_token', TOKEN);
        store.set('tg_token', TOKEN);
        MODE = null; ticket = null; close(); hideSetupBanner();
        toast('Connection settings saved', 'success');
        if (TOKEN) ensureTicket(true);
        handleRoute();
      };
    },
  });
}

/* ---------- Real Server Data Normalizers ---------- */
function kindOfFinding(f) {
  if (f.type === 'bug' || f.type === 'suspected' || f.type === 'info') return f.type;
  if (f.findingType === 'informational') return 'info';
  if (f.findingType === 'environmental' || f.confidence === 'suspected') return 'suspected';
  return 'bug';
}

function normalizeFinding(f) {
  const shotRaw = f.screenshot || f.shot || '';
  return {
    id: f.id || f.ruleId || ('f_' + uid(6)),
    rule: f.ruleId || f.rule || 'general',
    name: f.ruleId || f.name || f.category || 'Finding',
    title: f.title || 'Untitled finding',
    sev: f.severity || f.sev || 'info',
    type: kindOfFinding(f),
    cat: f.category || f.cat || 'General',
    page: f.pageUrl || f.page || '',
    description: f.description || '',
    occurrences: f.occurrences || 1,
    triage: f.triageState || f.triage || 'open',
    hasShot: Boolean(shotRaw || f.hasShot),
    shot: shotRaw ? shotRaw.replace(/^.*\//, '') : '',
    evidence: f.evidence || '',
    fix: f.suggestedFix || f.fix || '',
    matrixCells: f.matrixCells || [],
  };
}

function normalizeRun(r) {
  const rawFindings = Array.isArray(r.findings) ? r.findings : [];
  const findings = rawFindings.map(normalizeFinding);
  const summary = r.summary || {};
  const pages = summary.totalPages ?? (Array.isArray(r.pages) ? r.pages.length : (typeof r.pages === 'number' ? r.pages : 0));
  return {
    id: r.runId || r.id,
    url: r.url || 'Unknown site',
    status: r.status || 'completed',
    score: r.score ?? null,
    startedAt: parseTs(r.startedAt) ?? Date.now(),
    finishedAt: parseTs(r.completedAt || r.finishedAt),
    pages,
    checks: r.checks ?? null,
    summary,
    findings,
    plan: r.plan || null,
    baselineDecisions: r.baselineDecisions || [],
    mode: r.mode || 'matrix',
    pageBudget: r.options?.maxPages ?? r.pageBudget ?? 5,
    active: Boolean(r.options?.activeTesting ?? r.active),
    error: r.error || null,
    options: r.options || {},
  };
}

function normalizeMonitor(m) {
  const sessions = Array.isArray(m.sessions)
    ? m.sessions
    : (m.session?.exists ? [{ role: m.session.role || 'default', ...m.session }] : []);
  return {
    id: m.id,
    label: m.label || m.id,
    url: m.url || '',
    roles: Array.isArray(m.roles) ? m.roles : [],
    intervalHours: m.intervalHours ?? 24,
    maxPages: m.options?.maxPages ?? m.maxPages ?? 5,
    enabled: m.enabled !== false,
    webhookUrl: m.webhookUrl || '',
    newFindingsOnly: m.onlyNewFindings !== undefined ? m.onlyNewFindings !== false : Boolean(m.newFindingsOnly),
    lastRunAt: parseTs(m.lastRunAt),
    nextRunAt: parseTs(m.nextRunAt),
    lastStatus: m.lastStatus || null,
    lastScore: m.lastScore ?? null,
    sessionExpired: Boolean(m.sessionExpired),
    sessions: sessions.map(s => ({
      role: s.role || 'default',
      recordedAt: parseTs(s.recordedAt),
      cookieCount: s.cookieCount || 0,
      domains: s.domains || [],
    })),
  };
}

function normalizeBaseline(b) {
  return {
    id: b.id,
    runId: b.runId || '',
    url: b.pageUrl || b.url || '',
    page: b.pageUrl || b.page || '/',
    viewport: b.viewport || 'desktop',
    label: b.label || 'default',
    status: b.status === 'approved' ? 'approved' : b.status === 'waived' ? 'waived' : (b.status === 'diff' || b.hasDiff ? 'diff' : 'active'),
    masks: Array.isArray(b.maskSelectors) ? b.maskSelectors : (Array.isArray(b.masks) ? b.masks : []),
    baseUrl: b.baselineImageUrl || b.baseUrl || null,
    currentUrl: b.actualImageUrl || b.currentUrl || null,
    diffUrl: b.diffImageUrl || b.diffUrl || null,
    diffRatio: b.diffRatio != null ? (b.diffRatio <= 1 ? b.diffRatio * 100 : b.diffRatio) : null,
    approvedAt: parseTs(b.decidedAt || b.approvedAt),
    waiver: b.waiver || (b.waiverReason ? { reason: b.waiverReason, expiresAt: parseTs(b.waiverExpiresAt) } : null),
    decisions: Array.isArray(b.decisions) ? b.decisions : [],
    baseSeed: b.baseSeed,
    curSeed: b.curSeed,
  };
}

/* ============================== mock domain data (fallback when offline) ============================== */
const RULES = {
  'link.broken': { name: 'Broken internal link', sev: 'high', type: 'bug', cat: 'Links', title: 'Links point to a removed route (404)',
    fix: 'Point the anchor at the canonical route, or add a permanent redirect.\n\n  <a href="/pricing">Pricing</a>   <!-- was /pricing-legacy -->',
    evid: p => `GET ${p} → 404 Not Found (142 ms)\nreferenced from: /products, /blog/release` },
  'a11y.contrast': { name: 'Insufficient color contrast', sev: 'medium', type: 'bug', cat: 'Accessibility', title: 'Body text contrast below 4.5:1',
    fix: 'Darken the muted text token until it clears 4.5:1 against the page background.\n\n  --text-muted: #6b7280 → #4b5563',
    evid: p => `axe-core: color-contrast (serious) on ${p}\n  contrast: 3.14:1 (expected ≥ 4.5:1)` },
  'a11y.focus': { name: 'No visible focus state', sev: 'high', type: 'bug', cat: 'Accessibility', title: 'Interactive elements have no visible focus indicator',
    fix: 'Restore the outline on :focus-visible.\n\n  :where(a, button, input):focus-visible { outline: 2px solid #CEFC21; }',
    evid: p => `Keyboard tab pass on ${p}: 4 interactive controls without focus ring` },
  'perf.lcp': { name: 'Slow Largest Contentful Paint', sev: 'high', type: 'suspected', cat: 'Performance', title: 'LCP above the 2.5 s budget',
    fix: 'Preload the hero image and serve AVIF/WebP.\n\n  <link rel="preload" as="image" href="/hero.avif" fetchpriority="high">',
    evid: p => `${p}: LCP 3.42 s (budget ≤ 2.5 s) · TTFB 810 ms` },
  'console.error': { name: 'Uncaught console errors', sev: 'medium', type: 'bug', cat: 'Console', title: 'Uncaught TypeError during page load',
    fix: 'Guard optional property access before dereferencing.',
    evid: p => `console.error ×2 on ${p}: Cannot read properties of undefined` },
  'viz.shift': { name: 'Visual regression detected', sev: 'medium', type: 'suspected', cat: 'Visual', title: 'Layout differs from approved baseline',
    fix: 'Review the pixel diff and either fix the layout or approve the baseline.',
    evid: p => `Pixel diff on ${p}: 2.41% of pixels differ (threshold 1.0%)` },
};
const SITES = {
  A: { url: 'https://staging.shopnyx.io', pages: ['/', '/pricing', '/products', '/cart', '/checkout'] },
  B: { url: 'https://docs.helios.dev', pages: ['/', '/docs/getting-started', '/docs/api/auth', '/changelog'] },
};
function samplePaths(url, n) {
  const site = Object.values(SITES).find(s => s.url === url);
  const pool = site ? site.pages : ['/', '/pricing', '/about', '/docs', '/login', '/dashboard'];
  return Array.from({ length: Math.max(1, Math.min(n, pool.length + 2)) }, (_, i) => pool[i % pool.length]);
}
function genFindings(rules, pool, seed) {
  const R = rand(seed), out = [];
  for (const rid of rules) {
    const rule = RULES[rid];
    if (!rule) continue;
    const page = pool[Math.floor(R() * pool.length)];
    out.push({
      id: 'f_' + uid(7), ruleId: rid, title: rule.title, severity: rule.sev,
      findingType: rule.type === 'info' ? 'informational' : rule.type === 'suspected' ? 'environmental' : 'bug',
      confidence: rule.type === 'suspected' ? 'suspected' : 'confirmed',
      category: rule.cat, pageUrl: page, occurrences: 1 + Math.floor(R() * 4),
      triageState: 'open', screenshot: R() < 0.7 ? 'shot-' + uid(6) + '.png' : null,
      evidence: rule.evid(page), suggestedFix: rule.fix,
    });
  }
  return out;
}
function scoreFor(findings, R) {
  const w = { critical: 11, high: 7, medium: 3, low: 1 };
  let s = 100;
  for (const f of findings) s -= w[f.severity] || 1;
  return Math.max(38, Math.min(97, Math.round(s + R() * 6 - 3)));
}
function mkRun(siteKey, daysAgo, ruleIds, opt = {}) {
  const site = SITES[siteKey], id = 'run_' + uid(6), seed = strSeed(id + siteKey), R = rand(seed);
  const startedAt = new Date(Date.now() - daysAgo * DAY - Math.floor(R() * 3 * HOUR)).toISOString();
  const maxPages = opt.maxPages || 10;
  const pages = opt.fail ? 0 : Math.max(3, Math.round(maxPages * (0.7 + R() * 0.3)));
  const findings = opt.fail ? [] : genFindings(ruleIds, samplePaths(site.url, pages), seed);
  const bySeverity = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
  const byCategory = {};
  for (const f of findings) {
    bySeverity[f.severity] = (bySeverity[f.severity] || 0) + 1;
    byCategory[f.category] = (byCategory[f.category] || 0) + 1;
  }
  const score = opt.fail ? null : scoreFor(findings, R);
  return {
    runId: id, url: site.url, status: opt.fail ? 'failed' : (opt.running ? 'running' : 'completed'),
    score: opt.running ? null : score, startedAt,
    completedAt: (opt.fail || opt.running) ? null : new Date(Date.parse(startedAt) + 45000 + pages * 2200).toISOString(),
    options: { maxPages, activeTesting: !!opt.active },
    summary: {
      totalPages: opt.running ? 0 : pages, totalFindings: findings.length,
      confirmedBugs: findings.filter(f => f.confidence === 'confirmed').length,
      totalOccurrences: findings.reduce((a, f) => a + f.occurrences, 0),
      recommendationCount: findings.filter(f => f.findingType === 'informational').length,
      bySeverity, byCategory,
    },
    findings: opt.running ? [] : findings,
    error: opt.fail ? 'Crawl aborted — target unreachable.' : null,
    pending: opt.running ? { pages, findings, score } : undefined,
  };
}
function pathRR(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function pageLayout(seed, mutated) {
  const R = rand((seed * 2654435761) >>> 0 || 7); const W = 480, H = 320, L = { W, H };
  L.nav = { x: 0, y: 0, w: W, h: 42 };
  L.banner = (mutated && (seed % 4) !== 0) ? { x: 0, y: 42, w: W, h: 24 } : null;
  const top = L.banner ? L.banner.y + L.banner.h + 18 : 64, hx = 36;
  L.heroHead = { x: hx, y: top + ((R() * 8) | 0), w: 190 + ((R() * 70) | 0), h: 22 };
  L.heroSub1 = { x: hx, y: L.heroHead.y + 34, w: 250, h: 9 };
  L.heroSub2 = { x: hx, y: L.heroHead.y + 50, w: 210, h: 9 };
  L.heroBtn = { x: hx, y: L.heroHead.y + 72, w: 104, h: 28, c: (mutated && seed % 3 === 0) ? '#B1DA00' : '#CEFC21' };
  L.heroArt = { x: 316, y: top + 2, w: 128, h: 112 };
  const cardsY = Math.max(L.heroArt.y + L.heroArt.h + 16, L.heroBtn.y + L.heroBtn.h + 24);
  const gap = 14, cw = (W - hx * 2 - gap * 2) / 3;
  L.cards = [0, 1, 2].map(i => ({ x: hx + i * (cw + gap), y: cardsY + ((mutated && (seed % 3) === i) ? 10 : 0), w: cw, h: 78 }));
  L.footer = { x: 0, y: H - 34, w: W, h: 34 };
  return L;
}
function drawPage(cv, seed, mutated) {
  const L = pageLayout(seed, mutated), g = cv.getContext('2d');
  g.fillStyle = '#F6F8F3'; g.fillRect(0, 0, L.W, L.H);
  g.fillStyle = '#151D14'; g.fillRect(L.nav.x, L.nav.y, L.nav.w, L.nav.h);
  g.fillStyle = '#CEFC21'; pathRR(g, 16, 13, 30, 16, 3); g.fill();
  if (L.banner) { g.fillStyle = '#FEF3C7'; g.fillRect(L.banner.x, L.banner.y, L.banner.w, L.banner.h); }
  g.fillStyle = '#0B0F0A'; g.fillRect(L.heroHead.x, L.heroHead.y, L.heroHead.w, L.heroHead.h);
  g.fillStyle = '#929C89'; g.fillRect(L.heroSub1.x, L.heroSub1.y, L.heroSub1.w, L.heroSub1.h);
  g.fillStyle = L.heroBtn.c; pathRR(g, L.heroBtn.x, L.heroBtn.y, L.heroBtn.w, L.heroBtn.h, 5); g.fill();
  g.fillStyle = '#E5ECE0'; pathRR(g, L.heroArt.x, L.heroArt.y, L.heroArt.w, L.heroArt.h, 6); g.fill();
  for (const c of L.cards) { g.fillStyle = '#FFFFFF'; pathRR(g, c.x, c.y, c.w, c.h, 6); g.fill(); }
  g.fillStyle = '#101710'; g.fillRect(L.footer.x, L.footer.y, L.footer.w, L.footer.h);
  return L;
}
function regionsForSelectors(sels, L) {
  const rects = [];
  for (const s of sels) {
    const t = String(s).toLowerCase();
    if (t.includes('nav')) rects.push(L.nav);
    if (t.includes('banner') || t.includes('promo') || t.includes('ad')) L.banner && rects.push(L.banner);
    if (t.includes('hero')) rects.push({ x: 30, y: L.heroHead.y - 8, w: 292, h: 140 });
    if (t.includes('footer')) rects.push(L.footer);
    if (t.includes('card')) rects.push(...L.cards);
  }
  return rects;
}
function pixelDiff(base, cur, maskRects) {
  const w = base.width, h = base.height;
  let A, B;
  try { A = base.getContext('2d').getImageData(0, 0, w, h).data; B = cur.getContext('2d').getImageData(0, 0, w, h).data; }
  catch { return { ratio: null, canvas: null }; }
  const out = document.createElement('canvas'); out.width = w; out.height = h;
  const og = out.getContext('2d'), img = og.createImageData(w, h), d = img.data;
  let changed = 0, total = 0;
  const inMask = (x, y) => maskRects.some(m => x >= m.x && x < m.x + m.w && y >= m.y && y < m.y + m.h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (inMask(x, y)) { d[i + 3] = 0; continue; }
    total++;
    const dr = A[i] - B[i], dg = A[i + 1] - B[i + 1], db = A[i + 2] - B[i + 2];
    if (dr * dr + dg * dg + db * db > 2704) { changed++; d[i] = 248; d[i + 1] = 113; d[i + 2] = 113; d[i + 3] = 255; }
    else { const l = (A[i] * .299 + A[i + 1] * .587 + A[i + 2] * .114) | 0; d[i] = Math.max(11, (l * 0.24) | 0); d[i + 1] = Math.max(15, (l * 0.28) | 0); d[i + 2] = Math.max(10, (l * 0.22) | 0); d[i + 3] = 255; }
  }
  og.putImageData(img, 0, 0);
  return { ratio: total ? (changed / total) * 100 : 0, canvas: out };
}
function need(arr, id, key = 'id') {
  const x = arr.find(z => z[key] === id);
  if (!x) throw new ApiError(404, 'Not found: ' + id);
  return x;
}
function pubRun(r) { const { pending, ...rest } = r; return rest; }

const Mock = {
  db: null, shots: new Map(),
  init() {
    if (this.db) return;
    const runs = [
      mkRun('A', 6.2, ['a11y.contrast', 'perf.lcp', 'console.error']),
      mkRun('A', 2.1, ['a11y.contrast', 'a11y.focus', 'perf.lcp', 'viz.shift']),
      mkRun('B', 1.2, ['a11y.contrast', 'console.error']),
    ];
    const baselines = [
      { id: 'bl_home', runId: runs[1].runId, pageUrl: SITES.A.url + '/', viewport: 'desktop', label: 'default', status: 'diff', maskSelectors: [], baseSeed: 11, curSeed: 21 },
      { id: 'bl_pricing', runId: runs[1].runId, pageUrl: SITES.A.url + '/pricing', viewport: 'desktop', label: 'default', status: 'approved', maskSelectors: ['.promo-banner'], baseSeed: 12, curSeed: 12, decidedAt: new Date(Date.now() - DAY).toISOString() },
    ];
    const monitors = [
      { id: 'mon_aurora', label: 'Aurora staging', url: SITES.A.url, roles: ['admin', 'guest'], intervalHours: 6, options: { maxPages: 10 }, onlyNewFindings: true, lastRunAt: new Date(Date.now() - 2 * HOUR).toISOString(), nextRunAt: new Date(Date.now() + 4 * HOUR).toISOString(), sessions: [{ role: 'admin', recordedAt: new Date(Date.now() - DAY).toISOString(), cookieCount: 4 }] },
    ];
    this.db = { runs, monitors, baselines, recordStatus: { active: false }, drafts: {} };
  },
  async handle(m, path, body) {
    await sleep(100);
    const i = path.indexOf('?'), q = new URLSearchParams(i < 0 ? '' : path.slice(i + 1)), p = i < 0 ? path : path.slice(0, i);
    const db = this.db;
    let x;
    if (p === '/api/runs' && m === 'GET') {
      const fUrl = q.get('url');
      const list = fUrl ? db.runs.filter(r => r.url === fUrl) : db.runs;
      return clone({ runs: list.map(pubRun), count: list.length });
    }
    if (p === '/api/runs' && m === 'POST') {
      const target = body.url || db.drafts[body.planDraftId]?.url || 'https://staging.example.com';
      const maxPages = body.options?.maxPages || 5;
      const r = mkRun('A', 0, ['a11y.contrast', 'perf.lcp', 'console.error'], { running: true, maxPages, active: body.options?.activeTesting });
      r.url = target;
      r.options = { ...(r.options || {}), ...(body.options || {}) };
      db.runs.unshift(r);
      return clone({ runId: r.runId, mode: 'matrix' });
    }
    if ((x = p.match(/^\/api\/runs\/([\w-]+)$/)) && m === 'GET') return clone(pubRun(need(db.runs, x[1], 'runId')));
    if ((x = p.match(/^\/api\/runs\/([\w-]+)$/)) && m === 'DELETE') {
      const r = need(db.runs, x[1], 'runId');
      if (r.status === 'running' || r.status === 'queued') throw new ApiError(409, 'Cannot delete active run');
      db.runs = db.runs.filter(z => z.runId !== x[1]);
      return { ok: true, deleted: x[1] };
    }
    if ((x = p.match(/^\/api\/runs\/([\w-]+)\/rerun$/)) && m === 'POST') {
      const prev = need(db.runs, x[1], 'runId');
      const r = mkRun('A', 0, ['a11y.contrast', 'perf.lcp', 'console.error'], { running: true, maxPages: prev.options?.maxPages || 5, active: prev.options?.activeTesting });
      r.url = prev.url; r.options = { ...(prev.options || {}) };
      db.runs.unshift(r);
      return clone({ runId: r.runId, mode: 'matrix', rerunOf: prev.runId });
    }
    if ((x = p.match(/^\/api\/runs\/([\w-]+)\/cancel$/)) && m === 'POST') {
      const r = need(db.runs, x[1], 'runId'); r.status = 'cancelled'; delete r.pending; return { ok: true };
    }
    if ((x = p.match(/^\/api\/runs\/([\w-]+)\/diff$/)) && m === 'GET') {
      const cur = need(db.runs, x[1], 'runId');
      const ag = q.get('against');
      const prev = ag
        ? need(db.runs, ag, 'runId')
        : db.runs.find(r => r.runId !== cur.runId && r.url === cur.url && r.status === 'completed');
      if (!prev) throw new ApiError(404, 'No earlier run for this URL to compare against');
      return clone({ runId: cur.runId, against: prev.runId, scoreDelta: (cur.score ?? 0) - (prev.score ?? 0), newFindings: cur.findings.slice(0, 1), resolvedFindings: prev.findings.slice(0, 1), persistentFindings: cur.findings.slice(1), summary: 'Compared with previous run.' });
    }
    if ((x = p.match(/^\/api\/runs\/([\w-]+)\/findings$/)) && m === 'PATCH') {
      const r = need(db.runs, x[1], 'runId');
      const f = (r.findings || []).find(z => z.ruleId === body.ruleId && z.pageUrl === body.pageUrl);
      if (f) f.triageState = body.state;
      return { ok: true };
    }
    if ((x = p.match(/^\/api\/runs\/([\w-]+)\/publish$/)) && m === 'POST') return { ok: true, target: body.target, details: 'Demo publish succeeded' };
    if (p === '/api/plan' && m === 'POST') {
      const draftId = 'draft_' + uid(7);
      const plan = {
        targetUrl: body.url,
        flows: [{ name: 'Primary navigation smoke', description: 'Verify core route loading', steps: [{ action: 'goto', selector: body.url }, { action: 'assertVisible', selector: 'main' }] }],
        apiEndpoints: [{ method: 'GET', path: '/api/health', expectedStatus: 200, description: 'Health check' }],
        fuzzTargets: [], a11yRules: ['color-contrast', 'label'], browsers: ['chromium'], executors: ['security', 'accessibility-deep', 'perf', 'visual'],
      };
      db.drafts[draftId] = { url: body.url, plan };
      return clone({ draftId, plan });
    }
    if (p === '/api/monitors' && m === 'GET') return clone({ monitors: db.monitors, schedulerEnabled: true });
    if (p === '/api/monitors' && m === 'POST') {
      const mon = { id: body.id || slugify(body.label), label: body.label, url: body.url, roles: body.roles || [], intervalHours: body.intervalHours || 24, enabled: body.enabled !== false, webhookUrl: body.webhookUrl || '', options: body.options || { maxPages: 5 }, onlyNewFindings: body.onlyNewFindings !== false, sessions: [] };
      db.monitors.unshift(mon);
      return clone({ monitor: mon });
    }
    if ((x = p.match(/^\/api\/monitors\/([\w-]+)$/)) && m === 'PUT') {
      const mon = need(db.monitors, x[1]); Object.assign(mon, body); return clone({ monitor: mon });
    }
    if ((x = p.match(/^\/api\/monitors\/([\w-]+)$/)) && m === 'DELETE') {
      db.monitors = db.monitors.filter(z => z.id !== x[1]); return { deleted: x[1] };
    }
    if ((x = p.match(/^\/api\/monitors\/([\w-]+)\/run$/)) && m === 'POST') {
      const mon = need(db.monitors, x[1]);
      const r = mkRun('A', 0, ['a11y.contrast', 'perf.lcp'], { running: true, maxPages: mon.options?.maxPages || 5 });
      r.url = mon.url; db.runs.unshift(r); return { runId: r.runId, monitorId: mon.id };
    }
    if ((x = p.match(/^\/api\/monitors\/([\w-]+)\/record-login$/)) && m === 'POST') {
      const role = q.get('role') || 'default';
      db.recordStatus = { active: true, monitorId: x[1], currentUrl: need(db.monitors, x[1]).url, elapsedMs: 0, role };
      setTimeout(() => { db.recordStatus = { active: false }; }, 8000);
      return { started: true, monitorId: x[1], role };
    }
    if ((x = p.match(/^\/api\/monitors\/([\w-]+)\/session$/)) && m === 'DELETE') {
      const mon = need(db.monitors, x[1]); const role = q.get('role');
      mon.sessions = (mon.sessions || []).filter(s => s.role !== role);
      return { deleted: true };
    }
    if (p === '/api/record-status' && m === 'GET') return clone(db.recordStatus);
    if (p === '/api/record-cancel' && m === 'POST') { db.recordStatus = { active: false }; return { ok: true }; }
    if (p === '/api/baselines' && m === 'GET') return clone({ baselines: db.baselines });
    if ((x = p.match(/^\/api\/runs\/([\w-]+)\/baselines$/)) && m === 'GET') return clone({ baselines: db.baselines.filter(b => b.runId === x[1]) });
    if ((x = p.match(/^\/api\/baselines\/([\w-]+)\/masks$/)) && m === 'PUT') {
      const b = need(db.baselines, x[1]); b.maskSelectors = body.maskSelectors || []; return clone({ ok: true, baseline: b });
    }
    if ((x = p.match(/^\/api\/baselines\/([\w-]+)\/approve$/)) && m === 'POST') {
      const b = need(db.baselines, x[1]); b.baseSeed = b.curSeed; b.status = 'approved'; b.decidedAt = new Date().toISOString();
      b.decisions = [{ action: 'approved', waiverReason: body.reason || 'Approved baseline', decidedAt: b.decidedAt, decidedBy: 'preview-user' }, ...(b.decisions || [])];
      return clone({ ok: true, baseline: b });
    }
    if ((x = p.match(/^\/api\/baselines\/([\w-]+)\/waive$/)) && m === 'POST') {
      const b = need(db.baselines, x[1]); b.status = 'waived'; b.waiverReason = body.reason; b.waiverExpiresAt = body.expiresAt;
      b.decisions = [{ action: 'waived', waiverReason: body.reason, waiverExpiresAt: body.expiresAt, decidedAt: new Date().toISOString(), decidedBy: 'preview-user' }, ...(b.decisions || [])];
      return clone({ ok: true, baseline: b });
    }
    if (p === '/api/trends' && m === 'GET') {
      const fUrl = q.get('url');
      const scoped = fUrl ? db.runs.filter(r => r.url === fUrl) : db.runs;
      const comp = scoped.filter(r => r.status === 'completed' && r.score != null);
      return clone({
        totalRuns: scoped.length, completedRuns: comp.length, failedRuns: scoped.filter(r => r.status === 'failed').length,
        avgScore: comp.length ? Math.round(comp.reduce((a, r) => a + r.score, 0) / comp.length) : null,
        scoreTrend: comp.slice(-10).map(r => ({ runId: r.runId, url: r.url, startedAt: r.startedAt, score: r.score })),
        findingsBySeverity: { critical: 0, high: 3, medium: 4, low: 1, info: 0 },
        findingsByCategory: { Accessibility: 3, Performance: 2, Console: 2, Visual: 1 },
        flakyTests: [],
      });
    }
    throw new ApiError(404, 'Not found (demo): ' + m + ' ' + p);
  },
  stream(runId, h) {
    const r = need(this.db.runs, runId, 'runId');
    const msgs = ['crawl: starting discovery', 'progress: 35% (2/5 pages)', 'finding: a11y.contrast — Body text contrast [medium]', 'progress: 80% (4/5 pages)', 'wrap-up: finalizing score'];
    let i = 0;
    const iv = setInterval(() => {
      if (r.status !== 'running') { clearInterval(iv); return; }
      if (i >= msgs.length) {
        clearInterval(iv);
        const p = r.pending || {};
        r.status = 'completed'; r.score = p.score ?? 86; r.findings = p.findings || []; r.summary.totalPages = p.pages || 5;
        delete r.pending;
        h.onDone && h.onDone();
        return;
      }
      h.onEvent && h.onEvent(msgs[i++]);
    }, 600);
    return { close() { clearInterval(iv); } };
  },
  async download(path) {
    return new Blob([JSON.stringify({ demoExportFor: path }, null, 2)], { type: 'application/json' });
  },
  asset() { return ''; },
};

/* ============================== shared UI components ============================== */
const SEV = { critical: { label: 'Critical' }, high: { label: 'High' }, medium: { label: 'Medium' }, low: { label: 'Low' }, info: { label: 'Info' } };
const SEV_ORDER = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
const TY = { bug: 'Bug', suspected: 'Suspected', info: 'Info' };
const TRIAGE = [
  { id: 'open', short: 'Open', icon: 'alert' },
  { id: 'acknowledged', short: 'Ack', icon: 'eye' },
  { id: 'false_positive', short: 'False pos', icon: 'ban' },
  { id: 'fixed', short: 'Fixed', icon: 'wrench' },
];
const TRI_LABEL = { open: 'open', acknowledged: 'acknowledged', false_positive: 'false positive', fixed: 'fixed' };
const verdict = s => s >= 90 ? { label: 'Excellent', cls: 'ok' } : s >= 75 ? { label: 'Good', cls: 'good' } : s >= 50 ? { label: 'Needs work', cls: 'warn' } : { label: 'At risk', cls: 'bad' };

function ringSVG(score, opt = {}) {
  const size = opt.size || 52, sw = opt.stroke || 5, r = (size - sw) / 2 - 1, c = 2 * Math.PI * r;
  const v = score == null ? 0 : Math.max(0, Math.min(100, score));
  const cls = score == null ? 'na' : verdict(score).cls;
  const fs = opt.big ? 30 : size >= 52 ? 15 : 12;
  return `<svg class="ring ${cls}" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${score == null ? 'Score pending' : 'Score ' + Math.round(score) + ' of 100'}">
    <circle class="rg" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${sw}"/>
    <circle class="rf" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${sw}" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${c.toFixed(1)}" data-off="${(c * (1 - v / 100)).toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
    <text x="50%" y="${(size / 2 + fs * 0.36).toFixed(1)}" text-anchor="middle" font-size="${fs}" class="rt" data-score="${score ?? ''}">${score == null ? '–' : Math.round(score)}</text></svg>`;
}

function animateRings(scope) {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    (scope || document).querySelectorAll('.rf').forEach(el => { el.style.strokeDashoffset = el.dataset.off; });
  }));
}

const statusPill = st => {
  const M = { running: 'Active', queued: 'Queued', completed: 'Completed', failed: 'Failed', cancelled: 'Cancelled' };
  return `<span class="pill st-${esc(st)}"><span class="dot"></span>${esc(M[st] || st)}</span>`;
};
const verdictChip = s => s == null ? '' : `<span class="verdict v-${verdict(s).cls}">${verdict(s).label}</span>`;
const sevChip = s => `<span class="sev sv-${esc(s)}">${esc(SEV[s]?.label || s)}</span>`;
const typeChip = t => `<span class="ty ty-${esc(t)}">${esc(TY[t] || t)}</span>`;

function runCounts(run) {
  const c = { critical: 0, high: 0, medium: 0, low: 0, info: 0, bugs: 0, suspected: 0, infoCount: 0, occ: 0, openHigh: 0, openTotal: 0, triaged: 0, total: 0 };
  if (run.findings && run.findings.length > 0) {
    for (const f of run.findings) {
      c[f.sev] = (c[f.sev] || 0) + 1;
      c[f.type === 'bug' ? 'bugs' : f.type === 'suspected' ? 'suspected' : 'infoCount']++;
      c.occ += f.occurrences || 1;
      c.total++;
      if (f.triage === 'open') c.openTotal++;
      else c.triaged++;
      if ((f.sev === 'critical' || f.sev === 'high') && f.triage === 'open') c.openHigh++;
    }
    return c;
  }
  const s = run.summary || {};
  const bySev = s.bySeverity || {};
  c.critical = bySev.critical || 0;
  c.high = bySev.high || 0;
  c.medium = bySev.medium || 0;
  c.low = bySev.low || 0;
  c.info = bySev.info || 0;
  c.bugs = s.confirmedBugs ?? 0;
  c.occ = s.totalOccurrences ?? s.totalFindings ?? 0;
  c.total = s.totalFindings ?? 0;
  c.openTotal = c.total;
  c.infoCount = s.recommendationCount ?? 0;
  c.openHigh = c.critical + c.high;
  return c;
}

const emptyState = (t, s, ic = 'search') => `<div class="empty">${I(ic, 'lg')}<h3>${t}</h3><p class="sub">${s}</p></div>`;
const loadingHTML = () => `<div class="skel"></div><div class="skel" style="height:160px"></div><div class="skel" style="height:220px"></div>`;
function errorPanel(e) {
  return `<div class="card error-panel">${I('alert')}<h2>Something went wrong</h2>
    <p class="sub mono">${esc(e.message || String(e))}</p>
    <button type="button" class="btn" id="err-retry">${I('refresh', 'sm')} Try again</button></div>`;
}

function scoreTrendSVG(series) {
  if (!series.length) return '<p class="sub" style="padding:12px 0">No completed runs yet.</p>';
  const ordered = [...series].sort((a, b) => (parseTs(a.startedAt || a.date) || 0) - (parseTs(b.startedAt || b.date) || 0));
  const W = 860, H = 240, L = 36, R = 12, T = 22, B = 30;
  const iw = (W - L - R) / ordered.length, bw = Math.min(48, iw * 0.55);
  const y = v => T + (100 - v) / 100 * (H - T - B);
  let grid = '';
  [0, 25, 50, 75, 100].forEach(v => {
    grid += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="gl"/><text x="${L - 8}" y="${y(v) + 3}" class="gl-t" text-anchor="end">${v}</text>`;
  });
  let bars = '';
  ordered.forEach((d, i) => {
    const id = d.runId || d.id;
    const sc = d.score ?? 0;
    const dt = d.startedAt || d.date;
    const x = L + i * iw + (iw - bw) / 2, yy = y(sc), h = y(0) - yy;
    bars += `<a href="#/runs/${encodeURIComponent(id)}" class="cbar" aria-label="${esc(d.url)} — score ${sc} of 100">
      <rect x="${x.toFixed(1)}" y="${yy.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="4" class="bv bv-${verdict(sc).cls}"><title>${esc(d.url)} — ${sc}/100 · ${abs(dt)}</title></rect>
      <text x="${(x + bw / 2).toFixed(1)}" y="${(yy - 7).toFixed(1)}" class="bv-t" text-anchor="middle">${sc}</text>
      <text x="${(x + bw / 2).toFixed(1)}" y="${H - 10}" class="xl" text-anchor="middle">${dateShort(dt)}</text></a>`;
  });
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Score per completed run">${grid}${bars}</svg>`;
}

function sevBarHTML(s) {
  const keys = ['critical', 'high', 'medium', 'low', 'info'].filter(k => k !== 'info' || (s.info || 0) > 0);
  const tot = keys.reduce((a, k) => a + (s[k] || 0), 0);
  if (!tot) return '<p class="sub" style="padding:10px 0">No findings recorded — clean board.</p>';
  const seg = k => `<span class="sbseg sb-${k}" style="flex:${Math.max(s[k] || 0, 0.001)}" title="${SEV[k].label}: ${s[k] || 0}"></span>`;
  const leg = k => `<span class="sl"><span class="dot d-${k}"></span>${SEV[k].label} <b class="tnum">${s[k] || 0}</b></span>`;
  return `<div class="sevstack" role="img" aria-label="Findings by severity">${keys.map(seg).join('')}</div>
    <div class="sevleg">${keys.map(leg).join('')}</div>`;
}

/* ============================== view: Runs ============================== */
async function RunsView() {
  document.title = 'Runs · Testigator';
  const [runsResp, trends] = await Promise.all([
    api('GET', '/api/runs'),
    api('GET', '/api/trends').catch(() => null),
  ]);
  const rawList = Array.isArray(runsResp) ? runsResp : (runsResp.runs || []);
  let sorted = rawList.map(normalizeRun).sort((a, b) => b.startedAt - a.startedAt);
  let completed = sorted.filter(r => r.status === 'completed' && r.score != null);
  const avg = trends?.avgScore != null ? trends.avgScore : (completed.length ? completed.reduce((a, r) => a + r.score, 0) / completed.length : null);
  const tSev = trends?.findingsBySeverity || {};
  const urgentTotal = (tSev.critical || 0) + (tSev.high || 0);
  const openHigh = trends ? urgentTotal : sorted.reduce((a, r) => a + runCounts(r).openHigh, 0);
  const totalPages = sorted.reduce((a, r) => a + (r.pages || 0), 0);
  const worst = sorted.slice().sort((a, b) => runCounts(b).openHigh - runCounts(a).openHigh)[0];

  const computeStCounts = list => {
    const sc = { all: list.length, running: 0, completed: 0, failed: 0 };
    list.forEach(r => {
      const k = r.status === 'queued' ? 'running' : (r.status === 'cancelled' ? 'failed' : r.status);
      sc[k] = (sc[k] || 0) + 1;
    });
    return sc;
  };
  let stCounts = computeStCounts(sorted);
  const sites = [...new Set(sorted.map(r => r.url).filter(Boolean))];
  const state = { q: '', status: 'all', site: 'all' };

  main.innerHTML = `<div class="vwrap">
    ${openHigh > 0 ? `<div class="hi-banner" role="alert">${I('alert')}
      <p><strong>${openHigh} high-priority ${openHigh === 1 ? 'finding needs' : 'findings need'} attention</strong> across your runs${worst && runCounts(worst).openHigh ? ` — worst: <span class="mono">${esc(host(worst.url))}</span>` : ''}.</p>
      ${worst && runCounts(worst).openHigh ? `<a class="btn btn-sm" href="#/runs/${encodeURIComponent(worst.id)}">${I('eye', 'sm')} Review run</a>` : ''}</div>` : ''}
    <div class="page-head"><div><h1>Runs</h1><p class="sub">Crawl, plan, test &amp; gate your web apps</p></div></div>
    <section class="kpis card" aria-label="Key metrics">
      <div class="kpi"><span class="kl">Average score</span><span class="kv tnum" id="kpi-avg">${avg != null ? Math.round(avg) : '—'}</span><span class="ks" id="kpi-avg-sub">across ${completed.length} scored run${completed.length === 1 ? '' : 's'}</span></div>
      <div class="kpi"><span class="kl">Runs completed</span><span class="kv tnum" id="kpi-comp">${completed.length}</span><span class="ks" id="kpi-comp-sub">of ${sorted.length} total</span></div>
      <div class="kpi ${openHigh ? 'hot' : ''}"><span class="kl">High-priority issues</span><span class="kv tnum" id="kpi-high">${openHigh}</span><span class="ks">critical + high findings</span></div>
      <div class="kpi"><span class="kl">Pages audited</span><span class="kv tnum" id="kpi-pages">${fmtN(totalPages)}</span><span class="ks">across recorded scans</span></div>
    </section>
    <section class="card composer" aria-labelledby="ns-h">
      <h2 id="ns-h">New scan</h2>
      <p class="hint">Paste a public URL (or run with <span class="mono">SQA_ALLOW_PRIVATE=true</span> for localhost), adjust crawl depth, and optionally review the AI plan before starting.</p>
      <label class="sr-only" for="scan-url">Target URL</label>
      <div class="url-wrap">${I('globe')}<input id="scan-url" type="url" class="mono" placeholder="https://staging.example.com" spellcheck="false" autocomplete="off"></div>
      <div id="scan-err" class="err-line" role="alert" hidden></div>
      <div class="composer-grid">
        <fieldset><legend>Page budget</legend>
          <div class="budget-row">
            <div class="seg" role="group" aria-label="Page budget">
              ${[5, 15, 30].map(b => `<button type="button" data-b="${b}" aria-pressed="${b === 5}">${b}</button>`).join('')}
              <button type="button" data-b="custom" aria-pressed="false">Custom</button>
            </div>
            <div class="reveal" id="budget-custom" style="width:96px"><div><input type="number" min="1" max="100" value="10" aria-label="Custom page budget" class="tnum"></div></div>
          </div>
        </fieldset>
        <fieldset><legend>Executors</legend>
          <div class="flows">
            ${[['security', 'Security', 'Headers, cookies, mixed content, CORS'],
               ['accessibility-deep', 'Accessibility (WCAG 2.x)', 'axe-core A/AA audit, contrast & labels'],
               ['api-contract', 'API contracts', 'Replays captured endpoints & checks schemas'],
               ['perf', 'Performance', 'LCP, CLS, TBT, TTFB budgets'],
               ['visual', 'Visual baselines', 'Pixel diffs against approved captures'],
               ['active', 'Active input testing', 'Bounded fuzzing & injection — needs authorization']]
              .map(([id, n, d]) => `<label class="flow-opt"><input type="checkbox" data-flow="${id}" ${id !== 'active' ? 'checked' : ''}><span><span class="fn">${n}</span><span class="fd">${d}</span></span></label>`).join('')}
          </div>
        </fieldset>
      </div>
      <div class="adv-bar">
        <button type="button" class="adv-toggle" id="adv-toggle" aria-expanded="false" aria-controls="adv-panel">${I('chevR', 'sm chev')} Advanced crawl &amp; matrix options</button>
      </div>
      <div class="reveal" id="adv-panel"><div>
        <div class="adv-grid">
          <label class="fld" style="margin:0">Crawl depth<select id="adv-depth"><option value="1">1 hop</option><option value="2" selected>2 hops (default)</option><option value="3">3 hops</option></select></label>
          <label class="fld" style="margin:0">Viewports<select id="adv-vp"><option value="default" selected>Default (desktop + mobile)</option><option value="desktop">Desktop only</option><option value="mobile">Mobile only</option></select></label>
          <fieldset style="border:0"><legend style="font-size:12.5px;font-weight:600;color:var(--text-2);margin-bottom:5px;text-transform:none;letter-spacing:0">Browsers</legend>
            <div class="adv-checks">
              <label><input type="checkbox" class="adv-br" value="chromium" checked> Chromium</label>
              <label><input type="checkbox" class="adv-br" value="firefox"> Firefox</label>
              <label><input type="checkbox" class="adv-br" value="webkit"> WebKit</label>
            </div>
          </fieldset>
        </div>
      </div></div>
      <div class="reveal auth-row" id="auth-reveal"><div>
        <div class="auth-box">${I('shield')}
          <label><input type="checkbox" id="auth-check"><span>I am authorized to test this site actively. Testigator will send bounded test payloads to discovered forms and endpoints.</span></label>
        </div></div></div>
      <div class="composer-actions">
        <button type="button" class="btn btn-primary" id="btn-start">${I('play', 'sm')} Start scan</button>
        <button type="button" class="btn" id="btn-plan">${I('terminal', 'sm')} Review plan</button>
        <span class="note">Review plan drafts an AI test plan you can trim before execution.</span>
      </div>
    </section>
    <section aria-labelledby="rr-h">
      <div class="runs-toolbar">
        <div class="searchbox">${I('search', 'sm')}<input id="run-search" placeholder="Search runs by URL…  ( / )" aria-label="Search runs by URL" autocomplete="off"></div>
        ${sites.length > 1 ? `<select id="run-site" aria-label="Filter by target site" style="width:auto;max-width:240px">
          <option value="all">All targets (${sites.length})</option>
          ${sites.map(u => `<option value="${esc(u)}">${esc(host(u))}</option>`).join('')}
        </select>` : ''}
        <div class="pills" role="group" aria-label="Filter by status">
          ${[['all', 'All'], ['running', 'Active'], ['completed', 'Completed'], ['failed', 'Failed']].map(([s, l]) => `<button type="button" class="fpill" data-st="${s}" aria-pressed="${s === 'all'}">${l}<span class="pc tnum" data-pc="${s}">${stCounts[s] || 0}</span></button>`).join('')}
        </div>
      </div>
      <div class="card runs-list" id="runs-list" aria-labelledby="rr-h"><h2 id="rr-h" class="sr-only">Recent runs</h2></div>
    </section></div>`;

  const selected = new Set(['security', 'accessibility-deep', 'api-contract', 'perf', 'visual']);
  let budget = '5', authOk = false;
  const errBox = $('#scan-err');
  const showErr = (msg, el) => {
    errBox.hidden = false;
    errBox.innerHTML = `${I('alert', 'sm')}<span>${esc(msg)}</span>`;
    if (el) { el.classList.add('invalid'); el.focus(); }
  };
  const clearErr = () => { errBox.hidden = true; $$('.invalid').forEach(e => e.classList.remove('invalid')); };
  $('#scan-url').addEventListener('input', clearErr);

  const advBtn = $('#adv-toggle');
  advBtn.addEventListener('click', () => {
    const open = advBtn.getAttribute('aria-expanded') === 'true';
    advBtn.setAttribute('aria-expanded', String(!open));
    $('#adv-panel').classList.toggle('open', !open);
  });

  $$('.composer [data-b]').forEach(b => b.onclick = () => {
    budget = b.dataset.b;
    $$('.composer [data-b]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    $('#budget-custom').classList.toggle('open', budget === 'custom');
  });

  $$('.composer [data-flow]').forEach(cb => cb.addEventListener('change', () => {
    cb.checked ? selected.add(cb.dataset.flow) : selected.delete(cb.dataset.flow);
    if (cb.dataset.flow === 'active') {
      $('#auth-reveal').classList.toggle('open', cb.checked);
      if (!cb.checked) { authOk = false; $('#auth-check').checked = false; }
      clearErr();
    }
  }));
  $('#auth-check').addEventListener('change', e => { authOk = e.target.checked; if (authOk) clearErr(); });

  function collect() {
    clearErr();
    const raw = $('#scan-url').value.trim();
    let u = null;
    try { u = new URL(raw); } catch {}
    if (!u || !/^https?:$/.test(u.protocol)) return { err: 'Enter a valid http(s) target URL, e.g. https://staging.example.com', el: $('#scan-url') };
    if (!selected.size) return { err: 'Select at least one executor group to run.', el: null };
    const browsers = $$('.adv-br:checked').map(b => b.value);
    if (!browsers.length) return { err: 'Select at least one browser under Advanced options.', el: null };
    const activeTesting = selected.has('active');
    if (activeTesting && !authOk) return { err: 'Confirm target authorization before enabling active input testing.', el: $('#auth-check') };
    const maxPages = budget === 'custom' ? Math.min(Math.max(+($('#budget-custom input').value || 10), 1), 100) : +budget;
    const maxDepth = +($('#adv-depth')?.value || 2);
    const vp = $('#adv-vp')?.value || 'default';
    const viewports = vp === 'desktop' ? [{ name: 'desktop', width: 1280, height: 800 }] : vp === 'mobile' ? [{ name: 'mobile', width: 390, height: 844 }] : undefined;
    const allDefaultsChecked = ['security', 'accessibility-deep', 'api-contract', 'perf', 'visual'].every(k => selected.has(k));
    const executors = allDefaultsChecked
      ? undefined
      : [...selected].filter(k => k !== 'active').concat(['e2e', 'legacy-links', 'legacy-console', 'legacy-network'], activeTesting ? ['fuzz', 'injection', 'authz'] : []);
    return {
      ok: true,
      url: u.href,
      options: {
        maxPages, maxDepth, activeTesting, authorizedTarget: authOk,
        ...(browsers.length > 1 || browsers[0] !== 'chromium' ? { browsers } : {}),
        ...(viewports ? { viewports } : {}),
        ...(executors ? { executors } : {}),
      },
    };
  }

  async function launch(review, btn) {
    const v = collect();
    if (!v.ok) { showErr(v.err, v.el); return; }
    btn.classList.add('loading');
    try {
      if (review) {
        const draft = await api('POST', '/api/plan', { url: v.url, options: v.options });
        openPlanDrawer(draft, v.url, async trimmedPlan => {
          const run = await api('POST', '/api/runs', { planDraftId: draft.draftId || draft.planDraftId, plan: trimmedPlan });
          toast('Approved plan started — live progress streaming', 'success');
          navigate('#/runs/' + encodeURIComponent(run.runId || run.id));
        });
      } else {
        const run = await api('POST', '/api/runs', { url: v.url, mode: 'matrix', options: v.options });
        toast('Scan started on <span class="mono">' + esc(host(v.url)) + '</span>', 'success');
        navigate('#/runs/' + encodeURIComponent(run.runId || run.id));
      }
    } catch (e) {
      showErr(e.message);
      toast(esc(e.message), 'error');
    } finally {
      btn.classList.remove('loading');
    }
  }

  $('#btn-start').addEventListener('click', e => launch(false, e.currentTarget));
  $('#btn-plan').addEventListener('click', e => launch(true, e.currentTarget));

  const renderRows = () => {
    const q = state.q.toLowerCase();
    const list = sorted.filter(r => {
      const stNorm = r.status === 'queued' ? 'running' : (r.status === 'cancelled' ? 'failed' : r.status);
      return (state.status === 'all' || stNorm === state.status)
        && (state.site === 'all' || r.url === state.site)
        && (!q || r.url.toLowerCase().includes(q));
    });
    const box = $('#runs-list');
    if (!sorted.length) { box.innerHTML = emptyState('No runs yet', 'Start your first scan with the composer above.', 'play'); return; }
    if (!list.length) { box.innerHTML = emptyState('No runs match', 'Nothing matches “' + esc(state.q) + '” with the active filters.'); return; }
    box.innerHTML = list.map(r => {
      const c = runCounts(r);
      const isBadEnd = r.status === 'failed' || r.status === 'cancelled';
      const sevMini = isBadEnd
        ? '<span class="sub" style="font-size:11px">—</span>'
        : (['critical', 'high', 'medium', 'low'].filter(k => c[k]).map(k => `<span class="sm-sev s-${k} tnum" title="${SEV[k].label}: ${c[k]}">${c[k]}${k[0].toUpperCase()}</span>`).join('')
          || (c.total ? `<span class="sub" style="font-size:11px">${c.total} info</span>` : '<span class="sub" style="font-size:11px">clean</span>'));
      const sub = isBadEnd
        ? `${esc(r.status)} · ` + esc((r.error || 'see run details').slice(0, 64))
        : (r.status === 'running' || r.status === 'queued')
          ? rel(r.startedAt) + ' · ' + r.pageBudget + '-page budget · in progress'
          : rel(r.startedAt) + ' · ' + r.pages + ' pages · ' + c.total + ' findings';
      return `<div class="run-row" tabindex="0" role="link" data-run="${esc(r.id)}" aria-label="Open run for ${esc(r.url)}, ${esc(r.status)}">
        ${ringSVG(r.score, { size: 48, stroke: 4 })}
        <div style="min-width:0"><div class="run-url mono">${esc(r.url)}</div><div class="run-sub">${sub}</div></div>
        <div class="run-sevs">${sevMini}</div>
        ${statusPill(r.status)}
        <span class="run-reports">
          <a class="mini-btn" href="${esc(apiUrl('/api/runs/' + encodeURIComponent(r.id) + '/report.html'))}" data-dl="${esc(r.id)}|html" title="Download HTML report">${I('file', 'sm')}HTML</a>
          <a class="mini-btn" href="${esc(apiUrl('/api/runs/' + encodeURIComponent(r.id) + '/report.json'))}" data-dl="${esc(r.id)}|json" title="Download JSON report">${I('file', 'sm')}JSON</a>
        </span>${I('chevR')}</div>`;
    }).join('');
    $$('#runs-list .run-row').forEach(row => {
      const go = () => navigate('#/runs/' + encodeURIComponent(row.dataset.run));
      row.addEventListener('click', e => { if (e.target.closest('a,button')) return; go(); });
      row.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    });
    animateRings($('#runs-list'));
  };

  $('#run-search').addEventListener('input', e => { state.q = e.target.value; renderRows(); });
  const siteSel = $('#run-site');
  if (siteSel) siteSel.addEventListener('change', e => { state.site = e.target.value; renderRows(); });
  $$('.fpill[data-st]').forEach(p => p.addEventListener('click', () => {
    state.status = p.dataset.st;
    $$('.fpill[data-st]').forEach(x => x.setAttribute('aria-pressed', String(x === p)));
    renderRows();
  }));
  renderRows();
  main.focus({ preventScroll: true });

  // Live auto-refresh while any run is active or queued
  let pollIv = null;
  if (sorted.some(r => r.status === 'running' || r.status === 'queued')) {
    pollIv = setInterval(async () => {
      try {
        const fresh = await api('GET', '/api/runs');
        const raw = Array.isArray(fresh) ? fresh : (fresh.runs || []);
        sorted = raw.map(normalizeRun).sort((a, b) => b.startedAt - a.startedAt);
        completed = sorted.filter(r => r.status === 'completed' && r.score != null);
        stCounts = computeStCounts(sorted);
        Object.entries(stCounts).forEach(([k, v]) => { const el = $(`[data-pc="${k}"]`); if (el) el.textContent = v; });
        const nAvg = completed.length ? Math.round(completed.reduce((a, r) => a + r.score, 0) / completed.length) : null;
        if ($('#kpi-avg')) $('#kpi-avg').textContent = nAvg != null ? nAvg : '—';
        if ($('#kpi-comp')) $('#kpi-comp').textContent = completed.length;
        if ($('#kpi-comp-sub')) $('#kpi-comp-sub').textContent = `of ${sorted.length} total`;
        if ($('#kpi-pages')) $('#kpi-pages').textContent = fmtN(sorted.reduce((a, r) => a + (r.pages || 0), 0));
        renderRows();
        if (!sorted.some(r => r.status === 'running' || r.status === 'queued')) { clearInterval(pollIv); pollIv = null; }
      } catch {}
    }, 4000);
    viewCleanup = () => clearInterval(pollIv);
  }
}

function openPlanDrawer(draft, fallbackUrl, onStart) {
  const plan = draft.plan || {};
  const flows = plan.flows || [];
  const endpoints = plan.apiEndpoints || [];
  const totalChecks = flows.length + endpoints.length;

  openModal({
    variant: 'drawer',
    title: 'Review AI test plan',
    body: `<div class="plan-meta mono">${esc(plan.targetUrl || fallbackUrl)}</div>
      <div style="display:flex;gap:7px;flex-wrap:wrap;margin:8px 0 4px">
        <span class="chip">${flows.length} flow${flows.length === 1 ? '' : 's'}</span>
        <span class="chip">${endpoints.length} endpoint${endpoints.length === 1 ? '' : 's'}</span>
        ${(plan.fuzzTargets?.length || 0) ? `<span class="chip">${plan.fuzzTargets.length} fuzz targets</span>` : ''}
        ${(plan.browsers || []).map(b => `<span class="chip em">${esc(b)}</span>`).join('')}
      </div>
      <section class="plan-flow">
        <h4>User flows (${flows.length})</h4>
        ${flows.length ? flows.map((f, idx) => {
          const steps = f.steps || [];
          const summary = steps.length ? `${steps.length} step${steps.length === 1 ? '' : 's'}` : (f.description || 'Flow');
          return `<label class="plan-step"><input type="checkbox" class="plan-flow-cb" data-idx="${idx}" checked>
            <span><span class="nm">${esc(f.name)}</span><span class="ep">${esc(summary)}</span></span></label>`;
        }).join('') : '<p class="sub">No browser flows inferred.</p>'}
      </section>
      <section class="plan-flow">
        <h4>API endpoints (${endpoints.length})</h4>
        ${endpoints.length ? endpoints.map((e, idx) => `<label class="plan-step"><input type="checkbox" class="plan-ep-cb" data-idx="${idx}" checked>
          <span><span class="nm">${esc(e.method || 'GET')} ${esc(e.path || '')}</span><span class="ep">${e.expectedStatus ? 'expected ' + e.expectedStatus : esc(e.description || '')}</span></span></label>`).join('')
          : '<p class="sub">No API endpoints inferred.</p>'}
      </section>`,
    footer: `<span class="sub" id="plan-count" style="margin-right:auto"></span>
      <button type="button" class="btn" data-x>Cancel</button>
      <button type="button" class="btn btn-primary" data-go>${I('play', 'sm')} Approve &amp; start scan</button>`,
    onMount(el, close) {
      el.querySelector('[data-x]').onclick = close;
      const flowCbs = [...el.querySelectorAll('.plan-flow-cb')];
      const epCbs = [...el.querySelectorAll('.plan-ep-cb')];
      const cnt = el.querySelector('#plan-count'), go = el.querySelector('[data-go]');
      const upd = () => {
        const n = flowCbs.filter(b => b.checked).length + epCbs.filter(b => b.checked).length;
        cnt.textContent = totalChecks ? `${n} of ${totalChecks} items selected` : 'Default matrix checks ready';
      };
      [...flowCbs, ...epCbs].forEach(b => b.addEventListener('change', upd));
      upd();
      go.onclick = async () => {
        go.classList.add('loading');
        try {
          const trimmed = {
            ...plan,
            flows: flows.filter((_, i) => flowCbs[i]?.checked),
            apiEndpoints: endpoints.filter((_, i) => epCbs[i]?.checked),
          };
          await onStart(trimmed);
          close();
        } catch (e) {
          toast(esc(e.message), 'error');
          go.classList.remove('loading');
        }
      };
    },
  });
}

/* ============================== view: Run detail ============================== */
async function RunDetailView({ id }) {
  const rawRun = await api('GET', '/api/runs/' + encodeURIComponent(id));
  const run = normalizeRun(rawRun);
  document.title = host(run.url) + ' · Run · Testigator';
  const c = runCounts(run);
  const live = run.status === 'running' || run.status === 'queued';
  let liveHandle = null, liveTimer = null, io = null;
  const stopLive = () => { liveHandle && liveHandle.close(); liveHandle = null; clearInterval(liveTimer); io && io.disconnect(); };
  viewCleanup = stopLive;

  const statDefs = [
    ['Pages', live ? '—' : fmtN(run.pages)],
    ['Findings', c.total],
    ['Confirmed bugs', c.bugs],
    ['Occurrences', fmtN(c.occ)],
    ['Recommendations', c.infoCount],
  ];

  main.innerHTML = `<div class="vwrap">
    <a class="back" href="#/">${I('chevR', 'sm')} All runs</a>
    <header class="card run-head">
      <div class="rh-main">
        ${ringSVG(run.score, { size: live ? 96 : 104, stroke: live ? 7 : 9, big: !live && run.score != null })}
        <div>
          <h1 class="h-url mono" id="view-title">${esc(run.url)}</h1>
          <div class="rh-meta">
            ${!live ? verdictChip(run.score) : ''}${statusPill(run.status)}
            <span>Started ${abs(run.startedAt)}</span>
            ${run.finishedAt ? `<span>· ran ${fmtDur(run.finishedAt - run.startedAt)}</span>` : ''}
            <span>· ${run.pageBudget || '—'} page budget</span>
            ${run.active ? '<span class="chip em">active testing</span>' : ''}
            <span class="export-strip">
              <a class="mini-btn" href="${esc(apiUrl('/api/runs/' + encodeURIComponent(id) + '/report.html'))}" data-dl="${esc(id)}|html" title="Download HTML report">${I('file', 'sm')}HTML</a>
              <a class="mini-btn" href="${esc(apiUrl('/api/runs/' + encodeURIComponent(id) + '/report.json'))}" data-dl="${esc(id)}|json" title="Download JSON report">${I('file', 'sm')}JSON</a>
              <a class="mini-btn" href="${esc(apiUrl('/api/runs/' + encodeURIComponent(id) + '/report.pdf'))}" data-dl="${esc(id)}|pdf" title="Download PDF report">${I('file', 'sm')}PDF</a>
              <a class="mini-btn" href="${esc(apiUrl('/api/runs/' + encodeURIComponent(id) + '/report.sarif'))}" data-dl="${esc(id)}|sarif" title="Download SARIF 2.1.0 log">${I('file', 'sm')}SARIF</a>
              <a class="mini-btn" href="${esc(apiUrl('/api/runs/' + encodeURIComponent(id) + '/report.junit'))}" data-dl="${esc(id)}|junit" title="Download JUnit XML">${I('file', 'sm')}JUnit</a>
              <a class="mini-btn" href="${esc(apiUrl('/api/runs/' + encodeURIComponent(id) + '/report.md'))}" data-dl="${esc(id)}|md" title="Download Markdown summary">${I('file', 'sm')}MD</a>
            </span>
          </div>
        </div>
      </div>
      <div class="rh-actions">
        ${live ? `<button type="button" class="btn btn-danger" data-stop>${I('stop', 'sm')} Stop scan</button>` : `
          <button type="button" class="btn btn-primary" id="btn-rerun">${I('refresh', 'sm')} Re-run</button>
          <button type="button" class="btn" id="btn-compare">${I('history', 'sm')} Compare</button>
          <a class="btn" href="#/baselines?runId=${encodeURIComponent(id)}">${I('image', 'sm')} Visual baselines</a>
          <button type="button" class="btn" id="btn-wcag">${I('download', 'sm')} WCAG evidence</button>
          <button type="button" class="btn" id="btn-ci">${I('terminal', 'sm')} Copy CI gate</button>
          <span class="btn-group" role="group" aria-label="Publish run">
            <button type="button" class="btn btn-sm" data-pub="testrail" style="height:35px">${I('upload', 'sm')} TestRail</button>
            <button type="button" class="btn btn-sm" data-pub="xray" style="height:35px">${I('upload', 'sm')} Xray</button>
          </span>
          <button type="button" class="btn btn-danger" id="btn-del-run" title="Delete run">${I('trash', 'sm')} Delete</button>`}
      </div>
    </header>
    ${run.status === 'failed' ? `<div class="hi-banner" role="alert">${I('alert')}<p><strong>Run failed.</strong> <span class="mono">${esc(run.error || 'Unknown error')}</span></p></div>` : ''}
    <section class="kpis card stat-strip" aria-label="Run statistics">
      ${statDefs.map(([l, v]) => `<div class="kpi"><span class="kl">${l}</span><span class="kv tnum">${v}</span></div>`).join('')}
    </section>
    ${live ? `
      <section class="card live" aria-label="Live scan stream">
        <div class="live-head">
          <span class="live-tag">LIVE</span><span>Scan in progress</span>
          <span class="timer" id="elapsed" aria-label="Elapsed time">00:00</span>
          <span id="ev-count">0 events</span>
          <button type="button" class="btn btn-danger btn-sm" data-stop>${I('stop', 'sm')} Stop scan</button>
        </div>
        <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-label="Scan progress"><div id="pbar"></div></div>
        <div class="events" id="evlog" aria-label="Live event stream" aria-live="off"></div>
      </section>
      <section class="card">${emptyState('Results populate when the scan completes', 'The event log above streams crawl and check events in real time.', 'terminal')}</section>
    ` : `
      <section class="card diff" id="diff-card" aria-label="Run to run diff">
        <div class="diff-head"><h2>Run-to-run diff</h2><span class="sub" id="diff-sub">comparing…</span><select id="diff-against" aria-label="Compare against run" hidden></select><span id="diff-delta"></span></div>
        <div id="diff-body"><div class="skel" style="height:90px;margin:0"></div></div>
      </section>
      <section aria-labelledby="fd-h">
        <div class="sec-head"><h2 id="fd-h">Findings</h2><span class="count-badge" id="fd-count"></span></div>
        <div class="f-toolbar">
          <div class="searchbox">${I('search', 'sm')}<input id="f-q" placeholder="Filter findings…" aria-label="Filter findings by keyword" autocomplete="off"></div>
          <select id="f-type" aria-label="Filter by type">
            <option value="all">All types</option><option value="bug">Bugs</option><option value="suspected">Suspected</option><option value="info">Info</option>
          </select>
          <select id="f-sev" aria-label="Filter by severity">
            <option value="any">Any severity</option><option value="critical">Critical &amp; up</option><option value="high">High &amp; up</option><option value="medium">Medium &amp; up</option>
          </select>
          <span class="spacer"></span>
          <button type="button" class="btn btn-sm" id="exp-all">${I('chevD', 'sm')} Expand all</button>
          <button type="button" class="btn btn-sm" id="col-all">Collapse all</button>
        </div>
        <div id="findings-list"></div>
      </section>`}
  </div>`;

  animateRings(main);
  main.focus({ preventScroll: true });

  $$('[data-stop]').forEach(b => b.addEventListener('click', () => confirmModal({
    title: 'Stop this scan?',
    message: 'Progress so far is kept, and the active run will be stopped.',
    confirmLabel: 'Stop scan',
    danger: true,
    onConfirm: async () => {
      try {
        await api('POST', `/api/runs/${encodeURIComponent(id)}/cancel`);
        toast('Scan stopped', 'info');
        stopLive();
        RunDetailView({ id });
      } catch (e) {
        toast(esc(e.message), 'error');
      }
    },
  })));

  const rerunBtn = $('#btn-rerun');
  if (rerunBtn) rerunBtn.addEventListener('click', async () => {
    rerunBtn.classList.add('loading');
    try {
      const r = await api('POST', `/api/runs/${encodeURIComponent(id)}/rerun`);
      toast('Re-run started on <span class="mono">' + esc(host(run.url)) + '</span>', 'success');
      navigate('#/runs/' + encodeURIComponent(r.runId));
    } catch (e) {
      toast(esc(e.message), 'error');
      rerunBtn.classList.remove('loading');
    }
  });

  const delBtn = $('#btn-del-run');
  if (delBtn) delBtn.addEventListener('click', () => confirmModal({
    title: 'Delete this run?',
    message: `Permanently delete run <span class="mono">${esc(id)}</span> for <strong>${esc(host(run.url))}</strong> and its evidence?`,
    confirmLabel: 'Delete run',
    danger: true,
    onConfirm: async () => {
      try {
        await api('DELETE', `/api/runs/${encodeURIComponent(id)}`);
        toast('Run deleted', 'success');
        navigate('#/');
      } catch (e) {
        toast(esc(e.message), 'error');
      }
    },
  }));

  const ciBtn = $('#btn-ci');
  if (ciBtn) ciBtn.addEventListener('click', async () => {
    const cmd = `npx testigator check ${run.url} --fail-on critical,high --min-score 80 --max-pages ${run.pageBudget || 15} --sarif sarif.json --junit junit.xml`;
    if (await copyText(cmd)) toast('Copied CI gate command to clipboard', 'success');
  });

  $$('[data-pub]').forEach(b => b.addEventListener('click', async () => {
    b.classList.add('loading');
    try {
      const r = await api('POST', `/api/runs/${encodeURIComponent(id)}/publish`, { target: b.dataset.pub });
      const name = b.dataset.pub === 'testrail' ? 'TestRail' : 'Xray';
      if (r.ok) toast(`Published to ${name}${typeof r.details === 'string' ? ': ' + esc(r.details) : ''}`, 'success');
      else toast(`Publish to ${name} did not succeed: ${esc(r.details || 'check server logs')}`, 'warn');
    } catch (e) {
      toast(esc(e.message), 'error');
    } finally {
      b.classList.remove('loading');
    }
  }));

  const wcag = $('#btn-wcag');
  if (wcag) wcag.addEventListener('click', () => apiDownload(`/api/runs/${encodeURIComponent(id)}/evidence`, `evidence-${id}.${MODE === 'demo' ? 'html' : 'json'}`));

  const cmp = $('#btn-compare');
  if (cmp) cmp.addEventListener('click', () => {
    const el = $('#diff-card');
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.remove('flash');
    void el.offsetWidth;
    el.classList.add('flash');
  });

  if (!live) {
    (async () => {
      const sub = $('#diff-sub'), body = $('#diff-body'), sel = $('#diff-against'), delta = $('#diff-delta');
      const loadDiff = async against => {
        try {
          const qs = against ? `?against=${encodeURIComponent(against)}` : '';
          const d = await api('GET', `/api/runs/${encodeURIComponent(id)}/diff${qs}`);
          const againstId = d.against || d.previousRunId;
          if (!againstId) {
            sub.textContent = 'no earlier run for this target';
            body.innerHTML = `<p class="sub">Diffs appear automatically once two runs exist for the same URL.</p>`;
            return;
          }
          sub.innerHTML = `vs <a class="mono" href="#/runs/${encodeURIComponent(againstId)}">${esc(againstId)}</a>`;
          if (sel && !sel.hidden) sel.value = againstId;
          if (d.scoreDelta != null) {
            const up = d.scoreDelta >= 0;
            delta.innerHTML = `<span class="delta ${up ? 'up' : 'down'}">${I(up ? 'trendUp' : 'trendDown', 'sm')} ${up ? '+' : ''}${d.scoreDelta} score</span>`;
          } else {
            delta.innerHTML = '';
          }
          const mapArr = arr => (arr || []).map(x => ({ name: x.title || x.ruleId || x.name || 'Finding', sev: x.severity || x.sev || 'info' }));
          const newArr = mapArr(d.newFindings || d.new);
          const resArr = mapArr(d.resolvedFindings || d.resolved);
          const perArr = mapArr(d.persistentFindings || d.persistent);
          const col = (cls, label, arr) => `<div class="diff-col ${cls}"><h3>${label} <span class="tnum">${arr.length}</span></h3>
            <ul>${arr.map(x => `<li><span class="dot d-${esc(x.sev)}"></span><span class="rn" title="${esc(x.name)}">${esc(x.name)}</span></li>`).join('') || '<li class="sub">none</li>'}</ul></div>`;
          body.innerHTML = `<div class="diff-cols">${col('dc-new', 'New', newArr)}${col('dc-res', 'Resolved', resArr)}${col('dc-per', 'Persistent', perArr)}</div>`;
        } catch (e) {
          delta.innerHTML = '';
          if (e.status === 404) {
            sub.textContent = 'no earlier run for this target';
            body.innerHTML = `<p class="sub">Run a second scan of this URL to see new, resolved, and persistent findings.</p>`;
          } else {
            sub.textContent = 'unavailable';
            body.innerHTML = `<p class="sub">Diff unavailable: ${esc(e.message)}</p>`;
          }
        }
      };

      const [, siblingsResp] = await Promise.all([
        loadDiff(null),
        api('GET', `/api/runs?url=${encodeURIComponent(run.url)}&limit=30`).catch(() => null),
      ]);
      const siblings = (Array.isArray(siblingsResp) ? siblingsResp : (siblingsResp?.runs || []))
        .map(normalizeRun)
        .filter(r => r.id !== id && r.status === 'completed');
      if (siblings.length && sel) {
        sel.innerHTML = siblings.map(r => `<option value="${esc(r.id)}">${esc(r.id)} (${r.score != null ? r.score + '/100 · ' : ''}${dateShort(r.startedAt)})</option>`).join('');
        sel.hidden = false;
        sel.addEventListener('change', () => loadDiff(sel.value));
      }
    })();

    const fstate = { q: '', type: 'all', sev: 'any' };
    const openGroups = new Set();
    const buildGroups = () => {
      const q = fstate.q.toLowerCase();
      const map = new Map();
      for (const f of run.findings || []) {
        if (fstate.type !== 'all' && f.type !== fstate.type) continue;
        if (fstate.sev !== 'any' && (SEV_ORDER[f.sev] ?? 9) > SEV_ORDER[fstate.sev]) continue;
        if (q && !(f.title + ' ' + f.rule + ' ' + f.page + ' ' + f.evidence).toLowerCase().includes(q)) continue;
        let g = map.get(f.rule);
        if (!g) { g = { rule: f.rule, name: f.title.replace(/\s*\([^)]*\)\s*$/, '') || f.name, sev: f.sev, type: f.type, items: [] }; map.set(f.rule, g); }
        else if ((SEV_ORDER[f.sev] ?? 9) < (SEV_ORDER[g.sev] ?? 9)) { g.sev = f.sev; }
        g.items.push(f);
      }
      const gs = [...map.values()];
      gs.sort((a, b) => ((SEV_ORDER[a.sev] ?? 9) - (SEV_ORDER[b.sev] ?? 9)) || (b.items.length - a.items.length));
      return gs;
    };

    const findingHTML = f => {
      const pageHref = f.page.startsWith('http') ? f.page : (run.url.replace(/\/$/, '') + f.page);
      const canTriage = Boolean(f.rule && f.page);
      return `<article class="finding fd-${esc(f.sev)} tri-${esc(f.triage)}" data-fid="${esc(f.id)}">
        <div class="f-top">
          ${sevChip(f.sev)}
          <span class="f-title">${esc(f.title)}</span>
          ${f.page ? `<a class="f-page mono" href="${esc(pageHref)}" target="_blank" rel="noopener" title="${esc(f.page)}">${esc(f.page)}${I('external', 'sm')}</a>` : ''}
          <span class="f-occ tnum" title="Occurrences across the crawl">×${f.occurrences}</span>
          ${canTriage ? `<div class="triage" role="group" aria-label="Triage status">
            ${TRIAGE.map(t => `<button type="button" data-tri="${t.id}" aria-pressed="${f.triage === t.id}" title="Mark as ${TRI_LABEL[t.id]}">${I(t.icon, 'sm')}${t.short}</button>`).join('')}
          </div>` : ''}
        </div>
        ${f.description ? `<p class="sub" style="margin-bottom:8px;font-size:13px">${esc(f.description)}</p>` : ''}
        ${f.evidence ? `<pre class="evid">${esc(f.evidence)}</pre>` : ''}
        ${f.fix ? `<div class="f-fix"><div class="f-fix-h">${I('wrench', 'sm')} Suggested fix
          <button type="button" class="copy-btn" data-copy title="Copy suggested fix">${I('copy', 'sm')}<span>Copy</span></button></div>
          <pre>${esc(f.fix)}</pre></div>` : ''}
        ${f.hasShot ? `<div class="shot" data-shot="${esc(f.shot)}" data-page="${esc(f.page)}">
          <span class="shot-ph">${I('image')} Screenshot — <span class="mono">${esc(f.page || f.shot)}</span><span class="sub">loads when scrolled into view</span></span></div>` : ''}
        <div class="f-links">
          <button type="button" data-ev="zip">${I('download', 'sm')} Evidence bundle (.zip)</button>
          <button type="button" data-ev="share">${I('link', 'sm')} Shareable evidence (.zip)</button>
          ${f.hasShot ? `<button type="button" data-ev="shot">${I('image', 'sm')} Screenshot PNG</button>` : ''}
        </div>
      </article>`;
    };

    const updateCountBadge = shown => {
      const counts = runCounts(run);
      $('#fd-count').textContent = counts.triaged > 0
        ? `${shown} shown · ${counts.openTotal} open`
        : `${shown} shown`;
    };

    const renderGroups = () => {
      const gs = buildGroups();
      const list = $('#findings-list');
      updateCountBadge(gs.reduce((a, g) => a + g.items.length, 0));
      if (!run.findings.length) {
        list.innerHTML = emptyState('All clear', 'No issues reported in this run. Re-run anytime or watch this site on Monitors.', 'check');
        return;
      }
      if (!gs.length) {
        list.innerHTML = emptyState('No findings match', 'Adjust the keyword, type, or severity filters above.');
        return;
      }
      if (openGroups.size === 0) gs.forEach(g => { if ((SEV_ORDER[g.sev] ?? 9) <= 1) openGroups.add(g.rule); });
      list.innerHTML = gs.map(g => {
        const key = g.rule.replace(/\W/g, '_') + '_' + uid(4);
        const open = openGroups.has(g.rule);
        const occ = g.items.reduce((a, f) => a + f.occurrences, 0);
        return `<div class="fgroup" data-rule="${esc(g.rule)}">
          <button type="button" class="fg-head" aria-expanded="${open}" aria-controls="gb-${key}">
            ${I('chevR', 'sm chev')}<span class="dot d-${esc(g.sev)}" title="${esc(SEV[g.sev]?.label || g.sev)}"></span>
            <span class="fg-rule mono">${esc(g.rule)}</span><span class="fg-name">${esc(g.name)}</span>
            <span class="fg-count tnum">${g.items.length} item${g.items.length > 1 ? 's' : ''} · ${occ} occ.</span>${typeChip(g.type)}
          </button>
          <div class="fg-body" id="gb-${key}" ${open ? '' : 'hidden'}>${g.items.map(findingHTML).join('')}</div>
        </div>`;
      }).join('');
      bindList();
    };

    function syncTriageUI(art, f) {
      art.className = 'finding fd-' + f.sev + ' tri-' + f.triage;
      art.querySelectorAll('[data-tri]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tri === f.triage)));
      updateCountBadge($$('#findings-list .finding').length);
    }

    const listEl = $('#findings-list');
    listEl.addEventListener('click', async e => {
      const tri = e.target.closest('[data-tri]');
      if (tri) {
        const art = tri.closest('.finding'), f = run.findings.find(z => z.id === art.dataset.fid);
        const val = tri.dataset.tri;
        if (!f || f.triage === val) return;
        const prev = f.triage;
        f.triage = val;
        syncTriageUI(art, f);
        try {
          await api('PATCH', `/api/runs/${encodeURIComponent(run.id)}/findings`, { ruleId: f.rule, pageUrl: f.page, state: val });
          toast('Marked <span class="mono">' + esc(f.rule) + '</span> as ' + TRI_LABEL[val], 'success');
        } catch (err) {
          f.triage = prev;
          syncTriageUI(art, f);
          toast(esc(err.message), 'error');
        }
        return;
      }
      const cp = e.target.closest('[data-copy]');
      if (cp) {
        const art = cp.closest('.finding'), f = run.findings.find(z => z.id === art.dataset.fid);
        if (f && await copyText(f.fix)) {
          cp.classList.add('ok');
          cp.innerHTML = I('check', 'sm') + '<span>Copied</span>';
          setTimeout(() => { cp.classList.remove('ok'); cp.innerHTML = I('copy', 'sm') + '<span>Copy</span>'; }, 1400);
          toast('Suggested fix copied to clipboard', 'success');
        }
        return;
      }
      const ev = e.target.closest('[data-ev]');
      if (ev) {
        const art = ev.closest('.finding'), f = run.findings.find(z => z.id === art.dataset.fid);
        if (!f) return;
        const fid = encodeURIComponent(f.id || f.rule);
        if (ev.dataset.ev === 'zip') apiDownload(`/api/runs/${encodeURIComponent(run.id)}/findings/${fid}/evidence`, `evidence-${f.rule}-${f.id}.zip`);
        else if (ev.dataset.ev === 'share') apiDownload(`/api/runs/${encodeURIComponent(run.id)}/findings/${fid}/evidence?shareable=true`, `evidence-shareable-${f.rule}-${f.id}.zip`);
        else if (ev.dataset.ev === 'shot') apiDownload(`/api/runs/${encodeURIComponent(run.id)}/screenshots/${encodeURIComponent(f.shot)}`, f.shot);
      }
    });

    function bindList() {
      const list = $('#findings-list');
      list.querySelectorAll('.fg-head').forEach(h => h.addEventListener('click', () => {
        const body = h.nextElementSibling, open = h.getAttribute('aria-expanded') === 'true';
        h.setAttribute('aria-expanded', String(!open));
        body.hidden = open;
        const rule = h.closest('.fgroup').dataset.rule;
        open ? openGroups.delete(rule) : openGroups.add(rule);
      }));

      io = new IntersectionObserver(ents => {
        for (const en of ents) {
          if (!en.isIntersecting) continue;
          io.unobserve(en.target);
          ensureTicket().then(() => {
            const img = new Image();
            img.alt = 'Screenshot of ' + en.target.dataset.page;
            img.className = 'shot-img';
            img.src = shotUrl(run.id, en.target.dataset.shot);
            img.onerror = () => { en.target.innerHTML = '<span class="shot-ph">' + I('image') + ' Screenshot unavailable</span>'; };
            img.onload = () => { en.target.innerHTML = ''; en.target.appendChild(img); };
          });
        }
      }, { rootMargin: '240px' });
      list.querySelectorAll('.shot[data-shot]').forEach(s => io.observe(s));
    }

    $('#f-q').addEventListener('input', e => { fstate.q = e.target.value; openGroups.clear(); renderGroups(); });
    $('#f-type').addEventListener('change', e => { fstate.type = e.target.value; renderGroups(); });
    $('#f-sev').addEventListener('change', e => { fstate.sev = e.target.value; renderGroups(); });
    $('#exp-all').addEventListener('click', () => {
      $$('#findings-list .fgroup').forEach(g => {
        g.querySelector('.fg-body').hidden = false;
        g.querySelector('.fg-head').setAttribute('aria-expanded', 'true');
        openGroups.add(g.dataset.rule);
      });
    });
    $('#col-all').addEventListener('click', () => {
      $$('#findings-list .fgroup').forEach(g => {
        g.querySelector('.fg-body').hidden = true;
        g.querySelector('.fg-head').setAttribute('aria-expanded', 'false');
        openGroups.delete(g.dataset.rule);
      });
    });
    renderGroups();
  }

  if (live) {
    (async () => {
      const log = $('#evlog'), bar = $('#pbar'), prog = $('.live .progress'), evCount = $('#ev-count'), elapsed = $('#elapsed');
      const t0 = run.startedAt;
      let n = 0;
      const sec = () => Math.max(0, Math.floor((Date.now() - t0) / 1000));
      liveTimer = setInterval(() => { elapsed.textContent = fmtClock(sec()); }, 1000);
      elapsed.textContent = fmtClock(sec());
      const evClass = msg => /critical/i.test(msg) ? ' ev-find ev-critical' : /high/i.test(msg) ? ' ev-find ev-high' : /medium/i.test(msg) ? ' ev-find ev-medium' : /low/i.test(msg) ? ' ev-find ev-low' : '';
      liveHandle = await openEventStream(run.id, {
        onEvent(msg) {
          n++;
          evCount.textContent = n + (n === 1 ? ' event' : ' events');
          const m = msg.match(/(\d+)%/);
          if (m) { bar.style.width = m[1] + '%'; prog && prog.setAttribute('aria-valuenow', m[1]); }
          const line = document.createElement('div');
          line.className = 'ev' + evClass(msg);
          line.innerHTML = `<span class="t">[${fmtClock(sec())}]</span>${esc(msg)}`;
          log.appendChild(line);
          if (log.children.length > 240) log.firstChild.remove();
          log.scrollTop = log.scrollHeight;
        },
        onDone() { toast('Scan complete — rendering results', 'success'); stopLive(); setTimeout(() => RunDetailView({ id }), 400); },
        onError() { toast('Event stream interrupted — refresh to reconnect', 'warn'); },
      });
    })();
  }
}

/* ============================== view: Monitors ============================== */
async function MonitorsView() {
  document.title = 'Monitors · Testigator';
  let mons = [], schedulerEnabled = true;

  const load = async () => {
    const resp = await api('GET', '/api/monitors');
    const list = Array.isArray(resp) ? resp : (resp.monitors || []);
    schedulerEnabled = resp.schedulerEnabled !== false;
    mons = list.map(normalizeMonitor);
    renderCards();
  };

  const renderCards = () => {
    const box = $('#mon-list');
    box.innerHTML = mons.length ? mons.map(monHTML).join('') : emptyState('No monitors yet', 'Add a site above to run scheduled checks and capture authenticated sessions.', 'rec');
  };

  const monHTML = mon => `
    <article class="card mon" data-id="${esc(mon.id)}">
      <header class="mon-head">
        <div><h3>${esc(mon.label)}</h3><a class="mono sub" href="${esc(mon.url)}" target="_blank" rel="noopener">${esc(host(mon.url))} ${I('external', 'sm')}</a></div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <span class="chip">${mon.maxPages} pages</span>
          ${mon.newFindingsOnly ? '<span class="chip em">regressions only</span>' : ''}
          ${!mon.enabled ? '<span class="verdict v-warn">Paused</span>' : ''}
          ${mon.sessionExpired ? '<span class="verdict v-bad">Session expired</span>' : ''}
          ${mon.lastStatus ? statusPill(mon.lastStatus) : ''}
        </div>
      </header>
      <dl class="mon-meta">
        <div><dt>Last run</dt><dd>${rel(mon.lastRunAt)}</dd></div>
        <div><dt>Next run</dt><dd>${mon.enabled ? inRel(mon.nextRunAt) : 'paused'}</dd></div>
        <div><dt>Interval</dt><dd class="tnum">every ${mon.intervalHours}h</dd></div>
        ${mon.webhookUrl ? `<div><dt>Webhook</dt><dd class="mono" style="font-size:12px">${esc(host(mon.webhookUrl))}</dd></div>` : ''}
      </dl>
      <div class="mon-roles" aria-label="Roles and recorded sessions">
        ${(mon.roles.length ? mon.roles : [...new Set(mon.sessions.map(s => s.role))]).map(r => {
          const s = mon.sessions.find(z => z.role === r);
          return `<span class="role-chip ${s ? 'has' : ''}">${I('rec', 'sm')}<span class="mono">${esc(r)}</span>
            ${s ? `<span class="sub">recorded ${rel(s.recordedAt)}</span><button type="button" data-delsession="${esc(r)}" aria-label="Delete recorded session for role ${esc(r)}">${I('x', 'sm')}</button>`
              : '<span class="sub">no session</span>'}</span>`;
        }).join('') || '<span class="sub">Public pages only — no recorded login sessions yet.</span>'}
      </div>
      <footer class="mon-actions">
        <button type="button" class="btn btn-sm btn-primary" data-act="run">${I('play', 'sm')} Run now</button>
        <button type="button" class="btn btn-sm" data-act="toggle">${I(mon.enabled ? 'stop' : 'play', 'sm')} ${mon.enabled ? 'Pause' : 'Resume'}</button>
        <button type="button" class="btn btn-sm" data-act="record">${I('rec', 'sm')} Record login</button>
        <button type="button" class="btn btn-sm" data-act="edit">${I('pencil', 'sm')} Edit</button>
        <button type="button" class="btn btn-sm btn-danger" data-act="delete">${I('trash', 'sm')} Delete</button>
      </footer>
    </article>`;

  main.innerHTML = `<div class="vwrap">
    <div class="page-head"><div><h1>Monitors</h1><p class="sub">Scheduled scans with optional per-role recorded login sessions</p></div></div>
    <div id="rec-banner"></div>
    <div id="sched-note"></div>
    <section class="card" aria-labelledby="am-h" style="margin-bottom:20px">
      <div style="padding:16px 18px 0"><h2 id="am-h">Add monitor</h2></div>
      <form class="mon-form" id="mon-form" novalidate>
        <label class="fld">Label<input name="label" required placeholder="Staging checkout"></label>
        <label class="fld">Target URL<input name="url" class="mono" required placeholder="https://staging.example.com" spellcheck="false"></label>
        <label class="fld">Roles <span class="sub">(optional, comma-separated)</span><input name="roles" class="mono" placeholder="admin, guest"></label>
        <label class="fld">Interval (hours)<input name="interval" type="number" min="1" max="720" value="24" class="tnum"></label>
        <label class="fld">Max pages<input name="pages" type="number" min="1" max="100" value="5" class="tnum"></label>
        <label class="fld">Webhook URL <span class="sub">(optional)</span><input name="webhook" type="url" class="mono" placeholder="https://hooks.slack.com/..." spellcheck="false"></label>
        <label class="check-line"><input type="checkbox" name="newOnly" checked> New findings only</label>
        <span></span>
        <button class="btn btn-primary" type="submit">${I('plus', 'sm')} Add monitor</button>
      </form>
    </section>
    <div id="mon-list"></div>
  </div>`;

  await load();
  if (!schedulerEnabled) {
    $('#sched-note').innerHTML = `<div class="hi-banner" role="status">${I('info')}<p>Scheduler is disabled (<span class="mono">SQA_SCHEDULER_ENABLED=false</span>) — monitors can still be triggered manually with <strong>Run now</strong>.</p></div>`;
  }
  main.focus({ preventScroll: true });

  let alive = true;
  const renderBanner = st => {
    const b = $('#rec-banner');
    const active = Boolean(st && (st.active ?? st.recording));
    if (!active) { b.innerHTML = ''; return; }
    const secs = Math.round((st.elapsedMs || 0) / 1000);
    b.innerHTML = `<div class="banner rec" role="status" style="display:flex;gap:12px;align-items:center;padding:11px 16px;border-radius:12px;flex-wrap:wrap">
      <span class="rec-dot"></span>
      <p style="flex:1;font-size:13.5px;min-width:220px"><strong>Recording login…</strong> <span class="mono">${esc(st.currentUrl || '')}</span> · ${fmtClock(secs)} · click "✅ Save session" in the recorder browser window when logged in.</p>
      <button type="button" class="btn btn-sm" id="rec-cancel">Cancel recording</button></div>`;
    $('#rec-cancel').onclick = async () => {
      try { await api('POST', '/api/record-cancel'); toast('Recording cancelled', 'info'); pollStatus(); }
      catch (e) { toast(esc(e.message), 'error'); }
    };
  };
  let wasRecording = false;
  const pollStatus = async () => {
    if (!alive) return;
    try {
      const st = await api('GET', '/api/record-status');
      const nowActive = Boolean(st && (st.active ?? st.recording));
      renderBanner(st);
      if (wasRecording && !nowActive) { toast('Login recording finished — session saved if confirmed', 'success'); await load(); }
      wasRecording = nowActive;
    } catch {}
  };
  const pollIv = setInterval(pollStatus, 2000);
  pollStatus();
  viewCleanup = () => { alive = false; clearInterval(pollIv); };

  $('#mon-form').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target;
    const label = f.label.value.trim(), url = f.url.value.trim();
    const rolesRaw = f.roles.value.trim();
    const roles = rolesRaw ? rolesRaw.split(',').map(s => s.trim()).filter(Boolean) : [];
    let bad = null;
    if (!label) bad = f.label;
    if (!url || !/^https?:\/\//.test(url)) bad = bad || f.url;
    if (bad) { bad.classList.add('invalid'); bad.focus(); toast('Enter a label and a valid http(s) URL.', 'warn'); return; }
    f.querySelectorAll('.invalid').forEach(x => x.classList.remove('invalid'));
    const btn = f.querySelector('[type=submit]');
    btn.classList.add('loading');
    try {
      await api('POST', '/api/monitors', {
        id: slugify(label), label, url,
        intervalHours: +f.interval.value || 24,
        options: { maxPages: +f.pages.value || 5 },
        onlyNewFindings: f.newOnly.checked,
        ...(f.webhook.value.trim() ? { webhookUrl: f.webhook.value.trim() } : {}),
        ...(roles.length ? { roles } : {}),
      });
      toast('Monitor added', 'success');
      f.reset();
      await load();
    } catch (err) {
      toast(esc(err.message), 'error');
    } finally {
      btn.classList.remove('loading');
    }
  });

  $('#mon-list').addEventListener('click', async e => {
    const delS = e.target.closest('[data-delsession]');
    if (delS) {
      const card = delS.closest('.mon'), mon = mons.find(m => m.id === card.dataset.id), role = delS.dataset.delsession;
      confirmModal({
        title: 'Delete recorded session?', danger: true, confirmLabel: 'Delete session',
        message: `Remove the saved login session for role <span class="mono">${esc(role)}</span> on “${esc(mon.label)}”?`,
        onConfirm: async () => {
          try {
            await api('DELETE', `/api/monitors/${encodeURIComponent(mon.id)}/session?role=${encodeURIComponent(role)}`);
            toast('Session for “<span class="mono">' + esc(role) + '</span>” deleted', 'success');
            await load();
          } catch (err) { toast(esc(err.message), 'error'); }
        },
      });
      return;
    }

    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const card = btn.closest('.mon'), mon = mons.find(m => m.id === card.dataset.id);
    if (!mon) return;
    const act = btn.dataset.act;

    if (act === 'run') {
      btn.classList.add('loading');
      try {
        const r = await api('POST', `/api/monitors/${encodeURIComponent(mon.id)}/run`);
        toast('Monitor run started', 'success', { actionLabel: 'View run', fn: () => navigate('#/runs/' + encodeURIComponent(r.runId)) });
        await load();
      } catch (err) {
        toast(esc(err.message), 'error');
      } finally {
        btn.classList.remove('loading');
      }
    } else if (act === 'toggle') {
      btn.classList.add('loading');
      try {
        await api('PUT', `/api/monitors/${encodeURIComponent(mon.id)}`, { enabled: !mon.enabled });
        toast(mon.enabled ? 'Monitor paused' : 'Monitor resumed', 'success');
        await load();
      } catch (err) {
        toast(esc(err.message), 'error');
        btn.classList.remove('loading');
      }
    } else if (act === 'record') {
      openRoleModal(mon);
    } else if (act === 'edit') {
      renderEditForm(mon, card);
    } else if (act === 'save') {
      const f = card.querySelector('form');
      const rolesRaw = f.roles.value.trim();
      const body = {
        label: f.label.value.trim() || mon.label,
        url: f.url.value.trim() || mon.url,
        intervalHours: +f.interval.value || mon.intervalHours,
        options: { maxPages: +f.pages.value || mon.maxPages },
        onlyNewFindings: f.newOnly.checked,
        enabled: f.enabled.checked,
        webhookUrl: f.webhook.value.trim(),
        ...(rolesRaw ? { roles: rolesRaw } : { roles: [] }),
      };
      btn.classList.add('loading');
      try {
        await api('PUT', `/api/monitors/${encodeURIComponent(mon.id)}`, body);
        toast('Monitor updated', 'success');
        await load();
      } catch (err) {
        toast(esc(err.message), 'error');
        btn.classList.remove('loading');
      }
    } else if (act === 'canceledit') {
      await load();
    } else if (act === 'delete') {
      confirmModal({
        title: 'Delete monitor?', danger: true, confirmLabel: 'Delete monitor',
        message: `Delete “<strong>${esc(mon.label)}</strong>”? Scheduled scans for this monitor will stop immediately.`,
        onConfirm: async () => {
          try { await api('DELETE', `/api/monitors/${encodeURIComponent(mon.id)}`); toast('Monitor deleted', 'success'); await load(); }
          catch (err) { toast(esc(err.message), 'error'); }
        },
      });
    }
  });

  function openRoleModal(mon) {
    const startRec = async role => {
      try {
        const q = role ? `?role=${encodeURIComponent(role)}` : '';
        await api('POST', `/api/monitors/${encodeURIComponent(mon.id)}/record-login${q}`);
        toast('Recorder opened — log in as “<span class="mono">' + esc(role || 'default') + '</span>”', 'info');
        pollStatus();
      } catch (e) { toast(esc(e.message), 'error'); }
    };
    if (!mon.roles.length) { startRec('default'); return; }
    openModal({
      title: 'Record login session',
      body: `<p class="sub" style="margin-bottom:12px">Select the role to record for <strong>${esc(mon.label)}</strong> (or leave as default).</p>
        <div class="role-list">${['default', ...mon.roles.filter(r => r !== 'default')].map((r, i) => {
          const has = mon.sessions.some(s => s.role === r);
          return `<label class="role-opt"><input type="radio" name="rl" value="${esc(r)}" ${i === 0 ? 'checked' : ''}><span class="mono">${esc(r)}</span>${has ? '<span class="sub" style="margin-left:auto;color:var(--med)">replaces existing</span>' : ''}</label>`;
        }).join('')}</div>`,
      footer: `<button type="button" class="btn" data-x>Cancel</button><button type="button" class="btn btn-primary" data-ok>${I('rec', 'sm')} Start recording</button>`,
      onMount(el, close) {
        el.querySelector('[data-x]').onclick = close;
        el.querySelector('[data-ok]').onclick = () => { const v = el.querySelector('input[name=rl]:checked').value; close(); startRec(v); };
      },
    });
  }

  function renderEditForm(mon, card) {
    card.innerHTML = `<header class="mon-head"><div><h3>Edit monitor</h3><span class="mono sub">${esc(host(mon.url))}</span></div></header>
      <form class="mon-form" style="padding:0" novalidate>
        <label class="fld">Label<input name="label" value="${esc(mon.label)}"></label>
        <label class="fld">Target URL<input name="url" class="mono" value="${esc(mon.url)}"></label>
        <label class="fld">Roles<input name="roles" class="mono" value="${esc(mon.roles.join(', '))}"></label>
        <label class="fld">Interval (hours)<input name="interval" type="number" min="1" max="720" value="${mon.intervalHours}" class="tnum"></label>
        <label class="fld">Max pages<input name="pages" type="number" min="1" max="100" value="${mon.maxPages}" class="tnum"></label>
        <label class="fld">Webhook URL<input name="webhook" type="url" class="mono" value="${esc(mon.webhookUrl)}" placeholder="https://hooks.slack.com/..."></label>
        <label class="check-line"><input type="checkbox" name="newOnly" ${mon.newFindingsOnly ? 'checked' : ''}> New findings only</label>
        <label class="check-line"><input type="checkbox" name="enabled" ${mon.enabled ? 'checked' : ''}> Monitor enabled</label>
        <div style="display:flex;gap:8px">
          <button type="button" class="btn" data-act="canceledit">Cancel</button>
          <button type="button" class="btn btn-primary" data-act="save">${I('check', 'sm')} Save changes</button>
        </div>
      </form>`;
  }
}

/* ============================== view: Baselines ============================== */
async function BaselinesView({ runId }) {
  document.title = 'Visual baselines · Testigator';
  const resp = await api('GET', runId ? `/api/runs/${encodeURIComponent(runId)}/baselines` : '/api/baselines');
  const raw = Array.isArray(resp) ? resp : (resp.baselines || []);
  const list = raw.map(normalizeBaseline);

  if (!list.length) {
    main.innerHTML = `<div class="vwrap"><div class="page-head"><div><h1>Visual baselines</h1><p class="sub">Pixel-level regression review</p></div></div>
      <div class="card">${emptyState('No visual baselines' + (runId ? ' for this run' : ' yet'), 'Run a scan with the visual executor to capture page baselines, then review diffs and masks here.', 'image')}</div></div>`;
    return;
  }

  const state = { sel: list[0].id, viewMode: 'split', opacity: 50 };
  const stChip = b => b.status === 'approved' ? `<span class="verdict v-ok">Approved</span>` : b.status === 'waived' ? `<span class="verdict v-warn">Waived</span>` : b.status === 'diff' ? `<span class="verdict v-bad">Differs</span>` : `<span class="verdict v-good">Active</span>`;

  main.innerHTML = `<div class="vwrap">
    <div class="page-head"><div><h1>Visual baselines</h1>
      <p class="sub">Side-by-side diffs &amp; CSS mask editor${runId ? ' · filtered by run ' : ''}${runId ? `<a class="mono" href="#/runs/${encodeURIComponent(runId)}">${esc(runId)}</a> — <a href="#/baselines">show all</a>` : ''}</p></div></div>
    <div class="bl-layout">
      <aside class="card bl-side" aria-label="Baseline list"><div class="bl-list" id="bl-list"></div></aside>
      <section id="bl-view" aria-live="polite"></section>
    </div></div>`;
  main.focus({ preventScroll: true });

  const renderList = () => {
    $('#bl-list').innerHTML = list.map(b => `
      <button type="button" class="bl-item" data-id="${esc(b.id)}" aria-pressed="${b.id === state.sel}">
        <span class="bl-dot" style="background:${b.status === 'approved' ? 'var(--ok)' : b.status === 'waived' ? 'var(--med)' : b.status === 'diff' ? 'var(--crit)' : 'var(--good)'}"></span>
        <span><span class="pg">${esc(b.page)}</span><span class="mt">${esc(b.viewport)} · ${esc(b.label)}</span></span>
        <span class="st" style="color:${b.status === 'approved' ? 'var(--ok)' : b.status === 'waived' ? 'var(--med)' : b.status === 'diff' ? 'var(--crit)' : 'var(--text-2)'}">${esc(b.status)}</span>
      </button>`).join('');
    $$('#bl-list .bl-item').forEach(it => it.onclick = () => { state.sel = it.dataset.id; renderList(); renderView(); });
  };

  async function renderView() {
    const b = list.find(z => z.id === state.sel);
    const maskDraft = [...(b.masks || [])];
    const tomorrow = new Date(Date.now() + DAY).toISOString().slice(0, 10);
    await ensureTicket();
    const imgSrc = u => u ? withTicket(apiUrl(u)) : null;
    const isDemoMock = b.baseSeed != null;

    $('#bl-view').innerHTML = `
      <article class="card bl-view">
        <header class="blv-head">
          <div><h2>${esc(b.page)}</h2>
            <div class="sub" style="margin-top:4px">${esc(b.viewport)} · ${esc(b.label)}${b.runId ? ` · run <a href="#/runs/${encodeURIComponent(b.runId)}" class="mono">${esc(b.runId)}</a>` : ''} ${stChip(b)}</div></div>
          <div class="blv-actions">
            <div class="seg" role="group" aria-label="Comparison layout">
              <button type="button" data-blm="split" aria-pressed="${state.viewMode === 'split'}">Side-by-side</button>
              <button type="button" data-blm="overlay" aria-pressed="${state.viewMode === 'overlay'}">Overlay</button>
            </div>
            <button type="button" class="btn btn-primary" id="bl-approve">${I('check', 'sm')} Approve baseline</button>
          </div>
        </header>
        ${state.viewMode === 'overlay' ? `
          <div class="overlay-stage">
            <div class="overlay-bar">
              <span>Blend: <strong>Baseline</strong> ↔ <strong>Current</strong></span>
              <input type="range" min="0" max="100" value="${state.opacity}" id="bl-alpha" aria-label="Overlay opacity percentage">
              <span class="mono tnum" id="bl-alpha-val">${state.opacity}%</span>
            </div>
            <div class="overlay-canvas-wrap">
              ${isDemoMock ? '<canvas id="pn-base" width="480" height="320"></canvas>' : (imgSrc(b.baseUrl) ? `<img src="${esc(imgSrc(b.baseUrl))}" alt="Baseline capture">` : '<div class="pane-empty">No baseline image</div>')}
              ${isDemoMock ? `<canvas id="pn-cur" class="overlay-top" width="480" height="320" style="opacity:${state.opacity / 100}"></canvas>` : (imgSrc(b.currentUrl) ? `<img class="overlay-top" src="${esc(imgSrc(b.currentUrl))}" alt="Current capture" style="opacity:${state.opacity / 100}">` : '')}
            </div>
          </div>` : `
          <div class="panes">
            <figure class="pane"><figcaption>Baseline</figcaption>${isDemoMock ? '<canvas id="pn-base" width="480" height="320"></canvas>' : (imgSrc(b.baseUrl) ? `<img src="${esc(imgSrc(b.baseUrl))}" alt="Baseline capture" loading="lazy">` : '<div class="pane-empty">No image</div>')}</figure>
            <figure class="pane"><figcaption>Current capture <span class="sub" id="pn-cur-note"></span></figcaption>${isDemoMock ? '<canvas id="pn-cur" width="480" height="320"></canvas>' : (imgSrc(b.currentUrl) ? `<img src="${esc(imgSrc(b.currentUrl))}" alt="Current capture" loading="lazy">` : '<div class="pane-empty">Matches baseline / none</div>')}</figure>
            <figure class="pane pane-diff"><figcaption>Pixel diff <span class="ratio-badge" id="bl-ratio">${b.diffRatio != null ? b.diffRatio.toFixed(2) + '% diff' : '—'}</span></figcaption>${isDemoMock ? '<canvas id="pn-diff" width="480" height="320"></canvas>' : (imgSrc(b.diffUrl) ? `<img src="${esc(imgSrc(b.diffUrl))}" alt="Visual diff" loading="lazy">` : '<div class="pane-empty">No active diff</div>')}</figure>
          </div>`}
        <div class="bl-tools">
          <div class="card">
            <h3>CSS mask selectors</h3>
            <p class="sub" style="margin-top:4px">Selectors listed here are hidden during visual capture so dynamic widgets don't trigger false diffs.</p>
            <div class="mask-chips" id="mask-chips"></div>
            <div class="mask-add">
              <input id="mask-input" class="mono" placeholder="[data-dynamic], time, .advertisement" aria-label="New CSS mask selector">
              <button type="button" class="btn btn-sm" id="mask-add">${I('plus', 'sm')} Add</button>
            </div>
            <div class="sugg" id="mask-sugg"></div>
            <div style="margin-top:12px"><button type="button" class="btn btn-primary btn-sm" id="bl-save-masks" disabled>${I('check', 'sm')} Save masks</button></div>
          </div>
          <div class="card">
            ${b.status === 'waived' ? `
              <div class="waived-panel"><h3 style="font-size:13px;margin-bottom:6px">${I('ban', 'sm')} Diff waived</h3>
                <p>“${esc(b.waiver?.reason)}”</p>
                ${b.waiver?.expiresAt ? `<p class="sub" style="margin-top:6px">Expires ${abs(b.waiver.expiresAt)} (${inRel(b.waiver.expiresAt)}).</p>` : ''}</div>` : `
              <form id="waive-form" class="waive-form" novalidate>
                <h3 style="font-size:13px">Waive visual diff</h3>
                <p class="sub" style="margin-top:4px">Record a written justification (and optional expiry date) to accept a known visual change.</p>
                <label class="fld">Reason<input name="reason" required maxlength="140" placeholder="Rotating promo banner — expected" value="${esc(b.waiver?.reason || '')}"></label>
                <label class="fld">Expires <span class="sub">(optional)</span><input name="expires" type="date" min="${tomorrow}"></label>
                <button class="btn btn-sm" type="submit">${I('ban', 'sm')} Waive diff</button>
              </form>`}
          </div>
        </div>
        ${b.decisions?.length ? `
          <div class="card bl-history">
            <h3 style="font-size:13px">Decision audit trail</h3>
            <ul class="bl-hist-list">${b.decisions.map(d => `<li class="bl-hist-item">
              <span class="act">${esc(d.action || 'decision')}</span>
              <span>${esc(d.waiverReason || 'Baseline review action')}</span>
              <span class="meta">${d.decidedBy ? esc(d.decidedBy) + ' · ' : ''}${rel(d.decidedAt)}</span>
            </li>`).join('')}</ul>
          </div>` : ''}
      </article>`;

    $$('[data-blm]').forEach(btn => btn.onclick = () => { state.viewMode = btn.dataset.blm; renderView(); });
    const alpha = $('#bl-alpha');
    if (alpha) alpha.addEventListener('input', e => {
      state.opacity = +e.target.value;
      $('#bl-alpha-val').textContent = state.opacity + '%';
      const top = $('.overlay-top');
      if (top) top.style.opacity = String(state.opacity / 100);
    });

    const chipsBox = $('#mask-chips'), input = $('#mask-input'), addBtn = $('#mask-add'), save = $('#bl-save-masks');
    const renderChips = () => {
      chipsBox.innerHTML = maskDraft.length
        ? maskDraft.map((s, i) => `<span class="mask-chip">${esc(s)}<button type="button" data-rm="${i}" aria-label="Remove mask ${esc(s)}">${I('x', 'sm')}</button></span>`).join('')
        : '<span class="sub" style="font-size:12px">No masks configured.</span>';
      const sugg = ['[data-dynamic]', 'time', '.promo-banner', '.advertisement'].filter(s => !maskDraft.includes(s));
      $('#mask-sugg').innerHTML = sugg.length ? ('Try: ' + sugg.map(s => `<button type="button" data-sg="${esc(s)}">${esc(s)}</button>`).join('')) : '';
      save.disabled = JSON.stringify(maskDraft) === JSON.stringify(b.masks || []);
    };
    const addMask = v => { v = v.trim(); if (!v || maskDraft.includes(v)) return; maskDraft.push(v); renderChips(); };
    addBtn.onclick = () => { addMask(input.value); input.value = ''; input.focus(); };
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addBtn.click(); } });
    chipsBox.addEventListener('click', e => { const rm = e.target.closest('[data-rm]'); if (rm) { maskDraft.splice(+rm.dataset.rm, 1); renderChips(); } });
    $('#mask-sugg').addEventListener('click', e => { const sg = e.target.closest('[data-sg]'); if (sg) addMask(sg.dataset.sg); });
    renderChips();

    save.onclick = async () => {
      save.classList.add('loading');
      try {
        await api('PUT', `/api/baselines/${encodeURIComponent(b.id)}/masks`, { maskSelectors: maskDraft });
        b.masks = [...maskDraft];
        toast('Mask selectors saved ✓', 'success');
        renderChips();
        if (isDemoMock) renderDemoCanvases(b);
      } catch (e) { toast(esc(e.message), 'error'); }
      finally { save.classList.remove('loading'); }
    };

    $('#bl-approve').onclick = () => confirmModal({
      title: 'Approve current capture?',
      message: `Promote the current capture of <span class="mono">${esc(b.page)}</span> as the approved baseline?`,
      confirmLabel: 'Approve baseline',
      onConfirm: async () => {
        try {
          await api('POST', `/api/baselines/${encodeURIComponent(b.id)}/approve`, {
            runId: b.runId || null,
            maskSelectors: maskDraft,
            reason: 'Approved visual baseline change',
          });
          b.baseSeed = b.curSeed;
          b.status = 'approved';
          b.approvedAt = Date.now();
          toast('Visual baseline approved ✓', 'success');
          renderList();
          renderView();
        } catch (e) { toast(esc(e.message), 'error'); }
      },
    });

    const wf = $('#waive-form');
    if (wf) wf.addEventListener('submit', async e => {
      e.preventDefault();
      const reason = wf.reason.value.trim(), ex = wf.expires.value || null;
      if (!reason) { toast('Enter a waiver reason before waiving a visual diff.', 'warn'); wf.reason.focus(); return; }
      try {
        await api('POST', `/api/baselines/${encodeURIComponent(b.id)}/waive`, {
          runId: b.runId || null,
          reason,
          expiresAt: ex,
          maskSelectors: maskDraft,
        });
        b.status = 'waived';
        b.waiver = { reason, expiresAt: parseTs(ex) };
        toast('Visual diff waived ✓', 'success');
        renderList();
        renderView();
      } catch (err) { toast(esc(err.message), 'error'); }
    });

    if (isDemoMock) renderDemoCanvases(b);
  }

  function renderDemoCanvases(b) {
    const bc = $('#pn-base'), cc = $('#pn-cur'), dc = $('#pn-diff'), ratio = $('#bl-ratio'), note = $('#pn-cur-note');
    if (!bc || !cc) return;
    const L = drawPage(bc, b.baseSeed, false);
    drawPage(cc, b.curSeed, b.curSeed !== b.baseSeed);
    const masks = b.masks || [];
    if (masks.length) {
      const rects = regionsForSelectors(masks, L), g = cc.getContext('2d');
      if (note) note.textContent = '· ' + masks.length + ' mask' + (masks.length > 1 ? 's' : '') + ' applied';
      for (const r of rects) { g.fillStyle = 'rgba(177,218,0,.22)'; g.fillRect(r.x, r.y, r.w, r.h); }
    }
    if (dc && ratio) {
      const d = pixelDiff(bc, cc, regionsForSelectors(masks, L));
      if (d.canvas) dc.getContext('2d').drawImage(d.canvas, 0, 0);
      if (d.ratio != null) {
        ratio.textContent = d.ratio.toFixed(2) + '% diff';
        ratio.className = 'ratio-badge ' + (d.ratio < 0.15 ? 'okb' : d.ratio < 1 ? 'warm' : 'hot');
      }
    }
  }

  renderList();
  renderView();
}

/* ============================== view: Trends ============================== */
async function TrendsView(arg = {}) {
  const targetUrl = typeof arg === 'string' ? arg : (arg?.url || '');
  document.title = 'Trends · Testigator';
  const qs = targetUrl ? `?url=${encodeURIComponent(targetUrl)}` : '';
  const [t, runsResp] = await Promise.all([
    api('GET', `/api/trends${qs}`),
    api('GET', '/api/runs').catch(() => null),
  ]);
  const allRuns = Array.isArray(runsResp) ? runsResp : (runsResp?.runs || []);
  const sites = [...new Set(allRuns.map(r => r.url).filter(Boolean))];
  const avg = t.avgScore ?? t.averageScore ?? null;
  const completed = t.completedRuns ?? t.summary?.completed ?? 0;
  const failed = t.failedRuns ?? t.summary?.failed ?? 0;
  const total = t.totalRuns ?? t.summary?.total ?? (completed + failed);
  const active = Math.max(0, total - completed - failed);
  const sr = (completed + failed) ? Math.round(completed / (completed + failed) * 100) : null;
  const sevs = t.findingsBySeverity || t.severities || {};
  const cats = t.findingsByCategory || t.byCategory || {};
  const catEntries = Object.entries(cats).sort((a, b) => b[1] - a[1]);
  const catMax = catEntries.length ? catEntries[0][1] : 1;
  const series = t.scoreTrend || t.scoreSeries || [];
  const flaky = t.flakyTests || t.flaky || [];

  main.innerHTML = `<div class="vwrap">
    <div class="page-head">
      <div><h1>Trends</h1><p class="sub">Aggregate health and category breakdown across recorded runs</p></div>
      ${sites.length > 1 ? `<select id="tr-site" aria-label="Filter trends by target site" style="width:auto;max-width:260px">
        <option value="">All targets (${sites.length})</option>
        ${sites.map(u => `<option value="${esc(u)}" ${u === targetUrl ? 'selected' : ''}>${esc(host(u))}</option>`).join('')}
      </select>` : ''}
    </div>
    <div class="trend-hero">
      <section class="card th-score">
        <span class="kl">Average score</span>
        <div class="th-big tnum">${avg != null ? Math.round(avg) : '—'}</div>
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">${verdictChip(avg)}</div>
        <span class="ks" style="display:block;margin-top:10px">across ${completed} completed run${completed === 1 ? '' : 's'}</span>
      </section>
      <section class="card th-comp">
        <h2>Run completion</h2>
        <div class="th-comp-grid">
          <div class="kpi mini-stat" style="padding:0"><span class="kl">Completed</span><span class="kv tnum" style="color:var(--ok)">${completed}</span></div>
          <div class="kpi mini-stat" style="padding:0"><span class="kl">Failed</span><span class="kv tnum" style="color:var(--crit)">${failed}</span></div>
          <div class="kpi mini-stat" style="padding:0"><span class="kl">Active</span><span class="kv tnum" style="color:var(--accent-active)">${active}</span></div>
          <div class="mini-stat" style="display:flex;flex-direction:column;align-items:center;gap:4px">
            <span class="kl">Success rate</span>${ringSVG(sr, { size: 64, stroke: 6 })}</div>
        </div>
      </section>
    </div>
    <section class="card th-chart"><h2 style="margin-bottom:10px">Score trend (last ${series.length})</h2>${scoreTrendSVG(series)}</section>
    <div class="trend-grid">
      <section class="card"><h2 style="margin-bottom:6px">Findings by severity</h2>${sevBarHTML(sevs)}</section>
      <section class="card"><h2 style="margin-bottom:8px">Findings by category</h2>
        ${catEntries.length ? catEntries.map(([k, v]) => `<div class="cat-row"><span class="cn">${esc(k)}</span><span class="cat-bar"><span style="width:${Math.round(v / catMax * 100)}%"></span></span><span class="cv tnum">${v}</span></div>`).join('') : '<p class="sub">No findings recorded yet.</p>'}
      </section>
    </div>
    <section class="card flaky-card"><h2 style="margin-bottom:6px">Flaky tests</h2>
      ${flaky.length ? flaky.map(f => {
        if (typeof f === 'string') return `<div class="flaky"><span class="fname mono">${esc(f)}</span><span class="sub">observed flaky</span></div>`;
        const name = f.ruleId || f.name || f.testName || f.key || 'Rule';
        const pct = f.flakinessRatio != null ? Math.round(f.flakinessRatio * 100) : (f.rate ?? 0);
        const meta = f.totalRuns ? `${f.failCount ?? 0}/${f.totalRuns} fails · ${f.alternations ?? 0} flips` : (f.runs ? f.runs + ' runs' : '');
        return `<div class="flaky"><span class="fname mono">${esc(name)}${f.url ? ` <span class="sub">(${esc(host(f.url))})</span>` : ''}</span>
            <span class="fbar"><span style="width:${Math.min(100, pct)}%"></span></span>
            <span class="fr">${pct}%</span>
            <span class="sub">${esc(meta)}</span></div>`;
      }).join('') : '<p class="sub">No flaky tests detected across recorded runs.</p>'}
    </section>
  </div>`;

  const trSel = $('#tr-site');
  if (trSel) trSel.addEventListener('change', e => TrendsView(e.target.value));
  animateRings(main);
  main.focus({ preventScroll: true });
}

/* ============================== router & boot ============================== */
const main = $('#main');
let viewCleanup = null;

function setNav(key) {
  $$('.nav a').forEach(a => {
    if (a.getAttribute('data-route') === key) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

function navigate(h) {
  if (location.hash === h) handleRoute();
  else location.hash = h;
}

function handleRoute() {
  viewCleanup && viewCleanup();
  viewCleanup = null;
  const h = location.hash || '#/';
  let name = 'runs', params = {}, m;
  if (h === '#/' || h === '#' || h === '') name = 'runs';
  else if ((m = h.match(/^#\/runs\/([^?]+)(?:\?.*)?$/))) { name = 'runDetail'; params = { id: decodeURIComponent(m[1]) }; }
  else if (h.startsWith('#/monitors')) name = 'monitors';
  else if (h.startsWith('#/baselines')) { name = 'baselines'; params = { runId: new URLSearchParams(h.split('?')[1] || '').get('runId') }; }
  else if (h.startsWith('#/trends')) name = 'trends';
  setNav(name === 'runDetail' ? 'runs' : name);
  const views = { runs: RunsView, runDetail: RunDetailView, monitors: MonitorsView, baselines: BaselinesView, trends: TrendsView };
  main.innerHTML = loadingHTML();
  views[name](params).catch(e => {
    main.innerHTML = `<div class="vwrap">${errorPanel(e)}</div>`;
    const r = $('#err-retry');
    if (r) r.onclick = handleRoute;
  });
}

window.addEventListener('hashchange', handleRoute);

document.addEventListener('click', e => {
  const dl = e.target.closest('[data-dl]');
  if (dl) {
    e.preventDefault();
    e.stopPropagation();
    const [id, kind] = dl.dataset.dl.split('|');
    const extMap = { sarif: 'sarif.json', junit: 'junit.xml' };
    apiDownload(`/api/runs/${encodeURIComponent(id)}/report.${kind}`, `testigator-${id}-report.${extMap[kind] || kind}`);
  }
});

document.addEventListener('keydown', e => {
  if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.closest('input,textarea,select') || document.body.classList.contains('modal-open')) return;
  const s = $('#run-search') || $('#f-q');
  if (s) { e.preventDefault(); s.focus(); s.select(); }
});

$('#api-key-btn').innerHTML = I('key');
$('#api-key-btn').addEventListener('click', openApiModal);
$('#conn').addEventListener('click', () => {
  MODE = null;
  ticket = null;
  demoToastShown = false;
  updateConn();
  $('#conn-label').textContent = 'Connecting…';
  hideSetupBanner();
  toast('Re-probing the API…', 'info');
  handleRoute();
});

$('#sb-ic').innerHTML = I('info');
$('#sb-connect').addEventListener('click', openApiModal);
$('#sb-dismiss').addEventListener('click', hideSetupBanner);
initTheme();
updateConn();
if (location.protocol === 'file:') {
  enableDemo('Opened as a local file — browsers block file:// API calls, showing preview data.');
}
handleRoute();
if (TOKEN) ensureTicket();
