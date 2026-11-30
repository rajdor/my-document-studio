// Drift between the four apps, against contract/EMBED-PROTOCOL.md: the contract copies, stale builds and vendor copies, the
// Content Security Policy, retired names, the messages the README names, and the app and document themes (the same list as
// the studios, Blueprint by default, each one styled).
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { open, ROOT, APP_FILE, IS_NOTEBOOK } from './harness.mjs';
import { loadSpec, consistency, check, same, failures } from '../contract/contract.mjs';

const spec = loadSpec(), require = createRequire(import.meta.url), studios = require(path.join(ROOT, 'studios.js'));
const { b, pg, errors } = await open();
await pg.evaluate(() => localStorage.clear()); await pg.reload(); await new Promise(r => setTimeout(r, 400));
const src = ['src/app.js', 'src/index.html', 'src/editor.css', 'src/doc.css', ...fs.readdirSync(path.join(ROOT, 'src/notebook')).map(f => 'src/notebook/' + f), ...fs.readdirSync(path.join(ROOT, 'src/editors')).map(f => 'src/editors/' + f)];
// The app theme menu in Help: its themes (each one picked to read its id), and picking one by id.
await consistency({
  root: ROOT, spec, prefix: spec.studios.map(s => s.prefix), docs: ['README.md'],
  built: ['my-document-studio.html', 'my-notebook-studio.html'], sources: src,
  build: { inputs: ['build.js', 'package.json', 'studios.js', 'src', 'vendor'], outputs: ['my-document-studio.html', 'my-notebook-studio.html'] },
  vendor: studios.map(s => ({ from: path.join(s.dir, s.file), to: 'vendor/' + s.file })),
  page: pg,
  chrome: { bar: '#tbar', icons: { '[data-a="new"]': 'new', '[data-a="open"]': 'open', '[data-a="save"]': 'save', '[data-a="saveas"]': 'save-as', '[data-a="undo"]': 'undo', '[data-a="redo"]': 'redo', '#tbar [data-a="help"]': 'help' } },   // the interface font, as in the studios (EMBED-PROTOCOL.md, Toolbar and menus)
  // Help, from its toolbar button: the line at its foot names the program and its version
  about: { name: IS_NOTEBOOK ? 'Notebook Studio' : 'Document Studio', after: ' ', read: () => { document.querySelector('[data-a="help"]').click(); const t = document.getElementById('help-info').textContent; document.getElementById('help').close(); return t; } },
  themes: () => {
    const was = document.documentElement.dataset.appTheme, out = [];
    const open = () => { if (!document.getElementById('apptheme-pop')) document.querySelector('#help [data-a="apptheme"]').click(); return [...document.querySelectorAll('#apptheme-pop button')]; };
    const n = open().length;
    for (let i = 0; i < n; i++) { const bt = open()[i], label = bt.textContent.replace('✓', '').trim(); bt.click(); out.push({ id: document.documentElement.dataset.appTheme || 'blueprint', label }); }
    if (was) document.documentElement.dataset.appTheme = was; else delete document.documentElement.dataset.appTheme;
    return out;
  },
  currentTheme: () => document.documentElement.dataset.appTheme || 'blueprint',
  applyTheme: id => {
    const open = () => { if (!document.getElementById('apptheme-pop')) document.querySelector('#help [data-a="apptheme"]').click(); return [...document.querySelectorAll('#apptheme-pop button')]; };
    for (let i = 0; i < open().length; i++) { open()[i].click(); if ((document.documentElement.dataset.appTheme || 'blueprint') === id) return; }
  }
});
// document themes: the menu offers the contract's list, and each one but the default has styles
await pg.evaluate(() => document.querySelector('#help [data-a="doctheme"]').click());
same('document themes: the same labels and order as the contract', await pg.$$eval('#apptheme-pop button', bs => bs.map(x => x.textContent.replace('✓', '').trim())), spec.docThemes.map(t => t.label));
const css = fs.readFileSync(path.join(ROOT, 'src/doc.css'), 'utf8');
same('document themes: each one has styles in src/doc.css', spec.docThemes.filter(t => t.id !== spec.defaultDocTheme && !css.includes('[data-doc-theme="' + t.id + '"]')).map(t => t.id), []);
// review #7: each studio goes into the program as its own text (not base64, a third bigger) and comes out exactly as vendor/ has it
const kinds = { 'my-diagram-studio.html': 'de', 'my-data-model-studio.html': 'dm', 'my-mind-map-studio.html': 'mind' };
for (const s of studios) {
  const want = fs.readFileSync(path.join(ROOT, 'vendor', s.file), 'utf8');
  same(s.name + ' is embedded as text and reads back exactly as vendor/' + s.file, await pg.evaluate(k => { const t = DocumentStudio.STUDIO[k].source(); return [t.length, t.slice(0, 15)]; }, kinds[s.file]), [want.length, want.slice(0, 15)]);
  check(s.name + ': the text read back is the same, character for character', await pg.evaluate((k, w) => DocumentStudio.STUDIO[k].source() === w, kinds[s.file], want));
}
same('no page errors', errors, []);
await b.close();
process.exit(failures() ? 1 : 0);
