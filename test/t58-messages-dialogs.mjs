// Messages and questions as in the diagram editor and Data Model Studio: a message that only tells you something shows bottom
// right; a question shows in the editor's own dialog (Esc is Cancel, Enter the main button); unsaved changes ask Cancel,
// Save first or Discard; the window title says "(unsaved)"; Insert table asks its size in the dialog.
import { open, load, caretIn, click, check, same, sleep, IS_NOTEBOOK } from './harness.mjs';
const { b, pg, errors } = await open({ w: 1440, h: 800 });
const PRODUCT_TITLE = IS_NOTEBOOK ? 'Notebook Studio' : 'Document Studio';
await pg.evaluate(() => { window.__dlgManual = true; });

// a message bottom right
await load(pg, '<main><h1>Plan</h1><p id="p">Text</p></main>', 'plan.html');
await pg.evaluate(() => { const r = document.createRange(); r.setStart(document.querySelector('#doc h1').firstChild, 1); r.setEnd(document.querySelector('#p').firstChild, 2); const g = getSelection(); g.removeAllRanges(); g.addRange(r); document.getElementById('doc').focus(); });
await pg.select('#s-fmt', 'code'); await sleep(200);
check('what was a browser alert is now a message', await pg.evaluate(() => [...document.querySelectorAll('#toasts .toast')].some(t => /inside one paragraph/.test(t.textContent))));
same('shown bottom right', await pg.evaluate(() => { const r = document.querySelector('#toasts .toast').getBoundingClientRect(); return [innerWidth - r.right < 40, innerHeight - r.bottom < 40]; }), [true, true]);

// the window title
same('the window title names the document and the program', await pg.title(), 'Plan · ' + PRODUCT_TITLE);
await caretIn(pg, '#p'); await pg.keyboard.type('!'); await sleep(200);
same('and says (unsaved) once it changes', await pg.title(), 'Plan (unsaved) · ' + PRODUCT_TITLE);

// unsaved changes: the same question as the other apps
await click(pg, 'new'); await sleep(200);
const q = await pg.evaluate(() => { const d = document.querySelector('.udlg'); return d && [d.querySelector('h3').textContent, d.querySelector('p').textContent, [...d.querySelectorAll('button')].map(x => x.textContent)]; });
same('New with changes asks: Cancel, Save first or Discard', q, ['Unsaved changes', 'You have unsaved changes. Discard them?', ['Cancel', 'Save first', 'Discard']]);
await pg.keyboard.press('Escape'); await sleep(200);
same('Esc is Cancel: the document stays', await pg.evaluate(() => [!!document.querySelector('.udlg'), document.querySelector('#doc h1').textContent]), [false, 'Plan']);
await click(pg, 'new'); await sleep(200); await pg.keyboard.press('Enter'); await sleep(300);
same('Enter is Discard: a new document', await pg.evaluate(() => [!!document.querySelector('.udlg'), document.querySelector('#doc h1').textContent]), [false, 'Untitled document']);

// Insert table asks its size in the dialog, and the table goes where the cursor was
await caretIn(pg, '#doc p:last-child'); await click(pg, 'table'); await sleep(200);
same('Insert table asks its size in the editor\'s own dialog', await pg.evaluate(() => { const d = document.querySelector('.udlg'); return d && [d.querySelector('h3').textContent, d.querySelector('input').value]; }), ['Insert table', '3,3']);
await pg.keyboard.down('Control'); await pg.keyboard.press('a'); await pg.keyboard.up('Control'); await pg.keyboard.type('2,1'); await pg.keyboard.press('Enter'); await sleep(300);
same('and the table has that size', await pg.evaluate(() => { const t = document.querySelector('#doc table'); return t && [t.rows[0].cells.length, t.rows.length]; }), [2, 2]);
same('no page errors', errors, []);
await b.close();
