# Contributing

Everybody in the group can push. Please work on a branch and open a pull request, because `main` is what people install.

```
git clone git@github.com:mynlp/paper-editor.git
cd paper-editor && git switch -c my-change
python3 tests/run.py          # about half a minute, needs only Python and Chrome
```

## Where things are
| Path | What it is |
|---|---|
| `page/index.html`, `app.js` | layout and behaviour of the page: editing, suggestions, history, files, sync |
| `page/build.js` | splits LaTeX into blocks and finds every sentence in the PDF |
| `page/compile.js`, `texworker.js` | run LaTeX in the browser |
| `page/marks.js` | the same words in the text and in the PDF, for selecting on the PDF and marking comments |
| `page/notes.js` | the comments of the page: one database document per person, put together to threads |
| `page/grammar.js` | grammar suggestions and advice for whole paragraphs: the questions to Claude, which answers are let through, and putting an accepted one into the LaTeX |
| `page/refs.js` | what a citation or number points to, and the list that opens after `@` |
| `page/insert.js` | the LaTeX of figures, tables, formulas and headings that the button Insert puts in |
| `page/find.js` | find and replace on the LaTeX behind the text |
| `page/check.js` | the checks before a submission |
| `page/tex.js` | shows LaTeX as text and turns edits back into LaTeX |
| `page/i18n.js` | every text of the page in English, Chinese and Japanese |
| `tools/pack.py` | makes a page folder from a template or a paper |
| `tools/slim.py` | smaller copies of matplotlib figures, compared with the original before they are used |
| `skills/paper-editor/SKILL.md` | what Claude does when somebody asks for a page |
| `templates/` | one folder for each conference |
| `tests/` | `run.py` opens the page in Chrome with a stand-in for claude.ai (`mock.js`); `--only edit` runs one kind of test |

`page/lib.js` has small helpers. `swiftlatexpdftex.js` and `pdf.worker.min.js` are other projects' files: do not change them.

## Common changes
- **A conference:** add `templates/<name>/` with the official style files unchanged, `main.tex`, `references.bib` and `template.json` (`name`, `note`, `limit` = pages, `after` = headings that end the main text; optional: `total` = pages in all, `need` = [[pattern, name]] of parts that must be there, `forbid` = packages that are not allowed). Then `python3 tests/run.py <name>` and add it to the table in `README.md`. Say in the pull request where the files come from.
- **A LaTeX package:** the files are in `engine/tex.json` ({file name: base64}); `tools/make_engine.py` shows how it is made. It is 25 MB and every version stays in the history, so collect several packages into one change.
- **A text in the page:** all three languages in `page/i18n.js`.
- **Your own paper as a test:** `python3 tests/run.py --from ~/papers/my-paper`. Results stay in `tests/out/`, which git ignores.

## Rules
- Never commit an unpublished paper, a PDF of one, or anybody's data. Not in tests, issues or screenshots either.
- The page must not send paper text anywhere outside the artifact.
- `tests/run.py` passes before a merge. It uses a stand-in, so for changes in `app.js` also try a real page on claude.ai.
- Raise `version` in `.claude-plugin/plugin.json` with every change people should get. They update with `claude plugin update paper-editor@paper-editor` and restart Claude Code. Pages that exist already keep their code until someone asks Claude to update them.
