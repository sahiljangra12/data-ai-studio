# Data AI Studio

[Open Data AI Studio](https://sahiljangra12.github.io/data-ai-studio/) · [Sahil Lab](https://sahiljangra12.github.io/)

Upload a table and ask a question. Simple calculations, charts, missing-value checks, model fitting and exports run in the browser. Open Explore to inspect columns or run a statistical analysis. For prediction, review the outcome, available inputs and validation split before fitting a model.

## Research audit (30 Dec 2026, switched off as published)

ReplicAudit's engine inside the studio: check a paper, a replication package or a result of your own, in the browser, without
sending a file. A research alpha: accuracy on real papers has not been measured. `?audit=preview` shows it on one browser,
`?audit=off` ends that. What it does, how it was checked and how to take it out: `integration/README.md`.

## Datawise Lab (26 Dec 2026)

An optional page for the 29 lessons of [Datawise](https://learn.sahillab.com/): Learn, Practice and
Research with the real data of each lesson. All numbers are calculated on the device, no AI is asked. The rest of the studio
is unchanged. What was added, how it was checked and how to take it out: `DATAWISE_LAB.md`.

## Several files, more methods, repositories (27 Dec 2026)

**Several files in one project.** `files.js` keeps the list of tables and documents; `combine.js` (pure functions, no page) merges, appends, groups, compares and reshapes.
Before a merge the key is checked: matches, repeats, empty keys, numbers against text, leading zeros, and the rows that would come out. A many-to-many
merge stops and runs only after "merge anyway". A result is always a new table; the files opened are never changed. The list is saved with the project (up to 3 million cells).
SQL sees every table by name. Checked against pandas by `check_combine.py`, and by `check_files.mjs` and `test_files.py`.

**Thirty more methods.** `methods2.py` holds the calculations (loaded into the same module as `methods.py`), `methods-more.js` the wording. Each result is worked out a second way before it is marked as checked.
Methods the studio does not have (synthetic control, Granger, cointegration, VAR, SEM, latent classes, Tobit, Heckman, zero-inflated, GARCH, Bayesian, causal forest, GEE,
competing risks, CFA, SVM and neural models, dynamic panels) are said to be missing and nothing else is run in their place. Checked by `check_methods2.py`, `check_more_methods.mjs`, `test_more_methods.py`.

**GitHub and data links.** `repo.js` reads a public repository or a link to a data file: it lists the data, scripts and documents, opens data as project tables and loads scripts into the console.
No script runs until the person presses Run. Checked by `check_repo.mjs` and `test_repo.py` (against a stand-in for GitHub).

**Speed.** `tableFrom` in `analyse.js` reads each column once, remembers repeated cells and gives the page a turn between columns, so a million rows no longer freeze the page.

**Longer conversations.** Remarks between analyses ("explain it simply", "the same in Stata", "only the significant variables") keep the last model, whichever table is in use (`test_context.py`).

**A chat, not separate questions.** `talk.js` gives a short reply its whole meaning from what was said before ("now by borough", "what about men?", "in 2020?", "plot it") and the answer
says how it was read. "Yes", "do it", "you decide" and "do everything by yourself" carry out the next step instead of asking. The cloud AI is told the conversation, answers from the device
included; values that are not in the shared column summaries go as marks (@v1) that the page turns back, and nothing said while the cloud was off is sent. Checked by `check_talk.mjs` and `test_talk.py`.

**Exports.** Parquet was added (pyarrow, in the browser). Text cells that a spreadsheet would run as a formula are made harmless in CSV and tab-separated files; CSV files inside the analysis package are not guarded yet.

## The Intelligence Engine (24 Dec 2026)

`assets/intel.js`. With a table open, a general question is answered as one and nothing about the table is sent. Causal designs
can be asked for in words: "Instrument gdp with rainfall and estimate its effect on emissions", "difference-in-differences of
emissions with treated and post". Models fitted in a chat can be compared ("compare both models") and questioned ("can we
interpret this causally?"). What was found, measured and left undone: `tools/data-ai-studio/INTELLIGENCE.md`.

## How a request is worked (24 Dec 2026)

1. **A file is opened and kept.** Nothing is sent. For a table the chat shows an overview worked out on the device: size, gaps,
   what it may be about (or that the names do not say), a data dictionary and analyses that fit, then asks what to do.
   *Privacy & help → Show an overview when a table opens* turns it off.
2. **The prompt is read by the planner** (`assets/planner.js`). One prompt can hold several jobs, in sentences, commas or a
   numbered list. Each becomes one job, and nothing is dropped: a piece it does not recognise goes to the rest of the studio
   as a question.
3. **Each job gets its tool**: questions and changes to the table, code in Python, R or Stata, an interactive dashboard, a PDF
   report, PowerPoint, Word, LaTeX, a notebook, charts as PNG or SVG, the table as Excel, CSV, JSON or Stata. Documents are made
   last, from everything found before; with nothing found yet, the file is analysed first.
4. **Each result is checked and reported.** A checklist follows the work. At the end it says how many jobs are done, which are
   not and why, and gives the files as buttons (nothing downloads by itself).

In the **Python, R, Stata, Excel and Code chat** tabs a request in plain words becomes code or a formula that **waits for Run**.
Code asked for in the main chat runs at once.

**Figures nobody computed.** Every figure in a cloud AI answer is matched against the calculations, the column summaries and the
question, also when the AI ran no calculation at all. Unmatched figures are sent back to the AI once to be calculated or left
out; any still there are underlined, with a line saying so. The check shows where a figure came from, not that it answers the
question. An average of a column that does not exist is refused instead of being answered with row counts, and "total orders"
counts orders instead of adding up their ID numbers.

Checked by `tools/data-ai-studio/check_planner.mjs` (which jobs a prompt holds) and `browser/test_planner.py` (the work itself).
Limits: the planner reads English by rules, not with a model; dashboards, code and table files need a table, so a document
without one gets a plain "not done".

## Easier to use on every screen (28 Dec 2026, branch `usability`)

The look, the calculations and the cloud service are unchanged. What changed is how the studio is laid out and how fast it answers a press.

- **Phone**: one bar at the foot with five places (Home, Data, Ask AI, Results, More), a one-line header with the size of the table, and sheets that rise from the foot. Held sideways, the bar stands at the left. Every control is at least 44 px to the finger.
- **Computer**: navigation, conversation (35 to 40 %) and workspace. *Layout of this window* shows both, one of them, hides the side panel, fills the screen, or puts everything back. The divider moves by dragging, with the arrow keys, and goes back with a double click; its place is kept.
- **Overview**, in this order: what the data is, its size, what to be careful about, the variables (searchable, each with a menu), analyses to run, the story, then background, distributions and related columns, folded.
- **Table**: a cell cursor (arrow keys, Home, End, Page Up, Page Down), Shift to select, Ctrl or Cmd + C to copy, column widths, frozen columns, a sheet for one row, full screen.
- **Results**: the command that ran, what it says, the numbers, what to be careful with, and what to do next. **Export** is grouped by Document, Data, Image, Code and Complete project; charts save as PNG, SVG, PDF and JPG.
- **A typed Stata command is carried out as written.** `regress y x1 x2, vce(cluster g)` names its columns and options, and no rewording touches it. A part the conversation cannot carry out (`if`, `i.x` on a number, an unknown option) is refused by name and never left out in silence.
- **Your place is kept** for each project apart: the view, the scroll, the table's place and an unsent question. With history switched off none of it is stored.

| File | What it does |
|---|---|
| `docs/assets/boot.js` | What shows before the tools arrive. `stamp_assets.py` writes it into the page and puts its hash in the page's security policy: edit this file, not the copy in `index.html` |
| `docs/assets/handy.css` | Spacing, sizes, touch targets and every width from 320 to 3440 px; loaded last |
| `docs/assets/handy.js` | The place kept for each project, the list of files being read, the first lines of search; the last script |
| `docs/sw.js` | A script or style whose tag is unchanged comes from the saved copy at once; a new page brings its new files, and old copies are cleared |

Scripts carry `defer`, so the browser fetches them side by side; their order is still the order in the page. After any change to a file in
`docs/assets`, run `python3 tools/stamp_assets.py docs/index.html`.

**Tests.** `browser/test_handy.py` (parts: `phone desk home table results words exports pexports place files boot sizes`). `sizes` looks for
text cut off, things covered, sideways scrolling and small targets at each screen size, with `faults.js`. `STUDIO_URL` points a test at another address.

**Going back.** Revert the commit that brought this in. Saved projects open in both versions. One person can use Settings → Earlier layout.

**Limits.** Checked in Chromium, Firefox and WebKitGTK on Linux. Not checked on a real iPhone, iPad or Android phone, with a real on-screen
keyboard, or with a real screen reader. Speed was measured in a lab, not on visitors' devices.

## The look: a glass panel, and very little else (27 Dec 2026)

`docs/assets/launch.css` sits on top of `lab.css` and gives the studio its present look; `lab.css` still holds the layout.

- **The panel** (`lab.js`, "the left panel") floats at the left. Folded, it is a slim pill of icons, each naming itself beside the pointer; the round button on its edge opens and folds it. Open, it shows four places (Home, Projects, Explore, Reports) with the three latest projects as a branch under Projects; Datasets, Analyses, Research history and Datawise Lab wait under More, which opens by itself when one of them is in use. Night mode, the profile and Settings are at the foot. "All projects" slides in a second view with the search and the full list from `history.js`. On a phone it is a drawer.
- **Little on the screen.** Home is a greeting, the question box, three ways to start and the last two projects. The toolbar says a project is saved with a dot, and in words only when it is not.
- **The work is on a solid sheet.** Tables, charts and answers have nothing behind them.
- **Dots, no pictures** (`docs/assets/dots.js`): home has a field of dots that moves very slowly; each page has one small still drawing in dots (folders, a table, scattered points, a fitted line, lines of text, a series, a sample). They show nobody's data. Nothing is drawn behind a project's work, and with reduced motion nothing moves.
- **Dark is the default.** *Settings, Appearance* still offers Light and Match device, and the choice is kept.
- **Going back:** revert the commit that brought the glass panel in.

## The Scientific Glass workspace (24 Dec 2026, branch `studio-next`)

The studio's new layout. The layout from before is still in the same files, and switching back takes one press (see *Going back*).

- **Computer**: navigation, the conversation, and the **Research Canvas** beside it. The canvas holds the overview, the table, charts
  and results, Model Lab, checks, code, the dashboard and the report. The divider can be dragged, or moved with the arrow keys.
- **Phone**: a bottom bar; see *Easier to use on every screen* for the present one.
- **Pages**: Projects, Datasets, Explore, Analyses, Reports, Research history, Settings. They read what this browser has saved. A
  project is a saved chat, so chats from before are there as projects.

| File in `docs/assets` | What it does |
|---|---|
| `lab.css` | Colours, glass and solid materials, every size from 320 to 2560 px, reduced motion, reduced transparency, high contrast, print |
| `lab.js` | The shell: navigation, toolbar, menus, dialogs, search (Ctrl or Cmd + K), addresses such as `#/projects`, retry and offline messages |
| `canvas.js` | The Research Canvas: versions of the table, fingerprints, running an analysis again to compare, model comparison, checks |
| `grid.js` | The table: only the rows on screen are drawn; sort, filter, search, column details |
| `story.js` | About this data, the first part of Overview: its context and its story, counted from the rows; what the file does not say; the background a person adds |
| `papers.js` | Report Studio: edit a report's sections; PDF, Word, LaTeX, Markdown, print |
| `pages.js` | Home and the pages |

**One press away.** The canvas shows the views used most (Overview, Data, Results, Model Lab, Verify, Report); every other one is under
**More**, by name (Spreadsheet, SQL, Python, R, Stata, SPSS, Dashboard and so on). Where the conversation is out of sight, a question
box leads back to it. On a phone an opened table shows its size and four things to run. `/` goes to the question box, Ctrl or
Cmd + K searches everything.

**Materials.** The glass is CSS blur and tint. It is not Apple's native Liquid Glass, which web pages cannot use. Tables, charts, code
and reports sit on solid panels so that they stay readable.

**What stays the same.** The question engine, planner, checks, cloud AI service and saved data. The layout calls no new service and
adds no paid dependency. New keys in this browser's storage: `studio-shell`, `studio-projects-meta-v1`, `studio-reports-v1`,
`studio-lab-chat`, `studio-lab-canvas`.

**Going back.**

- One person: Settings → Earlier layout → Switch. To return: Privacy & help → Use the new layout.
- Everyone, after a merge: `git revert -m 1 <merge commit>`, then push. The last commit before this work is `1d9cf19`.

**Tests.** `browser/test_lab.py` covers this layout. Give it part names to run only those (`test_lab.py phone keyboard`). The older
tests run on the earlier layout; `STUDIO_SHELL=lab` runs them on the new one, though those that press the earlier layout's own
buttons will not find them.

**Limits.** Tested in Chrome only. Safari, Firefox, a real phone, a real foldable and a real screen reader have not been tried. Only
the browser's own calculations work offline, after a first visit. Projects live in one browser and do not sync.

## What a message means in the conversation (24 Dec 2026)

Before any word rule looks for columns, `docs/assets/understand.js` reads the message against the conversation so far. It
is rules only, sends nothing and returns null when unsure, so an ordinary question is answered exactly as before.

| Said | Done |
|---|---|
| "Add age as a control", "Remove that variable", "use female instead of age", "same model clustered by region" | the last model is changed and fitted again; the table is never touched |
| "Compare both models", "Compare the first model with the last one" | the figures each gave, then a fair test on the rows they share (F test when one contains the other, AIC otherwise) |
| "Explain the second result", "What did I ask first?", "Continue from where we stopped" | the earlier answer in plain words, or a recap |
| "Run the same analysis on this file", "Use the previous dataset" | the earlier file's questions asked again of this one, or the earlier chat reopened |
| "Make the previous graph better", "sort it from low to high" | the last chart redrawn: the finding as title, values written on it, 95% intervals for averages |
| "Give me the R code for that", "Export everything" | the code of the last answer; report, data, notebook and charts as files |
| "What is Bayes' rule?" with a table open | answered as a general question; nothing about the file goes with it |

Models live in the saved chat by column name, so all of this works after a reload. "Remove age" means the model only when
the last answer was a model and age is in it; otherwise it still means the column.

- **One right number first.** `TableQuick.facts` (quick.js) answers questions with one reading before looser rules can
  take them: several statistics of one column, complete rows, counts for each value, two coded groups, `summarize`, `tabulate`.
- **Every ordinary regression is worked out twice**: by statsmodels and by the page's own routine (`Checker.refit`), which
  share no code. If they differ the answer says so and is not called checked. Fixed effects, logit and probit
  have a second routine too.
- **Private documents are not sent without a yes.** `privacy.js` looks, on the device, for identity, card and account
  numbers, keys, dates of birth, medical records, a confidential marking or a résumé. If it finds one, the studio asks once
  per file before the text goes to a cloud AI. It can miss things, and it is not a claim of legal compliance.

Checks: `check_understand.mjs`, `check_privacy.mjs`, and `browser/test_acceptance.py` (the 16 acceptance tests, with
figures from pandas and statsmodels).

## Research work (24 Dec 2026)

- **Everyday questions read whole** (`assets/asks.js`): "average fare for cash trips", "how many trips went from Queens to
  Manhattan", "what did the USA spend in 2019". Every word has to be a column, a value in the table, a number with its
  comparison, a statistic, or a word that adds nothing. One word left over and it says nothing, so the older rules or the cloud
  AI take the question. The answer always names the rows and the column it used. When an older rule answers and skips a word,
  the answer says which. Checked by `check_asks.mjs`.
- **A second look before "please reword"** (`chat.js`, `Asks.misfit`): when the reader on the device can only ask back, skips part
  of the question, or gives an answer of the wrong shape (three animals when five were asked for, the highest value when the
  biggest increase was asked for, a yearly line for "per day"), and cloud AI is on, the question goes to the cloud AI with the
  column summaries, never the rows. If the cloud cannot help, the reader's answer stands. With cloud AI off, nothing is sent.
  A short pause after a busy spell is waited out instead of refusing the next question.
  The cloud AI is also told which years the table holds, and a year it names that the table does not have is sent back once to be
  corrected, then marked if it is still there.
- **Methods** (`assets/methods.js` reads the request, `assets/methods.py` does the work in Pyodide): instrumental variables,
  difference-in-differences, matching, bootstrap, k-means, PCA, cross-validated prediction (linear, lasso, ridge, elastic net,
  forest; ROC, precision-recall, confusion matrix, what it leans on), missing-data patterns, robustness, assumption checks and
  violin plots. A missing piece is asked for in one question. "Plan an analysis of whether X affects Y" writes the plan and runs
  nothing until **Run this plan**. Checked by `check_methods.py` (linearmodels, statsmodels, scikit-learn), `check_requests.mjs`
  and `browser/test_methods.py`.
- **Sahil Lab Scientific Verification Engine** (`assets/verify.js`): each model or method carries a report. *Verified* needs a
  second calculation by other code that agrees; otherwise it says partly verified or not verified. It is a check of the
  arithmetic and the setup, not proof that the design is right.
- **Versions** (`assets/versions.js`): the file as opened is version 1 and is never written over; each change makes a new one.
  "Show the versions", "What changed since the original?", "Restore the original". Goals, questions and hypotheses are kept.
- **Research package**: "Export everything" adds one zip with the original file, the current table, every version, dictionary,
  report, figures (SVG, PNG), tables (CSV, LaTeX), `analysis.py` and a notebook that load the version each result was made
  with, library versions, seeds, and the checks. `browser/test_project.py` runs the exported code outside the studio.
- **Several documents**: "What is the name in both files?", "Compare both reports". Each part keeps the name of its file.
- **Orders hidden in a file**: sentences written to steer an AI are taken out of what is sent (`Privacy.defuse`) and the person is
  told. It knows common wordings only.
- **Content policy**: a Content-Security-Policy in `index.html` stops scripts put into the page and pictures that carry data to
  another address. Connections to any https address stay allowed, because the studio opens data links people give it. After
  changing the inline script in `index.html`, update its `sha256-` value there.

## The Intelligence Workspace (22 Dec 2026)

The earlier layout, still included: `assets/os.css` and `assets/os.js`, loaded last, over the same modules as before.
Nothing in this layer answers a question or computes a number, and it makes no network request.

- **Home**: `assets/orb.js` draws a glass sphere with the studio's mark inside it and the dotted data waves passing through
  (one WebGL shader; the mark is drawn from its outline at 2048 px, so it is sharp on a 4K screen). The orb follows the
  work: idle, thinking, analysing, done, error. It stops when out of sight or when less motion is asked for; without WebGL
  the earlier waves and mark stay. Quick actions that need data open a file first, then go where they say.
- **With a file open**: Workspace (tools and variables; folds and resizes), the canvas, and AI Analyst, with one floating
  command bar (Ctrl or Cmd + K). Consoles, the sheet, SQL and dashboards end above the bar.
- **Plain requests** (`assets/plain.js`): what a person asks for is what is done. Changes to the table (delete, rename,
  sort, remove duplicates, fill, keep or delete rows) with Undo; rows by a condition; shares, pie charts, box plots, top N;
  one year against another; follow-ups on the last result. A request is taken only when every word in it is accounted for.
- **Explore and Models** (`assets/discover.js`, `assets/discover.css`): two tabs of the data pane. Explore: linked
  distributions, what stands out, any pair of variables, a correlation matrix, gaps and outliers. Models: a linear
  regression built by pressing predictors, HC3 errors, diagnostics and a cross-validated comparison. Computed in the page;
  tables over 30,000 rows are thinned evenly and it says so. Checked against statsmodels and SciPy by
  `tools/data-ai-studio/check_discover.mjs`.
- **Phones**: the question box sits at the foot of the screen. With a file open, a button in the header opens the menu (Home, Data, Explore, Models, Analyst).
- **Materials**: clear glass (command bar, phone navigation), frosted glass (panels, menus, dialogs), solid (tables, charts,
  code, reports). The bent rim is Chromium only; other browsers get blurred glass, and reduced transparency gets solid panels.

Checked by `tools/data-ai-studio/browser/test_os.py`.

Motion (`assets/motion.css`, `assets/motion.js`): movements last 300 ms or less, grow from where the finger was, can be turned round half-way, and are off for people who ask for less motion. One blue button at a time; 44 px targets on touch. Checked by `test_motion.py`.

Suggestions for a document (`assets/docsuggest.js`) are made from the document: what it is comes from how it is built, and each question names a term, section or topic found in it. Checked by `test_doc_suggest.py`.

## Working with a table

- Paste spreadsheet cells into an empty question box on the home screen. Check the table and press Ctrl+Enter or Cmd+Enter to open it. **Try sample data** opens the included shop sales CSV. **Resume** reopens your latest saved conversation when chat saving is on.
- Type `@` in a question, then part of a column name. Click a match or use the arrow keys and Enter. You can also insert a name from an expanded column in Explore.
- **View rows** opens a searchable preview. Search and **Missing only** filter the preview together. Row numbers still refer to the original table. Questions and table exports use the whole table.
- In a narrow Explore panel, **More** opens Dashboard, SQL, Stata/R/Python and Projects. The **Analysis** menu lists the methods that fit your columns. Open **Suggested analyses** to compute suggestions.

## Cloud AI

Cloud AI is on by default and used only when a question needs it; **Privacy & help** turns it off. Opening a file sends nothing.
For a table, a question that needs the cloud sends the question, column names, statistics, common category labels and results
worked out on the device, never the rows. For a document it sends the text (all of a short one, the opening and the matching
passages of a long one); for a picture, the picture. A small group can reveal a single value, so avoid sensitive data. Requests
go through one Netlify function to free AI services in turn (Groq first), and to Claude only when all of them fail. When none
answers, the on-device tools still work.

## Local tools

Explore → **SQL** runs SQL on the open table (called `data`) with DuckDB inside the browser, and can join it to other CSV, TSV, Parquet or JSON files added beside it. SQL can also be typed straight into the chat (`sql: SELECT …`). Nothing is uploaded.

Tables can be exported as CSV, Excel and other formats. Text documents and optical character recognition use the local reader. A document is also read for **meaning search** (`embed.js`, `embed-worker.js`, `vendor/embed/`): its sentences become vectors with a small embedding model (all-MiniLM-L6-v2, 23 MB, run by ONNX Runtime WebAssembly with the studio's own WordPiece tokenizer, served from this site and loaded in the background when a document opens), so "How much will I be paid?" finds "an hourly position at a rate of…" though they share no words. Keyword search still runs beside it and is the fallback. Without an AI model a document chat still answers plainly (chat.js, `builtinDoc`): greetings get a greeting; a summary is the document's own key sentences, with who a letter is from and to; dates, amounts and other figures are listed with their sentences; "what do I need to do" lists the sentences that ask for something; the suggested questions follow the kind of document (letter, paper, agreement, invoice, résumé). For an external literature search, use Research without a file. The optional on-device model uses a separate download.

## Layout

| Path | What |
|---|---|
| `index.html` | The page: the studio (greeting, glass composer, starters, chat) and the deeper analysis |
| `assets/chat.js` | The chat: document readers, the tools, the three brains, pictures, saving, the window |
| `manifest.webmanifest`, `sw.js`, `img/app-*.png` | Installing it as an app: the manifest, a service worker (network first for the page, saved copies of the Python engine), and the app icons |
| `fonts/inter-latin-*.woff2` | Inter, the interface font (SIL Open Font License, `fonts/Inter-OFL.txt`) |
| `assets/history.js` | The sidebar and saved chats. A chat is kept in the browser's IndexedDB with its file (up to 60 MB) once its first question is answered; the 40 most recent are kept. Opening one reads the file again and replays each answer's steps (the same tools and Python code), so charts, tables and table changes come back without any AI call |
| `assets/pyengine.js`, `assets/py-worker.js`, `assets/engine.py` | The Python analysis engine: the page's side, the worker, and the Python that checks and runs the code |
| `assets/analyse.js` | Reading a table, the column profile and the nine analysis tools |
| `assets/sql.js`, `assets/sql.css`, `vendor/duckdb/` | SQL on the device with DuckDB (WebAssembly): Explore → SQL (an editor, example queries made from the table's columns, results to CSV or Excel or opened as a new table) and SQL typed in the chat (`sql: …` or a bare `SELECT …`). The open table is `data`, with its columns typed as the studio read them; **+ Add a table** puts a CSV, TSV, Parquet or JSON file beside it, read by DuckDB itself, to join with `data`. Reading statements only, one at a time; never files on the internet. The engine (about 36 MB) downloads the first time SQL is used and is then kept by the browser |
| `assets/ocr.js`, `vendor/tesseract/` | Text in pictures and scanned PDFs, read on the device with Tesseract (OCR): a photo or screenshot becomes a document you can ask about, see in full or save; a picture of a table becomes data; a scanned PDF is read page by page (up to 40 pages). English and the browser's own languages are read by default; 15 languages in all (Hindi, Marathi, Bengali, Gujarati, Punjabi, Tamil, Telugu, Urdu, Spanish, French, German, Portuguese, Arabic, Chinese, Japanese), each loaded only when needed. Used when there is no hosted AI to look at the picture |
| `assets/own-model.js`, `model/scorecard.json` | Sahil Lab Data AI, the studio's own model: reads its exam results, adds published versions to the on-device models, and says which questions it may answer. The scorecard is written by the training pipeline (`tools/sahil-lab-data-ai/`) |
| `assets/report.js`, `assets/report.typ`, `assets/report.css`, `vendor/typst/`, `img/sahil-lab-logo-ink.png` | Reports: **Save → Report** typesets the table and the conversation as a PDF with Typst, in the browser, in the style of a LaTeX article (New Computer Modern, title block and abstract, numbered sections, booktabs tables, numbered and captioned figures and tables, an appendix with the SQL, Python and steps behind each answer). Title, authors, affiliation, abstract, keywords, paper size and sections are editable, as is the Typst source; the source downloads as one self-contained `.typ` file. Charts are redrawn for print (white, the report's font). `report.typ` is the template |
| `assets/vl.js`, `assets/vl.css`, `vendor/vega/` | Charts with Vega-Lite. Every line, bar, histogram and scatter chart is drawn at once by `charts.js`, then redrawn with Vega-Lite as soon as it has loaded: a readout on hover, zoom and pan on line and scatter charts, PNG and SVG saving for every chart (bar charts included), and the page's colours in light and dark. If Vega-Lite cannot load, the first drawing stays |
| `assets/brain-local.js`, `vendor/wllama/` | The on-device model. With WebGPU it runs on the graphics chip through WebLLM; without it (many phones, older laptops, some Safari versions) a GGUF copy of the same model runs on the processor through wllama (llama.cpp in WebAssembly): slower, still private. Only models with a GGUF copy are offered there: Qwen2.5 0.5B and 1.5B, and Sahil Lab Data AI once its training run has published one (`gguf_url` in the scorecard) |
| `assets/readers.js`, `stats.js`, `charts.js`, `brain-local.js`, `core.js` | File readers, statistics, charts, the on-device model, small helpers (from Open Data Company) |
| `assets/formula.js`, `assets/sheet.js`, `assets/sheet.css` | Explore → **Sheet**: a spreadsheet over the open table. Cells can be typed over or given formulas in Excel's language (over 100 functions: SUM, SUMIFS, COUNTIFS, VLOOKUP, XLOOKUP, INDEX, MATCH, IF, IFERROR, TEXT, dates, statistics…), with cells as A1 and columns also by name (`=[price]*[units]`). Rows count from the first data row. A formula is kept as a tree with relative references, so Fill down over a whole column stores one formula for the column and a 500,000-row table stays quick; only rows on screen are drawn. Add, rename and delete columns and rows, sort, a filter box per column (`>100`, `=East`, `A*`, `empty`), find, copy and paste with Excel and Google Sheets, undo and redo, totals of the selection, a pivot table (rows, columns, value, sum/average/count/median…), CSV and Excel downloads (Excel keeps the formulas), and **Use as the table**, which hands the edited table to the chat, SQL and the other tabs |
| `assets/code.js`, `assets/code.css`, `assets/stata.py`, `vendor/webr/` | Explore → **Stata · R · Python**: a console on the open table. **Stata**: commands and do-files run by stata.py inside the Python engine, with output in Stata's layout: describe, summarize (detail), tabulate (row, col, chi2), list, count, generate, replace, egen, drop, keep, rename, sort, gsort, order, label variable, encode, decode, destring, tostring, recode, collapse, duplicates, sample, preserve/restore, regress (robust, cluster), logit, logistic, probit, poisson, predict, test, ttest, correlate, pwcorr, tabstat, oneway, anova, panel models (xtset; xtreg with fe, re and be; areg; reghdfe with several absorbed sets and clustering, written on numpy and checked against the linearmodels library), histogram, scatter, twoway, line, graph bar/box, display; `by`/`bysort`, `if`, `in`, weights, `i.` factor variables, `x[_n-1]`, Stata's missing-value rules; errors as `r(#)`. Commands that change the data change the open table, with Undo. **R**: real R compiled to WebAssembly (webR 0.6.1, about 47 MB, loaded the first time R is used); the table is the data frame `data`, printed output and plots come back, and "Use data as the table" brings R's `data` back. `install.packages()` fetches from repo.r-wasm.org; nothing else leaves the page. **Python**: pandas on `df` through the same engine as the chat. Scripts open from and save as .do, .R and .py; the log saves as text |
| `assets/dash.js`, `assets/dash.css` | Explore → **Dashboard**: charts built from the columns (bar, line, area, scatter, histogram, pie, heat map, a single number, a summary table), pinned as cards that can be reordered, widened, edited and removed. Clicking a bar, slice, cell or table row filters every other card (cross-filtering), and dragging across a histogram keeps a range; chips and filter boxes show and undo filters. **Suggest** drafts a dashboard from the columns. Kept in this browser per table; exports as one PNG or a standalone HTML page (Vega-Lite from a CDN, data inside the page). Present shows it full screen |
| `assets/formats.js`, `assets/file-worker.js`, `assets/readers.py` | Every other file type, so nobody needs the program that made it. readers.js reads the everyday ones in the page (CSV and other delimited text, Excel and OpenDocument sheets, JSON, Parquet, SPSS, Stata). The rest open in a worker of their own with Python (Pyodide) and readers.py, loading each format's library only when a file needs it: pickle and joblib (in a worker with no internet, with a warning), NumPy, MATLAB, Matrix Market, SQLite and SQL dumps, ORC, Arrow/Feather, Avro, SAS (sas7bdat, xpt), SPSS portable (por), R (rds, rda, RData), HDF5, AnnData (h5ad), NetCDF, FITS, GeoPackage, shapefiles (zipped), GeoJSON, KML/KMZ, GPX, FlatGeobuf, GeoTIFF and other rasters, ESRI grids, FASTA/FASTQ, VCF/BCF, SAM/BAM/CRAM, BED/GFF/GTF, PDB/CIF, XML and RSS, HTML tables, YAML, TOML, iCalendar, OFX/QFX/QBO, EDI, pcap, LAS, EDF, NIfTI, MessagePack, model files (ONNX, safetensors, GGUF, PyTorch, Keras, TFRecord, PMML), BSON, CBOR, DICOM (header and pixel values) and archives (zip, tar, gz, bz2, xz, zst, lz4; the file inside is opened like any other). SAS transport files are read directly in versions 5 and 8. In the page itself: RAR, 7-Zip and other archives (libarchive, WebAssembly) and LAZ point clouds (laz-perf). CSV, JSON-lines and Parquet files over 150 MB are read from the disk by DuckDB without loading them whole: the first 500,000 rows open and SQL sees the whole file as `full_file`. DuckDB databases open through the SQL engine, sound and video in the page (sound as loudness over time), PowerPoint and OpenDocument text as documents. A file with several tables gets a picker beside its name. Access databases (.mdb, .accdb) open in the page with mdb-reader, each table a table. Formats a browser cannot open (JMP, EViews, SPSS .por and a few more) get a plain answer on how to export the data. Sample files for every format are in `tools/data-ai-studio/browser/fixtures/` (remade by `make_fixtures.py`) |
| `assets/site.css`, `assets/studio.css` | Styles: the shared design, and this app's professional look: monochrome, dark by default (the sun button switches to light), sidebar of chats, a message box holding attach, Research, Deep, who answers, voice and send, and a live list of steps while it works |
| `assets/glass.css` | The frosted-glass look, loaded last: a slowly drifting field of icy light (ice blue, lilac, glacier, platinum) behind the app with a fine frost grain, and every surface (sidebar, question box, messages, cards, Explore panels, menus, dialogs) as translucent blurred glass with a bright top edge, in dark and light. `--bg` stays solid because charts read it; anything that sticks while content scrolls under it (table headers, the Explore tab row) gets a near-opaque frost so text never shows through. Phones get lighter glass (no drift, no grain, smaller blur); reduced-transparency settings get solid panels |
| `assets/modes.js`, `assets/modes.css` | Modes: Student, Researcher, Professional, Business. The person picks one on the home screen (four cards) or with the chip in the top bar and beside the question box (one click moves to the next). The choice is kept in this browser. A mode changes only the wording and depth asked of the AI (a short style note added to the question once a mode has been picked); the numbers are computed from the file the same way in every mode. The home screen also shows **Pick up where you left off**: the two most recent files with their last question (drawn by `history.js`) |
| `img/logo.svg`, `img/logo-dark.svg`, `img/icon.svg` | Data AI Studio's own mark (an orbit around rising bars, with one point in orbit) in one colour, for light and dark; it is tinted to the text colour in the page. The tab and app icons are the white mark on a black tile |
| `img/sahil-lab-logo.webp` | The Sahil Lab logo, shown through a CSS mask so the drawing is never altered, only tinted for light or dark |
| `data/` | The two sample tables (the shop sales are made up for the demo; the countries table comes from Open Data Company) |
| `vendor/` | Third-party readers, WebLLM and Pyodide, see `vendor/README.md` |
| `tools/data-ai-studio/` (repository root) | Checks: headless-browser tests against a stand-in service (`bash tools/data-ai-studio/browser/run.sh`) the Python engine under Node (`node tools/data-ai-studio/check_engine.mjs`), libraries in the consoles (`browser/test_libraries.py`, `check_rkit.mjs`), and the file readers against pandas (`python3 tools/data-ai-studio/check_readers.py`). The question bank (`tools/data-ai-studio/eval/bank/`): 62 real public files and 529 questions whose answers were worked out in Python, asked of the real studio and scored; the fast subset runs on every push and the whole bank every Monday against the live site (`.github/workflows/studio-bank.yml`) |

No build step: GitHub Pages serves this folder as it is. The main site's `tools/build_pages.py` does not touch it.

## Learning on the device

`assets/learn.js` lets the studio get better for the person using it without sending anything anywhere. It keeps, in this
browser's storage only (`studio-learn-v1`):

- **Taught words.** "income means the column revenue". From then on "average income by region" is read as "average revenue
  by region" on any table that has that column, and the answer says so. When a table question cannot be answered, or an
  answer gets a thumbs down, a "Teach me" box offers the likeliest word and column by meaning (the on-device search model)
  or lets the person pick both.
- **Thumbs up and down** on answers, and how often each question is asked on tables with the same columns. Liked and
  repeated questions come back first in the suggestions; disliked ones never do.

Everything is listed under **Memory**, where single words or all of it can be erased. No file contents are stored: only
the question text, column names and the rating. Checked by `tools/data-ai-studio/browser/test_learn.py`.

## Doing what was asked, and how charts are drawn

- **The model is picked automatically.** The built-in reader answers first; when a question needs an AI model, cloud AI is
  used without a permission box and the answer says so. It gets the question and column summaries, never the file. The
  switch is under Privacy & help (`studio-cloud-auto`, on unless set to `off`); with it off, the answer offers cloud AI as a choice.
- **The reader reads questions the way people mean them.** An amount (revenue, units, cost) with no "average" is totalled; a
  price or rate is averaged. "by category and channel" uses both groupings (bars side by side, one colour per series).
  "month by month", "weekly", "quarterly", "yearly" set the period.
- **Charts are labelled.** Titles are in plain words ("Total revenue by month"), the value axis is named, bar labels carry
  the group name only (row counts are in the hover readout).
- **Colour.** The eight series colours (`--s1` … `--s8` in `site.css`, light and dark steps of the same hues) pass the
  palette checks used for the site: lightness band, chroma floor, colour-blind separation between neighbours, and contrast
  on the dark surface. One hue for one series; a second grouping gets the next hues in fixed order; magnitude (heat maps)
  uses one blue ramp from light to dark; touching fills are separated by a hairline of the surface colour.
- **Dashboard charts have options** (More options in the builder): sort, top N, group dates by day to year, series stacked,
  side by side or as shares of 100%, a colour for single-series charts, size, and value labels.
- **Reports hold findings, not the conversation.** Small talk, unanswered questions, answers with no figure or chart, and
  earlier repeats of a question start unticked; section headings are the finding ("Total sales by month"), not the question.

## Checking a regression before it is trusted

`assets/checker.js` (with `checker.css`) checks every regression in the chat and adds one line under the answer, such as
"Checked by code and a second AI · 1 thing to know". The line opens to show what was found.

- **Code checks** run in the page, always, at no cost: figures in the words against the results, direction and
  significance said rightly, rows used and left out, columns asked for but missing, rows per estimate, overlapping
  predictors, a yes/no outcome in a straight-line model, ID columns, uneven scatter, and wording that claims a cause.
- **A second reader**: one request to the free cloud AI, which has not seen the conversation. It gets the question, column
  names, the command and the results; never a row. No retries, and the same analysis again reuses its reply. If it is
  busy, cloud AI is switched off, or it wrote the answer itself, the line says "Checked by code" only. A reply holding a
  figure that is not in the results is ignored.
- **What is corrected**: only the wording, once, and the line says so. A different model is offered as a button.

It does not prove an answer right. On 20 planted mistakes the code checks find 18; the other two (outcome and predictor
reversed, advice the model cannot support) need judgement. Checked by `tools/data-ai-studio/check_checker.mjs` and
`tools/data-ai-studio/browser/test_checker.py`, where the second reader is a stand-in.

## Sharing an analysis as a link

`assets/share.js` adds **Save → Link**. The link's fragment (after `#s=`, which browsers never send to a server) carries the
questions asked of the open table and its dashboard, compressed with the browser's own deflate. Nothing is uploaded.

- **Questions and dashboard** (the default): the reader opens their own copy of the file, sees the questions, and runs them
  with one tap. The dashboard is restored for that table.
- **Include the data**: offered only when the whole table fits in about 7,000 characters of link; then the link opens the
  table, reruns the questions and restores the dashboard anywhere.

A link can be written by anyone, so its contents are treated as data: SQL and code questions are never carried or run,
only known dashboard fields are kept, questions are shown before they run on the reader's file, and a link that cannot be
read does nothing. Checked by `tools/data-ai-studio/browser/test_share.py`.

## Running script files

A `.py`, `.ipynb`, `.R` or `.do` file opened while a table is open is run on that table in the code console (Explore →
Stata · R · Python), not only read. For Python:

- `matplotlib` is available (vendored wheels: matplotlib, contourpy, cycler, fonttools, kiwisolver). Figures left open, or
  shown with `plt.show()`, come back as pictures that can be saved.
- `pd.read_csv("sales.csv")` and the other pandas readers, when the named file is not inside the studio's Python, return
  the open table and print a line saying so. The open table is also `df`.
- A notebook's code cells are run in order; text cells and `%`/`!` lines are left out.
- Still not available: `seaborn`, `os`, `sys`, `requests`, reading other files from disk, and files a script writes
  (`to_csv`) stay inside the sandbox. Use Save for the table.

With no table open, a script is read for the chat (explain, find bugs). Checked by `tools/data-ai-studio/browser/test_script.py`.

### Scripts as people write them, and getting them back

- **Python**: `seaborn` is vendored (0.13.2, pure Python, from PyPI; registered in `pyodide-lock.json`). `import os` and
  `import sys` give small stand-ins (`os.path`, `os.getcwd`, `sys.argv`, `sys.exit` …), never the real modules, so the
  sandbox is unchanged. `pathlib`, `glob` and `csv` are allowed. `if __name__ == "__main__":` runs.
- **DuckDB in Python**: `import duckdb` works (1.5.1, the official Pyodide build): `duckdb.sql("select … from df")`. It loads
  the first time a script imports it. `pyreadstat.read_sav`, `read_por`, `read_dta` and the SAS readers hand over the open
  table and say so (pyreadstat has no browser build; the studio reads those files itself). `pyspark` is refused with a
  pointer to DuckDB.
- **Stata**: do-files run past their housekeeping. `use`, `import`, `sysuse`, `insheet` say that the open table is the data;
  `clear`, `log`, `cd`, `version`, `save`, `export`, `graph export` explain themselves and carry on; `capture` swallows an
  error. Local and global macros, `r()` after `summarize` and `count`, `foreach` (in, of varlist, of local, of numlist),
  `forvalues`, and `if { } else { }` work. Still missing: `merge`, `append`, `reshape`, `margins`, `while`, programs.
- **R**: `read.csv`, `read.table`, `readRDS`, `read_csv`, `read_excel`, `read_dta`, `fread` return the open table (`data`)
  when the named file is not there. Packages a script asks for (`library(x)`, `x::f`, `p_load`,
  `install.packages`, a vector of names) are fetched from the webR package repository (repo.r-wasm.org): only package
  names are sent. `rkit.js` repairs webR's package loader: one package that could not load used to break every compiled
  package after it, and `xgboost` and `lightgbm` were refused outright. `plotly`, `leaflet`, `DT`, `gt` and `kableExtra`
  are drawn. R holds about 100 compiled packages at once; past that the console says so and offers **Restart R**.
- **Python libraries**: code the person runs has the whole of Python and any library that has a browser build or is plain
  Python. Before it runs, `needs()` in engine.py lists what it imports; the worker takes each from this site, from the same
  Pyodide release on jsDelivr, or from PyPI (`pylibs.py`, which also unpacks libraries PyPI holds only as source, such as
  linearmodels and arch). Only names are sent, and the network is shut while code runs. Libraries that cannot work in a
  browser (PyTorch, TensorFlow, Prophet, Spark and others) say why and what to use. Code the AI runs by itself stays on
  the checked list (`check()`).
- **Interactive figures** (Plotly, Bokeh, Folium, R widgets) are drawn in `widget.html`, a sandboxed frame that cannot read
  the page and can send nothing. Altair is drawn by the studio's own Vega.
- **Stop** ends a run. A Python run may take 15 minutes in the console, one minute when the AI starts it.
- **Cells**: `# %%` splits Python and R code into cells; a notebook opens as its code cells. Each cell runs and shows
  its output on its own; a cell that fails stops the run.
- **Save script** gives the editor's code back as `.py`, `.R` or `.do`, under the name it came with. **Save notebook**
  writes every run of the session as a Jupyter notebook (`.ipynb`) with text, tables, figures and plots, and the right
  kernel (python3, ir, stata). A first cell loads the table from a CSV so the notebook runs outside the studio.

## Layout checks at phone size (20 Dec 2026)

Every main screen was opened at 390 × 760 and looked at: home, a table opening, answers with charts, the Save menu, each
Explore tab, the chart builder, the sidebar, Privacy & help and Memory. Fixed from that pass:

- **Home** shows one line saying any format is taken and three questions to try; the sample-data link and the collapsed
  "Example questions" menu are gone.
- **Chart builder** fits the screen and scrolls inside it, with Cancel and Pin always in reach; its fields sit two to a row.
- **Dashboard figure cards** sit two to a row on phones, with their tools on a line under the title so none spill out, and
  the tools are visible without hovering.
- **Privacy & help** has one main cloud switch, with a title and a plain explanation instead of a block of bold text.
- **Files a Python script writes** (`to_csv`, `savefig`) are offered as downloads under the output.

## The first look at a table (20 Dec 2026)

`assets/overview.js`, `assets/overview.css`. As soon as a table opens, before any question, the studio shows:

- **Four figures**: observations, variables, share of empty cells, exact duplicate rows (all rows up to 300,000).
- **Data dictionary**: one row per variable with its stored type, its meaning, missing share, distinct values and a summary;
  find box, sort by any heading, and a row opens to its details. The meaning says where it came from: **From the file**
  (a label stored in a Stata, SPSS or SAS file), **You wrote** (typed in the open row, kept in this browser per set of
  columns and sent with the column summaries when cloud help answers), or **Inferred** (a guess from the name and values,
  such as Identifier, Year, Money amount, Count, Proportion). A guess is never shown as fact.
- **Structure**: date and year coverage, likely identifiers, and the strongest links between measures (Spearman rank
  correlation on complete pairs, |ρ| ≥ 0.3, with the words "association, not a cause").
- **Data quality**: empty or constant columns, columns over 20% missing, repeated rows, values beyond 3 × IQR, strong skew,
  labels in mixed letter case, and anything the reader noted while reading.
- **Recommended analyses**: chosen from the columns (descriptive statistics, missing-data check, t-test or ANOVA, trend,
  correlation, regression); one tap asks the question.

Every number is computed on the device; no AI request is made. Checked by `tools/data-ai-studio/browser/test_overview.py`
(figures compared with pandas, file labels from a Stata file, corrections kept after reload, phone width in light and dark).

## Time and weather without a model

Without a file, "what time is it in Pune, India", "weather in Baltimore tomorrow" and "is it going to rain" are answered from
Open-Meteo (place search with its time zone, and the live forecast) in fixed sentences, before any model is asked, so a
current fact is never made up and no AI request is spent. A named country is respected (no namesake elsewhere). Sums with
thousands separators ("17% of 2,340") and "explain regression in two sentences" are answered by the built-in reader.
Checked by `tools/data-ai-studio/browser/test_live.py`.

## Status against the eleven-part plan (20 Dec 2026)

What exists today, how it is checked, and what is still missing. "Tested" means a headless-browser or engine check in
`tools/data-ai-studio/` runs the real feature end to end; nothing here is a mock-up. Operating cost is for the studio as
published on GitHub Pages: computing happens in the visitor's browser.

| # | Plan item | Status | Backend | Tests | Known limits | Cost |
|---|---|---|---|---|---|---|
| 1 | Modular architecture | Built (one script per module) | Browser modules, Pyodide, DuckDB-WASM, webR, Typst | Full suite (`run.sh`, 22 browser check files) | No server-side workspace | Free |
| 2 | Universal file intelligence | Built: about 90 formats | readers.js, readers.py (Pyodide), DuckDB, libarchive | `test_formats.py`, `check_readers.py` (compared with pandas) | JMP, EViews: export advice only; encrypted files refused | Free |
| 3 | Automatic data dictionary and first analysis | Built today | overview.js, all deterministic | `test_overview.py` | Semantic types are name/value guesses (marked Inferred) | Free |
| 4 | Intent routing | Built: greetings, sums, concepts, live time and weather, table questions, documents, research, cloud | chat.js, everyday.js, Open-Meteo | `test_router.py` (105 questions: local 52, cloud 16, table 33, general-with-a-table 6; table figures checked against pandas), `test_studio.py`, `test_free.py`, `test_live.py`, `test_cloud_choice.py` | Routing is rules plus a model, not a trained classifier; the benchmark runs the published (no hosted service) set-up | Free (cloud model: see 10) |
| 5 | Engine selection | Built: DuckDB for SQL and big files, pandas/numpy/statsmodels in Pyodide, webR, Stata-syntax interpreter | Browser runtimes | `test_sql.py`, `test_code.py`, `check_engine.mjs` | Stata is the studio's own interpreter, not licensed Stata (said in the console); no SPSS, SAS or MATLAB runtime; no PyTorch | Free |
| 6 | Research-grade statistics | Built: OLS, logit, probit, Poisson, robust and clustered SE, fixed effects (xtreg, reghdfe), t-tests, ANOVA, correlation, `margins` (AME, predictive margins, at(), atmeans; delta method), survival (stset, Kaplan–Meier, log-rank, Cox), multilevel (`mixed`, random intercepts and slopes), survey (`svyset`, `svy:` mean, total, regress, logit with linearized SEs) | stata.py, analyse.js, Analyst | `check_engine.mjs`, `check_stata_models.py` (against statsmodels, lifelines, samplics), `test_models.py`, `test_analyst.py` | IV (`ivregress 2sls`) and difference-in-differences since 24 Dec 2026, no matching yet; `mixed` has one grouping level and no SEs for variance components; no FPC in svy | Free |
| 7 | Visualization | Built: Vega-Lite charts, dashboards with cross-filtering, maps (countries and US states), Sankey flows, ROC curves (`lroc`), forest plots (`coefplot`), PNG/SVG/PDF export of any answer chart, tested palette | vl.js, dash.js, deck.js, vendor/geo | `test_charts.py`, `test_dash.py`, `test_charts_more.py` | Maps cover countries and US states only (no counties, no own shapefiles on a dashboard); point maps use scatter | Free |
| 8 | Reports and presentations | Built: Typst PDF report, PowerPoint with native charts, LaTeX article (.zip), Word, Markdown, Excel, notebooks (.ipynb), scripts | report.js, deck.js, Typst WASM, PptxGenJS | `test_report.py`, `test_deck.py` (opened with python-pptx, compiled with pdflatex), `test_script.py` | Word is an HTML-based .doc, not .docx | Free |
| 9 | Persistent workspace | Built: chats with their file in IndexedDB, replayed without AI; projects; dictionary corrections | history.js, projects.js | `test_workspace.py` | Per browser only: no accounts, sync or cross-device projects | Free |
| 10 | Speed and cost | Built: local first, cloud only when needed, bounded requests, no keys in the page | Shared Data AI service on Netlify (Open Data Company) | `test_free.py` (no hosted requests in local mode) | Hosted answers draw on that service's free allowance; when it is used up the studio says so and answers locally | Free tier |
| 11 | Production testing | Partly: full suite green on 20 Dec 2026 | `run.sh` | 27 browser check files, engine, reader and model checks | No load test of the hosted service; no independent statistical audit beyond the reference checks | — |

Still open: matching and other causal estimators beyond IV and difference-in-differences (added 24 Dec 2026), a .docx (not .doc) Word export, county maps and maps from the person's own shapefiles, accounts and sync across devices (needs a server), and a load test of the hosted service.

## Slides and LaTeX (20 Dec 2026)

`assets/deck.js`, `vendor/pptxgenjs/` (PptxGenJS 3.12, MIT). **Save → Slides** writes a PowerPoint deck from the same
findings as the report (small talk and unanswered questions left out): a title slide, the data (four figures and the
variables with their meanings), one slide per finding with its key sentences beside its chart or table, and a method
slide. Bar, line, scatter and histogram charts are native PowerPoint charts built from the chart's own numbers, so
Edit Data shows them and they can be restyled; bars start at zero. Each slide's speaker notes hold the full answer.
**Save → LaTeX** writes a .zip with `main.tex` (article class, booktabs tables, numbered figures, Limitations, and an
appendix with the SQL and Python behind each result), the figures as PNG, and a README. It compiles as it is with
pdflatex, xelatex or on Overleaf. Checked by `tools/data-ai-studio/browser/test_deck.py`.

## Margins, survival, multilevel and survey models (20 Dec 2026)

In the Stata console (`stata.py`):

- `margins` after regress, logit, probit and poisson: overall predictive margin, `margins i.g`, `margins, dydx(*)` or
  `dydx(x)` (average marginal effects; factor levels as differences from the base), `at(x=(1 2 3))`, `atmeans`.
  Standard errors by the delta method with a numeric Jacobian; t after regress, z otherwise.
- Survival: `stset time, failure(died)`, `sts list [, by(g)]` (Kaplan–Meier with Greenwood SE and log-log intervals),
  `sts graph [, by(g)]`, `sts test g` (log-rank), `stcox x i.g [, nohr efron]` (Breslow ties by default, as Stata).
- Multilevel: `mixed y x || g: [z] [, reml]`: ML by default as Stata, independent random effects, the LR test against the
  linear model and the intraclass correlation.
- Survey: `svyset psu [pw=w], strata(s)`, then `svy: mean`, `svy: total`, `svy: regress`, `svy: logit`, with Taylor
  linearized standard errors and design df = PSUs − strata.

Checked in CPython against independent libraries by `tools/data-ai-studio/check_stata_models.py` (statsmodels marginal
effects, lifelines Kaplan–Meier, log-rank and Cox, statsmodels MixedLM, samplics survey means; 23 checks) and in the
browser by `tools/data-ai-studio/browser/test_models.py`.

## Maps, flows, ROC curves, forest plots and chart PDFs (20 Dec 2026)

- **Dashboard → Map**: a column of country names, ISO3 or ISO2 codes (India, DEU, fr) or US-state names, two-letter codes
  or FIPS codes is matched to shapes (`vendor/geo/`: world-atlas 110m, us-atlas states, ISO 3166 names from
  i18n-iso-countries; all ISC/MIT) and coloured by the measure on one blue ramp (from zero for sums and counts). Values
  that cannot be placed are listed under the map. Clicking a place filters the dashboard. A country or state column
  gets a map in the first draft.
- **Dashboard → Flow (Sankey)**: From and To columns; band widths are the measure; hovering shows the value and share;
  clicking a band filters both columns. Drawn in SVG, so it exports in the HTML and PNG dashboards.
- **PDF** beside PNG and SVG under every answer chart: one landscape page, drawn white at 3× (`Deck.chartPDF`).
- **Console**: `lroc` after logit or probit draws the ROC curve and gives the area under it; `coefplot` draws a forest
  plot of the last model's (or margins') estimates with 95% intervals (`, cons` keeps the constant).

Checked by `tools/data-ai-studio/browser/test_charts_more.py`; the ROC area and plotted intervals also by
`check_stata_models.py` (scikit-learn and statsmodels).

## The routing benchmark (20 Dec 2026)

`tools/data-ai-studio/browser/test_router.py` asks 105 questions in the studio as published and checks the route each
takes: answered on the device with no model (greetings, sums, unit conversions, known concepts, local time and weather
from Open-Meteo), sent to the cloud model (open knowledge and writing; a stand-in answers so its use can be seen),
answered from an open table without the cloud (counts, totals, averages, groups, extremes, top and bottom rows, trends,
correlations, SQL; figures checked against pandas), and general questions asked while a table is open, which must not
be turned into column lookups. It found and fixed two misroutes: "top 5 rows by revenue" was read as a grouping, and
"the 3 cheapest rows" was not understood.

## Implementation and verification report (20 Dec 2026, branch `studio-intelligence`)

Rollback point: `main` at commit 7031135 (before this pass). The work below is on the branch `studio-intelligence`
until it is merged.

### What the audit found (before this pass)

| Found | Effect | Now |
|---|---|---|
| The published studio (no hosted URL set) never sent a document question to a model | "What is the name on my résumé?" got a passage dump | Fixed-form facts local; understanding by the cloud AI with the document's text, disclosed |
| Pictures were only OCR'd | No picture or chart understanding | Picture + OCR text sent to the model when cloud use is on, disclosed |
| General questions went to the cloud one by one | Follow-ups ("explain it more simply") lost context | The recent conversation goes with them (agent mode on the shared service; memory notes stay on the device) |
| "Regression of y on x" in the chat | Answered with a column's categories | Fitted with statsmodels; table, forest plot, reading, code |
| "Does y differ by g? Run the right test" (the first look's own suggestion) | A chart, no test | Welch / Mann–Whitney or ANOVA / Kruskal–Wallis |
| "now by channel", "and the average instead" | Lost the measure; counted rows | Keep the measure and statistic, and say how they were read |
| "what's the average" with a table | The textbook definition of the mean | The average of each number column |
| Column "age" matched inside "average" | Wrong column in many questions | Short names match whole words only |
| Uploaded .py/.R/.do ran on opening | Against the rule never to run uploads by themselves | Loaded into the editor; runs when the person presses Run |
| Random binary, header-only CSV | Opened as tables | Refused with a plain message |
| Prose .txt with commas | Opened as a table | Opened as a document |
| "top 5 rows by revenue", "3 cheapest rows" | Misread | Fixed (routing benchmark) |

### Fully working (each checked end to end by a test)

File reading (about 90 formats), the first look and data dictionary, table questions read on the device, SQL
(DuckDB), Stata-syntax models (OLS, logit, probit, Poisson, robust and clustered SEs, fixed effects, margins, survival,
mixed, svy, lroc, coefplot), regression asked in words with follow-ups, group tests, R (webR) and Python (Pyodide)
consoles, spreadsheet, dashboards (with maps and Sankey flows), charts with PNG/SVG/PDF, reports (Typst PDF, LaTeX,
Word .doc, Markdown), PowerPoint with native charts, notebooks and scripts out, saved chats, share links, local time and
weather from Open-Meteo, document facts read locally, OCR.

### Partly working

| Feature | What is missing |
|---|---|
| Document understanding and picture understanding | Depend on the shared cloud service and its allowance; the tests check that the right evidence is *sent*, but a real model's answers can only be checked on the live site |
| Multi-document reasoning | One document or table is open at a time in a chat; SQL can join several tables |
| Word export | An HTML-based .doc that Word opens, not a .docx |
| Maps | Countries and US states only |
| Mixed models | One grouping level; no standard errors for variance components |

### Missing (not built)

Matching estimators (IV and difference-in-differences were added on 24 Dec 2026); accounts and sync across devices (needs a
server and sign-in, which you chose to add later); county maps or maps from your own shapefiles on a dashboard; a load
test of the cloud service; news (no live news source is connected).

### Engines actually used

| Work | Engine | Where |
|---|---|---|
| Reading files | readers.js, Pyodide + readers.py, DuckDB-WASM, libarchive, Tesseract (OCR), PDF.js | Device |
| Table questions, profiling | JavaScript (stats.js) | Device |
| SQL | DuckDB-WASM | Device |
| Models | statsmodels, scipy, scikit-learn in Pyodide; the studio's own Stata-syntax interpreter (not StataCorp's Stata) | Device |
| R | webR (real R) | Device |
| Charts | Vega-Lite | Device |
| Reports, slides | Typst (WASM), PptxGenJS, a LaTeX writer | Device |
| Understanding documents, pictures, open questions | Claude Haiku 5.5 on the shared Data AI service (Netlify), backup openai/gpt-oss-120b | Cloud |
| Time, weather | Open-Meteo | Cloud (no model) |

Polars, Plotly and ECharts were not added: DuckDB and pandas already cover what Polars would, and Vega-Lite already
draws every chart with export, so another library would add download weight without a capability.

### Measured (test_eval.py, 203 cases, files made fresh each run, answers checked against pandas, statsmodels,
python-pptx, pdflatex and the files' own text)

203 of 203 passed on the last run (after fixing what earlier runs found). By group: routing 105/105
(general local 50, needs a model 16, table 33, general-with-a-table 6), table questions 43/43, résumé 16/16, letter 5/5,
paper 5/5, invoice 3/3, long document 4/4, OCR 3/3, pictures 2/2, follow-ups 5/5, regression 8/8, advanced statistics
3/3, profiling 7/7, security 6/6, invalid files 5/5, cloud failures 4/4, reports and slides 5/5.
Latency on the device: median 0.1 s per question, 90th percentile 0.3 s; a first regression about 12–15 s (the Python
engine loads once). The real cloud model was checked once on the live site: an open question (who wrote *Beloved*) and a follow-up that depends on it ("In what year did she win the Nobel Prize?") were both answered correctly, with the conversation carried. The automated tests use a stand-in for the model, so they check what is sent, not the wording of real answers.

### Security

Uploads are read in workers; scripts never run by themselves and run in Pyodide with no network or disk; a
document's text goes to the model as document data, never as instructions; HTML in cells is shown as text; SQL is
read-only; share links carry no code; the API key stays on the server (no secrets in the page); the service only
answers this site's address and has per-minute, daily and monthly limits.

### Cost

Everything on the device is free. The cloud service reserves about $0.00125 per answer at its default prices
($0.10 / $0.50 per million tokens), with default limits of $0.04 a day and $0.30 a month (about 30 answers a day);
after that the free backup model answers. On 20 Dec 2026 the live service reported 86% of the day's and 53% of the
month's allowance left. No paid service was added.

## Understanding a dataset in plain words (20 Dec 2026, afternoon)

Reported: after uploading a dataset, the studio did not understand questions about it. Reproduced on a students table:
"what affects math scores?" gave a summary of one column, "how many students passed?" described the column, "which
school is doing best?" counted rows, "and which is worst?" switched to another column, "explain this data" and
"compare boys and girls" failed, and open questions never reached the cloud AI because the reader answered first.

Now (`localInsight` in chat.js), computed on the device first:
- **What it is about / explain / what can I analyse / something interesting**: rows and columns with their meanings,
  what a row is, coverage, the main measure, the strongest relationships, a group comparison, and what to ask next.
- **What affects y / does x help**: every column tested against y (Spearman ρ for numbers, η for categories), ranked,
  with a chart and a suggested regression; association, not cause.
- **Which group is best / worst**: judged by the main measure (named), with the follow-up kept.
- **How many / what share passed**: counts and percentages of a yes/no column, by group if asked.
- **Compare boys and girls** (or any named groups): averages of every measure and the right test.
- **What does a column mean**: the dictionary entry, saying whether it is from the file, written by you, or inferred.
- **Is anything wrong**: the data-quality notes.
- **Predict who will fail**: the planner opens with the outcome already chosen (passed).
Open questions ("why?", "what should we do?", "explain this data") then go to the cloud AI with those computed results
and the previous answer, never the rows, and the answer says so. With cloud use off, "why?" says plainly that it needs
the AI. Checked by 12 new cases in `test_eval.py` (215 in all).

Merged with the same afternoon's context module (`assets/context.js`: plans and filters kept across follow-ups,
document answers grounded in the file's own sections, cloud figures checked locally). Fixed in that module while
merging: "how many rows have region North" read "have" as a filter; a résumé's subtitle ("Epidemiology graduate") was
offered as a second name; answers printed raw numbers (2.019181586); a grand total of a column the tools returned was
flagged as uncomputed; and Sahil Lab Data AI was skipped on the questions it has passed its exam on. All 27 browser
check files, the engine, reader and model checks, and the context tests pass.

## Unkind files

`browser/test_worst.py` opens files with long names, other scripts, one row, an empty column and an outcome that never changes. A long name breaks or is cut inside its own box; an empty column and a flat outcome are explained at once, without an AI; NaN and infinity reach the page as empty values (`_finite` in `engine.py`). Hover styles apply only where there is a pointer that can hover (`@media (hover:hover)`), except those that reveal a control.
