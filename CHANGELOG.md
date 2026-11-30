# Changelog

## Unreleased

- The three studios (vendor/) keep Export when opened from a document, so a figure can be saved as PNG (or SVG, draw.io) from inside Document Studio; Diagram Studio also takes a typed W and H for several selected shapes. Contract: a new Exports rule, the same exports on its own and inside Document Studio, PNG and SVG in every studio, draw.io before PNG before SVG; menuProblems checks it in both modes and studioContract exports a real PNG inside a host frame (a.exportPng).
- Data Model Studio (vendor/): View, Snap to grid, and the + on a table's edge adds a related entity when dragged into open space. Contract: every studio now has Snap to grid.
- Mind Map Studio (vendor/): topics can be placed freely (a topic dragged far into open space used to vanish and jump back), the + beside a topic drags out a new subtopic to where it is let go, and View, Snap to grid. t61 checks them inside the document.
- Contract: View, Snap to grid, in the studios that place things freely (Diagram Studio, Mind Map Studio), sits after App theme and before the panels; menuProblems checks it and t65 checks that check.
- New, Open, Save, Save as, Undo, Redo, Help, the App theme palette and the three cell alignments use Diagram Studio's line icons (src/icons/), the same drawings as the studios. Contract: no Phosphor icon may be left in a studio's interface (phosphorInUi), and Document Studio's icons for the studios' commands must match theirs (iconsDiffer).
- Contract: the studios' toolbars must look like Diagram Studio's (flat, 30 px buttons, its line icons); the shared tools' icons are the masters in contract.mjs (TOOL_ICONS) and every studio's must match them.
- The three studios carried in vendor/ share one toolbar and menu pattern: the same interface font, the zoom, style, Screenshot (camera icon only), Export, Cancel and Done group at the right, and the same File, Edit, View and Help menus. See the studios' changelogs.
- Contract: a new section, Toolbar and menus, in EMBED-PROTOCOL.md, with checks in contract.mjs (toolbarProblems, menuProblems, uiFontProblems). Each studio checks its toolbar, menus and interface font against it on its own and inside Document Studio; Document Studio checks its own interface font. The earlier checks compared each app only with itself, so drift between the apps went unnoticed.

## 1.0.0 (30 November 2026)

First release. Two offline, single-file programs built from one source:

- **Document Studio** (`my-document-studio.html`): open, write and save one HTML document at a time, WYSIWYG.
- **Notebook Studio** (`my-notebook-studio.html`): the same editor with an explorer panel that turns a folder on disk into a notebook of pages, with history, trash, sorting and favourites, and editors for Markdown and for plain text, data and code files.

What they do:

- Write documents in one of seven document themes (Blueprint, Drafting, Swiss, Field notes, Editorial, Nord, Coastal); what you see while editing is what the saved page looks like. An app theme sets the look of the editor's own controls.
- Headings, lists, checklists, Q&A lists, boxes for the reader, code blocks, pills, ID tags, links, emoji, dividers and an index built from the headings, with folding sections while editing.
- Tables and fancy tables: add, delete, merge and split rows and columns, header and sub header rows and columns, column widths by dragging, cell selection, cell colours, alignment, spacing, padding, borders and corners, and spreadsheet-style pasting of cells.
- Diagrams, data models and mind maps drawn in the built-in Diagram Studio, Data Model Studio and Mind Map Studio, placed in the page as searchable SVG with their source kept beside them, so they open again whole. A new one starts in the document's theme and follows it.
- Pictures, Mermaid flowcharts and diagrams drawn with HTML boxes on pages from elsewhere can be made into editable diagrams.
- Notes in the margin, Inspect formatting, Show blocks, Copy format, Clear format and Repeat last toolbar command.
- Saves one self-contained, plain-ASCII HTML page that opens in any browser, holds no script and allows none. Nothing is loaded from the network, and a Content Security Policy runs only the editor's own scripts.
