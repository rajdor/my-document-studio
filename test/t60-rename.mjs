// The rename to Document Studio and Notebook Studio: the names in the tab and Help; settings and drafts kept in the
// browser under the names used before (fl-app-theme, fle-initials, fle-draft or fln-draft) move to the new names once;
// a page written before the rename (generator fine-line-editor) is still the editor's own; the notebook's remembered
// folder store moves from fine-line-notebook to notebook-studio; nothing in the program says Fine Line.
import { open, load, check, same, sleep, IS_NOTEBOOK, APP_FILE, DRAFT_KEY, ROOT } from './harness.mjs';
import fs from 'fs';
import path from 'path';
const { b, pg, errors } = await open();
const NAME = IS_NOTEBOOK ? 'Notebook Studio' : 'Document Studio', OLD = IS_NOTEBOOK ? 'fln' : 'fle';
const html = fs.readFileSync(path.join(ROOT, APP_FILE), 'utf8');
check('the program says nothing of Fine Line', !/Fine Line/i.test(html.replace(/fine-line-(editor|notebook)/g, '')));
same('the tab is named ' + NAME, await pg.evaluate(() => document.title.split(' · ').pop()), NAME);
await pg.evaluate(() => document.getElementById('help').showModal()); await sleep(200);
check('Help names it ' + NAME, await pg.evaluate(n => document.getElementById('help-info').textContent.startsWith(n + ' '), NAME));
await pg.evaluate(() => document.getElementById('help').close());

await pg.evaluate((o) => { localStorage.clear(); localStorage.setItem('fl-app-theme', 'studio-dark'); localStorage.setItem('fle-initials', 'JB'); localStorage.setItem(o + '-draft', '<h1>Kept draft</h1><p>Text.</p>'); }, OLD);
if (IS_NOTEBOOK) await pg.evaluate(() => new Promise(res => { const r = indexedDB.open('fine-line-notebook', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => { const db = r.result, t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put('remembered', 'probe'); t.oncomplete = () => { db.close(); res(); }; }; }));
await pg.reload(); await sleep(900);
const st = await pg.evaluate((o, nk) => [localStorage.getItem('fl-app-theme'), localStorage.getItem('fle-initials'), localStorage.getItem(o + '-draft'), localStorage.getItem('document-studio.app-theme'), localStorage.getItem('document-studio.initials'), /Kept draft/.test(localStorage.getItem(nk) || ''), document.documentElement.dataset.appTheme, !document.getElementById('draft').hidden], OLD, DRAFT_KEY);
same('settings and the draft move to the new names, and are used (app theme, initials, the draft offered)', st, [null, null, null, 'studio-dark', 'JB', true, 'studio-dark', true]);
if (IS_NOTEBOOK) {
  const moved = await pg.evaluate(async () => {
    await new Promise(r => setTimeout(r, 300));
    const names = (await indexedDB.databases()).map(d => d.name);
    const v = await new Promise(res => { const r = indexedDB.open('notebook-studio', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => { const db = r.result, q = db.transaction('kv').objectStore('kv').get('probe'); q.onsuccess = () => { db.close(); res(q.result); }; }; });
    return [names.includes('fine-line-notebook'), v];
  });
  same('the remembered folder store moves to notebook-studio, and the old one is removed', moved, [false, 'remembered']);
}
const legacy = '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="generator" content="fine-line-editor 1.0.0"><title>Old</title></head><body><div class="page"><main><h1>Old page</h1><p>Kept.</p></main></div></body></html>';
await load(pg, legacy, 'old.html');
same('a page saved before the rename opens as the editor\'s own', await pg.evaluate(() => document.querySelector('#doc h1').textContent), 'Old page');
const saved = await pg.evaluate(() => DocumentStudio.build());
check('and is saved with the new generator tag', /<meta name="generator" content="my-document-studio \d+\.\d+\.\d+">/.test(saved) && !/fine-line-editor/.test(saved));
same('no page errors', errors, []);
await b.close();
process.exit(process.exitCode || 0);
