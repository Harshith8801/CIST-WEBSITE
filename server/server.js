'use strict';
/* CIST site server: zero dependencies, Node 18+.
   Serves ../site, faculty login, AI polish + publish, and the public chatbot. */
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');

try { // optional server/.env (KEY=value lines) so keys need not be typed each time
  fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split(/\r?\n/).forEach(l => { const m = /^\s*(?:export\s+)?([A-Z_]+)\s*=\s*["']?([^"'#]*?)["']?\s*(?:#.*)?$/.exec(l); if (m && !(m[1] in process.env)) process.env[m[1]] = m[2]; });
} catch (e) { }
const ROOT = process.env.APP_ROOT || path.join(__dirname, '..');
const SITE = path.join(ROOT, 'site');
const DATA = path.join(ROOT, 'server', 'data');
const DATAFILE = path.join(SITE, 'assets', 'cist-data.js');
const SURVEY = path.join(SITE, 'villages-data.js');
const PORT = +process.env.PORT || 3000;
const KEY = process.env.ANTHROPIC_API_KEY || '';
const POLISH_MODEL = process.env.CLAUDE_POLISH_MODEL || 'claude-sonnet-5-5';
const CHAT_MODEL = process.env.CLAUDE_CHAT_MODEL || 'claude-haiku-5-5';
const GKEY = process.env.GEMINI_API_KEY || '';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.6-flash';
const GROQKEY = process.env.GROQ_API_KEY || '';
const GROQ_MODEL = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';
const AI_ON = !!(KEY || GKEY || GROQKEY);
const SECURE = process.env.COOKIE_SECURE === '1';
const API_BASE = process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com';

fs.mkdirSync(path.join(DATA, 'backups'), { recursive: true });
const secretFile = path.join(DATA, 'secret.key');
if (!fs.existsSync(secretFile)) fs.writeFileSync(secretFile, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
const SECRET = process.env.SESSION_SECRET || fs.readFileSync(secretFile, 'utf8').trim();

/* ---------- helpers ---------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const send = (res, code, obj, headers = {}) => { const b = JSON.stringify(obj); res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers }); res.end(b); };
const readBody = (req, max = 40000) => new Promise((ok, no) => { let s = ''; req.on('data', c => { s += c; if (s.length > max) { no(new Error('too large')); req.destroy(); } }); req.on('end', () => { try { ok(s ? JSON.parse(s) : {}); } catch (e) { no(new Error('bad json')); } }); });
const clean = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);

function loadData() { const s = fs.readFileSync(DATAFILE, 'utf8'); return JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1)); }
function saveData(d) {
  const old = fs.readFileSync(DATAFILE, 'utf8');
  const head = old.slice(0, old.indexOf('window.CISTDATA'));
  fs.writeFileSync(path.join(DATA, 'backups', 'cist-data-' + new Date().toISOString().replace(/[:.]/g, '-') + '.js'), old);
  const tmp = DATAFILE + '.tmp';
  fs.writeFileSync(tmp, head + 'window.CISTDATA=' + JSON.stringify(d, null, 1) + ';\n');
  fs.renameSync(tmp, DATAFILE);
  const bk = fs.readdirSync(path.join(DATA, 'backups')).sort(); // keep the newest 200 backups
  bk.slice(0, Math.max(0, bk.length - 200)).forEach(f => fs.unlinkSync(path.join(DATA, 'backups', f)));
}
function audit(user, action, detail) { fs.appendFileSync(path.join(DATA, 'audit.log'), JSON.stringify({ t: new Date().toISOString(), user, action, detail }) + '\n'); }
function recentAudit(n) { try { return fs.readFileSync(path.join(DATA, 'audit.log'), 'utf8').trim().split('\n').slice(-n).reverse().map(l => JSON.parse(l)); } catch (e) { return []; } }

/* ---------- accounts + sessions ---------- */
const usersFile = path.join(DATA, 'faculty.json');
const users = () => { try { return JSON.parse(fs.readFileSync(usersFile, 'utf8')); } catch (e) { return []; } };
const hashPw = (pw, salt) => crypto.scryptSync(pw, salt, 64).toString('hex');
function sign(p) { const b = Buffer.from(JSON.stringify(p)).toString('base64url'); return b + '.' + crypto.createHmac('sha256', SECRET).update(b).digest('base64url'); }
function verify(t) {
  if (!t || t.indexOf('.') < 0) return null; const [b, m] = t.split('.');
  const good = crypto.createHmac('sha256', SECRET).update(b).digest('base64url');
  if (m.length !== good.length || !crypto.timingSafeEqual(Buffer.from(m), Buffer.from(good))) return null;
  try { const p = JSON.parse(Buffer.from(b, 'base64url').toString()); return p.exp > Date.now() ? p : null; } catch (e) { return null; }
}
const cookie = req => { const m = /(?:^|;\s*)cist_sess=([^;]+)/.exec(req.headers.cookie || ''); return m ? m[1] : ''; };
const partnersFile = path.join(DATA, 'partners.json');
const partners = () => { try { return JSON.parse(fs.readFileSync(partnersFile, 'utf8')); } catch (e) { return []; } };
const session = req => { const p = verify(cookie(req)); if (!p) return null; const a = (p.r === 'partner' ? partners() : users()).find(x => x.username === p.u); return a && a.hash.slice(0, 12) === p.h ? p : null; }; // removed account or new password ends the session
const fails = new Map();
function throttled(k) { const f = fails.get(k); return f && f.n >= 5 && Date.now() - f.t < 15 * 60000; }
function noteFail(k) { const f = fails.get(k); fails.set(k, { n: f && Date.now() - f.t < 15 * 60000 ? f.n + 1 : 1, t: Date.now() }); }

const hits = new Map();
function limited(ip, max, ms) { const now = Date.now(), a = (hits.get(ip) || []).filter(t => now - t < ms); a.push(now); hits.set(ip, a); return a.length > max; }

/* ---------- Claude ---------- */
async function callAnthropic(model, system, messages, max) {
  const r = await fetch(API_BASE + '/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': KEY, 'anthropic-version': '2023-06-01' }, body: JSON.stringify({ model, max_tokens: max, system, messages }), signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error('Claude error ' + r.status);
  const j = await r.json(); return (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
}
let GOOD_MODEL = '';
let AI_STATUS = { ok: null, note: '' };
const sleep = ms => new Promise(ok => setTimeout(ok, ms));
async function geminiTry(model, system, messages, max) {
  const url = (process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com') + '/v1beta/models/' + model + ':generateContent';
  const body = JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: messages.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })), generationConfig: { maxOutputTokens: Math.max(max, 2000) } });
  const fail = (msg, kind) => { const e = new Error(msg); e.kind = kind; return e; };
  let r;
  try { r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': GKEY }, body, signal: AbortSignal.timeout(45000) }); }
  catch (e) { throw fail(e.name === 'TimeoutError' || e.name === 'AbortError' ? 'Gemini took too long' : 'Gemini could not be reached (check the internet): ' + ((e.cause && e.cause.code) || e.message), 'transient'); }
  if (r.status === 429) throw fail('Gemini free limit reached or busy (429)', 'transient');
  if (r.status >= 500) throw fail('Gemini is busy (' + r.status + ')', 'transient');
  if (r.status === 404) throw fail('Gemini model "' + model + '" not found', 'model');
  if (!r.ok) {
    const txt = (await r.text().catch(() => '')).slice(0, 300);
    if (r.status === 401 || r.status === 403 || /API key|API_KEY|PERMISSION/i.test(txt)) throw fail('Gemini rejected the API key: check GEMINI_API_KEY in server/.env', 'key');
    throw fail('Gemini error ' + r.status + ' for model "' + model + '"', 'model');
  }
  const j = await r.json();
  const t = ((j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || []).map(p => p.text || '').join('');
  if (!t) throw fail('Gemini returned an empty answer', 'transient');
  return t;
}
/* tries the configured model, then other known Gemini model names, so a renamed model never breaks the site */
async function callGemini(system, messages, max) {
  const cands = [GOOD_MODEL, GEMINI_MODEL, 'gemini-flash-latest', 'gemini-2.5-flash', 'gemini-2.0-flash'].filter((m, i, a) => m && a.indexOf(m) === i);
  let last;
  for (const m of cands) {
    for (let t = 0; t < 2; t++) {
      try { const out = await geminiTry(m, system, messages, max); if (GOOD_MODEL !== m) { GOOD_MODEL = m; console.log('Gemini model in use:', m); } return out; }
      catch (e) { last = e; if (e.kind === 'transient' && t === 0) { await sleep(1200); continue; } if (e.kind === 'model') break; throw e; }
    }
  }
  throw last || new Error('Gemini unavailable');
}
async function callGroq(system, messages, max) { // free OpenAI-compatible fallback
  const r = await fetch((process.env.GROQ_BASE_URL || 'https://api.groq.com') + '/openai/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + GROQKEY }, body: JSON.stringify({ model: GROQ_MODEL, max_tokens: Math.max(max, 1000), messages: [{ role: 'system', content: system }].concat(messages) }), signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error('Groq error ' + r.status);
  const j = await r.json(); return (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '';
}
/* tries every configured provider in turn: Claude, Gemini, Groq. Throws only if all fail. */
async function claude(model, system, messages, max) {
  const tries = [];
  if (KEY) for (const m of [...new Set([model, 'claude-sonnet-5-6', 'claude-haiku-5-5'])]) tries.push(() => callAnthropic(m, system, messages, max));
  if (GKEY) tries.push(() => callGemini(system, messages, max));
  if (GROQKEY) tries.push(() => callGroq(system, messages, max));
  const errs = [];
  for (const f of tries) { try { const t = await f(); if (t && t.trim()) { AI_STATUS = { ok: true, note: '' }; return t; } } catch (e) { errs.push(e.message); console.log('AI provider failed:', e.message); } }
  const last = errs.join(' | ') || 'No AI provider configured';
  AI_STATUS = { ok: false, note: last };
  throw new Error(last);
}

const RULES = `Rules you must follow:
- Use ONLY facts the faculty member wrote or that are already in the current entry. Never invent numbers, dates, names, places, results or claims. If something is unclear, leave it out.
- Do not include phone numbers, email addresses, or names of villagers. Leave out crime, communal and political-dispute content.
- Plain, warm, factual English for a college website. No hype, no marketing words, no emojis.`;
const LIMITS = {
  project: { name: 90, category: 60, description: 320 },
  village: { focus: 200 },
  course: { name: 100, text: 220 }
};
const FIELD_HELP = {
  project: '{"name": short project name (keep the existing name unless the notes rename it), "category": 2-5 words such as "Livelihood and solar energy", "description": 1-2 sentences, max 300 characters}',
  village: '{"focus": ONE sentence, max 180 characters, on what CIST does in this village}',
  course: '{"name": course title (keep existing unless notes rename it), "text": 1 sentence, max 200 characters, on what the course covers}'
};
const PII = /(\+?\d[\d\s-]{8,}\d)|([\w.+-]+@[\w-]+\.[\w.-]+)/;

function basicCleanup(type, notes, cur) { // used only when no API key is set
  const t = clean(notes, 600).replace(/\s*[.;]\s*/g, '. ').replace(/\.\s*\./g, '.').trim();
  const s = t.charAt(0).toUpperCase() + t.slice(1) + (/[.!?]$/.test(t) ? '' : '.');
  if (type === 'village') return { focus: s.slice(0, 200) };
  if (type === 'course') return { name: cur.name || '', text: s.slice(0, 220) };
  return { name: cur.name || '', category: cur.category || '', description: s.slice(0, 320) };
}

async function polish(type, cur, notes) {
  const warnings = [];
  if (PII.test(notes)) warnings.push('Your notes contain what looks like a phone number or email. Remove it: the site must not publish contact details.');
  if (!AI_ON) return { mode: 'basic', fields: basicCleanup(type, notes, cur), warnings: warnings.concat('AI is not connected (no ANTHROPIC_API_KEY), so this is only a basic tidy-up.') };
  const sys = `You help CIST (Centre for Innovation & Social Transformation, KG Reddy College of Engineering & Technology) faculty keep the college website accurate.\nYou receive the CURRENT entry and the faculty member's rough NOTES. Rewrite the entry so it reads well while keeping every fact from the notes. Merge with the current entry; keep current facts unless the notes replace them.\n${RULES}\nReply with ONLY a JSON object, no markdown fences, in this shape: ${FIELD_HELP[type]}`;
  let o;
  try {
    const out = await claude(POLISH_MODEL, sys + '\nThe description (or text, or focus) must be 2 to 3 full sentences within its length limit: what it is, how it works and who it helps, using only facts from CURRENT and NOTES. Never invent facts. Add a key "suggestions": an array of up to 3 short questions asking for missing details that would improve the entry.', [{ role: 'user', content: `Type: ${type}\nCURRENT: ${JSON.stringify(cur)}\nNOTES: ${notes}` }], 1500);
    o = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1));
  } catch (e) {
    return { mode: 'basic', fields: basicCleanup(type, notes, cur), warnings: warnings.concat('The AI is busy right now, so this is only a basic tidy-up of your words. Press "Polish with AI" again in a moment for the full version. (Reason: ' + e.message + ')') };
  }
  const fields = {}; for (const k of Object.keys(LIMITS[type])) fields[k] = clean(o[k] != null ? o[k] : cur[k], LIMITS[type][k]);
  if (Object.values(fields).some(v => PII.test(v))) warnings.push('The result contains something that looks like a phone number or email. Please remove it before publishing.');
  return { mode: 'ai', fields, warnings, suggestions: (Array.isArray(o.suggestions) ? o.suggestions : []).slice(0, 3).map(x => clean(x, 200)) };
}

/* ---------- chatbot context ---------- */
function chatContext() {
  const d = loadData(); let survey = null; try { const s = fs.readFileSync(SURVEY, 'utf8'); survey = JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1)); } catch (e) { }
  const dn = id => (d.districts.find(x => x.id === id) || {}).name || '';
  const L = [];
  L.push('ABOUT: CIST (Centre for Innovation & Social Transformation) at KG Reddy College of Engineering & Technology (autonomous), Chilkur, Moinabad, Hyderabad, Telangana. Students work with villagers to find pressing problems and build technology-based solutions; the curriculum brings in the UN Sustainable Development Goals and service-learning with non-profits.');
  L.push('VISION: a recognised centre of excellence fostering an active ecosystem of community engagement, continuous innovation and collaborative research for sustainable socio-economic development.');
  L.push('MISSION: inspire faculty and students to be innovators and change makers; build reciprocal partnerships with rural communities to solve real problems; service-learning with non-profits aimed at the SDGs; community-based participatory research.');
  L.push('NETWORK: ' + d.villages.length + ' villages in ' + d.districts.length + ' districts (' + d.districts.map(x => x.name).join(', ') + ').');
  L.push('VILLAGES: ' + d.villages.map(v => `${v.name} (${dn(v.district)}): ${v.focus}`).join(' | '));
  L.push('PROJECTS (' + d.projects.length + '): ' + d.projects.map(p => `${p.name} in ${p.village} [${p.category}; ${p.status}${p.faculty ? '; monitored by ' + p.faculty : ''}]: ${p.description}`).join(' | '));
  L.push('COURSES: ' + d.courses.map(c => `Year ${c.year} ${c.sem}: ${c.name}: ${c.text}`).join(' | '));
  if (survey) L.push('VILLAGE SURVEY DATA (Census 2011 and student surveys; estimates approximate): ' + survey.villages.map(v => `${v.name}${v.census2011 ? ' census 2011 population ' + v.census2011.population : ''}${v.estimate2026 ? ', approx. 2026 ' + v.estimate2026.base : ''}${v.strengths && v.strengths.length ? '; strengths: ' + v.strengths.slice(0, 3).join('; ') : ''}${v.needs && v.needs.length ? '; needs: ' + v.needs.slice(0, 3).join('; ') : ''}`).join(' | '));
  L.push('PAGES: home page sections are About, Innovations, Villages, Awards, SDGs, Courses, Gallery, Partners, Contact; a separate Village data page has survey details. To collaborate, use the "Collaborate with us" button in the Contact section.');
  return L.join('\n');
}
async function chat(msgs) {
  const sys = `You are the CIST website assistant. Answer visitors' questions about CIST, its villages, projects, courses and the college using ONLY the information below. Be short (2-4 sentences), friendly and accurate. If the answer is not in the information, say you are not sure and suggest the Contact section. Never invent facts, phone numbers or emails. Do not discuss politics or crime. Reply in the language the visitor writes in.\n\n${chatContext()}`;
  return claude(CHAT_MODEL, sys, msgs, 400);
}

const portal = require('./portal')({ DATA, SITE, send, readBody, clean, loadData, saveData, audit, ai: (sys, t) => AI_ON ? claude(CHAT_MODEL, sys, [{ role: 'user', content: t }], 1200) : Promise.resolve('') });

/* ---------- routes ---------- */
async function api(req, res, url) {
  const ip = (process.env.TRUST_PROXY === '1' && String(req.headers['x-forwarded-for'] || '').split(',').pop().trim()) || req.socket.remoteAddress || '?';
  if (req.method === 'POST' && !/application\/json/.test(req.headers['content-type'] || '')) return send(res, 415, { error: 'JSON only' });
  const s = session(req);
  try {
    if (url === '/api/chat' && req.method === 'POST') {
      if (limited('chat' + ip, 20, 60000)) return send(res, 429, { error: 'Too many questions, please wait a minute.' });
      if (!AI_ON) return send(res, 200, { mode: 'local' });
      const b = await readBody(req);
      const m = (Array.isArray(b.messages) ? b.messages : []).slice(-6).map(x => ({ role: x.role === 'assistant' ? 'assistant' : 'user', content: clean(x.content, 500) })).filter(x => x.content);
      while (m.length && m[0].role !== 'user') m.shift();
      if (!m.length || m[m.length - 1].role !== 'user') return send(res, 400, { error: 'Ask a question first.' });
      try { return send(res, 200, { mode: 'ai', reply: clean(await chat(m), 1200) }); } catch (e) { return send(res, 200, { mode: 'local' }); }
    }
    if (url === '/api/login' && req.method === 'POST') {
      const b = await readBody(req), u = clean(b.username, 40).toLowerCase(), k = ip + '|' + u;
      if (throttled(k)) return send(res, 429, { error: 'Too many attempts. Try again in 15 minutes.' });
      if (limited('login' + ip, 30, 15 * 60000)) return send(res, 429, { error: 'Too many attempts. Try again later.' });
      let acct = users().find(x => x.username === u), role = acct && acct.hod ? 'hod' : 'faculty';
      if (!acct) { acct = partners().find(x => x.username === u); role = 'partner'; }
      if (!acct) hashPw(String(b.password || ''), 'no-such-user');
      const ok = acct && crypto.timingSafeEqual(Buffer.from(hashPw(String(b.password || ''), acct.salt), 'hex'), Buffer.from(acct.hash, 'hex'));
      if (!ok) { noteFail(k); audit(u || '?', 'login-failed', ip); return send(res, 401, { error: 'Wrong username or password.' }); }
      fails.delete(k); audit(u, 'login', ip);
      const t = sign({ u, n: acct.name, r: role, v: acct.village, h: acct.hash.slice(0, 12), exp: Date.now() + 8 * 3600e3 });
      return send(res, 200, { ok: true, name: acct.name }, { 'Set-Cookie': `cist_sess=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${SECURE ? '; Secure' : ''}` });
    }
    if (url === '/api/logout' && req.method === 'POST') return send(res, 200, { ok: true }, { 'Set-Cookie': 'cist_sess=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' });
    if (url === '/api/me') return send(res, s ? 200 : 401, s ? { name: s.n, username: s.u, role: s.r, village: s.v, ai: AI_ON, aiOk: AI_STATUS.ok, aiNote: AI_STATUS.note.slice(0, 160) } : { error: 'Not signed in' });

    if (!s) return send(res, 401, { error: 'Please sign in.' });
    if (await portal(req, res, url, s)) return;
    if (s.r === 'partner') return send(res, 403, { error: 'Faculty only.' });
    if (url === '/api/content' && req.method === 'GET') { const d = loadData(); return send(res, 200, { villages: d.villages.map(v => ({ id: v.id, name: v.name, district: v.district, focus: v.focus })), projects: d.projects, courses: d.courses.map((c, i) => ({ ...c, idx: i })), recent: recentAudit(8) }); }
    if (url === '/api/password' && req.method === 'POST') {
      const b = await readBody(req), list = users(), acct = list.find(x => x.username === s.u);
      if (!acct || !crypto.timingSafeEqual(Buffer.from(hashPw(String(b.old || ''), acct.salt), 'hex'), Buffer.from(acct.hash, 'hex'))) return send(res, 400, { error: 'Your current password is not correct.' });
      const np = String(b.new || ''); if (np.length < 8) return send(res, 400, { error: 'New password must be at least 8 characters.' });
      acct.salt = crypto.randomBytes(16).toString('hex'); acct.hash = hashPw(np, acct.salt); fs.writeFileSync(usersFile, JSON.stringify(list, null, 1), { mode: 0o600 });
      audit(s.u, 'password-changed', ''); return send(res, 200, { ok: true }, { 'Set-Cookie': `cist_sess=${sign({ ...s, h: acct.hash.slice(0, 12) })}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${SECURE ? '; Secure' : ''}` });
    }
    if (url === '/api/versions' && req.method === 'GET') {
      const f = fs.readdirSync(path.join(DATA, 'backups')).filter(x => /^cist-data-[\w-]+\.js$/.test(x)).sort().reverse().slice(0, 15);
      return send(res, 200, { versions: f.map(x => ({ file: x, when: x.slice(10, 29).replace('T', ' ').replace(/-(\d\d)-(\d\d)$/, ':$1:$2') })) });
    }
    if (url === '/api/restore' && req.method === 'POST') {
      const b = await readBody(req), f = String(b.file || '');
      if (!/^cist-data-[\w-]+\.js$/.test(f)) return send(res, 400, { error: 'Unknown version.' });
      const src = path.join(DATA, 'backups', f); if (!fs.existsSync(src)) return send(res, 404, { error: 'That version no longer exists.' });
      const txt = fs.readFileSync(src, 'utf8'); let d; try { d = JSON.parse(txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1)); } catch (e) { return send(res, 400, { error: 'That backup is damaged.' }); }
      if (!Array.isArray(d.projects) || !Array.isArray(d.villages) || !Array.isArray(d.courses)) return send(res, 400, { error: 'That backup is incomplete.' });
      saveData(d); audit(s.u, 'restore', f); return send(res, 200, { ok: true });
    }
    if (url === '/api/polish' && req.method === 'POST') {
      if (limited('pol' + s.u, 30, 3600e3)) return send(res, 429, { error: 'Hourly limit reached.' });
      const b = await readBody(req), type = b.type, notes = clean(b.notes, 1200);
      if (!LIMITS[type]) return send(res, 400, { error: 'Unknown type.' });
      if (notes.length < 15) return send(res, 400, { error: 'Write a few lines first (at least a sentence).' });
      const d = loadData(); let cur = {};
      if (type === 'project' && b.id) cur = d.projects.find(p => p.id === b.id) || {};
      if (type === 'village') cur = d.villages.find(v => v.id === b.id) || {};
      if (type === 'course' && b.id !== '' && b.id != null) cur = d.courses[+b.id] || {};
      if (type === 'village' && !cur.id) return send(res, 400, { error: 'Choose a village.' });
      return send(res, 200, await polish(type, cur, notes));
    }
    if (url === '/api/publish' && req.method === 'POST') {
      const b = await readBody(req), type = b.type, f = b.fields || {}, d = loadData();
      if (!LIMITS[type]) return send(res, 400, { error: 'Unknown type.' });
      const v = {}; for (const k of Object.keys(LIMITS[type])) { v[k] = clean(f[k], LIMITS[type][k]).replace(/[<>]/g, ''); if (!v[k]) return send(res, 400, { error: 'Field "' + k + '" is empty.' }); if (PII.test(v[k])) return send(res, 400, { error: 'Remove phone numbers or emails from "' + k + '".' }); }
      let label, id;
      if (type === 'project' && b.villageId === 'new') {
        const n = b.newVillage || {}, t = x => clean(x, 60).replace(/[<>]/g, ''), name = t(n.name), dist = t(n.district), area = t(n.area);
        if (!name || !dist) return send(res, 400, { error: 'Enter the new village name and district.' });
        const slug = x => x.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || crypto.randomBytes(4).toString('hex');
        let D = d.districts.find(x => x.name.toLowerCase() === dist.toLowerCase());
        if (!D) d.districts.push(D = { id: slug(dist), name: dist });
        let V = d.villages.find(x => x.name.toLowerCase() === name.toLowerCase() && x.district === D.id);
        if (!V) d.villages.push(V = { id: slug(name) + '-' + crypto.randomBytes(2).toString('hex'), name, district: D.id, area, focus: v.name });
        b.villageId = V.id;
      }
      if (type === 'village') { const t = d.villages.find(x => x.id === b.id); if (!t) return send(res, 400, { error: 'Unknown village.' }); t.focus = v.focus; label = t.name; }
      else if (type === 'project') {
        const vil = d.villages.find(x => x.id === b.villageId), fac = clean(f.faculty, 80).replace(/[<>]/g, ''), st = ['Deployed', 'In progress', 'Planned'].includes(f.status) ? f.status : 'Deployed';
        if (b.id) { const t = d.projects.find(x => x.id === b.id); if (!t) return send(res, 400, { error: 'Unknown project.' }); Object.assign(t, v, { faculty: fac, status: st }); if (vil) { t.village = vil.name; t.villageId = vil.id; } label = t.name; id = t.id; }
        else { if (!vil) return send(res, 400, { error: 'Choose a village.' }); const n = Math.max(0, ...d.projects.map(p => +String(p.id).replace(/\D/g, '') || 0)) + 1; d.projects.push({ id: 'p' + n, name: v.name, village: vil.name, villageId: vil.id, siteId: null, status: st, category: v.category, description: v.description, faculty: fac }); label = v.name + ' (new)'; id = 'p' + n; }
      } else {
        const yr = Math.min(4, Math.max(1, +f.year || 1)), sem = f.sem === 'Sem II' ? 'Sem II' : 'Sem I';
        if (b.id !== '' && b.id != null) { const t = d.courses[+b.id]; if (!t) return send(res, 400, { error: 'Unknown course.' }); Object.assign(t, v); label = t.name; }
        else { d.courses.push({ year: yr, sem, name: v.name, text: v.text }); d.courses.sort((a, c) => a.year - c.year || a.sem.localeCompare(c.sem)); label = v.name + ' (new)'; }
      }
      saveData(d); audit(s.u, 'publish-' + type, label);
      return send(res, 200, { ok: true, label, id });
    }
    return send(res, 404, { error: 'Not found' });
  } catch (e) { console.error(e); return send(res, 500, { error: 'Something went wrong. Please try again.' }); }
}

