// Unsaved work in an open studio: Diagram Studio, Data Model Studio and Mind Map Studio say when they hold changes not yet
// given to the page (diagram:dirty, datamodel:dirty, mindmap:dirty), and closing or reloading the window then warns, even
// when the page itself has nothing unsaved. Done or Cancel ends the warning.
import { open, check, same, caretIn, click, sleep, waitFor } from './harness.mjs';
const { b, pg, errors } = await open();
const warns = () => pg.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; });
async function frameWith(test) {
  for (let i = 0; i < 80; i++) {
    for (const f of pg.frames()) { if (f.url() !== 'about:srcdoc') continue; try { if (await f.evaluate(test)) return f; } catch (e) { } }
    await sleep(100);
  }
  return null;
}
check('with nothing open and nothing changed, closing does not warn', !(await warns()));

// Mind Map Studio: a real edit
await caretIn(pg, '#doc p:last-child'); await click(pg, 'mindmap');
let f = await frameWith(() => typeof parseMM === 'function' && EMBED.on);
check('Mind Map Studio opens in embed mode', !!f);
await f.evaluate(() => { snapshot(); map.root.text = 'Changed here'; dirty = true; updateTitle(); });
await waitFor(pg, () => DocumentStudio.DE.dirty);
same('a change in Mind Map Studio makes closing warn', [await pg.evaluate(() => DocumentStudio.DE.dirty), await warns()], [true, true]);
await f.evaluate(() => { EMBED.base = serialise(map); embedCancel(); });
await waitFor(pg, () => document.getElementById('mind-overlay').hidden);
same('after Cancel there is nothing to warn about', [await pg.evaluate(() => DocumentStudio.DE.dirty), await warns()], [false, false]);

// Diagram Studio and Data Model Studio: their own dirty messages
for (const [action, test, type, overlay] of [
  ['diagram', () => !!(window.DiagramStudio && DiagramStudio.S.embed), 'diagram', 'de-overlay'],
  ['datamodel', () => typeof looksLikeDms === 'function' && EMBED.on, 'datamodel', 'dm-overlay']]) {
  await caretIn(pg, '#doc p:last-child'); await click(pg, action);
  f = await frameWith(test);
  check(type + ': the studio opens in embed mode', !!f);
  await sleep(1200);   // Data Model Studio takes its baseline once the layout settles
  await f.evaluate(t => window.parent.postMessage({ type: t + ':dirty', dirty: true }, '*'), type);
  await waitFor(pg, () => DocumentStudio.DE.dirty);
  check(type + ': unsaved work in the studio makes closing warn', await warns());
  await f.evaluate(t => window.parent.postMessage({ type: t + ':dirty', dirty: false }, '*'), type);
  await waitFor(pg, () => !DocumentStudio.DE.dirty);
  check(type + ': once the studio is clean again, closing does not warn', !(await warns()));
  await f.evaluate(t => window.parent.postMessage({ type: t + ':dirty', dirty: true }, '*'), type);
  await waitFor(pg, () => DocumentStudio.DE.dirty);
  await f.evaluate(t => window.parent.postMessage({ type: t + ':cancel' }, '*'), type);
  await waitFor(pg, (o) => document.getElementById(o).hidden, overlay);
  check(type + ': closing the studio ends the warning', !(await pg.evaluate(() => DocumentStudio.DE.dirty)) && !(await warns()));
}
same('no page errors', errors, []);
await b.close();
process.exit(process.exitCode || 0);
