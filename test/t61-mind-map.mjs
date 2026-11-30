// The built-in Mind Map Studio: Mind map opens it in an overlay, Done places an inline SVG plus the map (its JSON) in the
// document, double-click re-opens it with the whole map, Cancel and Done with nothing changed change nothing, the picture
// leaks no styles or ids into the page, a new map starts in the document's theme and one in that theme follows it when the
// theme changes, and mind maps survive save and re-open.
import { open, check, same, caretIn, click, sleep, waitFor, ROOT } from './harness.mjs';
import path from 'path';
const { b, pg, errors } = await open();
// the document theme is chosen as a person would: Help, Document theme
const pick = async (label) => {
  await pg.evaluate(() => { const h = document.getElementById('help'); if (!h.open) h.showModal(); }); await sleep(150);
  await pg.click('#help [data-a="doctheme"]'); await sleep(150);
  const ok = await pg.evaluate(l => { const b = [...document.querySelectorAll('#apptheme-pop button')].find(x => x.textContent.replace('\u2713', '') === l); if (b) b.click(); return !!b; }, label);
  await pg.evaluate(() => { const h = document.getElementById('help'); if (h.open) h.close(); }); await sleep(150);
  return ok;
};
const mindFrame = async () => { for (const f of pg.frames()) { if (f.url() !== 'about:srcdoc') continue; try { if (await f.evaluate(() => typeof embedRender === 'function' && typeof ICONS === 'object')) return f; } catch (e) { } } return null; };
const overlay = () => pg.evaluate(() => !document.getElementById('mind-overlay').hidden);
const closed = () => waitFor(pg, () => document.getElementById('mind-overlay').hidden);
// want: a topic text the loaded map must have, or null for a new map
async function waitEmbed(want) {
  for (let i = 0; i < 80; i++) { const f = await mindFrame(); if (f) { try { const ok = await f.evaluate(w => EMBED.on && (w ? JSON.stringify(map).includes(w) : map.root.children.length === 0), want); if (ok) return f; } catch (e) { } } await sleep(100); }
  return null;
}
const fig = () => pg.evaluate(() => { const g = document.querySelector('#doc .dg.mind'); if (!g) return null; let m = null; try { m = JSON.parse(g.getAttribute('data-mindmap')); } catch (e) { }
  const s = g.querySelector('svg'); return { svg: !!s, viewBox: !!(s && s.getAttribute('viewBox')), format: m && m.format, theme: m && m.theme, kids: m && m.root.children.map(c => c.text), cap: g.nextElementSibling && g.nextElementSibling.className, ce: g.getAttribute('contenteditable'), style: !!g.querySelector('style'), ids: g.querySelectorAll('[id]').length, cls: g.querySelectorAll('[class]').length, images: g.querySelectorAll('image').length, text: s ? s.textContent : '' }; });

// 1. a new mind map, in the document's theme
check('Editorial is chosen', await pick('Editorial'));
await waitFor(pg, () => document.documentElement.dataset.docTheme === 'editorial');
await caretIn(pg, '#doc p:last-child'); await click(pg, 'mindmap');
check('the overlay opens', await overlay());
let f = await waitEmbed(null); check('Mind Map Studio starts in embed mode', !!f);
same('embed mode: the editor\'s app theme, Done shown, Save hidden, the map in the document\'s theme', await f.evaluate(() => [document.documentElement.dataset.appTheme, !document.getElementById('bDone').hidden, getComputedStyle(document.querySelector('[data-act="save"]')).display, map.theme, document.getElementById('fnl').textContent]), ['blueprint', true, 'none', 'editorial', 'Mind map:']);
await f.evaluate(() => { snapshot(); map.root.text = 'Launch'; map.root.children = [{ id: 't80', text: 'Audience', children: [{ id: 't81', text: 'Teams', children: [] }], icons: ['star-fill'] }, { id: 't82', text: 'Channels', children: [], notes: 'Email first' }]; map.seq = 83; changed(); }); await sleep(300);
await f.evaluate(() => embedDone()); await closed();
check('the overlay closes on Done', !(await overlay()));
const d1 = await fig();
same('the mind map is placed with its map', d1 && [d1.svg, d1.viewBox, d1.format, d1.theme, d1.kids, d1.cap, d1.ce], [true, true, 'mind-map-studio', 'editorial', ['Audience', 'Channels'], 'cap', 'false']);
same('the picture carries no style block, ids or classes; icons are pictures', d1 && [d1.style, d1.ids, d1.cls, d1.images], [false, 0, 0, 2]);
check('topic text is searchable text', d1 && d1.text.includes('Launch') && d1.text.includes('Teams'), d1 && d1.text);
await pg.click('#doc .dg.mind'); await sleep(100);
same('a selected mind map shows its own bar', await pg.evaluate(() => [document.querySelector('#gbar b').textContent, document.querySelector('[data-a="dgedit"]').textContent, document.querySelector('[data-a="dgdel"]').textContent]), ['Mind map', 'Edit mind map', 'Delete mind map']);

// 2. edit: the whole map goes back
await pg.evaluate(() => document.querySelector('#doc .dg.mind').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })));
f = await waitEmbed('Teams'); check('double-click re-opens the mind map with its whole map', !!f);
same('it re-opens with its notes and icons', await f.evaluate(() => [map.root.children[1].notes, map.root.children[0].icons]), ['Email first', ['star-fill']]);
await f.evaluate(() => { snapshot(); map.root.children.push({ id: 't84', text: 'Budget', children: [] }); map.seq = 85; changed(); }); await sleep(200);
await f.evaluate(() => embedDone()); await closed();
check('the edited mind map is replaced in place', await pg.evaluate(() => { const g = document.querySelectorAll('#doc .dg.mind'); return g.length === 1 && g[0].textContent.includes('Budget') && JSON.parse(g[0].getAttribute('data-mindmap')).root.children.length === 3; }));

