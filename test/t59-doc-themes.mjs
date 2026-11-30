// Document themes: Blueprint, Drafting, Swiss, Field notes, Editorial, Nord, Coastal, chosen in Help and saved with the
// document (html data-doc-theme); Undo takes a change back; the saved page carries only the fonts it uses. A new diagram
// or data model starts in the document's theme; one that follows the document (it is in the document's theme) is restyled
// when the theme changes, and one with a style of its own keeps it.
import { open, load, check, same, sleep, waitFor } from './harness.mjs';
const { b, pg, errors } = await open();
const frame = () => pg.frames().find(f => f.url() === 'about:srcdoc');
async function editor() { for (let i = 0; i < 80; i++) { const f = frame(); if (f) { try { if (await f.evaluate(() => !!window.DiagramStudio && !!DiagramStudio.S.embed && document.body.classList.contains('embed'))) return f; } catch (e) { } } await sleep(250); } return null; }
const closed = () => waitFor(pg, () => document.getElementById('de-overlay').hidden);
const pick = async (label) => {
  await pg.evaluate(() => { const h = document.getElementById('help'); if (!h.open) h.showModal(); }); await sleep(150);
  await pg.click('#help [data-a="doctheme"]'); await sleep(150);
  const ok = await pg.evaluate(l => { const b = [...document.querySelectorAll('#apptheme-pop button')].find(x => x.textContent.replace('✓', '') === l); if (b) b.click(); return !!b; }, label);
  await pg.evaluate(() => document.getElementById('help').close()); await sleep(300); return ok;
};
await load(pg, '<main><h1>Claims</h1><p>Text.</p></main>');
await pg.evaluate(() => document.getElementById('help').showModal()); await sleep(150);
same('Help offers the document theme beside the app theme', await pg.evaluate(() => document.querySelector('#help [data-a="doctheme"]').textContent), 'Document theme: Blueprint');
await pg.click('#help [data-a="doctheme"]'); await sleep(150);
same('the seven themes', await pg.evaluate(() => [...document.querySelectorAll('#apptheme-pop button')].map(x => x.textContent.replace('✓', ''))), ['Blueprint', 'Drafting', 'Swiss', 'Field notes', 'Editorial', 'Nord', 'Coastal']);
await pg.evaluate(() => { document.getElementById('apptheme-pop').remove(); document.getElementById('help').close(); });
check('Nord is chosen', await pick('Nord'));
const nord = await pg.evaluate(() => [document.documentElement.dataset.docTheme, getComputedStyle(document.body).backgroundColor, getComputedStyle(document.querySelector('#doc h1')).fontFamily]);
check('the page is Nord: dark paper, Inter', nord[0] === 'nord' && nord[1] === 'rgb(46, 52, 64)' && /Inter/.test(nord[2]), nord);
const html = await pg.evaluate(() => DocumentStudio.build());
check('the saved page says its theme', /<html lang="[^"]+" data-doc-theme="nord">/.test(html), html.slice(0, 120));
check('and carries Inter but not Lora, Crimson Text or DM Sans', /font-family: 'Inter'/.test(html) && !/font-family: 'Lora'/.test(html) && !/font-family: 'Crimson Text'/.test(html) && !/font-family: 'DM Sans'/.test(html));
check('a dirty document', await pg.evaluate(() => document.querySelector('[data-a="save"]').classList.contains('has')));
await pg.keyboard.down('Control'); await pg.keyboard.press('z'); await pg.keyboard.up('Control'); await sleep(300);
same('Undo takes the theme back', await pg.evaluate(() => document.documentElement.dataset.docTheme || 'blueprint'), 'blueprint');
await load(pg, html, 'x.html');
same('opening the page restores its theme', await pg.evaluate(() => [document.documentElement.dataset.docTheme, document.querySelector('#help [data-a="doctheme"]').textContent]), ['nord', 'Document theme: Nord']);
await pg.evaluate(() => DocumentStudio.load('<main><h1>New</h1></main>', 'n.html')); await sleep(300);
same('another page has its own (Blueprint here)', await pg.evaluate(() => document.documentElement.dataset.docTheme || 'blueprint'), 'blueprint');
const saved = await pg.evaluate(() => DocumentStudio.build());
check('a Blueprint page saves no theme attribute', !/<html[^>]*data-doc-theme/.test(saved));

