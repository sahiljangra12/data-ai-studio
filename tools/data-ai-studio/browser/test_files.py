"""Several files in one project (files.js, combine.js): files added together or with the + button join one project, a merge is checked
before it runs, the files stay as they were, the new table can be analysed, undone, left and come back to, and the project opens again
as it was. Run by run.sh (the site on 8766)."""
import os, sys, io, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
from lib import BASE, make, check, res
f = lambda n, t, m="text/csv": {"name": n, "mimeType": m, "buffer": t.encode()}
demo = f("demographics.csv", "participant_id,age,education,gender\n" + "".join(f"{i},{20 + i % 40},{8 + i % 11},{'fm'[i % 2]}\n" for i in range(1, 101)))
inc = f("income.csv", "participant_id,income,region\n" + "".join(f"{i},{1000 + 50 * (8 + i % 11) + (i * 37 % 90)},{'North' if i % 3 else 'South'}\n" for i in range(11, 121)))
visits = f("visits.csv", "participant_id,visit,score\n" + "".join(f"{i},{v},{i % 7 + v}\n" for i in range(1, 101) for v in (1, 2)))
jan, feb = f("sales_jan.csv", "shop,sales\nA,10\nB,20\n"), f("sales_feb.csv", "shop,sales\nA,30\nC,40\n")
book = f("codebook.md", "# Codebook\n\nage: Age in completed years\neducation: Years of schooling\ngender: Sex of the participant, f or m\n", "text/markdown")
def idle(p): p.wait_for_function("() => document.querySelector('#fc-go').dataset.state !== 'stop' && !FileChat.S.busy && !FileChat.S.planning", timeout=90000); p.wait_for_timeout(150)
def ask(p, q):
    n = p.locator("#fc-thread .msg.ai").count(); p.fill("#fc-q", q); p.click("#fc-go"); p.wait_for_function("n => document.querySelectorAll('#fc-thread .msg.ai').length > n", arg=n, timeout=60000); idle(p); return p.locator("#fc-thread .msg.ai").last.inner_text()
def attach(p, files):
    with p.expect_file_chooser() as c: p.click("#fc-attach"); p.get_by_text("Files for this project").click()
    n = p.locator(".files-added").count(); c.value.set_files(files); p.wait_for_function("n => document.querySelectorAll('.files-added .aitext').length > n && document.querySelectorAll('.files-added')[n].innerText.length > 30", arg=n, timeout=60000); idle(p)