// 2b. inside the document, a topic dragged into open space keeps its place (it used to vanish and jump back), the + and
// View, Snap to grid are there, and Done keeps the placement in the map
await pg.evaluate(() => document.querySelector('#doc .dg.mind').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })));
f = await waitEmbed('Budget');
same('embedded: View has Snap to grid, on; topics have the + handle', await f.evaluate(() => [!!MENUS.view().find(i => i.label === 'Snap to grid' && i.check), document.querySelectorAll('#svg g.node .add').length > 0]), [true, true]);
await f.evaluate(() => { sel = []; fitView(); refresh(); }); await sleep(150);
const at = await pg.evaluate(() => { const r = document.querySelector('#mind-overlay iframe').getBoundingClientRect(); return [r.x, r.y]; });
const bud = await f.evaluate(() => { const g = [...document.querySelectorAll('g.node')].find(x => byId.get(x.getAttribute('data-id')).text === 'Budget'); const r = g.querySelector('.shape').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
const from = [at[0] + bud[0], at[1] + bud[1]];
await pg.mouse.move(from[0], from[1]); await pg.mouse.down();
for (let i = 1; i <= 12; i++) { await pg.mouse.move(from[0] + 20 * i, from[1] - 15 * i); await sleep(15); }
await pg.mouse.up(); await sleep(250);
const moved = await f.evaluate(() => { const n = map.root.children.find(c => c.text === 'Budget'); return { off: n.off || null, parent: parentOf.get(n.id).text, x: n._.x, y: n._.y }; });
check('embedded: a topic dragged far into open space stays there, on the grid, under its parent', !!moved.off && moved.parent === 'Launch' && moved.x % 10 === 0 && moved.y % 10 === 0, moved);
await f.evaluate(() => embedDone()); await closed();
same('Done keeps the placement in the document\'s map', await pg.evaluate(() => JSON.parse(document.querySelector('#doc .dg.mind').getAttribute('data-mindmap')).root.children.find(c => c.text === 'Budget').off), moved.off);

// 3. Cancel, and Done with nothing changed, leave the document as it is
const before = await pg.evaluate(() => DocumentStudio.build());
await pg.evaluate(() => document.querySelector('#doc .dg.mind').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })));
f = await waitEmbed('Budget'); await f.evaluate(() => embedCancel()); await closed();
same('Cancel changes nothing', await pg.evaluate(() => DocumentStudio.build()), before);
await pg.evaluate(() => document.querySelector('#doc .dg.mind').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })));
f = await waitEmbed('Budget'); await f.evaluate(() => embedDone()); await closed();
same('Done without changes changes nothing', await pg.evaluate(() => DocumentStudio.build()), before);

// 4. a style of its own is kept with the map and its picture
await pg.evaluate(() => document.querySelector('#doc .dg.mind').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })));
f = await waitEmbed('Budget'); await f.evaluate(() => { snapshot(); map.theme = 'nord'; changed(); }); await sleep(200);
await f.evaluate(() => embedDone()); await closed();
same('Done keeps the style chosen in the map', (await fig()).theme, 'nord');

// 5. following the document's theme: one in the document's theme follows it, one with its own style keeps it
await pg.evaluate(() => { const g = document.querySelector('#doc .dg.mind'), m = JSON.parse(g.getAttribute('data-mindmap')); m.theme = 'editorial'; g.setAttribute('data-mindmap', JSON.stringify(m)); const c = g.cloneNode(true), m2 = JSON.parse(c.getAttribute('data-mindmap')); m2.theme = 'nord'; c.setAttribute('data-mindmap', JSON.stringify(m2)); g.after(c); });
check('Swiss is chosen', await pick('Swiss'));
await waitFor(pg, () => document.documentElement.dataset.docTheme === 'swiss', null, 20000);
same('the map in the document\'s theme followed it to Swiss, out of sight; the one in Nord kept Nord', await pg.evaluate(() => [[...document.querySelectorAll('#doc .dg.mind')].map(g => JSON.parse(g.getAttribute('data-mindmap')).theme), document.getElementById('mind-overlay').hidden]), [['swiss', 'nord'], true]);
check('the restyled picture uses the Swiss font', await pg.evaluate(() => /Inter/.test(document.querySelector('#doc .dg.mind svg').innerHTML)));
await pg.evaluate(() => document.querySelectorAll('#doc .dg.mind')[1].nextElementSibling && document.querySelectorAll('#doc .dg.mind')[1].remove());

// 6. save and re-open
const html = await pg.evaluate(() => DocumentStudio.build());
check('the saved mind map carries its map', /data-mindmap="\{&quot;format&quot;:&quot;mind-map-studio&quot;/.test(html));
check('the saved mind map has no editor state', !/ed-dsel|contenteditable/.test(html));
await pg.evaluate(t => DocumentStudio.load(t, 'again.html'), html); await sleep(300);
same('the re-opened document is unchanged', await pg.evaluate(() => DocumentStudio.build()), html);
await pg.evaluate(() => document.querySelector('#doc .dg.mind').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })));
f = await waitEmbed('Budget'); check('the mind map re-opens after the document is re-opened', !!f);
await f.evaluate(() => embedCancel()); await closed();
await pg.screenshot({ path: path.join(ROOT, 'test', 'out', 't61-mind-map.png') });

// 7. select and delete
await pg.click('#doc .dg.mind'); await pg.keyboard.press('Delete'); await sleep(100);
same('Delete removes the selected mind map', await pg.evaluate(() => document.querySelectorAll('#doc .dg.mind').length), 0);
same('no page errors', errors, []);
await b.close();
process.exit(process.exitCode || 0);