const handler = (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('X-Frame-Options', 'DENY'); res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()'); res.setHeader('Content-Security-Policy', "frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
  let url; try { url = decodeURIComponent((req.url || '/').split('?')[0]); } catch (e) { res.writeHead(400); return res.end('Bad request'); }
  if (url.includes('\0') || /(^|[\/\\])\./.test(url) || /\.tmp$/.test(url)) { res.writeHead(404); return res.end('Not found'); }
  if (SECURE) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  if (/^\/(faculty|partner|admin)\.html$/.test(url)) res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
  if (url.startsWith('/api/')) return api(req, res, url);
  let p = path.normalize(path.join(SITE, url === '/' ? 'index.html' : url));
  if (!p.startsWith(SITE + path.sep) && p !== SITE) { res.writeHead(403); return res.end('Forbidden'); }
  fs.stat(p, (e, st) => {
    if (!e && st.isDirectory()) p = path.join(p, 'index.html');
    fs.readFile(p, (err, buf) => {
      if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
      const h = { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' };
      if (/cist-data\.js$/.test(p)) h['Cache-Control'] = 'no-cache';
      res.writeHead(200, h); res.end(buf);
    });
  });
};
module.exports = handler;
if (require.main === module) http.createServer(handler).listen(PORT, () => {
  console.log(`CIST site running at http://localhost:${PORT}  (AI: ${[KEY && 'Claude', GKEY && 'Gemini', GROQKEY && 'Groq'].filter(Boolean).join(' > ') || 'NOT connected: set GEMINI_API_KEY (free) in server/.env'})`);
  if (AI_ON) claude(CHAT_MODEL, 'Reply with the single word OK.', [{ role: 'user', content: 'ping' }], 20)
    .then(() => console.log('AI check: OK (AI is working)'))
    .catch(e => console.log('AI check FAILED: ' + e.message + '\n  -> The site still works: chatbot and editor fall back to basic mode.'));
});
