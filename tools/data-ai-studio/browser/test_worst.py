"""Real but unkind files: long names, other scripts, one row, an empty column, an outcome that never changes.
python test_worst.py (the site on 8766, as in run.sh)"""
import sys, io, csv
sys.argv = sys.argv[:1]
from lib import *
import test_handy as H
def mk(name, cols, rows):
    s = io.StringIO(); w = csv.writer(s); w.writerow(cols); w.writerows(rows); return {"name": name, "mimeType": "text/csv", "buffer": s.getvalue().encode()}
COL = "respondent_primary_contact_email_address_verified_2026"; NAME = "Q3-2026 household survey – Osmanabad & Varanasi (cleaned, weighted, FINAL v12 copy 3).csv"
WHO = ["Aleksandra Wiśniewska-Kowalczyk", "Jo", "bartholomew.fitzgerald@northwind-industries-holdings.example.com", "หน่วยงานสิ่งแวดล้อมแห่งชาติ", "محمد عبد الرحمن", ""]
LONG = mk(NAME, ["Household disposable income per capita, purchasing power parity adjusted (constant 2021 international $)", COL, "स्वास्थ्य केंद्र", "revenue"], [[1284567890.12 + i * 7919, WHO[i % 6], ["जयपुर", "दिल्ली", "मुंबई"][i % 3], "" if i % 5 == 0 else 9.87e15 + i * 1e12] for i in range(160)])
SPILL = "(() => { const c = document.querySelector('.cv').getBoundingClientRect(), out = []; const w = document.createTreeWalker(document.querySelector('.cv'), 4); for (let n; (n = w.nextNode());) { if (!n.data.trim() || n.parentElement.closest('table,.dg-view,svg')) continue; const r = document.createRange(); r.selectNodeContents(n); for (const q of r.getClientRects()) if (q.width && q.right > innerWidth + 1) { out.push(n.data.slice(0, 40)); break; } } return out })()"
def main(b):
    for w, h, t in [(320, 568, True), (390, 844, True), (820, 1180, True)]:
        c, p, e = H.page(b, w, h, t); H.load(p, LONG); p.evaluate("Canvas.open('overview')"); p.wait_for_timeout(500); r = p.evaluate(SPILL); check(f"{w}: a long column name stays on the screen", not r, r)
        r = p.evaluate("[...document.querySelectorAll('.mact .thumb')].filter(x => x.offsetWidth).map(x => x.offsetWidth)"); check(f"{w}: the thumbs are wide enough for a finger", all(x >= 44 for x in r), r); check("no errors", not e, e[:2]); c.close()
    c, p, e = H.page(b, 1440, 900); H.load(p, LONG); r = p.evaluate("(() => { const s = document.querySelector('#side').getBoundingClientRect(); return [...document.querySelectorAll('.lb-mid .lb-nav button')].filter(x => x.offsetWidth).map(x => x.getBoundingClientRect()).filter(x => x.left < s.left || x.right > s.right).length })()"); check("a long project name leaves the side panel as it was", r == 0, r)
    H.load(p, mk("one.csv", ["name", "value"], [["Jo", 1]])); t = p.inner_text("body"); check("one row is a row", "1 rows" not in t and "1 row" in t)
    H.load(p, mk("empty column.csv", ["a", "b"], [["", i] for i in range(30)])); H.ask(p, "Average of a"); check("an empty column is said to be empty", "empty in all 30 rows" in H.last(p)[1], H.last(p)[1])
    H.load(p, mk("flat.csv", ["id", "v"], [[i, 5] for i in range(40)])); H.ask(p, "Run a regression of v on id"); check("an outcome that never changes is explained", "same value in every row" in H.last(p)[1], H.last(p)[1])
    check("the console gives an answer for it too", p.evaluate("Py.stata('regress v id').then(r => r.fit && r.fit.n === 40, e => e.message)") is True); check("no errors", not e, e[:2]); c.close()
if __name__ == "__main__":
    with sync_playwright() as pw: b = pw.chromium.launch(); main(b); b.close()
    print(f"{sum(res)}/{len(res)}"); sys.exit(0 if all(res) else 1)