// a new diagram starts in the document's theme
await load(pg, '<main><h1>T</h1><p id="a">Alpha</p></main>');
check('Coastal is chosen', await pick('Coastal'));
await pg.click('#doc #a'); await sleep(80);
await pg.click('#chrome button[data-a="diagram"]'); let f = await editor(); await sleep(400);
same('a new diagram starts in Coastal', await f.evaluate(() => DiagramStudio.S.doc.mode), 'coastal');
await f.evaluate(() => { const D = DiagramStudio; D.mutate(() => { const c = D.makeVertex('rect', 40, 40, D.S.doc.mode); c.value = 'Box'; D.page().cells.push(c); }); });
await f.evaluate(() => DiagramStudio.embedDone()); await closed(); await sleep(200);
check('it is placed, in Coastal', await pg.evaluate(() => /deMode=coastal/.test(document.querySelector('#doc .dg').getAttribute('data-drawio'))));
// a second diagram with a style of its own (Sketch)
const SK = '<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="s" value="Mine" style="rounded=0;whiteSpace=wrap;html=1;sketch=1;curveFitting=1;jiggle=1.5;" vertex="1" parent="1"><mxGeometry x="40" y="40" width="144" height="64" as="geometry"/></mxCell></root></mxGraphModel>';
await pg.evaluate((x) => { const d = document.createElement('div'); d.className = 'dg own'; d.setAttribute('data-drawio', x); d.setAttribute('contenteditable', 'false'); d.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>'; document.getElementById('doc').appendChild(d); }, SK);
// switch the document to Editorial: the Coastal diagram follows, the Sketch one keeps its style
check('Editorial is chosen', await pick('Editorial'));
await waitFor(pg, () => document.documentElement.dataset.docTheme === 'editorial', null, 15000);
const after = await pg.evaluate(() => [...document.querySelectorAll('#doc .dg')].map(d => [(d.getAttribute('data-drawio').match(/deMode=(\w+)/) || [])[1] || (/sketch=1/.test(d.getAttribute('data-drawio')) ? 'sketch' : ''), /Crimson Text/.test(d.innerHTML)]));
same('the diagram that followed Coastal is now Editorial (and drawn in its font); the Sketch one is kept', after, [['editorial', true], ['sketch', false]]);
check('the restyle is said', await pg.evaluate(() => /restyled/.test(document.getElementById('toasts').textContent)));
const html2 = await pg.evaluate(() => DocumentStudio.build());
check('the saved page carries the fonts of the theme and its figures', /font-family: 'Lora'/.test(html2) && /font-family: 'Crimson Text'/.test(html2));
await pg.keyboard.down('Control'); await pg.keyboard.press('z'); await pg.keyboard.up('Control'); await sleep(300);
same('one Undo takes back the theme and the restyled diagram together', await pg.evaluate(() => [document.documentElement.dataset.docTheme, (document.querySelector('#doc .dg').getAttribute('data-drawio').match(/deMode=(\w+)/) || [])[1]]), ['coastal', 'coastal']);

// a data model follows too
await load(pg, '<main><h1>T</h1><p id="a">Alpha</p></main>');
const MODEL = JSON.stringify({ format: 'data-model-studio', version: 1, meta: { name: 'M' }, domains: [], entities: [{ id: 'customer', name: 'Customer', attributes: [{ name: 'id', type: 'id', key: true }] }], actors: [], journeys: [], relationships: [], layout: { theme: 'blueprint' } });
await pg.evaluate((m) => { const d = document.createElement('div'); d.className = 'dg dm'; d.setAttribute('data-dms', m); d.setAttribute('contenteditable', 'false'); d.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>'; document.getElementById('doc').appendChild(d); }, MODEL);
check('Swiss is chosen', await pick('Swiss'));
await waitFor(pg, () => document.documentElement.dataset.docTheme === 'swiss', null, 20000);
const dm = await pg.evaluate(() => { const d = document.querySelector('#doc .dm'), j = JSON.parse(d.getAttribute('data-dms')); return [(j.models ? j.models[j.active || 0] : j).layout.theme, /Inter/.test(d.innerHTML), document.getElementById('dm-overlay').hidden]; });
same('the data model in Blueprint followed the document to Swiss, out of sight', dm, ['swiss', true, true]);
same('no page errors', errors, []);
await b.close();
process.exit(process.exitCode || 0);