T = "() => [T.name, T.n, T.cols.map(c => c.name).join(',')]"
with sync_playwright() as pw:
    b = pw.chromium.launch(); c, p, errs = make(b, vp=(1440, 900), public=True, lab=True, side=False); c.add_init_script("localStorage.setItem('studio-cloud-auto','off')"); sent = []; p.on("request", lambda r: sent.append(r.post_data or "") if r.method == "POST" else None)
    p.goto(BASE); p.set_input_files("#file", [demo, inc]); p.wait_for_selector(".files-added", timeout=60000); idle(p); a = p.locator(".files-added").inner_text()
    check("two files opened together are one project", p.evaluate("Files.count()") == 2 and "income.csv" in a and p.evaluate(T)[0] == "demographics.csv", a[:300])
    check("it says how they can be joined, counted from the rows", "90 of 100 rows find a match" in a, a[:500])
    check("the other file is one press away above the question", p.locator(".lb-file").all_inner_texts() == ["income.csv"], str(p.locator(".lb-file").all_inner_texts()))
    a = ask(p, "Take age and education from demographics.csv and merge them with income.csv using participant_id"); t = p.evaluate(T)
    check("a merge with chosen columns", t[1] == 100 and t[2] == "participant_id,age,education,income,region", str(t))
    check("the merge reports matches, and what had none", "90 (90.0%)" in a and "10 here, 20 there" in a and "Your files are unchanged" in a, a[:900])
    check("the original tables are untouched", p.evaluate("() => Files.list().map(f => [f.name, f.n, f.cols.length])")[:2] == [["demographics.csv", 100, 4], ["income.csv", 110, 3]])
    check("the overview counts the empty cells the merge left", p.evaluate("T.cols.map(c => c.missing).join()") == "0,0,0,10,10" and "NaN" not in p.inner_text("body"))
    a = ask(p, "average income by region"); check("the merged table answers questions", "North" in a and "South" in a, a[:200])
    a = ask(p, "Regress income on education"); check("a regression runs on the merged table", "education" in a and ("50" in a or "49" in a or "51" in a) and "90" in a, a[:900])
    a = ask(p, "Repeat this analysis using the original dataset"); check("a repeat on a file without the columns is refused, not guessed", "income" in a and "cannot be repeated" in a, a[:300])
    a = ask(p, "go back to the original dataset"); check("back to the original", p.evaluate(T)[0] == "demographics.csv" and "in use now" in a, a[:200])
    a = ask(p, "what is the average income in income.csv?"); check("a question that names a file is asked of that file", p.evaluate("T.name") == "income.csv" and str(round(sum(1000 + 50 * (8 + i % 11) + (i * 37 % 90) for i in range(11, 121)) / 110))[:2] in a.replace(",", ""), a[:300])
    attach(p, [visits]); check("the + button adds to the same project and keeps the conversation", p.evaluate("Files.count()") == 4 and p.evaluate("FileChat.S.log.length") >= 6, str(p.evaluate("Files.count()")))
    a = ask(p, "merge visits.csv with visits.csv"); ask(p, "cancel")
    a = ask(p, "merge demographics.csv with visits.csv"); check("one row to many is allowed and explained", p.evaluate("T.n") == 200 and "more than once" in a, a[:900])
    n0 = p.evaluate("Files.count()"); p.locator("#fc-thread .changed button", has_text="Undo").last.click(); p.wait_for_timeout(600); check("undo takes the made table away again", p.evaluate("Files.count()") == n0 - 1 and p.evaluate("T.name") != "demographics_visits", str(p.evaluate(T)))
    dupA, dupB = f("a_log.csv", "id,x\n1,5\n1,6\n2,7\n"), f("b_log.csv", "id,y\n1,8\n1,9\n3,4\n"); attach(p, [dupA, dupB])
    before = p.evaluate("Files.count()"); a = ask(p, "merge a_log.csv with b_log.csv on id"); check("a merge that would multiply rows stops and says why", "multiply rows" in a and p.evaluate("Files.count()") == before, a[:400])
    a = ask(p, "merge anyway"); check("and goes ahead only when told to", p.evaluate("T.n") == 5 and "as you asked" in a, str(p.evaluate(T)) + a[:200])
    attach(p, [book]); a = ask(p, "go back to demographics.csv"); a = ask(p, "Use the variable definitions from the codebook"); check("a codebook gives the columns their meaning, with the page", "Years of schooling" in a and p.evaluate("T.cols[1].label") == "Age in completed years", a[:400])
    a = ask(p, "SELECT count(*) AS n FROM data JOIN visits USING (participant_id)"); check("SQL sees the other tables of the project", "200" in a, a[:300])
    a = ask(p, "which files are open?"); check("the files are listed", "visits.csv" in a and "codebook.md" in a, a[:300])
    a = ask(p, "Merge demographics.csv with income.csv on participant_id and then show the average income by gender"); check("merge, then a question, in one message", "gender" in a and p.evaluate("T.cols.length") == 6, a[:300])
    names = p.evaluate("Files.list().map(f => f.name + f.n)"); now = p.evaluate("T.name"); p.wait_for_timeout(1500); p.reload(); p.wait_for_function("typeof Chats !== 'undefined'"); p.wait_for_timeout(800)
    p.evaluate("async () => { const c = await Chats.get(Chats.list()[0].id); await FileChat.restore(c); }"); p.wait_for_timeout(1500)
    check("the project opens again with all its tables, the same one in use", p.evaluate("Files.list().map(f => f.name + f.n)") == names and p.evaluate("T.name") == now, str(p.evaluate("Files.list().map(f => f.name + f.n)")) + str(names))
    a = ask(p, "average age by gender"); check("and goes on", "f" in a and p.locator("#fc-thread .msg.ai").count() > 5, a[:200])
    p.goto(BASE); p.set_input_files("#file", [jan, feb]); p.wait_for_selector(".files-added", timeout=60000); idle(p); a = ask(p, "combine all the files"); t = p.evaluate(T); check("files with the same columns go under each other", t[1] == 4 and "source_file" in t[2], str(t) + a[:300])
    a = ask(p, "total sales by source_file"); check("and the source of each row is kept", "70" in a and "30" in a, a[:300])
    p.set_input_files("#file", f("codes.csv", 'code,when,v,t\n007,2020-01-02,1.5,"=HYPERLINK(""x"")"\n010,2021-03-04,,+1 555 1234\n011,2022-03-04,-3,@name\n')); p.wait_for_function("() => T && T.name === 'codes.csv'"); import pandas as pd
    with p.expect_download(timeout=90000) as d: p.evaluate("() => { exportAs('parquet'); }")
    d.value.save_as("/tmp/codes.parquet"); q = pd.read_parquet("/tmp/codes.parquet"); check("Parquet keeps codes, dates and gaps", list(q.code) == ["007", "010", "011"] and str(q.when.dtype).startswith("datetime") and q.v.isna().tolist() == [False, True, False], str(q))
    with p.expect_download() as d: p.evaluate("() => { exportAs('csv'); }")
    d.value.save_as("/tmp/codes.csv"); q = open("/tmp/codes.csv", encoding="utf-8-sig").read(); check("a CSV can't start a formula in a spreadsheet; numbers and phone numbers stay as they are", "'=HYPERLINK" in q and ",-3,@name" in q and ",+1 555 1234" in q, q)
    p.set_input_files("#file", f("solo.csv", "a,b\n1,2\n3,4\n5,6\n")); p.wait_for_function("() => T && T.name === 'solo.csv'"); check("a file opened on its own is a new project", p.evaluate("Files.count()") == 1)
    check("nothing was sent anywhere", not any("participant" in x for x in sent)); check("no page errors", not errs, errs[:3]); c.close(); b.close()
print(f"{sum(res)} of {len(res)} passed"); raise SystemExit(0 if all(res) else 1)
