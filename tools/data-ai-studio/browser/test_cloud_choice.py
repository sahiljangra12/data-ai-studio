"""When a question about a table needs an AI model, the studio picks cloud AI by itself after the built-in reader cannot
answer, sending only column summaries and saying so. With the setting turned off under Privacy & help, nothing is sent and
the answer offers cloud AI as a choice (this time, or always). Questions the reader can answer never go to the cloud. Run by run.sh (the site on 8766)."""
import os, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
from lib import BASE, make, check, res

CSV = ("region,units,sales,secret_note\n" + "".join(f"{['North','South','East','West'][i % 4]},{4 + i % 6},{60 + i * 7},note {i} for row-private-{i}\n" for i in range(40))).encode()
calls = []; down = {"on": False}; said = {"text": "Sales are driven mostly by units: a cloud answer."}
def cloud(r):
    if r.request.method == "GET":
        return r.fulfill(json=dict(ok=True, ai=True, file_chat=True, left=dict(day=5, month=5)), headers={"access-control-allow-origin": "*"})
    if down["on"]: return r.fulfill(status=503, json=dict(ok=False, reason="busy"), headers={"access-control-allow-origin": "*"})
    calls.append(r.request.post_data_json)
    r.fulfill(json=dict(ok=True, provider="Claude", content=[{"type": "text", "text": said["text"]}]), headers={"access-control-allow-origin": "*"})

def fask(p, q):
    n = p.locator("#fc-thread .msg.ai").count(); p.fill("#fc-q", q); p.click("#fc-go")
    p.wait_for_function("n => document.querySelectorAll('#fc-thread .msg.ai').length > n && document.querySelector('#fc-go').dataset.state === 'send'", arg=n, timeout=60000)
    return p.locator("#fc-thread .msg.ai").nth(p.locator("#fc-thread .msg.ai").count() - 1)
def last(p): return p.locator("#fc-thread .msg.ai").nth(p.locator("#fc-thread .msg.ai").count() - 1)
def wait_new(p, n):
    p.wait_for_function("n => document.querySelectorAll('#fc-thread .msg.ai').length > n && document.querySelector('#fc-go').dataset.state === 'send'", arg=n, timeout=60000)

