# Paper editor

An Overleaf-like page for a LaTeX paper, as a private artifact on claude.ai. Text on the left, PDF on the right; click a sentence on one side to find it on the other. The PDF follows what you type as a preview that only you see; "Sync to PDF" makes it the PDF for everyone. The bar between text and PDF can be dragged, and the text can be folded away to read only the PDF. Insert puts a figure, table, formula or heading below the paragraph; a picture can also be pasted or dropped into the text, and cells copied from a spreadsheet become a table. The list of sections stays at the side, with a dot where a section has changes that are not in the PDF yet. Drag a heading in it and the whole section moves there, with its subsections and figures. The PDF can be enlarged (Ctrl + wheel at the mouse, buttons, whole page, fit width), and a figure opens in a window of its own. Rest the mouse on “Figure 5” or a citation to see the figure or the reference; click the number to go there and press Back to return. Type `@` in the text to insert a citation or the number of a figure, table, section or formula. Select words in the text, in the LaTeX or in the PDF and comment on them; the comments stand in a column beside the text, at the height of their words, for everyone and all the time: answer, resolve, open again. They are marked in the text, the LaTeX and the PDF. Select words and press Explain: Claude explains them beside the text and, where needed, reads the papers cited there; only you see it, unless you make it a comment. Footnotes go in at the cursor. Undo and redo work step by step across paragraphs, find and replace covers the whole paper without touching commands or citations, and the page opens where you left it. The bar at the top stays one line: in a narrow window, what does not fit goes into its ⋯ menu. "Checks" looks for problems before a submission: page limit, text over the edge, missing references and citations, TODOs, author names in an anonymous paper, forbidden packages. Two people can write in the same paragraph: changes of different words go together, and where both changed the same words one version stays in the text and the other stands on a card below it. What could not be saved is kept in your browser and tried again by itself. The PDF is built in your own browser, so nothing of the paper leaves your artifact and you need no LaTeX.

## Install (Claude Code)
```
/plugin install paper-editor --marketplace mynlp/paper-editor
```
Then say, for example:
- "Make an editing page for the paper in ~/papers/my-paper"
- "Start a new ICLR paper called ... as an editing page"

Everybody gets their own page in their own account. Nobody sees another person's paper unless it is shared with claude.ai's Share button.

## Templates
| Name | Style | Pages |
|---|---|---|
| `acl` | ACL / ARR | 8 |
| `neurips` | NeurIPS 2026 | 9 |
| `icml` | ICML 2027 | 8 |
| `iclr` | ICLR 2027 | 9 |
| `cvpr` | CVPR 2027 | 8 |
| `aaai` | AAAI-27 | 7, then 2 of references only |
| `colm` | COLM 2026 | 9 |

The style files are the official ones, unchanged. Check the conference page for a newer version before you submit. To add a conference: a folder in `templates/` with the style files, `main.tex`, `references.bib` and `template.json` (`name`, `note`, `limit` = pages, `after` = headings that end the main text; optional: `total` = pages in all, `need` = [[pattern, name]] of parts that must be there, `forbid` = packages that are not allowed).

## Folders
`page/` the page, `engine/` LaTeX for the browser, `templates/`, `tools/pack.py` makes a page from a paper, `tools/slim.py` makes smaller copies of matplotlib figures for it, `tools/refs.py` collects the cited papers for Explain, `tools/refcheck.py` finds invented or wrong references, `skills/` the instructions for Claude, `tests/` checks in Chrome.

## Contributing
Ideas, bugs and pull requests are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md).

## Licences
pdfTeX in the browser is [SwiftLaTeX](https://github.com/SwiftLaTeX/SwiftLaTeX), unmodified, AGPL-3.0 (`LICENSE`); the page code that runs it is under the same licence. `engine/tex.json` and `tikz.json` hold files of TeX Live and CTAN (newtx, inconsolata, mweights) under their own free licences. The conference style files belong to their authors.
