"""Under a finished plan: what each step did, Undo the whole plan (the very table it began with comes back), Run again (same start, same
result), and a saved chat that goes back too. No AI is used. Run by run.sh (the site on 8766)."""
import random
from playwright.sync_api import sync_playwright
from lib import BASE, make, check, res, shot
random.seed(3)
ROWS = [(["North", "South", "East", "West"][i % 4], 1 + i % 9, round((1 + i % 9) * 12.5 + random.random() * 20, 2), f"2026-{1 + i % 12:02d}-{1 + i % 27:02d}") for i in range(80)]
CSV = ("region,units,revenue,date\n" + "\n".join(",".join(map(str, r)) for r in ROWS + ROWS[:6])).encode()
P = "delete the column units, then sort by revenue from highest to lowest and export as csv"
def ask(p, q):
    n = p.locator("#fc-thread .msg.ai").count(); p.fill("#fc-q", q); p.click("#fc-go"); p.wait_for_function("n => document.querySelectorAll('#fc-thread .msg.ai').length > n", arg=n); done(p)
def done(p): p.wait_for_timeout(300); p.wait_for_function("document.querySelector('#fc-go').dataset.state === 'send' && !FileChat.S.planning && !FileChat.S.busy", timeout=120000)
def start(b, vp=None):
    c, p, errs = make(b, public=True, wait=True, **({"vp": vp} if vp else {})); p.add_init_script("try{localStorage.setItem('studio-cloud-auto','off')}catch(e){}"); p.goto(BASE)
    p.set_input_files("#file", {"name": "shop.csv", "mimeType": "text/csv", "buffer": CSV}); p.wait_for_selector("#fc-thread .file-ready"); return c, p, errs
state = lambda p: p.evaluate("JSON.stringify([T.n, T.edited, T.cols.map(c => [c.name, c.kind, [...c.v]])])")
end = lambda p: p.locator("#fc-thread .plan-end").last
press = lambda p, t: end(p).locator(".plan-tools button", has_text=t).click()
note = lambda p: end(p).locator(".plan-note").inner_text()
with sync_playwright() as pw:
    b = pw.chromium.launch(); c, p, errs = start(b); p.evaluate("window.T0 = T"); was = state(p)
    ask(p, P); after = state(p); check("the plan changed the table", after != was and p.evaluate("T.cols.length") == 3)
    end(p).locator(".plan-how summary").click(); t = end(p).locator(".plan-how").inner_text()
    check("what each step did: tool and sizes before and after", "Calculated in the studio" in t and "from 86 rows × 4 columns to 86 rows × 3 columns" in t and "still 86 rows × 3 columns" in t and "Table export" in t, t); shot(p, "plan-tools.png")
    press(p, "Undo the whole plan"); check("undo brings back the very same table", p.evaluate("T === T0") and state(p) == was and "86 rows × 4 columns" in note(p), note(p))
    check("no undo is offered twice", p.locator("#fc-thread .plan-tools button", has_text="Undo").count() == 0 and p.locator("#fc-thread .changed button", has_text="Undo").count() == 0)
    ask(p, "average units by region"); check("questions work on the restored table", "units" in p.locator("#fc-thread .msg.ai").last.inner_text().lower() and p.locator("#fc-thread .msg.ai").last.locator("figure").count() >= 1, p.locator("#fc-thread .msg.ai").last.inner_text()[:200])
    p.locator("#fc-thread .plan-end").first.locator("button", has_text="Run again").click(); done(p); check("run again gives the same result", state(p) == after and "All 3 jobs done" in end(p).inner_text(), end(p).inner_text()[:200])
    n = p.locator("#fc-thread .plan-end").count(); press(p, "Run again"); done(p); check("run again right after a plan starts from the same table, so nothing fails", p.locator("#fc-thread .plan-end").count() == n + 1 and state(p) == after and "All 3 jobs done" in end(p).inner_text(), end(p).inner_text()[:300])
    # a later change protects the work after the plan
    ask(p, "remove duplicates"); later = state(p); press(p, "Undo the whole plan"); check("a later change is not lost", state(p) == later and "changed after this plan" in note(p), note(p))
    ask(p, "undo"); check("undoing the later change returns the plan's own table", state(p) == after); press(p, "Undo the whole plan"); check("then the plan can be undone", p.evaluate("T === T0"), note(p))
    ask(p, "undo"); check("no half-way step of an undone plan comes back", state(p) == was, p.locator("#fc-thread .msg.ai").last.inner_text())
    # a plan with no change has nothing to undo
    ask(p, "total revenue by region and average units by region"); check("no Undo where nothing changed", end(p).locator("button", has_text="Undo").count() == 0 and end(p).locator("button", has_text="Run again").count() == 1)
    check("no page errors", not errs, errs[:3]); c.close()
    # python changes and a saved chat
    c, p, errs = start(b); ask(p, "create ratio = revenue / units, then delete the column date, and export as csv"); s1 = p.evaluate("T.cols.map(c => c.name)"); check("a column made by formula is part of a plan", s1 == ["region", "units", "revenue", "ratio"], [s1, end(p).inner_text()[:300]])
    press(p, "Undo the whole plan"); u = p.evaluate("T.cols.map(c => c.name)"); check("undo covers it too", u == ["region", "units", "revenue", "date"], u)
    ask(p, "create half = revenue / 2"); u = p.evaluate("T.cols.map(c => c.name)"); check("the calculation engine works on the restored table", u == ["region", "units", "revenue", "date", "half"], u)
    # a saved chat whose plan changed the table with Python: replayed as it was left, undone or not
    for back, want in [(None, 3), (1, 4)]:
        n = p.evaluate("""async back => { const raw = { columns: ["a", "b", "c", "d"], rows: [[1, 2, 3, 4], [5, 6, 7, 8], [9, 1, 2, 3]] }, turn = (q, code, x = {}) => ({ q, a: "Done.", how: "hosted", steps: code ? [{ name: "run_python", args: { code } }] : [], code: [], ...x });
          await FileChat.restore({ id: "t", created: 1, name: "t.csv", kind: "table", source: { raw: { ...raw, name: "t.csv", format: "CSV", notes: [], labels: {} } }, turns: [turn("one", ""), turn("two", "df = df.drop(columns=['a'])"), turn("three", "", back === null ? {} : { after: [back] })] }); return T.cols.length; }""", back)
        check(f"a saved chat replays the plan{' and its undo' if back else ''}", n == want, n)
    check("no page errors with saved chats", not errs, errs[:3]); c.close()
    # phone
    c, p, errs = start(b, (390, 760)); ask(p, P); check("on a phone the buttons fit and are easy to tap", p.evaluate("document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('.plan-tools button')].every(x => { const r = x.getBoundingClientRect(); return r.right <= innerWidth && r.height >= 44; })")); shot(p, "plan-tools-phone.png"); c.close(); b.close()
print(f"{sum(res)} of {len(res)} passed"); raise SystemExit(0 if all(res) else 1)
