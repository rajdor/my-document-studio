// Builds two self-contained programs from one source, src/ and vendor/:
//   my-document-studio.html  Document Studio, the document editor on its own
//   my-notebook-studio.html  Notebook Studio, the same editor with the notebook explorer (src/notebook/) and the editors for other kinds of file (src/editors/)
// Everything outside src/notebook/ and src/editors/ is shared, so a change there reaches both. Notebook code reaches the notebook only.
// An editor is a module in src/editors/; a program carries the ones named in its `editors` list, in that order.
//   text      plain text, data and code files, edited with CodeMirror 6 (vendor/codemirror.js, built by build-codemirror.js)
//   markdown  Markdown files in the WYSIWYG editor, saved back as Markdown (marked to read, Turndown to write)
//   node build.js
// vendor/my-diagram-studio.html is the built Diagram Studio (../my-diagram-studio), vendor/my-data-model-studio.html is Data Model Studio
// (../my-data-model-studio) and vendor/my-mind-map-studio.html is Mind Map Studio (../my-mind-map-studio), both single files (folders in
// studios.js). npm run vendor copies in the latest of all three; the build warns when any is behind.
const fs = require('fs');
const crypto = require('crypto');
const path = require('path');
const pkg = require('./package.json');
// title: the browser tab. label: the name beside the version in Help. key: prefix of the program's own browser storage.
const PRODUCTS = [
  { id: 'editor', file: 'my-document-studio.html', title: 'Document Studio', label: 'Document Studio', key: 'document-studio', oldKey: 'fle', notebook: false, editors: [] },
  { id: 'notebook', file: 'my-notebook-studio.html', title: 'Notebook Studio', label: 'Notebook Studio', key: 'notebook-studio', oldKey: 'fln', notebook: true, editors: ['text', 'markdown'] },
];
const src = (f) => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');

const fontB64 = fs.readFileSync(path.join(__dirname, 'node_modules/@fontsource/architects-daughter/files/architects-daughter-latin-400-normal.woff2')).toString('base64');
// a vendor/ copy older than, and different from, the one in its own folder beside this one: say so, and how to update it
for (const { dir, file } of require('./studios.js')) {
  const src = path.join(dir, file), dst = path.join(__dirname, 'vendor', file);
  if (fs.existsSync(src) && fs.existsSync(dst) && fs.statSync(src).mtimeMs > fs.statSync(dst).mtimeMs && Buffer.compare(fs.readFileSync(src), fs.readFileSync(dst)) !== 0)
    console.warn(`Note: ${src} is newer than vendor/${file}. Run npm run vendor, then build again.`);
}
const diagramEditor = fs.readFileSync(path.join(__dirname, 'vendor', 'my-diagram-studio.html'));
const dataModelStudio = fs.readFileSync(path.join(__dirname, 'vendor', 'my-data-model-studio.html'));
const mindMapStudio = fs.readFileSync(path.join(__dirname, 'vendor', 'my-mind-map-studio.html'));
/* A studio goes in as its own text, in a text script that the browser does not run. Two things could end that element
   early, </script and <!--, so a mark (U+E000, which no studio uses) goes after their "<"; the editor takes it out again.
   Base64 made each studio a third bigger. */
const MARK = '\uE000';
const asText = (buf, name) => { const t = buf.toString('utf8'); if (t.includes(MARK)) throw new Error(name + ' contains U+E000, the mark used to embed it'); return t.replace(/<(?=\/script|!--)/gi, '<' + MARK); };
const icons = JSON.parse(src('icons.json'));
// The emoji list on the toolbar. Written into the program as \u codes, so the list reads the same whatever encoding the file is opened with.
const emoji = JSON.parse(src('emoji.default.json')).emojis.map(e => { if (!e.char || !e.tooltip) throw new Error('An emoji needs a char and a tooltip: ' + JSON.stringify(e)); return { char: e.char, code: e.code, tooltip: e.tooltip }; });
const emojiJs = JSON.stringify(emoji).replace(/[^\x00-\x7F]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));

