"""A saved chat reopens with the table exactly as it was left, whatever changed it: plain words, a formula, Undo, a plan, the Sheet, the Stata
and Python consoles. Every cell, in order, is compared. When the table cannot be put back, that is said. No AI is used. Run by run.sh."""
from playwright.sync_api import sync_playwright
from lib import BASE, make, check, res
CSV = "region,units,revenue\n" + "\n".join(f"{'NSEW'[i % 4]},{i % 7},{(i * 37) % 101 + .5}" for i in range(60)) + "\nN,0,0.5\n"
STATE = "JSON.stringify([T.n, T.cols.map(c => [c.name, c.kind, [...c.v]])])"
idle = lambda p: p.wait_for_function("document.querySelector('#fc-go').dataset.state === 'send' && !FileChat.S.busy && !FileChat.S.planning && !FileChat.S.restoring", timeout=120000)
def ask(*qs):
    def go(p):
        for q in qs: p.evaluate("FileChat.view('chat')"); p.fill("#fc-q", q); p.click("#fc-go"); p.wait_for_timeout(300); idle(p)
    return go
def undo(p): p.locator("#fc-thread .changed button", has_text="Undo").last.click(); p.wait_for_function("[...document.querySelectorAll('#fc-thread .changed b')].some(b => b.textContent === 'Undone')", timeout=60000)
def swap(rows): return lambda p: p.evaluate("async f => { const c = T.cols, r = [...Array(T.n).keys()].map(i => c.map(x => x.v[i])); await open({ name: T.name, size: 0 }, { table: { columns: c.map(x => x.name), rows: f === 'reverse' ? r.reverse() : r.slice(0, 9), name: T.name, format: T.format, notes: [], labels: {} }, edited: true, keepChat: true }); }", rows)
def console(lang, code):
    def go(p):
        was = p.evaluate("() => { window._t = T; }"); p.evaluate("m => FileChat.view(m)", lang); p.wait_for_function("m => Code.mode() === m", arg=lang); p.wait_for_selector("#cd-box", state="attached"); p.wait_for_timeout(600)
        p.evaluate("async ([l, c]) => { document.querySelector('#cd-box').value = c; document.querySelector('#cd-run').click(); }", [lang, code]); p.wait_for_function("T !== window._t", timeout=120000); p.wait_for_timeout(300)
    return go
CASES = {
    "a column deleted": [ask("delete the column units")],
    "a column made by a formula": [ask("create half = revenue / 2")],
    "a formula, then a question in the same prompt": [ask("create half = revenue / 2 and regress half on units")],
    "a formula, then the Undo button": [ask("create half = revenue / 2"), undo],
    "a change, then the Undo button": [ask("delete the column units"), undo],
    "a change, a question, then the Undo button": [ask("delete the column units", "total revenue by region"), undo],
    "a plan with a formula in it": [ask("create half = revenue / 2, then delete the column units, and export as csv")],
    "a plan undone": [ask("delete the column units, then sort by revenue from highest to lowest and export as csv"), lambda p: p.locator(".plan-tools button", has_text="Undo the whole").click()],
    "rows changed outside the chat": [ask("total revenue by region"), swap("cut")],
    "only the order changed outside the chat": [ask("total revenue by region"), swap("reverse")],
    "the Stata console": [ask("total revenue by region"), console("stata", "gen dbl = revenue * 2")],
    "the Python console": [ask("total revenue by region"), console("python", "df['dbl'] = df['revenue'] * 2")],
    "a change on top of one made outside the chat": [ask("delete the column units"), swap("cut"), ask("rename region to zone")],
}
GET = "id => new Promise((ok, no) => { const r = indexedDB.open('data-ai-studio'); r.onsuccess = () => { const g = r.result.transaction('chats').objectStore('chats').get(id); g.onsuccess = () => ok(g.result); g.onerror = no; }; })"
def again(p, change=""):
    p.wait_for_timeout(900); i = p.evaluate("FileChat.S.chat.id"); p.reload(); p.wait_for_timeout(800); idle(p)
    p.evaluate(f"async id => {{ const c = await ({GET})(id); {change} await FileChat.restore(c); }}", i); idle(p); p.wait_for_function("FileChat.S.log.length")
note = lambda p: p.locator("#fc-thread .restore-note")
with sync_playwright() as pw:
    b = pw.chromium.launch(); bad = []
    def start():
        c, p, errs = make(b, public=True, wait=True); p.add_init_script("try{localStorage.setItem('studio-cloud-auto','off')}catch(e){}"); p.goto(BASE)
        p.set_input_files("#file", {"name": "s.csv", "mimeType": "text/csv", "buffer": CSV.encode()}); p.wait_for_selector("#fc-thread .file-ready"); return c, p, errs
    for name, steps in CASES.items():
        c, p, errs = start(); first = p.evaluate(STATE)
        try:
            for f in steps: f(p)
            live = p.evaluate(STATE); moved = live != first; expect = "Undo" not in name and "undone" not in name; again(p); got = p.evaluate(STATE)
            check(f"{name}: the same table, every cell in order", got == live and moved == expect and note(p).count() == 0, [p.evaluate("[T.n, T.cols.map(c => c.name)]"), live[:90], moved])
            if name == "a column made by a formula": again(p); check("reopened twice, still the same", p.evaluate(STATE) == live); ask("average half by region")(p); check("and it can be worked on", "half" in p.locator("#fc-thread .msg.ai").last.inner_text().lower())
        except Exception as e: check(f"{name}: ran to its end", False, str(e)[:300])
        bad += errs; c.close()
    c, p, errs = start(); ask("total revenue by region")(p); swap("cut")(p); again(p, "delete c.now.table;"); check("a table too large to keep: the chat says it is not as it was left", note(p).count() == 1 and "9 rows and 3 columns" in note(p).inner_text(), note(p).all_inner_texts())
    c.close(); c, p, errs = start(); ask("create half = revenue / 2", "total half by region")(p); again(p, "delete c.now; c.turns.forEach(t => { delete t.made; delete t.madeOnly; });"); check("a chat saved before this was kept: said too", note(p).count() == (1 if p.evaluate("typeof Canvas !== 'undefined' && !!Canvas.key") else 0), note(p).all_inner_texts()); c.close()
    c, p, errs = start(); ask("total revenue by region")(p); again(p, "delete c.now; c.turns.forEach(t => { t.data = { name: 's.csv', n: 61, cols: 3, key: 'other' }; });"); check("a chat from the other layout opens with its answers", p.evaluate("FileChat.S.log.length") == 1 and not errs, errs[:2]); c.close()
    check("no page errors", not bad, bad[:3]); b.close()
print(f"{sum(res)} of {len(res)} passed"); raise SystemExit(0 if all(res) else 1)
