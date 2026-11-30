// The embed protocol (contract/EMBED-PROTOCOL.md, shared by all four apps), from the host's side: every message Document
// Studio sends to Diagram Studio, Data Model Studio and Mind Map Studio has the fields listed for it, init goes only after
// ready, and the host acts on each studio message (dirty, save, cancel, the old prefixes) and on nothing from elsewhere.
// The studio side of each message is tested in each studio's own repository with the same contract/contract.mjs.
import { open, caretIn, click, sleep, waitFor, ROOT } from './harness.mjs';
import { loadSpec, studio, messageProblems, check, same, failures } from '../contract/contract.mjs';

const spec = loadSpec(), { b, pg, errors } = await open();
// In every studio frame, before its own scripts: keep each message the host sends it. In the host: each message a studio sends.
await pg.evaluateOnNewDocument(() => {
  if (window.parent !== window) addEventListener('message', e => { if (e.source === window.parent) (window.__got = window.__got || []).push(JSON.parse(JSON.stringify(e.data))); }, true);   // a copy: a studio may change the message it is given
  else addEventListener('message', e => { if (e.source !== window) (window.__heard = window.__heard || []).push(e.data && e.data.type); }, true);
});
await pg.reload(); await sleep(500);
async function frameOf(st) {
  for (let i = 0; i < 100; i++, await sleep(100))
    for (const f of pg.frames()) { if (f === pg.mainFrame()) continue; try { if (await f.evaluate(p => (window.__got || []).some(m => m.type === p + ':init'), st.prefix)) return f; } catch (e) { } }
  return null;
}
const DE = () => pg.evaluate(() => ({ open: DocumentStudio.DE.open, dirty: DocumentStudio.DE.dirty }));
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20" viewBox="0 0 40 20"><title>Contract</title><rect width="40" height="20" fill="#ccc"/></svg>';
const DATA = { diagram: '<mxfile deMode=blueprint></mxfile>', datamodel: JSON.stringify({ format: 'data-model-studio', version: 2, models: [{ layout: { theme: 'blueprint' } }] }), mindmap: JSON.stringify({ format: 'mind-map-studio', theme: 'blueprint', root: { id: 't0', text: 'Contract', children: [] } }) };
const ATTR = { diagram: 'data-drawio', datamodel: 'data-dms', mindmap: 'data-mindmap' };
const frames = {};

for (const st of spec.studios) {
  const P = st.prefix, T = n => P + ':' + n;
  await caretIn(pg, '#doc p:last-child'); await click(pg, P);
  const f = frames[P] = await frameOf(st);
  check(P + ': the host sends init', !!f);
  if (!f) continue;
  const got = await f.evaluate(() => window.__got);
  const heard = await pg.evaluate(() => window.__heard || []);
  check('rule 12: ' + P + ': init only after the studio said ready', heard.includes(T('ready')));
  same('rule 2: ' + P + ': init has the fields listed for it', messageProblems(spec, st, got.find(m => m.type === T('init')), 'host'), []);
  same(P + ': a new item is in the document\'s theme and the app theme', [got[0].theme, got[0].appTheme], [spec.defaultDocTheme, spec.defaultAppTheme]);

  const say = m => f.evaluate(m => window.parent.postMessage(m, '*'), m);
  await say({ type: T('dirty'), dirty: true });
  same('rule 12: ' + P + ': the host takes dirty from the studio', await waitFor(pg, () => DocumentStudio.DE.dirty), true);
  await pg.evaluate(t => window.postMessage({ type: t }, '*'), T('cancel')); await sleep(300);
  same('rule 3: ' + P + ': the host ignores a cancel that does not come from the studio', (await DE()).open, true);
  if (st.oldPrefix) {
    await say({ type: st.oldPrefix + ':dirty', dirty: false }); await sleep(300);
    same('rule 12: ' + P + ': the host takes the old prefix ' + st.oldPrefix + ':', (await DE()).dirty, false);
  }
  await say({ type: T('save'), [st.data]: DATA[P], svg: SVG, width: 40, height: 20, title: 'Contract' });
  await waitFor(pg, () => !DocumentStudio.DE.open);
  same('rule 12: ' + P + ': save closes the studio and puts the item in the page', [(await DE()).open, await pg.evaluate((a, d) => [...document.querySelectorAll('#doc .dg')].some(g => g.getAttribute(a) === d), ATTR[P], DATA[P])], [false, true]);
}

// A document theme change restyles each figure: the host asks each studio with render, only while none is open
await pg.click('[data-a="help"]'); await sleep(150); await pg.click('#help [data-a="doctheme"]'); await sleep(150);
await caretIn(pg, '#doc p:last-child');
// rule 13: pick Nord, and at once ask for a mind map while the figures are being restyled
same('rule 13: no studio opens while the figures are restyled', await pg.evaluate(() => {
  [...document.querySelectorAll('#apptheme-pop button')].find(x => /Nord/.test(x.textContent)).click();
  const busy = DocumentStudio.DE.restyling; document.querySelector('#chrome button[data-a="mindmap"]').click();
  return [busy, DocumentStudio.DE.open, /being restyled/.test(document.getElementById('toasts').textContent)];
}), [true, false, true]);
await waitFor(pg, () => document.documentElement.dataset.docTheme === 'nord', null, 30000);
for (const st of spec.studios) {
  const f = frames[st.prefix]; if (!f) continue;
  const got = await f.evaluate(() => window.__got);
  const r = got.filter(m => m.type === st.prefix + ':render');
  check('rule 12: ' + st.prefix + ': a document theme change sends render', r.length === 1, got.map(m => m.type));
  same('rule 2: ' + st.prefix + ': every message the host sent has the fields listed for it', got.flatMap(m => messageProblems(spec, st, m, 'host')), []);
  same(st.prefix + ': render asks for the new document theme', r.map(m => m.theme), ['nord']);
}
same('no page errors', errors, []);
await b.close();
process.exit(failures() ? 1 : 0);
