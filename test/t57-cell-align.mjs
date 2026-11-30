// Cell text in the Table format bar: alignment across the cell (left, centre, right, justify) and its position (top, middle,
// bottom), for the cell the cursor is in or the selected cells; Repeat and undo; Inspect formatting; save and re-open.
// Tables pasted from other programs keep their cells' alignment: inline styles (Google Sheets), align and valign attributes
// and a style sheet (Excel), paragraphs inside the cells (Word). Bottom in every cell is a spreadsheet default and is dropped.
import { open, load, caretCell, caretIn, check, same, sleep } from './harness.mjs';
const { b, pg, errors } = await open({ w: 1440, h: 800 });
const sel = () => pg.evaluate(() => document.dispatchEvent(new Event('selectionchange')));
const at = async (r, c, t = 0) => { await caretCell(pg, t, r, c); await sel(); await sleep(90); };
const styles = (t = 0) => pg.evaluate((t) => [...document.querySelectorAll('#doc table')[t].querySelectorAll('td,th')].map(c => c.getAttribute('style') || ''), t);
const show = async () => { if (await pg.$eval('#tfmt', x => x.hidden)) { await pg.click('#tbar [data-a="tfmt"]'); await sleep(140); } };
const al = async (k, v) => { await pg.click('#tfmt button[data-al="' + k + '"][data-v="' + v + '"]'); await sleep(100); };
const pressed = () => pg.evaluate(() => [...document.querySelectorAll('#tfmt button[data-al].on')].map(x => x.dataset.al + '=' + x.dataset.v).join(' '));
const paste = (h) => pg.evaluate((h) => { const dt = new DataTransfer(); dt.setData('text/html', h); dt.setData('text/plain', 'x'); document.getElementById('doc').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }, h);
const DOC = '<main><h1>T</h1><p id="p">Before</p><div class="tw"><table><thead><tr><th>A</th><th>B</th><th>C</th></tr></thead><tbody><tr><td>a1</td><td>b1</td><td>c1</td></tr><tr><td>a2</td><td>b2</td><td>c2</td></tr></tbody></table></div><p id="z">After</p></main>';
await load(pg, DOC);

/* the controls */
await at(1, 0); await show();
check('the bar has Cell text: four alignments and three positions, with names for screen readers', await pg.evaluate(() => document.querySelectorAll('#tfmt [aria-label="Text alignment"] button[data-al="h"]').length === 4 && document.querySelectorAll('#tfmt [aria-label="Position in the cell"] button[data-al="v"]').length === 3 && [...document.querySelectorAll('#tfmt button[data-al]')].every(x => x.getAttribute('aria-label') && x.querySelector('svg'))));
same('it shows how the cell is now: a header cell is left and bottom, a cell is left and top', [await pressed(), await (async () => { await at(0, 0); return pressed(); })()], ['h=left v=top', 'h=left v=bottom']);
check('nothing in the bar runs over its edge', await pg.evaluate(() => { const p = document.querySelector('#tfmt').getBoundingClientRect(); return [...document.querySelectorAll('#tfmt button, #tfmt input')].every(x => { const r = x.getBoundingClientRect(); return r.right <= p.right + 0.5 && r.left >= p.left - 0.5; }); }));

/* one cell */
await at(1, 1); await al('h', 'center'); await al('v', 'middle');
same('centre and middle go on the cell the cursor is in, as text-align and vertical-align', (await styles())[4], 'vertical-align:middle;text-align:center');
same('the buttons show it', await pressed(), 'h=center v=middle');
same('the text is drawn that way', await pg.evaluate(() => { const c = document.querySelector('#doc table').rows[1].cells[1], s = getComputedStyle(c); return [s.textAlign, s.verticalAlign]; }), ['center', 'middle']);
await al('h', 'right');
same('another alignment replaces it, the position stays', (await styles())[4], 'text-align:right;vertical-align:middle');