// marked (Markdown import, notebook only) is included whole, ahead of the editor's own code; it defines the global `marked`.
const markedJs = fs.readFileSync(path.join(__dirname, 'node_modules/marked/lib/marked.umd.js'), 'utf8').replace(/\/\/# sourceMappingURL=.*\s*$/, '');
// Notebook-only markup, in named parts; each goes where src/index.html has {{nb:name}}, followed by the white space that sat there.
const nbParts = Object.fromEntries(src('notebook/notebook.html').split(/<!--part:([a-z]+)-->\n/).slice(1).reduce((a, x, k, all) => (k % 2 ? a : [...a, [x, all[k + 1].replace(/\n$/, '')]]), []));
const NB_AFTER = { warn: '\n', panel: '\n', help: '\n  ', code: '\n' };
// Turndown (Markdown writing, notebook only) is included whole like marked; it defines the global `TurndownService`.
const turndownJs = fs.readFileSync(path.join(__dirname, 'node_modules/turndown/lib/turndown.browser.umd.js'), 'utf8');
// CodeMirror goes in as text and is started by the text editor the first time it is needed. Written so that nothing in it can end the element that holds it.
const codeMirror = fs.readFileSync(path.join(__dirname, 'vendor', 'codemirror.js'), 'utf8').replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');

const ICON_DIR = path.join(__dirname, 'node_modules/@phosphor-icons/core/assets/regular');
// An icon drawn for the editor (src/icons/) is used before a Phosphor icon of the same name.
const OWN_ICONS = path.join(__dirname, 'src', 'icons');
const icon = (n, fill) => fs.readFileSync(!fill && fs.existsSync(path.join(OWN_ICONS, n + '.svg')) ? path.join(OWN_ICONS, n + '.svg') : path.join(ICON_DIR, fill ? '../fill' : '', n + (fill ? '-fill' : '') + '.svg'), 'utf8').replace(/\s*xmlns="[^"]*"/, '').replace('<svg', '<svg aria-hidden="true"').trim();

function build(PRODUCT) {
const app = "'use strict';\nconst VERSION = " + JSON.stringify(pkg.version) + ", PRODUCT = " + JSON.stringify({ id: PRODUCT.id, label: PRODUCT.label, key: PRODUCT.key, oldKey: PRODUCT.oldKey, title: PRODUCT.title }) + ", EMOJI = " + emojiJs + ";\n" + (PRODUCT.notebook ? markedJs + "\n" + turndownJs + "\n" : '')
  + src('app.js').replace('/*CONVERT*/', () => src('convert.js') + '\n' + src('convert-drawings.js')).replace('/*NOTEBOOK*/', () => PRODUCT.notebook ? PRODUCT.editors.map(e => src('editors/' + e + '.js')).join('\n') + '\n' + src('notebook/notebook.js') : src('notebook/none.js'));
let html = src('index.html')
  .replace('{{product}}', PRODUCT.title)
  .replace(/\{\{nb:([a-z]+)\}\}/g, (m, n) => { if (!(n in nbParts)) throw new Error('No notebook part named ' + n); return PRODUCT.notebook ? nbParts[n] + NB_AFTER[n] : ''; })
  .replace(/\{\{ic:([a-z0-9-]+)\}\}/g, (m, n) => icon(n))
  .replace(/\{\{icf:([a-z0-9-]+)\}\}/g, (m, n) => icon(n, true))   // the filled drawing of an icon
  .replace('/*DOC_CSS*/', () => src('doc.css').replace('/*FONT_B64*/', fontB64).replace(/\/\*FONTFILE:([@\w./-]+)\*\//g, (m, f) => fs.readFileSync(path.join(__dirname, 'node_modules', f)).toString('base64')).replace(/\/\*ICONURL:([a-z0-9-]+)\*\//g, (m, n) => 'url("data:image/svg+xml,' + encodeURIComponent(icon(n).replace(' aria-hidden="true"', ' xmlns="http://www.w3.org/2000/svg"')) + '")'))
  .replace('/*ED_CSS*/', () => src('editor.css') + (PRODUCT.notebook ? src('notebook/notebook.css') : ''))
  .replace('/*DIAGRAM_STUDIO*/', () => asText(diagramEditor, 'Diagram Studio'))
  .replace('/*DATA_MODEL_STUDIO*/', () => asText(dataModelStudio, 'Data Model Studio'))
  .replace('/*MIND_MAP_STUDIO*/', () => asText(mindMapStudio, 'Mind Map Studio'))
  .replace('/*CODEMIRROR*/', () => codeMirror)
  .replace('/*ICONS*/', () => JSON.stringify(icons))
  .replace('/*APP*/', () => app.replace(/<\/script/gi, '<\\/script'));

// Content Security Policy: only the editor's own scripts, and the diagram editor's, may run. They are allowed by hash,
// so a script, event handler or javascript: link that gets into an opened document is blocked by the browser.
const sha = (t) => "'sha256-" + crypto.createHash('sha256').update(t, 'utf8').digest('base64') + "'";
const scripts = (h) => [...h.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi)].filter(m => !/type\s*=\s*["']?text\/plain/i.test(m[1] || '')).map(m => m[2]);
const allowed = [...scripts(html), ...scripts(diagramEditor.toString('utf8')), ...scripts(dataModelStudio.toString('utf8')), ...scripts(mindMapStudio.toString('utf8')), ...(PRODUCT.notebook ? [codeMirror] : [])].map(sha);
const csp = "default-src 'none'; script-src " + allowed.join(' ') + "; style-src 'unsafe-inline' data:; img-src data: blob:; font-src data:; connect-src data: blob:; frame-src 'self' blob: data:; child-src 'self' blob: data:; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
html = html.replace('/*CSP*/', csp);
if (scripts(html).length !== 2) throw new Error('Expected two runnable scripts in ' + PRODUCT.file + ' (icons and app)');
if (/\{\{(nb|icf?):[a-z0-9-]+\}\}|\{\{product\}\}/.test(html)) throw new Error('A placeholder was left in ' + PRODUCT.file);

for (const ch of ['—', '–']) if (html.replace(/<script type="text\/plain" id="(?:de|dm|mind)-src">[\s\S]*?<\/script>/g, '').includes(ch)) throw new Error('Dash character found in ' + PRODUCT.file);   // the editor's own text; a studio's is its own
const out = path.join(__dirname, PRODUCT.file);
fs.writeFileSync(out, html);
console.log('Built', out, 'v' + pkg.version, (html.length / 1024).toFixed(1) + ' KB (diagram editor ' + (diagramEditor.length / 1024).toFixed(0) + ' KB, data model studio ' + (dataModelStudio.length / 1024).toFixed(0) + ' KB, mind map studio ' + (mindMapStudio.length / 1024).toFixed(0) + ' KB)');
}
PRODUCTS.forEach(build);
