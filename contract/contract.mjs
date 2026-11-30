// Checks an app against contract/EMBED-PROTOCOL.md. The same file is in all four repositories (npm run contract in
// my-document-studio copies it out). It reads the tables in EMBED-PROTOCOL.md, so the spec stays one readable file.
// Each check prints one line, "ok   name" or "FAIL name  -> detail", and failures() counts the failed ones.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

export const CONTRACT_DIR = path.dirname(fileURLToPath(import.meta.url));
export const CONTRACT_FILES = ['EMBED-PROTOCOL.md', 'contract.mjs'];

let fails = 0;
export function check(name, ok, detail) { if (ok) console.log('ok   ' + name); else { fails++; console.log('FAIL ' + name + (detail === undefined ? '' : '  -> ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)))); } }
export const same = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), { got, want });
export const failures = () => fails;
export const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------- the spec: the tables of EMBED-PROTOCOL.md ---------- */
const cell = s => s.trim().replace(/\\\|/g, '|').replace(/^`|`$/g, '');
function table(md, heading, after) {
  const lines = md.split('\n'); let i = lines.findIndex(l => l.trim() === '## ' + heading);
  if (i < 0) throw new Error('EMBED-PROTOCOL.md has no "## ' + heading + '" section');
  if (after) { while (i < lines.length && !lines[i].startsWith(after)) i++; }
  while (i < lines.length && !lines[i].startsWith('|')) i++;
  const rows = [];
  for (i += 2; i < lines.length && lines[i].startsWith('|'); i++) rows.push(lines[i].replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(cell));
  return rows;
}
const value = (md, label) => { const m = md.match(new RegExp(label + ': `([^`]+)`')); if (!m) throw new Error('EMBED-PROTOCOL.md has no "' + label + '"'); return m[1]; };
// "data: string|object, title: string, theme?: string" -> { data: { types: ['string', 'object'], optional: false }, ... }
function fields(s) {
  const out = {};
  for (const part of s.split(/,\s*/).filter(Boolean)) {
    const m = part.match(/^`?(\w+)(\?)?:\s*([\w|]+)`?$/); if (!m) throw new Error('Cannot read the field "' + part + '" in EMBED-PROTOCOL.md');
    out[m[1]] = { types: m[3].split('|'), optional: !!m[2] };
  }
  return out;
}
export function loadSpec(dir = CONTRACT_DIR) {
  const md = fs.readFileSync(path.join(dir, 'EMBED-PROTOCOL.md'), 'utf8');
  const studios = table(md, 'Studios').map(([name, prefix, data, oldPrefix, file]) => ({ name, prefix, data, oldPrefix, file }));
  const messages = table(md, 'Messages').map(([m, from, f, meaning]) => { const [, name, only] = m.match(/^`?(\w+)`?(?:\s*\((\w+)\))?$/); return { name, only: only || null, from, fields: fields(f), meaning }; });
  return {
    md, studios, messages,
    appThemes: table(md, 'App themes').map(([id, label]) => ({ id, label })), defaultAppTheme: value(md, 'Default app theme'),
    docThemes: table(md, 'Document themes').map(([id, label]) => ({ id, label })), defaultDocTheme: value(md, 'Default document theme'),
    csp: table(md, 'Content Security Policy').map(([directive, v]) => ({ directive, value: v })),
    network: table(md, 'Content Security Policy', 'Network').map(([app, host]) => ({ app, host })),
    retired: table(md, 'Retired names').map(([old, now]) => ({ old, now }))
  };
}
export const studio = (spec, prefix) => spec.studios.find(s => s.prefix === prefix);

/* ---------- rule 2: a message has the fields listed for it, and no others ---------- */
const typeOf = v => v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v;
// The field lists a message of this studio may follow (two for rendered: the picture, or the error).
function shapes(spec, st, name, from) {
  const rows = spec.messages.filter(m => m.name === name && m.from === from);
  const base = rows.filter(m => !m.only), extra = rows.filter(m => m.only === st.prefix);
  const rename = f => Object.fromEntries(Object.entries(f).map(([k, v]) => [k === 'data' ? st.data : k, v]));
  if (!base.length) return [];
  const extras = Object.assign({}, ...extra.map(m => m.fields));
  return [Object.assign(rename(base[0].fields), rename(extras)), ...rows.filter(m => m.only === 'error').map(m => rename(m.fields))];
}
// Problems with a message sent `from` 'host' or 'studio' for studio `st`; an empty list when it follows the spec.
export function messageProblems(spec, st, msg, from) {
  if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return ['not an object with a type'];
  const [prefix, name] = msg.type.split(':');
  if (prefix !== st.prefix) return ['type ' + msg.type + ' does not start with ' + st.prefix + ':'];
  const options = shapes(spec, st, name, from);
  if (!options.length) return [msg.type + ' is not a message the ' + from + ' sends'];
  let best = null;
  for (const f of options) {
    const p = [];
    for (const [k, d] of Object.entries(f)) {
      if (!(k in msg)) { if (!d.optional) p.push('missing ' + k); }
      else if (!d.types.includes(typeOf(msg[k]))) p.push(k + ' is ' + typeOf(msg[k]) + ', not ' + d.types.join('|'));
    }
    for (const k of Object.keys(msg)) if (k !== 'type' && !(k in f)) p.push('unexpected field ' + k);
    if (!p.length) return [];
    if (!best || p.length < best.length) best = p;
  }
  return best.map(x => msg.type + ': ' + x);
}

/* ---------- rule 11: the picture ---------- */
export const svgIds = svg => [...svg.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
export function svgProblems(svg) {
  const p = [];
  if (typeof svg !== 'string' || !/^\s*<svg[\s>]/.test(svg)) return ['does not start with <svg'];
  if (!/<title[\s>]/.test(svg)) p.push('no <title>');
  if (/<script[\s>/]/i.test(svg)) p.push('has a <script>');
  if (/\son[a-z]+\s*=/i.test(svg)) p.push('has an on... event attribute');
  if (/javascript:/i.test(svg)) p.push('has a javascript: link');
  if (/(?:href|src)\s*=\s*["']\s*(?:https?:)?\/\/|url\(\s*["']?\s*(?:https?:)?\/\//i.test(svg)) p.push('loads something from the network');
  return p;
}

/* ---------- Content Security Policy ---------- */
// The scripts the browser runs (not text/plain or JSON blocks), and the hash a policy names each by.
export const inlineScripts = html => [...html.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi)].filter(m => !/type\s*=\s*["']?(?:text\/plain|application\/json)/i.test(m[1] || '')).map(m => m[2]);
export const scriptHash = t => "'sha256-" + crypto.createHash('sha256').update(t, 'utf8').digest('base64') + "'";
// For a single-file app: write the hash of each of its scripts into its policy's script-src (npm run csp).
export function setScriptHashes(file) {
  const html = fs.readFileSync(file, 'utf8'), re = /(<meta http-equiv="Content-Security-Policy" content="[^"]*?script-src )[^;"]*/;
  if (!re.test(html)) throw new Error(file + ' has no script-src in a Content-Security-Policy meta');
  const out = html.replace(re, (m, a) => a + inlineScripts(html).map(scriptHash).join(' '));
  if (out !== html) fs.writeFileSync(file, out);
  return out !== html;
}
export function cspProblems(spec, html, file) {
  const m = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/i);
  if (!m) return ['no Content-Security-Policy meta'];
  const d = Object.fromEntries(m[1].split(';').map(x => x.trim().split(/\s+/)).filter(x => x[0]).map(([k, ...v]) => [k, v]));
  const p = [];
  for (const { directive, value } of spec.csp) if (!d[directive] || d[directive].join(' ') !== value) p.push(directive + ' is ' + (d[directive] ? d[directive].join(' ') : 'missing') + ', not ' + value);
  const src = d['script-src'] || [];
  if (src.includes("'unsafe-inline'")) p.push("script-src allows 'unsafe-inline': name each script by its hash");
  const missing = inlineScripts(html).map(scriptHash).filter(h => !src.includes(h)).length;
  if (missing) p.push(missing + ' inline script(s) not named in script-src by hash, so the browser will not run them');
  const allowed = spec.network.filter(n => n.app === file).map(n => n.host);
  for (const k of ['script-src', 'connect-src', 'img-src', 'font-src', 'style-src', 'frame-src', 'child-src'])
    for (const v of d[k] || []) if ((/^(https?:|\*|wss?:)/.test(v) || /^[\w-]+(\.[\w-]+)+/.test(v)) && !allowed.includes(v)) p.push(k + ' allows ' + v + ' from the network');
  return p;
}

/* ---------- retired names: only where old work is read or moved across ---------- */
export function retiredProblems(spec, files) {
  const p = [];
  const marked = l => /before the rename/i.test(l) || /\bold|OLD\b|_OLD|Old[A-Z]/.test(l);
  for (const { name, text } of files) text.split('\n').forEach((line, i, all) => {
    for (const { old, now } of spec.retired) {
      if (!line.includes(old)) continue;
      if (all.slice(Math.max(0, i - 5), i + 1).some(marked)) continue;   // the line, or a comment just above it, says so
      p.push(name + ':' + (i + 1) + ' uses ' + old + ' (now ' + now + ')');
    }
  });
  return p;
}

/* ---------- copies of this folder, vendor copies and builds that have fallen behind ---------- */
// This repository's copy of contract/ against the master beside it in ../my-document-studio/contract (skipped when absent).
export function contractCopyProblems(root) {
  const master = path.join(root, '..', 'my-document-studio', 'contract');
  if (path.resolve(master) === path.resolve(path.join(root, 'contract')) || !fs.existsSync(master)) return null;
  return CONTRACT_FILES.filter(f => !fs.existsSync(path.join(root, 'contract', f)) || !fs.readFileSync(path.join(master, f)).equals(fs.readFileSync(path.join(root, 'contract', f))))
    .map(f => 'contract/' + f + ' differs from ../my-document-studio/contract/' + f + ' (run npm run contract in my-document-studio)');
}
// Builds again in a scratch folder and compares with the built files here: a difference means a source change was not built.
// inputs: files and folders the build reads; outputs: the files it writes.
export function staleBuildProblems(root, inputs, outputs) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-build-'));
  try {
    for (const f of inputs) fs.cpSync(path.join(root, f), path.join(tmp, f), { recursive: true });
    fs.symlinkSync(path.join(root, 'node_modules'), path.join(tmp, 'node_modules'), 'junction');
    const r = spawnSync(process.execPath, ['build.js'], { cwd: tmp, encoding: 'utf8' });
    if (r.status !== 0) return ['the build failed: ' + (r.stderr || r.stdout).trim().split('\n').slice(-3).join(' ')];
    return outputs.filter(f => !fs.existsSync(path.join(root, f)) || !fs.readFileSync(path.join(tmp, f)).equals(fs.readFileSync(path.join(root, f))))
      .map(f => f + ' is older than its source (run npm run build)');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

/* ---------- app themes: the list offered, the default, and that each one looks different ---------- */
// Runs in the page: the custom properties on <html> and the colours of body, as one string.
export const lookOfPage = () => {
  const cs = getComputedStyle(document.documentElement), b = getComputedStyle(document.body), out = [];
  for (let i = 0; i < cs.length; i++) if (cs[i].startsWith('--')) out.push(cs[i] + ':' + cs.getPropertyValue(cs[i]).trim());
  return out.sort().join(';') + '|' + b.backgroundColor + '|' + b.color + '|' + b.fontFamily;
};
// looks: { id: look } for every offered theme. Themes that look like another (Follow system may match a Studio theme).
export function sameLooks(looks) {
  const p = [], ids = Object.keys(looks);
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const a = ids[i], b = ids[j];
    if (looks[a] !== looks[b]) continue;
    if ([a, b].includes('system') && [a, b].some(x => x === 'studio-light' || x === 'studio-dark')) continue;
    p.push(a + ' looks the same as ' + b);
  }
  if (looks.system && looks['studio-light'] !== looks.system && looks['studio-dark'] !== looks.system) p.push('Follow system matches neither Studio light nor Studio dark');
  return p;
}

/* ---------- the toolbar and menus: one pattern in every studio (EMBED-PROTOCOL.md, Toolbar and menus) ---------- */
// The earlier checks compared each app only with itself; these compare every app with the one pattern, so the four cannot drift apart.
export const UI_FONT = { first: 'Aptos', inter: ['flat-minimal', 'material', 'neumorphism'], never: ['Architects Daughter', 'Crimson Text', 'Lora', 'JetBrains Mono', 'DM Sans'] };
// The shared tools' icons: Diagram Studio's line icons (24 grid, stroke 1.7), the same drawings in every studio. Each studio
// keeps its own copy (they are single files); these are the masters.
export const TOOL_ICONS = {
  "new": "<path d=\"M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8z\"/><path d=\"M14 3v5h5\"/><path d=\"M12 11v6M9 14h6\"/>",
  "open": "<path d=\"M3 7h6l2 2h10v10H3z\"/>",
  "save": "<path d=\"M5 3h11l3 3v15H5z\"/><path d=\"M8 3v6h8V3M8 21v-7h8v7\"/>",
  "undo": "<path d=\"M9 14L4 9l5-5\"/><path d=\"M4 9h10a6 6 0 0 1 0 12h-3\"/>",
  "redo": "<path d=\"M15 14l5-5-5-5\"/><path d=\"M20 9H10a6 6 0 0 0 0 12h3\"/>",
  "delete": "<path d=\"M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3\"/>",
  "zoom-out": "<circle cx=\"11\" cy=\"11\" r=\"7\"/><path d=\"M21 21l-5-5M8 11h6\"/>",
  "zoom-in": "<circle cx=\"11\" cy=\"11\" r=\"7\"/><path d=\"M21 21l-5-5M8 11h6M11 8v6\"/>",
  "fit": "<path d=\"M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5\"/>",
  "style": "<path d=\"M12 3a9 9 0 1 0 0 18c1 0 1.6-.7 1.6-1.6 0-1.2-1-1.6-1-2.6 0-.9.7-1.6 1.6-1.6H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z\"/><circle cx=\"7.5\" cy=\"11\" r=\".9\"/><circle cx=\"10\" cy=\"7\" r=\".9\"/><circle cx=\"15\" cy=\"7.5\" r=\".9\"/>",
  "screenshot": "<path d=\"M4 8h3.2l1.6-2.5h6.4L16.8 8H20v11H4z\"/><circle cx=\"12\" cy=\"13.5\" r=\"3.5\"/>",
  "export": "<path d=\"M12 3v12M7 8l5-5 5 5M5 15v5h14v-5\"/>",
  "done": "<path d=\"M5 12.5l4.5 4.5L19 7.5\"/>"
 };
export const ICON_STYLE = { viewBox: '0 0 24 24', stroke: '1.7', size: 18 };
// More of Diagram Studio's drawings, for the same commands in Document Studio's toolbar.
export const MORE_ICONS = {"help": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17.5v.1\"/>", "save-as": "<path d=\"M13 21H5V3h11l3 3v6\"/><path d=\"M8 3v6h8V3M8 21v-7h5\"/><path d=\"M18 15v6M15 18h6\"/>", "palette": "<path d=\"M12 3a9 9 0 1 0 0 18c1 0 1.6-.7 1.6-1.6 0-1.2-1-1.6-1-2.6 0-.9.7-1.6 1.6-1.6H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z\"/><circle cx=\"7.5\" cy=\"11\" r=\".9\"/><circle cx=\"10\" cy=\"7\" r=\".9\"/><circle cx=\"15\" cy=\"7.5\" r=\".9\"/>"};
// Runs in the page: the app's own icons that are still Phosphor (its 256 grid, or its font), outside the areas that hold the
// item's own icons (a mind map's topic icons, a diagram's shapes). Every icon of the studios' interfaces is Diagram Studio's style.
export const phosphorInUi = except => [...new Set([...document.querySelectorAll('svg[viewBox="0 0 256 256"], i.ph')].filter(el => !except.some(x => el.closest(x)))
  .map(el => { for (let e = el; e; e = e.parentElement) if (e.id) return '#' + e.id; return el.parentElement ? el.parentElement.className : '?'; }))];
// Runs in the page: { selector: icon name } against the masters; the ones whose drawing differs.
export const iconsDiffer = (map, masters) => {
  const norm = html => { const g = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); g.innerHTML = html; return g.innerHTML.replace(/\s+/g, ' ').trim(); };
  return Object.entries(map).filter(([sel, n]) => { const svg = document.querySelector(sel + ' svg'); return !svg || norm(svg.innerHTML) !== norm(masters[n]) || svg.getAttribute('viewBox') !== '0 0 24 24'; }).map(([sel]) => sel);
};
export const TOOLS = {
  solo: ['new', 'open', 'save', 'undo', 'redo', 'delete', 'zoom-out', 'zoom', 'zoom-in', 'fit', 'style', 'screenshot', 'export'],
  embed: ['undo', 'redo', 'delete', 'zoom-out', 'zoom', 'zoom-in', 'fit', 'style', 'screenshot', 'export', 'cancel', 'done']
};
const TOOL_KEYS = { open: '(Ctrl+O)', save: '(Ctrl+S)', undo: '(Ctrl+Z)', redo: '(Ctrl+Y)', delete: '(Del)', 'zoom-out': '(Ctrl+-)', 'zoom-in': '(Ctrl++)', fit: '(Ctrl+Shift+H)' };
const TOOL_TIPS = { new: 'New ', open: 'Open', save: 'Save', undo: 'Undo', redo: 'Redo', delete: 'Delete', 'zoom-out': 'Zoom out', 'zoom-in': 'Zoom in', fit: 'Fit to screen', screenshot: 'Screenshot mode: only the ', export: 'Export: ', cancel: 'Close without changing the document', done: 'Put this ' };
const TOOL_TEXT = { new: '', open: '', save: '', undo: '', redo: '', delete: '', 'zoom-out': '', 'zoom-in': '', screenshot: '', fit: 'Fit', export: 'Export', cancel: 'Cancel', done: 'Done' };
// Runs in the page: the shared tools shown, in order, and what else sits in the right-hand group.
export const toolbarOfPage = (sel, icons) => {
  const bar = document.querySelector(sel), br = bar.getBoundingClientRect();
  // an icon's drawing, written the way this browser writes it, so the masters and the page compare alike
  const norm = html => { const g = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); g.innerHTML = html; return g.innerHTML.replace(/\s+/g, ' ').trim(); };
  const want = {}; for (const k in icons || {}) want[k] = norm(icons[k]);
  // flat, as Diagram Studio's: nothing between a tool and the toolbar draws a box (no pills)
  const boxed = el => { const out = []; for (let e = el.parentElement; e && e !== bar; e = e.parentElement) { const c = getComputedStyle(e); if (parseFloat(c.borderTopWidth) > 0 || c.boxShadow !== 'none' || !/rgba\(0, 0, 0, 0\)|transparent/.test(c.backgroundColor)) out.push(e.className || e.tagName); } return out; };
  const shown = el => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const tools = [...bar.querySelectorAll('[data-tool]')].filter(shown).map(el => {
    const r = el.getBoundingClientRect(), svg = el.querySelector('svg:not(.chev)'), pth = svg && svg.querySelector('path');
    return { tool: el.dataset.tool, text: el.innerText.replace(/[\uE000-\uF8FF]/g, '').replace(/\s+/g, ' ').trim(), title: el.title || '', aria: el.getAttribute('aria-label') || '',
      icon: svg ? norm(svg.innerHTML) : '', iconOk: !svg || !want[el.dataset.tool] || norm(svg.innerHTML) === want[el.dataset.tool],
      iconStyle: svg ? [svg.getAttribute('viewBox'), svg.getAttribute('stroke-width'), Math.round(svg.getBoundingClientRect().width)].join(' ') : '',
      boxed: boxed(el), own: (() => { const c = getComputedStyle(el); return el.dataset.tool === 'cancel' || el.dataset.tool === 'done' || el.classList.contains('on') ? '' : (parseFloat(c.borderTopWidth) > 0 ? 'border ' : '') + (c.boxShadow !== 'none' ? 'shadow' : ''); })(),
      chev: !!el.querySelector('svg.chev'), h: Math.round(r.height), left: Math.round(r.left), right: Math.round(r.right) };
  });
  const first = bar.querySelector('[data-tool="zoom-out"]'), extra = [];
  let before = 0;
  if (first) for (const el of bar.querySelectorAll('button, select, input')) {
    if (!shown(el) || el.closest('[data-tool]')) continue;
    if (first.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) extra.push(el.id || el.title || el.textContent.trim());
    else before = Math.max(before, Math.round(el.getBoundingClientRect().right));
  }
  return { tools, extra, before, barH: Math.round(br.height), barRight: Math.round(br.right) };
};
// The interface font of the toolbar and the menu bar, in the page.
export const uiFontOfPage = sels => sels.map(s => { const el = document.querySelector(s); return el ? getComputedStyle(el).fontFamily : 'missing: ' + s; });
export function uiFontProblems(fonts, theme) {
  const p = [];
  for (const f of fonts) {
    const fam = f.split(',').map(x => x.trim().replace(/^["']|["']$/g, ''));
    if (fam[0] !== UI_FONT.first) p.push(theme + ': ' + f + ' does not start with ' + UI_FONT.first);
    if ((fam[1] === 'Inter') !== UI_FONT.inter.includes(theme)) p.push(theme + ': ' + f + (UI_FONT.inter.includes(theme) ? ' has no Inter second' : ' has Inter second'));
    const bad = fam.filter(x => UI_FONT.never.includes(x)); if (bad.length) p.push(theme + ': ' + f + ' uses ' + bad.join(', '));
  }
  return p;
}
export function toolbarProblems(tb, embedded) {
  const p = [], want = TOOLS[embedded ? 'embed' : 'solo'], got = tb.tools.map(t => t.tool);
  if (got.join() !== want.join()) p.push('tools in order: ' + got.join(', ') + ' (want ' + want.join(', ') + ')');
  if (tb.extra.length) p.push('not shared, in the right-hand group: ' + tb.extra.join(', '));
  const zo = tb.tools.find(t => t.tool === 'zoom-out'), last = tb.tools[tb.tools.length - 1];
  if (zo && zo.left - tb.before < 16) p.push('the right-hand group does not stand apart at the right (' + (zo.left - tb.before) + ' px after the tools before it)');
  if (last && tb.barRight - last.right > 16) p.push('the last tool is ' + (tb.barRight - last.right) + ' px from the right end');
  if (tb.barH < 39 || tb.barH > 41) p.push('toolbar is ' + tb.barH + ' px high (want 40)');
  for (const t of tb.tools) {
    if (TOOL_KEYS[t.tool] && !t.title.includes(TOOL_KEYS[t.tool])) p.push(t.tool + ' tooltip "' + t.title + '" lacks ' + TOOL_KEYS[t.tool]);
    if (TOOL_TIPS[t.tool] && !t.title.startsWith(TOOL_TIPS[t.tool])) p.push(t.tool + ' tooltip "' + t.title + '" does not start "' + TOOL_TIPS[t.tool] + '"');
    if (t.tool in TOOL_TEXT && t.text !== TOOL_TEXT[t.tool]) p.push(t.tool + ' shows "' + t.text + '" (want "' + TOOL_TEXT[t.tool] + '")');
    if (t.tool === 'style' && (!t.text || !t.chev)) p.push('style shows no style name and chevron');
    if (t.tool === 'screenshot' && t.aria !== 'Screenshot') p.push('screenshot has no aria-label Screenshot');
    if (TOOL_ICONS[t.tool] && !t.iconOk) p.push(t.tool + ' icon is not the shared drawing (contract TOOL_ICONS)');
    if (t.iconStyle && t.iconStyle !== [ICON_STYLE.viewBox, ICON_STYLE.stroke, ICON_STYLE.size].join(' ')) p.push(t.tool + ' icon is ' + t.iconStyle + ' (want a 24 grid line icon, stroke 1.7, 18 px)');
    if (t.boxed.length) p.push(t.tool + ' sits in a box (' + t.boxed.join(', ') + '): the toolbar is flat, as Diagram Studio\'s');
    if (t.own) p.push(t.tool + ' has its own ' + t.own.trim() + ' (only Cancel is outlined)');
    if (!['zoom'].includes(t.tool) && t.h !== 30) p.push(t.tool + ' is ' + t.h + ' px high (want 30)');
  }
  return p;
}
// menus: { File: [{ t, sc } or '-'], ... } in menu bar order; sc is the shortcut or the note at the right.
const item = i => i === '-' ? '-' : i.t + (i.sc ? ' [' + i.sc + ']' : '');
const keep = (items, labels, map = x => x) => { const out = []; for (const i of items) { const s = i === '-' ? '-' : labels.includes(map(i.t)) ? item(Object.assign({}, i, { t: map(i.t) })) : null; if (s === null || (s === '-' && (!out.length || out[out.length - 1] === '-')) || (s !== '-' && s === out[out.length - 1])) continue; out.push(s); } while (out[out.length - 1] === '-') out.pop(); return out; };
// Exports (the same in both modes): each named "Export ...", a PNG and an SVG among them, and draw.io before PNG before SVG.
export function exportProblems(file) {
  const p = [], ex = file.filter(i => i !== '-' && /^Export /.test(i.t)).map(i => i.t), at = re => ex.findIndex(t => re.test(t));
  const dio = at(/draw\.io/i), png = at(/\bPNG\b/), svg = at(/\bSVG\b/);
  if (png < 0) p.push('File: no Export PNG (have ' + (ex.join(' | ') || 'no exports') + ')');
  if (svg < 0) p.push('File: no Export SVG (have ' + (ex.join(' | ') || 'no exports') + ')');
  if (png >= 0 && svg >= 0 && png > svg) p.push('File: Export PNG after Export SVG (want draw.io, PNG, SVG)');
  if (dio >= 0 && png >= 0 && dio > png) p.push('File: Export draw.io after Export PNG (want draw.io, PNG, SVG)');
  return p;
}
export function menuProblems(m, { embedded, name }) {
  const p = [], names = Object.keys(m), want = (k, got, w) => { if (got.join(' | ') !== w.join(' | ')) p.push(k + ': ' + got.join(' | ') + '  (want ' + w.join(' | ') + ')'); };
  if (names.length !== 5 || names.slice(0, 3).join() !== 'File,Edit,View' || names[4] !== 'Help') p.push('menu bar: ' + names.join(', ') + ' (want File, Edit, View, its own, Help)');
  p.push(...exportProblems(m.File));
  if (embedded) { want('File starts', m.File.slice(0, 3).map(item), ['Done [put it into the document]', 'Cancel', '-']); return p; }
  want('File', keep(m.File, ['New', 'Open…', 'Save', 'Save as…', 'Export'], t => /^Export /.test(t) ? 'Export' : t), ['New', 'Open… [Ctrl+O]', '-', 'Save [Ctrl+S]', 'Save as… [Ctrl+Shift+S]', '-', 'Export']);
  want('Edit', keep(m.Edit, ['Undo', 'Redo', 'Cut', 'Copy', 'Paste', 'Delete', 'Select all', 'Copy style', 'Paste style']),
    ['Undo [Ctrl+Z]', 'Redo [Ctrl+Y]', '-', 'Cut [Ctrl+X]', 'Copy [Ctrl+C]', 'Paste [Ctrl+V]', 'Delete [Del]', '-', 'Select all [Ctrl+A]', '-', 'Copy style [Alt+Shift+C]', 'Paste style [Alt+Shift+V]']);
  want('View starts', m.View.slice(0, 5).map(item), ['Zoom in [Ctrl++]', 'Zoom out [Ctrl+-]', 'Actual size [Ctrl+0]', 'Fit to screen [Ctrl+Shift+H]', '-']);
  const v = m.View.map(i => i === '-' ? '-' : i.t), si = v.indexOf('Screenshot mode');
  if (si < 0 || v[si + 1] !== 'App theme') p.push('View: Screenshot mode, then App theme (have ' + v.join(' | ') + ')');
  const tail = v.slice(v.lastIndexOf('-') + 1);
  const gi = v.indexOf('Snap to grid');   // every studio places things freely
  if (gi < 0) p.push('View: no Snap to grid');
  else if (!(gi > v.indexOf('App theme') && gi < v.length - tail.length)) p.push('View: Snap to grid after App theme and before the panels (have ' + v.join(' | ') + ')');
  if (!tail.length || tail.some(t => !/ panel$/.test(t))) p.push('View ends with the panels, each "... panel" (have ' + tail.join(', ') + ')');
  const h = m.Help.map(item);
  if (h[h.length - 1] !== 'About ' + name || h[h.length - 2] !== '-') p.push('Help ends with a separator and About ' + name + ' (have ' + h.join(' | ') + ')');
  return p;
}

/* ---------- a studio in a frame, as Document Studio uses it (rules 1 to 11) ---------- */
// a: how this studio does what a person does.
//   embedded(), appTheme(), contentTheme(): in the frame, whether embed mode is on, and the app and item themes shown
//   change(), done(), cancel(): in the frame, make a change, press Done, press Cancel
//   themeOf(message): the item theme in a save or rendered message
//   bad: data the studio cannot read
//   toolbar, menus(): optional; the toolbar's selector and the menus as menuProblems reads them, checked inside Document Studio
//   exportPng(): optional; in the frame, export a PNG as a person does (Export, PNG), checked inside Document Studio
export async function studioContract({ browser, root, spec, prefix, a }) {
  const st = studio(spec, prefix), host = path.join(root, 'test', 'out', 'contract-host.html');
  fs.mkdirSync(path.dirname(host), { recursive: true });
  fs.writeFileSync(host, `<!doctype html><meta charset="utf-8"><title>Contract host</title><body style="margin:0">
<iframe id="f" src="../../${st.file}" style="width:1400px;height:860px;border:0"></iframe>
<script>window.got = []; const f = document.getElementById('f');
addEventListener('message', e => { if (e.source === f.contentWindow) got.push(e.data); });
window.send = m => f.contentWindow.postMessage(m, '*');</script>`);
  const pg = await browser.newPage(); await pg.setViewport({ width: 1420, height: 880 });
  const errors = []; pg.on('pageerror', e => errors.push(e.message));
  await pg.evaluateOnNewDocument(() => { try { if (window.parent === window) localStorage.clear(); } catch (e) { } });
  await pg.goto('file://' + host);
  const got = () => pg.evaluate(() => window.got);
  const T = n => st.prefix + ':' + n;
  const waitFor = async (fn, ms = 15000) => { for (const t0 = Date.now(); Date.now() - t0 < ms; await sleep(100)) { const v = await fn(); if (v) return v; } return null; };
  const next = async (names, since) => waitFor(async () => (await got()).slice(since).find(m => names.includes(m.type)));
  const inits = [];   // where each init began, in the list of messages: dirty starts again with each item
  const send = async m => { const n = (await got()).length; if (/:init$/.test(m.type)) inits.push(n); await pg.evaluate(m => send(m), m); return n; };
  await waitFor(async () => (await got()).length);
  const f = pg.frames().find(x => x.url().endsWith(st.file));
  const discard = () => f.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'Discard' && x.offsetParent); if (b) b.click(); return !!b; });
  const D = d => ({ [st.data]: d });

  same('rule 1: ready is the first message, sent once', (await got()).map(m => m.type), [T('ready')]);
  check('rule 4: not in embed mode before init', !(await f.evaluate(a.embedded)));
  await f.evaluate(t => window.postMessage({ type: t, title: 'x' }, '*'), T('init')); await sleep(400);
  check('rule 3: init from a window other than the parent is ignored', !(await f.evaluate(a.embedded)));

  // a new item with no themes given: the defaults
  await send({ type: T('init'), ...D(''), title: 'Contract' }); await sleep(1500);
  same('rule 10: a new item with no theme given starts in the default document theme', await f.evaluate(a.contentTheme), spec.defaultDocTheme);
  same('rule 9: with no appTheme given the app shows the default app theme', await f.evaluate(a.appTheme), spec.defaultAppTheme);
  await f.evaluate(a.cancel); await sleep(300);

  // a new item, in the document's theme, the app in the theme given
  let n = await send({ type: T('init'), ...D(''), title: 'Contract', theme: 'nord', appTheme: 'midnight' }); await sleep(1500);
  same('init: embed mode is on', await f.evaluate(a.embedded), true);
  same('rule 9: the app shows the appTheme given', await f.evaluate(a.appTheme), 'midnight');
  if (a.toolbar) same('toolbar inside Document Studio: the shared pattern (Toolbar and menus)', toolbarProblems(await f.evaluate(toolbarOfPage, a.toolbar, TOOL_ICONS), true), []);
  if (a.menus) same('menus inside Document Studio: the shared pattern (Toolbar and menus)', menuProblems(await f.evaluate(a.menus), { embedded: true }), []);
  check('rule 9: and does not keep it', !(await f.evaluate(() => JSON.stringify(Object.assign({}, localStorage)))).includes('midnight'));
  same('rule 10: a new item starts in the theme given', await f.evaluate(a.contentTheme), 'nord');
  check('rule 5: no dirty: true before a change', !(await got()).slice(n).some(m => m.type === T('dirty') && m.dirty));
  n = (await got()).length; await f.evaluate(a.change);
  check('rule 5: a change sends dirty: true', !!(await waitFor(async () => (await got()).slice(n).find(m => m.type === T('dirty') && m.dirty === true), 5000)));
  n = (await got()).length; await f.evaluate(a.done);
  const s1 = await next([T('save')], n);
  check('rule 6: Done sends save', !!s1);
  if (!s1) { await pg.close(); return { errors }; }
  same('rule 11: the picture is safe and standalone', svgProblems(s1.svg), []);
  same('save keeps the item\'s theme', a.themeOf(s1), 'nord');

  // the item comes back from the document: it keeps its theme; an unknown app theme gives the default
  n = await send({ type: T('init'), ...D(s1[st.data]), title: 'Contract', theme: 'swiss', appTheme: 'no-such-theme' }); await sleep(1500);
  same('rule 10: an item the host gave keeps its own theme', await f.evaluate(a.contentTheme), 'nord');
  same('rule 9: an unknown appTheme gives the default app theme', await f.evaluate(a.appTheme), spec.defaultAppTheme);
  check('rule 5: opening it again does not say dirty: true', !(await got()).slice(n).some(m => m.type === T('dirty') && m.dirty));
  if (a.exportPng) {   // Exports: the same inside Document Studio as on its own; a PNG is written (as a download, the save picker put aside)
    await f.evaluate(() => {
      const keep = { pick: window.showSaveFilePicker, url: URL.createObjectURL, click: HTMLAnchorElement.prototype.click };
      window.__exp = { keep, blobs: new Map(), files: [] }; window.showSaveFilePicker = undefined;
      URL.createObjectURL = o => { const u = keep.url.call(URL, o); if (o instanceof Blob) window.__exp.blobs.set(u, o); return u; };
      HTMLAnchorElement.prototype.click = function () { if (this.download) { window.__exp.files.push({ name: this.download, blob: window.__exp.blobs.get(this.href) }); return; } return keep.click.call(this); };
    });
    await f.evaluate(a.exportPng);
    const png = await waitFor(() => f.evaluate(async () => { const x = window.__exp.files.find(d => /\.png$/i.test(d.name)); return x && x.blob ? { name: x.name, sig: [...new Uint8Array(await x.blob.slice(0, 4).arrayBuffer())].join(), size: x.blob.size } : null; }), 8000);
    await f.evaluate(() => { const k = window.__exp.keep; window.showSaveFilePicker = k.pick; URL.createObjectURL = k.url; HTMLAnchorElement.prototype.click = k.click; });
    check('Exports: inside Document Studio, Export PNG writes a PNG picture', !!png && png.sig === '137,80,78,71' && png.size > 1000, png);
    check('Exports: exporting is not a change (Done then sends cancel)', !(await got()).slice(n).some(m => m.type === T('dirty') && m.dirty));
  }
  n = (await got()).length; await f.evaluate(a.done);
  const d1 = await next([T('save'), T('cancel')], n);
  same('rule 6: Done with nothing changed sends cancel', d1 && d1.type, T('cancel'));
  n = (await got()).length; await f.evaluate(a.cancel); await sleep(300);
  same('rule 7: Cancel with nothing changed sends cancel at once', (await got()).slice(n).map(m => m.type).filter(t => t !== T('dirty')), [T('cancel')]);

  // Cancel with changes asks first
  await send({ type: T('init'), ...D(s1[st.data]), title: 'Contract' }); await sleep(1500);
  await f.evaluate(a.change); await sleep(400);
  n = (await got()).length; await f.evaluate(a.cancel); await sleep(400);
  check('rule 7: Cancel with changes asks before sending cancel', !(await got()).slice(n).some(m => m.type === T('cancel')));
  check('rule 7: the question offers Discard', await discard());
  check('rule 7: Discard sends cancel', !!(await next([T('cancel')], n)));

  // a render while an item is open for editing leaves the edit alone
  await send({ type: T('init'), ...D(s1[st.data]), title: 'Contract' }); await sleep(1500);
  await f.evaluate(a.change); await sleep(400);
  n = await send({ type: T('render'), ...D(s1[st.data]), title: 'Contract', id: 'busy', theme: 'editorial' });
  check('rule 13: a render while editing is answered', !!(await next([T('rendered')], n)));
  same('rule 13: and the item being edited keeps its theme', await f.evaluate(a.contentTheme), 'nord');
  n = (await got()).length; await f.evaluate(a.done);
  const kept = await next([T('save'), T('cancel')], n);
  check('rule 13: and keeps its change: Done saves it', !!kept && kept.type === T('save') && kept[st.data] !== s1[st.data], kept && kept.type);

  // render out of sight in another theme, and the error answer
  n = await send({ type: T('render'), ...D(s1[st.data]), title: 'Contract', id: 'c1', theme: 'editorial', appTheme: spec.defaultAppTheme });
  const r1 = await next([T('rendered')], n);
  same('rule 8: render is answered with the same id', r1 && r1.id, 'c1');
  if (r1 && !r1.error) { same('render draws it in the theme asked for', a.themeOf(r1), 'editorial'); same('rule 11: the rendered picture is safe and standalone', svgProblems(r1.svg), []); }
  else check('render draws it', false, r1 && r1.error);
  if (r1 && r1.svg) { const one = new Set(svgIds(s1.svg)); same('rule 11: two pictures share no id', svgIds(r1.svg).filter(x => one.has(x)), []); }
  // the same render again, straight after one in another theme, draws the same picture (ids aside): nothing is left over
  n = await send({ type: T('render'), ...D(s1[st.data]), title: 'Contract', id: 'c1swiss', theme: 'swiss', appTheme: spec.defaultAppTheme });
  await next([T('rendered')], n);
  n = await send({ type: T('render'), ...D(s1[st.data]), title: 'Contract', id: 'c1again', theme: 'editorial', appTheme: spec.defaultAppTheme });
  const r1b = await next([T('rendered')], n);
  const plain = s => String(s || '').replace(/\s(?:id|href|xlink:href)="[^"]*"/g, '').replace(/url\(#[^)]*\)/g, 'url()');
  check('rule 8: the same render twice gives the same picture', !!r1 && !!r1b && plain(r1.svg) === plain(r1b.svg), r1 && r1b && [r1.svg.length, r1b.svg.length]);
  n = await send({ type: T('render'), ...D(a.bad), title: 'Contract', id: 7, theme: 'editorial' });
  const r2 = await next([T('rendered')], n);
  check('rule 8: an item that cannot be read gets the error answer, with its id', !!r2 && r2.id === 7 && typeof r2.error === 'string', r2);

  // old prefix
  if (st.oldPrefix) {
    n = await send({ type: st.oldPrefix + ':render', ...D(s1[st.data]), title: 'Contract', id: 'old', theme: 'blueprint' });
    const r3 = await next([T('rendered')], n);
    check('the old prefix ' + st.oldPrefix + ': is still accepted, and answered with ' + st.prefix + ':', !!r3 && r3.id === 'old');
  }
  const all = await got();
  same('rule 2: every message the studio sent has the fields listed for it', all.flatMap(m => messageProblems(spec, st, m, 'studio')).filter((x, i, l) => l.indexOf(x) === i), []);
  const repeats = inits.map((s, k) => all.slice(s, inits[k + 1]).filter(m => m.type === T('dirty')).map(m => m.dirty)).filter(d => d.some((v, i) => i && v === d[i - 1]));
  same('rule 5: for each item, dirty never repeats the same value', repeats, []);
  same('rule 1: ready was sent once', all.filter(m => m.type === T('ready')).length, 1);
  await pg.close();
  return { errors };
}

/* ---------- drift between the apps: one test in each repository ---------- */
// o.built: built files to check (CSP); o.sources: files whose names are checked for retired ones; o.docs: files that must
// name every message of o.prefix (one prefix, or a list); o.build: { inputs, outputs } to build again and compare; o.vendor: [{ from, to }] copies.
// o.page with o.themes(), o.currentTheme(), o.applyTheme(id) (run in the page), and o.contentThemes() for a studio.
export async function consistency(o) {
  const spec = o.spec, read = f => fs.readFileSync(path.join(o.root, f), 'utf8');
  const copies = contractCopyProblems(o.root);
  if (copies) same('contract/ is the same as the master in ../my-document-studio', copies, []);
  for (const f of o.built) same('CSP: ' + f + ' has the directives the contract asks for and nothing from the network', cspProblems(spec, read(f), path.basename(f)), []);
  for (const f of o.built) same(f + ' has a reduced-motion rule and a keyboard focus style', ['prefers-reduced-motion', ':focus-visible'].filter(x => !read(f).includes(x)), []);
  same('retired names appear only where old work is read or moved across', retiredProblems(spec, o.sources.map(f => ({ name: f, text: read(f) }))), []);
  for (const prefix of [].concat(o.prefix || [])) for (const f of o.docs || []) {
    const text = read(f), names = [...new Set(spec.messages.map(m => prefix + ':' + m.name))];
    same(f + ' names every ' + prefix + ': message', names.filter(n => !text.includes(n)), []);
  }
  if (o.build) same('the built files are up to date with their source', staleBuildProblems(o.root, o.build.inputs, o.build.outputs), []);
  for (const v of o.vendor || []) if (fs.existsSync(v.from))
    check('vendor copy is current: ' + v.to, fs.readFileSync(v.from).equals(fs.readFileSync(path.join(o.root, v.to))), 'run npm run vendor, then npm run build');
  if (!o.page) return;
  const pg = o.page;
  if (o.about) {   // every app names itself and its version, package.json's, in its own Help
    const want = o.about.name + ' ' + JSON.parse(read('package.json')).version;
    const got = await pg.evaluate(o.about.read);
    same('Help says ' + want + ' (the name and package.json\'s version)', String(got || '').trim().slice(0, want.length + 1), want + (o.about.after || '.'));
  }
  same('app themes: the same ids, labels and order as the contract', await pg.evaluate(o.themes), spec.appThemes);
  // o.chrome: { bar, menubar } selectors, and for a studio name and menus() (run in the page: see menuProblems)
  if (o.chrome && o.chrome.menus) {
    same('toolbar: the shared pattern (Toolbar and menus)', toolbarProblems(await pg.evaluate(toolbarOfPage, o.chrome.bar, TOOL_ICONS), false), []);
    same('menus: the shared pattern (Toolbar and menus)', menuProblems(await pg.evaluate(o.chrome.menus), { name: o.chrome.name }), []);
    same('no Phosphor icon left in the interface: Diagram Studio\'s line icons throughout (Toolbar and menus)', await pg.evaluate(phosphorInUi, o.chrome.content || []), []);
  }
  if (o.chrome && o.chrome.icons) {   // Document Studio: the commands the studios also have use the same drawings
    same('the same icons as the studios for the same commands (Toolbar and menus)', await pg.evaluate(iconsDiffer, o.chrome.icons, Object.assign({}, TOOL_ICONS, MORE_ICONS)), []);
  }
  same('app themes: ' + spec.defaultAppTheme + ' when nothing was chosen', await pg.evaluate(o.currentTheme), spec.defaultAppTheme);
  const looks = {}, attr = [], fonts = [];
  for (const { id } of spec.appThemes) {
    await pg.evaluate(o.applyTheme, id); await sleep(60); looks[id] = await pg.evaluate(lookOfPage);
    const a = await pg.evaluate(() => document.documentElement.dataset.appTheme); if (a !== id) attr.push(id + ' gives data-app-theme ' + a);
    if (o.chrome) fonts.push(...uiFontProblems(await pg.evaluate(uiFontOfPage, [o.chrome.bar + ' button', o.chrome.menubar].filter(Boolean)), id));
  }
  same('app themes: every theme offered has styles of its own', sameLooks(looks), []);
  same('app themes: data-app-theme is always the theme\'s id, the default included', attr, []);
  if (o.chrome) same('interface font in every app theme: Aptos, Inter in Flat, Material and Neumorphism, never a style\'s font (Toolbar and menus)', fonts, []);
  await pg.evaluate(o.applyTheme, spec.defaultAppTheme);
  if (o.contentThemes) {
    const have = await pg.evaluate(o.contentThemes);
    same('every document theme can be given as theme', spec.docThemes.map(t => t.id).filter(id => !have.includes(id)), []);
  }
}
