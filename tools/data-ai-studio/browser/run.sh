#!/usr/bin/env bash
# The studio in headless Chromium against a stand-in Data AI service. Spends nothing.
# Needs: python3 with playwright (and chromium), reportlab and python-docx; node.  Use (from the repository root):  bash tools/data-ai-studio/browser/run.sh
cd "$(dirname "$0")/../../.."
python3 tools/stamp_assets.py --check docs/index.html || exit 1
(cd docs && exec python3 -m http.server 8766 >/dev/null 2>&1) & site=$!
node tools/data-ai-studio/browser/stand_in.mjs >/dev/null 2>&1 & fn=$!
trap 'kill $site $fn 2>/dev/null' EXIT
for i in $(seq 1 60); do curl -s -o /dev/null http://localhost:8767/api/data-ai && curl -s -o /dev/null http://localhost:8766/ && break; sleep 0.5; done
python3 tools/data-ai-studio/browser/test_studio.py; a=$?
python3 tools/data-ai-studio/browser/test_plain.py || exit 1   # plain requests done exactly as asked
python3 tools/data-ai-studio/browser/test_own_model.py; b=$?   # Sahil Lab Data AI, the studio's own model
python3 tools/data-ai-studio/browser/test_workspace.py; c=$?
python3 tools/data-ai-studio/browser/test_free.py; d=$?
python3 tools/data-ai-studio/browser/check_models.py || exit 1
python3 tools/data-ai-studio/browser/test_analyst.py || exit 1
python3 tools/data-ai-studio/browser/test_ocr.py; e=$?       # text in pictures and scans, read on the device
python3 tools/data-ai-studio/browser/test_sql.py; f=$?       # SQL with DuckDB, on the device
python3 tools/data-ai-studio/browser/test_cpu_model.py; g=$?  # the on-device model without WebGPU (wllama)
python3 tools/data-ai-studio/browser/test_charts.py; h=$?    # charts drawn with Vega-Lite
python3 tools/data-ai-studio/browser/test_report.py; i=$?    # typeset reports (Typst)
python3 tools/data-ai-studio/browser/test_cloud_choice.py; j=$?  # choosing cloud AI when a question needs it
python3 tools/data-ai-studio/browser/test_formats.py; k=$?   # every kind of data file opens
python3 tools/data-ai-studio/browser/test_sheet.py; l=$?     # the spreadsheet: formulas, fill, sort, filter, pivot
python3 tools/data-ai-studio/browser/test_code.py; m=$?      # Stata, R and Python consoles
python3 tools/data-ai-studio/browser/test_dash.py; n=$?      # dashboards and cross-filtering
python3 tools/data-ai-studio/browser/test_doc_friendly.py; o=$?  # a document chat without AI still answers kindly
python3 tools/data-ai-studio/browser/test_learn.py; q=$?     # learning on the device: taught words, thumbs, remembered questions
python3 tools/data-ai-studio/browser/test_share.py; r=$?     # an analysis shared as a link, with no server
python3 tools/data-ai-studio/browser/test_script.py; s=$?     # script files are run on the open table; matplotlib figures
python3 tools/data-ai-studio/browser/test_overview.py; t=$?   # the first look at a table: dictionary, quality, recommendations
python3 tools/data-ai-studio/browser/test_about.py; z1=$?      # "About this file": the AI explains an opened file first
python3 tools/data-ai-studio/browser/test_zip.py; z2=$?        # zip files: the right file inside, documents opened as documents
python3 tools/data-ai-studio/browser/test_workspace_ai.py; z3=$?  # Stata, SPSS, R and Python consoles: plain English, SPSS syntax, files opening their console
python3 tools/data-ai-studio/browser/test_deep.py; z4=$?     # a deep analysis on its own, with no form and no AI
python3 tools/data-ai-studio/browser/test_live.py; u=$?       # time and weather from live sources, sums and concepts with no model
python3 tools/data-ai-studio/browser/test_deck.py; v=$?       # PowerPoint and LaTeX from a conversation
python3 tools/data-ai-studio/browser/test_models.py; w=$?     # margins, survival, multilevel and survey models in the console
python3 tools/data-ai-studio/browser/test_charts_more.py; x=$? # maps, Sankey flows, chart PDF, ROC curve and forest plot
python3 tools/data-ai-studio/browser/test_eval.py; y=$?       # the evaluation suite: 200+ cases (includes the 105-question routing benchmark)
python3 tools/data-ai-studio/browser/test_bank_fixes.py; z5=$?  # one check for each fault the question bank found (eval/bank)
python3 tools/data-ai-studio/browser/test_tabs.py; z6=$?       # Python, R, Stata and Excel as tabs of their own, each taking plain words
node tools/data-ai-studio/check_discover.mjs >/dev/null; z7=$?  # Explore and Models against statsmodels and SciPy
python3 tools/data-ai-studio/browser/test_os.py; z8=$?         # the Intelligence Workspace: orb, panels, Explore, Models, phone navigation
node tools/data-ai-studio/check_checker.mjs >/dev/null; z9=$?  # the answer checker: 20 planted mistakes, 20 correct answers
python3 tools/data-ai-studio/browser/test_checker.py; z10=$?     # the answer checker in the studio
python3 tools/data-ai-studio/browser/test_motion.py; z11=$?    # how things move: speed, origin, interruption, one blue button, touch targets
python3 tools/data-ai-studio/browser/test_doc_suggest.py; z12=$?    # what a document is and what to ask of it, from the document itself
python3 tools/data-ai-studio/browser/test_planner.py; z13=$?     # one prompt, several jobs: each done with its tool, checked and reported; invented figures marked
node tools/data-ai-studio/check_planner.mjs; z14=$?              # which jobs a prompt holds
node tools/data-ai-studio/check_intel.mjs && node tools/data-ai-studio/check_exact.mjs; y5=$?                 # what is a general question, a causal design, a comparison of models; the intent model gives the same scores as in Python
python3 tools/data-ai-studio/sahilbench/run.py --quiet --floor 95; y6=$?   # SahilBench: general questions beside a table, carried-over analyses, DiD and IV, honesty, hostile cells
python3 tools/data-ai-studio/browser/test_lab.py; y7=$?         # the Scientific Glass workspace: every page, view and size, by mouse, touch and keyboard
python3 tools/data-ai-studio/browser/test_handy.py; hy1=$?      # everyday use: one bar on a phone, the layout at a desk, the table, results, exports, keeping one's place, 17 sizes
node tools/data-ai-studio/check_understand.mjs; z15=$?           # what a message means in the conversation: follow-ups, lookalikes, the question bank
python3 tools/data-ai-studio/browser/test_acceptance.py; z16=$?  # the 16 acceptance tests of the master plan
node tools/data-ai-studio/check_privacy.mjs; z17=$?              # what makes the studio ask before a document leaves the device
python3 tools/data-ai-studio/check_methods.py; z18=$?            # causal and predictive methods against linearmodels, statsmodels and scikit-learn
node tools/data-ai-studio/check_requests.mjs; z19=$?             # which method a request in plain words asks for
python3 tools/data-ai-studio/browser/test_methods.py; z20=$?     # those methods in the page, plans, verification, versions, the overview
python3 tools/data-ai-studio/browser/test_project.py; z21=$?     # the research package, several documents, orders hidden in a file, the content policy
node tools/data-ai-studio/check_asks.mjs; z22=$?                 # the whole-question reader: what it reads, what it leaves, what an answer skipped
python3 tools/data-ai-studio/browser/test_libraries.py; z23=$?   # any library in the Python and R consoles, figures, Stop, and what leaves the device (needs jsDelivr and PyPI)
node tools/data-ai-studio/check_rkit.mjs; z24=$?                 # which packages an R script asks for, and the repair of webR's loader
export DATAWISE=${DATAWISE:-$(node tools/data-ai-studio/fetch_datawise.mjs)}   # the public files of the 29 Datawise lessons
node tools/data-ai-studio/check_datawise.mjs "$DATAWISE"; dw1=$?   # Datawise Lab: every lesson against Python
python3 tools/data-ai-studio/browser/test_datawise.py; dw2=$?      # Datawise Lab in the page, from the link to the result and back
python3 tools/data-ai-studio/check_combine.py && node tools/data-ai-studio/check_files.mjs; mf1=$?   # joins, appends and reshapes against pandas; what a request about several files means
python3 tools/data-ai-studio/browser/test_files.py; mf2=$?         # several files in one project, in the page
python3 tools/data-ai-studio/check_methods2.py && node tools/data-ai-studio/check_more_methods.mjs; mm1=$?   # counts, survival, scales, time series and more against other packages; their wording
python3 tools/data-ai-studio/browser/test_more_methods.py; mm2=$?   # those methods in the page
node tools/data-ai-studio/check_talk.mjs && python3 tools/data-ai-studio/browser/test_talk.py && node tools/data-ai-studio/check_words.mjs && node tools/data-ai-studio/check_repo.mjs && python3 tools/data-ai-studio/browser/test_repo.py; rp1=$?   # a public GitHub repository or a data file at a web address, against a stand-in for GitHub
python3 tools/data-ai-studio/browser/test_context.py; cx1=$?   # twenty-five messages that lean on each other, two tables, every model held against statsmodels
node tools/data-ai-studio/check_router.mjs; ro1=$?             # the router and the document reader: one reading of every question
python3 tools/data-ai-studio/core-eval/run.py --quiet --split dev --floor 95; ro2=$?   # the core evaluation, the half that may be read
exit $(( ro1 || ro2 || hy1 || cx1 || rp1 || mf1 || mf2 || mm1 || mm2 || dw1 || dw2 || z24 || z23 || y5 || y6 || y7 || z22 || z21 || z20 || z19 || z18 || z17 || z16 || z15 || z14 || z13 || z12 || z11 || z10 || z9 || z7 || z8 || z6 || a || b || c || d || e || f || g || h || i || j || k || l || m || n || o || q || r || s || t || u || v || w || x || y || z1 || z2 || z3 || z4 || z5 ))