with sync_playwright() as pw:
    b = pw.chromium.launch()
    c, p, errs = make(b, public=True); c.route("https://open-data-ai.netlify.app/api/data-ai", cloud)
    p.goto(BASE)
    p.set_input_files("#file", {"name": "shops.csv", "mimeType": "text/csv", "buffer": CSV})
    p.wait_for_function("() => document.querySelectorAll('#fc-thread .msg').length === 1", timeout=30000)
    a = fask(p, "What should a manager take away from this data?")
    check("by default: an open question goes to cloud AI by itself, with no permission box", "a cloud answer" in a.inner_text() and a.locator(".cloudask").count() == 0 and len(calls) >= 1, a.inner_text()[:300])
    sent = json.dumps(calls[0])
    check("only summaries are sent, never the rows", "row-private" not in sent and "units" in sent, sent[:300])
    check("the answer says who answered and what was sent", any(w in a.inner_text().lower() for w in ("cloud", "claude", "summar")), a.inner_text()[-260:])
    k = len(calls); a = fask(p, "What is the average sales by region?")
    check("questions the reader can answer never go to the cloud", len(calls) == k and "North" in a.inner_text() and "cloud answer" not in a.inner_text(), a.inner_text()[:200])
    vague = "average sales where region is flabbergasted"
    k = len(calls); a = fask(p, vague)
    check("a question the reader could only ask back about goes on to the cloud AI", len(calls) > k and "a cloud answer" in a.inner_text(), a.inner_text()[:200])
    check("it still sends only summaries", "row-private" not in json.dumps(calls[k:]))
    down["on"] = True; a = fask(p, "total sales for discombobulated shops")
    check("if the cloud AI cannot help, what the reader said stands", "a cloud answer" not in a.inner_text() and "I could not verify" in a.inner_text(), a.inner_text()[:300])
    down["on"] = False; k = len(calls); a = fask(p, "What should a manager do next with these shops?")
    check("a question asked right after a busy spell waits for the cloud and is answered", len(calls) > k and "a cloud answer" in a.inner_text(), a.inner_text()[:300])
    if not p.locator("#privacy-open").is_visible(): p.click("#side-open")
    p.click("#privacy-open")
    check("the setting is shown under Privacy & help, on by default", p.is_checked("#cloud-auto"))
    p.uncheck("#cloud-auto"); p.keyboard.press("Escape")
    check("it can be turned off", p.evaluate("localStorage.getItem('studio-cloud-auto')") == "off")
    if p.locator("#side-close").is_visible(): p.click("#side-close")
    k = len(calls); a = fask(p, "Write a short story about this data")
    check("turned off: nothing is sent, and the answer offers cloud AI as a choice", a.locator(".cloudask button").count() == 2 and len(calls) == k, a.inner_text()[:200])
    k = len(calls); fask(p, "total sales for bamboozled shops")
    check("turned off: a half-understood question is not sent either", len(calls) == k)
    a = fask(p, "Write a short poem about this data"); k = len(calls)
    n = p.locator("#fc-thread .msg.ai").count(); a.locator(".cloudask button.primary").click(); wait_new(p, n)
    check("this time: answered by cloud AI, and the setting stays off", "a cloud answer" in last(p).inner_text() and len(calls) > k and p.evaluate("localStorage.getItem('studio-cloud-auto')") == "off", last(p).inner_text()[:200])
    a = fask(p, "What story does this data tell?")
    n = p.locator("#fc-thread .msg.ai").count(); k = len(calls); a.locator(".cloudask button", has_text="Always").click(); wait_new(p, n)
    check("always: answered, and the choice is kept", "a cloud answer" in last(p).inner_text() and p.evaluate("localStorage.getItem('studio-cloud-auto')") == "on" and len(calls) > k)
    # a year the table does not hold: the average of the year column is exactly 2009, so a plain "is this number anywhere" check would let it pass
    said["text"] = "USA was there in 1999, 2009 and 2019."
    cup = "year,team,goals\n" + "".join(f"{y},{t},{g}\n" for y, t, g in [(1999,"USA",2),(1999,"CHN",5),(2003,"USA",0),(2003,"GER",3),(2015,"USA",7),(2015,"JPN",4),(2019,"USA",4),(2019,"NED",1)])
    p.goto(BASE); p.set_input_files("#file", {"name": "cup.csv", "mimeType": "text/csv", "buffer": cup.encode()}); p.wait_for_function("() => T && T.name.startsWith('cup')", timeout=30000)
    a = fask(p, "What should a coach learn from these tournaments?"); mine = [x for x in calls if "coach" in json.dumps(x["messages"][0])]      # the overview after opening a file asks its own question
    check("the AI is told which years the table holds", "1999, 2003, 2015, 2019" in json.dumps(mine[:1]), json.dumps(mine[:1])[:300])
    check("a made-up year is sent back to be corrected once", len(mine) == 2 and "2009" in json.dumps(mine[-1]["messages"][-1]), str(len(mine)))
    check("still there: it is marked, and the real years are not", a.locator("mark.unchecked").all_inner_texts() == ["2009"], str(a.locator("mark.unchecked").all_inner_texts()) + a.inner_text()[:300])
    # a question that names no column still belongs to the open table, and a source nobody looked up is not shown as one
    said["text"] = "The strongest team is USA."; k = len(calls); fask(p, "who is the strongest team?")
    check("a question about the strongest one is asked of the table, not of the world", len(calls) > k and all(x["file"].get("kind") == "table" for x in calls[k:]), json.dumps(calls[k:])[:300])
    said["text"] = "It was founded in 1904. Source: [FIFA history](https://www.fifa-history.example/founding) and https://made-up.example/page."; a = fask(p, "who founded FIFA?"); t0 = a.inner_text(); a = fask(p, "who invented football?"); t = a.inner_text()
    check("general knowledge beside a table says it is not from the table", "not read from your table" in t, t[:400])
    check("web addresses that no search returned are removed, and the answer says so", "made-up.example" not in t and a.locator("a[href*='example']").count() == 0 and all("Sources not confirmed" in x and "FIFA history" in x and "made-up.example" not in x for x in (t, t0)), t0[:300] + " || " + t[:500])
    p.evaluate("localStorage.setItem('studio-cloud-auto','off')"); p.reload(); p.set_input_files("#file", {"name": "cup2.csv", "mimeType": "text/csv", "buffer": cup.encode()}); p.wait_for_function("() => T && T.name.startsWith('cup2')", timeout=30000); p.wait_for_timeout(1500)      # the last chat comes back on a reload, with a table of its own
    k = len(calls); t = fask(p, "which year had the most teams and why did they come?").inner_text(); t2 = fask(p, "average goals by team").inner_text()
    check("cloud off: a doubtful answer says so and a clear one does not", len(calls) == k and "Check this reading" not in t2, t[:300] + " || " + t2[:300])
    check("no page errors", not errs, errs[:3])
    c.close(); b.close()
print(f"{sum(res)} of {len(res)} passed")
raise SystemExit(0 if all(res) else 1)
