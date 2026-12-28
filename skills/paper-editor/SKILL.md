---
name: paper-editor
description: Make or update an Overleaf-like editing page (a claude.ai artifact) for a LaTeX paper - from a paper folder or Overleaf export, or new from a conference template (ACL/ARR, NeurIPS, ICML, ICLR, CVPR, AAAI, COLM). Use when someone wants to edit, comment on or share a paper as a page, start a paper from a conference template, or bring the page's text back to local files.
---

# Paper editor

One paper = one artifact, private to the person who makes it. Its page shows the text on the left and the PDF on the right, and **builds the PDF itself in the browser**: no Claude, no LaTeX installation and no outside service is needed after the setup.

The folder of this plugin is two levels above this file. `P` below = that folder.

## Rules
- The text and PDF of a paper stay in the person's own artifact. Never send them to any other service.
- Never change sharing; the person shares the page with claude.ai's Share button. Say so at the end.
- Do not edit the conference style files.
- AAAI returns papers that load hyperref, geometry, float, titlesec, multicol, wrapfig, setspace, ulem or other font packages, or that use \newpage or \nocopyright. Do not add them to an AAAI paper; name them when an imported paper has them.

## Make a page
Needs the claude.ai artifact tools `publish_files`, `declare_capabilities`, `upload_asset` (artifact connector). If they are missing, say so and stop.

1. Prepare the files (Python 3.8+, nothing to install). OUT = a new folder inside the folder this session works in (or its scratchpad): the upload tools read files only there. Keep it out of git (add it to `.git/info/exclude`).
   - from a template: `python3 P/tools/pack.py templates`, then `python3 P/tools/pack.py new OUT --template neurips --title "..."`
   - from an existing paper: `python3 P/tools/pack.py import OUT --from PAPER_DIR [--main main.tex] [--venue neurips]` (`--venue` = page limit shown on the page)
   Tell the person every line that starts with `!`. The script stops for biblatex: natbib + BibTeX only.
2. `publish_files` with every file of `OUT/site` (as = path below `site`), title = the `TITLE` line, icon "paper". Note slug and version.
3. `declare_capabilities` with exactly:
   ```json
   {"assets":{},"comments":{"composer_only":true,"customAnchors":true},"downloads":{},"sample":{},"room":{},"user":{"scopes":["profile"]},"db":{"rules":[{"path":"","read":"admin","write":"admin"},{"path":"suggest","read":"view","write":"admin"},{"path":"suggest/{self}","read":"view","write":"interact"},{"path":"notes","read":"view","write":"admin"},{"path":"notes/{self}","read":"view","write":"interact"},{"path":"decided","read":"view","write":"admin"},{"path":"head","read":"view","write":"admin"}]}}
   ```
4. `upload_asset` with every file of the `UPLOAD` line (about 29 MB in all).
5. `python3 P/tools/pack.py engine OUT wasm=/_blob/ID fmt=... tex=... paper=... [tikz=...]` with the returned urls, then `publish_files` with `OUT/site/engine.json` as `engine.json` (base_version = the live version).
6. Give the link. The first person with edit rights who opens it starts the first build (some seconds, longer the first time because of the download). If the page then shows a LaTeX error, fix `OUT/source` with the person's agreement, make a fresh OUT with `import`, upload the new `paper.json`, and repeat step 5.

## What the page does by itself
Edit paragraphs or the whole LaTeX; Enter splits a paragraph or list item, Backspace at its start (or Delete at its end) joins it with its neighbour, also over a figure or table; `+ Paragraph` in the tools of any block, or Enter in a heading or caption, starts a new paragraph below it; citations can be copied, cut and pasted, become one citation when pasted next to another, and can be taken apart again in their window; grammar suggestions by Claude Sonnet ("Grammar"): start by themselves when an editor opens the page (claude.ai asks that person first, and it counts towards their own Claude usage; can be switched off), sentence by sentence without formulas, citations and LaTeX commands; only mistakes are marked (blue), and nothing changes without Accept; after the sentences, whole paragraphs are read once for what is unclear, inconsistent, repeated or superfluous (purple, only where needed, own switch); kept in the page's database, `gram/<paragraph>`, for everybody who can edit, so only new and changed sentences are checked; marks in the paragraph view only; undo and redo step by step (Ctrl+Z, only the person's own changes, until the page is closed); find and replace (Ctrl+F, Ctrl+H; not in formulas, citations, author names or separate table files); open where the person was last time; drag the bar between text and PDF, or fold the text away (remembered in the person's browser); list of sections at the side (button Sections, on windows wider than 1100 px); enlarge the PDF (Ctrl or ⌘ + wheel, − / + and the menu above it) or one figure (button Enlarge, or the button on the figure in the PDF; wheel, click and drag inside); rest the mouse on a number or citation, in the text or the PDF, to see what it points to, click a number to go there, Back or Alt+Left to return; type `@` in a paragraph (or `\ref{`, `\cite{` in the LaTeX) to insert a citation or number the way this paper writes them; select words in the text, the LaTeX or the PDF and press Comment (or the button Comment above a paragraph for the sentence, a figure or a table); comments are kept by the page in its database (`notes`), always marked in the text, the LaTeX and the PDF, and stand in a column beside the text at the height of their words (button Comments hides it; then, and on narrow windows, a small button beside the words opens the card); Enter sends, Shift+Enter starts a line, ✓ resolves; own ones can be edited and deleted; resolved ones are in the list Resolved. They send no notification. claude.ai's own comment mode still works beside this, but its comments are shown only while that mode is on; cite and add references; upload figures (Files); suggest and accept changes; who is online; history; download PDF and source; a preview of the PDF that follows the typing and is seen only by the person who types (switch "Auto preview" above the PDF); "Sync to PDF" for everyone; "Checks" before a submission (page limit, text over the edge, missing references, TODOs, author names, forbidden packages). People without edit rights read, comment and suggest.

## Work on the text with Claude later
**The page is the newest copy, not OUT/source.** Read `head/now` with `db_get`; if it exists, `versions/<vid>` holds `tex` (main.tex) and `bibfile/<bib>` the references (when `bib` is set; else `source/references.bib`). To propose a change, write the paragraph as an edit: `db_write` set `edits/<block id>` = `{"base": <text now>, "tex": <new text>, "kind": "para", "at": <ISO time>}`; the person sees it marked and presses Sync. Block ids and positions are in `versions/<vid>.blocks` = [id, kind, start, length].

## Update the page code
After an update of this plugin: `publish_files` with the files of `P/page` except `index.html` (its title belongs to the paper; keep the live title when replacing it). Never overwrite `engine.json`. Pages made before 0.8.0 need the two `notes` rules of step 3 for comments, pages made before 0.9.0 need `"sample":{}` for the grammar suggestions (without it the button stays hidden): `read_declaration`, add them, `declare_capabilities` with the whole declaration, then publish the files. `content.json` keeps its values; pages made before 0.3.0 get the conference rules of "Checks" by adding `total`, `need` and `forbid` from the template's `template.json`.

## Limits
- pdfLaTeX with BibTeX; no biber, XeLaTeX or shell commands. Packages outside `P/engine/tex.json` give an error that names the package; a missing `.sty` can be uploaded in the page (Files).
- Only the owner and editors of the same organization can store a PDF; editors invited from outside cannot sync.
- One build stores the PDF and its data (a few MB) of 1 GB per artifact.
- "Checks" is the page's own; it does not replace the official format checker of a conference or its instructions, and it does not look references up in public records.