/* with a cell colour */
await pg.evaluate(() => document.querySelectorAll('#tf-pal button')[5].click()); await sleep(100);
const withBg = (await styles())[4];
check('a cell colour and the alignment live together', /text-align:right/.test(withBg) && /vertical-align:middle/.test(withBg) && /background-color:#/.test(withBg), withBg);

/* selected cells, Repeat, undo */
await at(2, 0);
{ const p = await pg.evaluate(() => { const c = document.querySelector('#doc table').rows[2].cells[2].getBoundingClientRect(); return [c.left + c.width / 2, c.top + c.height / 2]; });
  await pg.keyboard.down('Shift'); await pg.mouse.click(p[0], p[1]); await pg.keyboard.up('Shift'); await sleep(150); }
same('the bar says three cells', await pg.$eval('#tf-alscope', x => x.textContent), '3 selected cells');
await al('h', 'justify');
same('justify goes on every selected cell', (await styles()).slice(6), ['text-align:justify', 'text-align:justify', 'text-align:justify']);
await pg.keyboard.down(process.platform === 'darwin' ? 'Meta' : 'Control'); await pg.keyboard.press('KeyZ'); await pg.keyboard.up(process.platform === 'darwin' ? 'Meta' : 'Control'); await sleep(200);
same('undo takes it off again in one step', (await styles()).slice(6), ['', '', '']);
await at(0, 2); await pg.keyboard.down('Alt'); await pg.keyboard.press('KeyQ'); await pg.keyboard.up('Alt'); await sleep(150);
same('Repeat last toolbar command puts the last alignment on the next cell', (await styles())[2], 'text-align:justify');

/* Inspect formatting names it, and can take it off */
await at(1, 1); await pg.click('[data-a="inspect"]'); await sleep(150);
const rows = await pg.evaluate(() => [...document.querySelectorAll('#insp-list li > span')].map(x => x.textContent));
check('Inspect formatting names the cell colour and the cell text, not "pasted styling"', rows.some(r => /^Cell colour #/.test(r)) && rows.includes('Cell text: align right, middle') && !rows.some(r => /Pasted styling/.test(r)), rows);
await pg.evaluate(() => [...document.querySelectorAll('#insp-list li')].find(li => /Cell text/.test(li.textContent)).querySelector('button').click()); await sleep(150);
same('Remove takes the alignment off and keeps the colour', (await styles())[4].replace(/background-color:#[0-9A-F]{6}(;color:#FFFFFF)?/, 'BG'), 'BG');
await pg.evaluate(() => { const d = document.querySelector('#insp'); if (d.open) d.close(); });

/* saved and opened again */
await at(2, 2); await al('h', 'center');
const saved = await pg.evaluate(() => DocumentStudio.build());
await load(pg, saved);
same('kept when saved and opened again', (await styles())[8], 'text-align:center');

/* pasted tables */
const pasteAt = async (h) => { await load(pg, '<main><h1>T</h1><p id="p">Here</p></main>'); await caretIn(pg, '#p'); await paste(h); await sleep(200); return pg.evaluate(() => { const t = document.querySelector('#doc table'); return t ? [...t.querySelectorAll('td,th')].map(c => c.textContent.trim() + ':' + (c.getAttribute('style') || '')) : null; }); };
// Google Sheets: inline styles, bottom on every cell
same('Google Sheets: alignment kept, the bottom on every cell dropped, nothing else kept', await pasteAt('<google-sheets-html-origin><table style="border-collapse:collapse"><tbody><tr><td style="overflow:hidden;padding:2px 3px;vertical-align:bottom;font-weight:bold;">Name</td><td style="overflow:hidden;padding:2px 3px;vertical-align:bottom;text-align:right;font-family:Arial">Amount</td></tr><tr><td style="vertical-align:bottom;text-align:center;color:#ff0000">Bob</td><td style="vertical-align:bottom;text-align:right">12</td></tr></tbody></table></google-sheets-html-origin>'),
  ['Name:', 'Amount:text-align:right', 'Bob:text-align:center', '12:text-align:right']);
// Excel: a style sheet with classes, align=right on numbers, bottom everywhere except one cell set to middle
same('Excel: classes in its style sheet and align on numbers kept; its default bottom dropped, a chosen middle kept', await pasteAt('<html><head><style><!--td {vertical-align:bottom; mso-number-format:General} .xl65 {text-align:center;} .xl66 {vertical-align:middle;} --></style></head><body><table><tr><td class="xl65">Title</td><td>Plain</td></tr><tr><td align="right">42</td><td class="xl66">Mid</td></tr></table></body></html>'),
  ['Title:text-align:center', 'Plain:', '42:text-align:right', 'Mid:vertical-align:middle']);
// Word: the paragraph inside the cell carries the alignment; valign on the cell
same('Word: the alignment of the paragraphs in a cell and its valign are kept', await pasteAt('<table class="MsoTableGrid"><tr><td valign="top" style="width:100pt"><p class="MsoNormal" align="center" style="text-align:center"><b>Head</b></p></td><td valign="bottom"><p class="MsoNormal" style="text-align:right">99</p><p class="MsoNormal" style="text-align:right">100</p></td></tr><tr><td valign="top"><p class="MsoNormal" style="text-align:justify">Long text</p></td><td valign="middle"><p class="MsoNormal">Left</p><p class="MsoNormal" style="text-align:center">Mixed</p></td></tr></table>'),
  ['Head:text-align:center', '99100:text-align:right;vertical-align:bottom', 'Long text:text-align:justify', 'LeftMixed:vertical-align:middle']);
check('values that are not alignments are not kept', JSON.stringify(await pasteAt('<table><tr><td style="text-align:-webkit-match-parent;vertical-align:baseline">x</td><td align="char">y</td></tr></table>')) === JSON.stringify(['x:', 'y:']));

same('no page errors', errors, []);
await b.close();
