"""Suggestions for a document come from that document. A research paper full of the words education, experience, skills and projects is a paper, not a
résumé; a real résumé still is one; each suggestion names something in the file and leads to an answer from it; the AI's own suggestions are dropped when
the file does not hold their words."""
import io, json, os, sys
from playwright.sync_api import sync_playwright
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, PageBreak
URL = "http://localhost:8766/"; bad = n = 0; ss = getSampleStyleSheet()
def check(name, ok, why=""):
    global bad, n; n += 1; bad += not ok; print(("ok   " if ok else "FAIL ") + name + ("" if ok else f"  {str(why)[:500]}"))
def pdf(parts):
    b = io.BytesIO(); f = []
    for k, t in parts: f += [PageBreak()] if k == "break" else [Paragraph(t, ss[{"h": "Heading2", "t": "Title"}.get(k, "Normal")]), Spacer(1, 7)]
    SimpleDocTemplate(b, pagesize=letter).build(f); return b.getvalue()
body = "Mentor hours raise retention when prior experience is low, and education or skills matter less than mentor hours do. Workers with experience in earlier projects keep their skills for longer, and education projects with mentor hours cost less to run. "
PAPER = pdf([("t", "Mentor Hours and Who Stays"), ("p", "A. Researcher, a.researcher@uni.edu"), ("h", "Abstract"), ("p", "This paper studies how education, experience, skills and projects shape who stays in a job. We find that ten more mentor hours raised one-year retention by 4.2 points among new workers. We show that the effect fades after eighteen months of work. In 2019. 27 plants took part."), ("h", "1 Introduction"), ("p", body * 4 + "Earlier work (Smith, 2019; Rao et al., 2021) looks at pay."),
    ("p", "Definition 1 (Quiet attrition). Quiet attrition is the loss of effort before a worker leaves. Quiet attrition is measured by weekly output, and quiet attrition comes before most exits."), ("break", ""), ("h", "2 Shift rotation and fatigue"), ("p", "Shift rotation changes sleep, and shift rotation adds to fatigue over the winter months. " * 5 + body * 3), ("h", "3 Results"), ("p", "The results show that mentor hours cut exits by 11% in the first year. " + body * 4), ("break", ""), ("h", "4 Conclusion"), ("p", "We conclude that mentor hours work best early in a job. " + body * 3), ("h", "References"), ("p", "Smith, J. (2019). Pay and exit. Journal of Work, 12(3), 1-20."), ("p", "Rao, P. et al. (2021). Skills and projects. doi:10.1000/xyz")])
CV = pdf([("t", "Asha Verma"), ("p", "asha@mail.com | +1 410 555 0100 | linkedin.com/in/asha"), ("h", "EDUCATION"), ("p", "Johns Hopkins University, MSE in Data Science, 2026 to 2028"), ("p", "Delhi University, BSc in Statistics, 2022 to 2025"), ("h", "RESEARCH EXPERIENCE"), ("p", "Research assistant, River Lab, cleaned gauge data from 40 stations"), ("h", "TECHNICAL SKILLS AND CERTIFICATIONS"), ("p", "Python, R, Stata, SQL and ArcGIS")])
MEMO = pdf([("t", "Canteen changes"), ("p", "The canteen opens at eight from Monday. The salad counter moves to the east hall, and the salad counter will take cards only. Staff who bring lunch can use the east hall. The salad counter closes at three. The east hall is open to all staff.")])
LEASE = pdf([("t", "Residential Lease Agreement"), ("p", "This Agreement is made between Jane Roe and Sam Poe. The Landlord shall keep the roof in repair. The Tenant shall pay rent of $1,200 on the first day of each month. Either party may terminate this Agreement with 60 days notice. This Agreement is governed by the laws of Maryland. The Tenant shall indemnify the Landlord.")])
chips = lambda p: p.evaluate("() => [...document.querySelector('#fc-thread .msg.ai').querySelectorAll('.quick button')].map(x => x.innerText)")
def page(b, auto="off", **k):
    c = b.new_context(**k); c.add_init_script("localStorage.getItem('studio-first-look')||localStorage.setItem('studio-first-look','on');Object.defineProperty(navigator,'onLine',{get:()=>true,configurable:true})"); c.add_init_script(f"localStorage.setItem('studio-profile-v1',JSON.stringify({{name:'S',avatar:0,profession:'Researcher'}}));localStorage.setItem('studio-cloud-auto','{auto}')"); p = c.new_page(); p.errs = []; p.on("pageerror", lambda e: p.errs.append(str(e))); return c, p
def opn(p, name, data, mime="application/pdf"):
    p.goto(URL); p.wait_for_timeout(500); p.set_input_files("#file", {"name": name, "mimeType": mime, "buffer": data}); p.wait_for_function("() => FileChat.S.kind === 'document' && document.querySelector('#fc-thread .quick button')", timeout=60000); p.wait_for_timeout(300); return chips(p)
