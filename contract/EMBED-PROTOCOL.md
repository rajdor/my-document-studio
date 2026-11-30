# Studio embed protocol

Version 1. This is the contract between **Document Studio** (the host, which also builds Notebook Studio) and the three studios it opens in an iframe: **Diagram Studio**, **Data Model Studio** and **Mind Map Studio**. Each studio also runs on its own; embed mode is only what happens inside a host.

The master copy lives in `my-document-studio/contract/`. `npm run contract` there copies this folder into the other three repositories, as `npm run vendor` copies the studios the other way. Every repository's tests read its own copy, so each still tests on its own, and a test fails when a copy differs from the master beside it.

The tables are read by the tests (`contract/contract.mjs`), so keep their shape: one row per line, values in backticks, and the column order as it is.

## Transport

- Both sides send with `postMessage(message, '*')`. A message is a plain object with a `type`.
- Each side accepts a message only when `event.source` is the other window (the studio: `window.parent`; the host: that studio's frame). The origin is not checked, because a `file://` or `srcdoc` page has the origin `"null"`.
- Nothing goes over the network.

## Studios

The `type` of a message is the studio's prefix, a colon and the message name, for example `diagram:init`. In the field lists below, `data` stands for the studio's own data field.

| Studio | Prefix | Data | Old prefix | File |
|---|---|---|---|---|
| Diagram Studio | `diagram` | `xml` | `de` | `my-diagram-studio.html` |
| Data Model Studio | `datamodel` | `model` | `dm` | `my-data-model-studio.html` |
| Mind Map Studio | `mindmap` | `map` | | `my-mind-map-studio.html` |

A studio still accepts its old prefix from a host written before the rename, and always answers with the new one. A host never sends the old prefix.

## Messages

Fields: `name: type`, and `name?: type` when it may be left out. Types are `string`, `number`, `boolean`, `object`, `null`, or several joined with `|`. A message may carry only the fields listed for it (a row marked with a studio adds fields for that studio only).

| Message | From | Fields | Meaning |
|---|---|---|---|
| `ready` | studio | | Loaded and listening. Sent once, first, and only inside a frame. |
| `init` | host | `data: string\|object`, `title: string`, `theme?: string`, `appTheme?: string` | Open this item for editing. Empty `data` is a new item, which starts in `theme`. `appTheme` dresses the studio's own controls and is not kept. |
| `init` (diagram) | host | `notice?: string`, `changed?: boolean` | `notice`: plain text shown in a bar above the canvas, for example to say the diagram was converted from a picture. `changed`: the diagram differs from what the page holds (it was converted), so Done saves it even with no further change. |
| `dirty` | studio | `dirty: boolean` | The unsaved-change flag changed. Sent only when it changes. |
| `save` | studio | `data: string`, `svg: string`, `width: number`, `height: number`, `title: string`, `theme?: string` | The user pressed Done. `svg` is the picture to place in the page. |
| `save` (diagram) | studio | `mode?: string` | The same as `theme`, for hosts written before the rename. |
| `cancel` | studio | | The user pressed Cancel (after confirming, if there were changes), or Done with nothing changed. |
| `render` | host | `data: string`, `title: string`, `id: string\|number`, `theme: string`, `appTheme?: string` | Draw this item in `theme`, out of sight, and send the picture back. Sent only while no studio is open for editing. |
| `render` (diagram) | host | `theme?: string` | Diagram Studio also draws an item with no `theme`, in its own (Document Studio uses this for pictures it converts). |
| `rendered` | studio | `id: string\|number\|null`, `data: string`, `svg: string`, `width: number`, `height: number`, `theme?: string` | The answer to `render`, with the same `id`. |
| `rendered` (error) | studio | `id: string\|number\|null`, `error: string` | The answer to `render` when the item could not be drawn. |

## Rules

1. A studio sends `ready` once, as its first message, and only when it runs inside a frame.
2. Every message has the fields listed for it, of the types listed, and no others.
3. A studio ignores messages that do not come from `window.parent`. The host ignores messages that do not come from the studio's frame.
4. A studio stays a normal standalone app until it receives `init`.
5. After `init` the studio does not say `dirty: true` until something changes, and never sends the same `dirty` value twice in a row.
6. Done sends `save`. Done on an item the host gave, with nothing changed, sends `cancel`, so the page is left exactly as it is.
7. Cancel with nothing changed sends `cancel` at once. Cancel with changes asks first, and sends `cancel` only when the user discards them.
8. Every `render` is answered by one `rendered` with the same `id`; the error form when the item cannot be read. The same `render` twice gives the same picture (ids aside).
9. The studio shows the `appTheme` it is given, or the default app theme when it is missing or unknown, and keeps neither in browser storage.
10. A new item starts in the `theme` given, when the studio has it, else in the default document theme. An item the host gave keeps its own theme.
11. The `svg` in `save` and `rendered` is a standalone `<svg>` element with a `<title>`; it has no `<script>`, no `on...` event attributes, no `javascript:` links and nothing loaded from the network; every `id` in it is new for each picture, so several can share one page.
12. The host sends `init` and `render` only after `ready` (it waits and queues), and handles every studio message in the table, including those with the old prefix.
13. A `render` never changes an item open for editing: the studio draws it out of sight, or answers with the error form. The host opens no studio while it is restyling figures.

## App themes

The themes for each app's own controls, the same ids, labels and order in all four apps. Each must look different (Follow system matches Studio light or Studio dark). The chosen theme's id is always on the page as `<html data-app-theme="...">`, the default included.

Default app theme: `blueprint`

| Id | Label |
|---|---|
| `system` | Follow system |
| `studio-light` | Studio light |
| `studio-dark` | Studio dark |
| `classic` | Classic |
| `flat-minimal` | Flat / Minimal |
| `material` | Material Design |
| `neumorphism` | Neumorphism |
| `midnight` | Midnight |
| `high-contrast` | High contrast |
| `blueprint` | Blueprint |

## Document themes

The document's themes in Document Studio. Every studio must accept each of them as `theme`, so that a new item starts in the document's theme and a document theme change can restyle it.

Default document theme: `blueprint`

| Id | Label |
|---|---|
| `blueprint` | Blueprint |
| `drafting` | Drafting |
| `swiss` | Swiss |
| `fieldnotes` | Field notes |
| `editorial` | Editorial |
| `nord` | Nord |
| `coastal` | Coastal |

## Content Security Policy

Every built app has a `<meta http-equiv="Content-Security-Policy">` with these directives. `script-src` names each of the app's scripts by its hash (never `'unsafe-inline'`), so a script that gets into the page some other way does not run. `script-src` and `connect-src` may not allow anything from the network except the hosts listed under Network.

| Directive | Value |
|---|---|
| `default-src` | `'none'` |
| `base-uri` | `'none'` |
| `form-action` | `'none'` |

Network (the only network hosts an app may name):

| App | Host | Why |
|---|---|---|
| `my-data-model-studio.html` | `https://api.anthropic.com` | Claude-assisted modelling, when the app runs on its own. Not offered when embedded. |

## Name and version

Every app names itself and its version in its own Help, in the same words: `<App name> <version>`, where the version is the one in that repository's `package.json`. The studios have **About <App name>** as the last item of the Help menu, and its dialog starts `<App name> <version>.`; Document Studio and Notebook Studio show it at the foot of the Help dialog, as `<App name> <version> | Document: ...`. Checked by each app's drift test (`consistency` in `contract.mjs`, option `about`).

## Toolbar and menus

The three studios share one toolbar and menu pattern, so a person moving between them, or between a studio and Document Studio, finds the same thing in the same place. Each studio marks its shared toolbar controls with `data-tool`. Checked by each studio's drift test (`consistency`, option `chrome`, on its own) and contract test (`studioContract`, inside Document Studio); the interface font also in Document Studio's.

- **Interface font.** Menus, toolbar and panels use the interface font, never a diagram or document style's font (those are for the item itself, on the canvas and in its picture): `Aptos` first; then `Inter` in the Flat / Minimal, Material Design and Neumorphism app themes; otherwise the system font.
- **Toolbar order.** On its own: new, open, save, undo, redo, delete, then the studio's own tools; at the right, together: zoom out, zoom, zoom in, fit, style, screenshot, export. Inside Document Studio: no new, open or save, and the right-hand group ends with export, Cancel and Done. Nothing else sits in the right-hand group.
- **Look.** Diagram Studio's: a flat toolbar (no pills or boxes round groups; a thin line between groups), 30 px buttons with no border, and Diagram Studio's line icons (24 grid, stroke 1.7, drawn at 18 px). The shared tools' icons are the same drawings in every studio (`TOOL_ICONS` in `contract.mjs`); a studio's own tools, panels and tab bar use icons drawn in the same style, and no Phosphor icon is left in a studio's interface (the item's own icons, such as a mind map's topic icons, are the item's). Document Studio's toolbar uses the same drawings for the commands the studios also have (New, Open, Save, Undo, Redo, Help). Cancel is outlined, Done filled with the accent colour.
- **Buttons.** Icon only: new, open, save, undo, redo, delete, zoom out, zoom in and **screenshot** (the camera, with `aria-label="Screenshot"`). With words: **Fit**, the style's name with a chevron, **Export**, **Cancel**, **Done**. Help is in the Help menu only, never a toolbar button. The toolbar is 40 px high; every button 30 px.
- **Tooltips.** Shortcuts in brackets, the same in every studio: Open (Ctrl+O), Save (Ctrl+S), Undo (Ctrl+Z), Redo (Ctrl+Y), Delete (Del), Zoom out (Ctrl+-), Zoom in (Ctrl++), Fit to screen (Ctrl+Shift+H). Screenshot `Screenshot mode: only the <item>, ...`; Export `Export: <formats>`; Cancel `Close without changing the document`; Done `Put this <item> into the document`.
- **Menu bar.** File, Edit, View, then the studio's own menu, then Help.
- **File.** On its own: New; Open... (Ctrl+O); a separator; Save (Ctrl+S); Save as... (Ctrl+Shift+S); a separator; the exports, each named `Export ...`. Inside Document Studio: Done (`put it into the document`), Cancel; a separator; the same exports as on its own.
- **Exports.** The same in both modes: a studio inside Document Studio exports what it shows exactly as it does on its own (the document owns the item's file, not its pictures). Every studio exports a PNG and an SVG picture; in the File menu and the Export menu draw.io comes before PNG, and PNG before SVG. A studio's other formats may sit before PNG (Mind Map Studio's Excel, CSV and FreeMind) or after SVG (Diagram Studio's PDF). Checked by `menuProblems` in both modes and, inside Document Studio, by exporting a PNG (`studioContract`, `a.exportPng`).
- **Edit.** Undo (Ctrl+Z), Redo (Ctrl+Y); separator; Cut (Ctrl+X), Copy (Ctrl+C), Paste (Ctrl+V), Delete (Del); separator; Select all (Ctrl+A); separator; Copy style (Alt+Shift+C), Paste style (Alt+Shift+V). A studio may add its own items inside these groups (Duplicate, draw.io XML).
- **View.** First Zoom in (Ctrl++), Zoom out (Ctrl+-), Actual size (Ctrl+0), Fit to screen (Ctrl+Shift+H), then a separator; **Screenshot mode** with **App theme** straight after it; the panels last, each named `... panel`. Every studio places things freely and has **Snap to grid**, ticked while it is on, after App theme and before the panels: saved in the item, on for a new one, undoable, and **Alt** while dragging skips it.
- **Help.** Ends with a separator and **About <App name>**.

## Retired names

Names from before the renames. They may appear only where old work is read or moved across: on a line that says `before the rename`, or names an `old` or `OLD` value, or just below such a line (up to five lines).

| Old | New |
|---|---|
| `data-ui-theme` | `data-app-theme` |
| `dataset.uiTheme` | `dataset.appTheme` |
| `data-skin` | `data-app-theme` |
| `dataset.skin` | `dataset.appTheme` |
| `DiagramEditor` | `DiagramStudio` |
| `FineLine` | `DocumentStudio` |
| `fine-line-editor` | `my-document-studio` |
| `fine-line-notebook` | `notebook-studio` |
| `diagram-editor.html` | `my-diagram-studio.html` |
| `myDiagramer` | `my-diagram-studio` |
| `myMindMapper` | `my-mind-map-studio` |
| `de-recent` | `diagram-studio.recent` |