def ask(p, q):
    p.fill("#fc-q", q); p.click("#fc-go"); p.wait_for_timeout(500); p.wait_for_function("() => document.querySelector('#fc-go').dataset.state === 'send'", timeout=60000); p.wait_for_timeout(250); return p.locator("#fc-thread .msg.ai").last.inner_text()
with sync_playwright() as pw:
    b = pw.chromium.launch(); c, p = page(b)
    s = opn(p, "mentor-hours.pdf", PAPER); hello = p.locator("#fc-thread .msg.ai").first.inner_text()
    check("a paper that repeats education, experience, skills and projects is a paper", "research paper" in hello and not any("résumé" in x or "skills" in x or "experience" in x for x in s), (hello[:200], s))
    check("its suggestions name what is in it", any("mentor hours" in x.lower() for x in s) and any("quiet attrition" in x.lower() for x in s) and len(s) == 4, s)
    for q in s: a = ask(p, q); check(f"it can answer “{q}”", "could not find" not in a and len(a) > 60, a)
    a = ask(p, "What are the main findings?"); check("main findings: its own result sentences, whole", "ten more mentor hours raised one-year retention by 4.2 points among new workers" in a.replace("\n", " ") and "Smith" not in a, a)
    check("two sentences are never joined into a number", "2019.27" not in p.evaluate("document.querySelector('#fc-thread').innerText") and "2019.27" not in ask(p, "what does it say about plants"))
    s = opn(p, "asha.pdf", CV); check("a real résumé is still one, with the sections it has", s[0] == "Summarise this résumé" and "What skills does it mention?" in s and "What projects does it describe?" not in s, s)
    a = ask(p, "Summarise this résumé"); check("its summary is its own sections, and no chart (there is no “sum” in résumé)", "Johns Hopkins University" in a and "River Lab" in a and "ArcGIS" in a and p.locator("#fc-thread .viz").count() == 0, a)
    s = opn(p, "memo.pdf", MEMO); check("a short memo: no type is claimed, its topics are offered", s[0] == "Summarise this document" and any("salad counter" in x or "east hall" in x for x in s), s); check("no question about dates or amounts it does not have", not any("date" in x or "amount" in x for x in s), s)
    s = opn(p, "lease.pdf", LEASE); check("a lease: ending it, the rent, the amounts", s[0] == "Summarise this agreement" and "How can it be terminated?" in s and any("rent" in x for x in s), s)
    s = opn(p, "clean.py", b"import os\ndef load_table(path):\n    return open(path).read()\ndef drop_blank(rows):\n    return [r for r in rows if r]\n", "text/x-python"); check("a script: its own functions", any("load_table" in x for x in s) and any("drop_blank" in x for x in s), s)
    s = opn(p, "nota.txt", ("El comedor abre a las ocho desde el lunes. La barra de ensaladas se traslada a la sala este y la barra de ensaladas acepta solo tarjetas. " * 6).encode(), "text/plain"); check("another language: only the plain question", s == ["Summarise this document"], s)
    check("no page errors", not p.errs, p.errs); c.close()
    # the AI's own suggestions
    def cloud(r):
        h = {"access-control-allow-origin": "*"}
        if r.request.method == "GET": return r.fulfill(json=dict(ok=True, ai=True, file_chat=True, free=["Groq"], left=dict(day=0, month=0)), headers=h)
        r.fulfill(json=dict(ok=True, provider="Groq", content=[{"type": "text", "text": "**What it is:** a paper on mentor hours.\n\n>> How is quiet attrition measured? | How do blockchain wallets work? | How long do mentor hours keep working?"}], stop_reason="end_turn"), headers=h)
    c, p = page(b, "on", viewport={"width": 390, "height": 760}, has_touch=True, is_mobile=True); c.route("https://open-data-ai.netlify.app/api/data-ai", cloud); opn(p, "mentor-hours.pdf", PAPER); p.wait_for_function("() => document.querySelector('.about-file .aitext strong')", timeout=60000); p.wait_for_timeout(500); s = chips(p)
    check("the AI's questions are used when the file holds their words", "How is quiet attrition measured?" in s and "How long do mentor hours keep working?" in s, s); check("and dropped when it does not", not any("blockchain" in x for x in s) and len(s) <= 4, s); check("the question line itself is not shown in the overview", ">>" not in p.inner_text(".about-file") and "blockchain" not in p.inner_text(".about-file"))
    check("phone: nothing past the edge", p.evaluate("[...document.querySelectorAll('.quick button')].every(x => x.getBoundingClientRect().right <= innerWidth)")); check("no page errors (cloud)", not p.errs, p.errs)
print(f"{n - bad} of {n} passed"); sys.exit(1 if bad else 0)
