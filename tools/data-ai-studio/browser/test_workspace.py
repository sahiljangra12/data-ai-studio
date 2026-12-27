"""Responsive workspace regression checks with a local CSV and no external requests."""
import os
from playwright.sync_api import sync_playwright
from lib import BASE

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page(has_touch=True, viewport={"width":390, "height":844}, service_workers="block")
    page.add_init_script("localStorage.setItem('studio-shell', 'classic')")   # written against the earlier layout; test_lab checks the new one
    page.add_init_script("localStorage.getItem('studio-first-look')||localStorage.setItem('studio-first-look','on');Object.defineProperty(navigator,'onLine',{get:()=>true,configurable:true})")   # these checks were written with the first look on
    page.route("https://**/*", lambda r: r.abort())
    page.goto(BASE)
    assert page.is_visible("#profile") and page.locator("#portraits input").count() == 6
    page.fill("#profile-name", "  Mira  ")
    page.click("#portraits label:nth-child(3)")
    page.select_option("#profession", label="Researcher")
    page.click("#profile-save")
    page.reload()
    assert not page.is_visible("#profile")
    hour = page.evaluate("new Date().getHours()")
    period = "morning" if hour < 12 else "afternoon" if hour < 18 else "evening"
    assert page.inner_text(".greet") == f"Good {period}, Mira"
    page.click("#profile-open")
    assert page.input_value("#profession") == "Researcher"
    assert page.is_checked("#portraits label:nth-child(3) input")
    page.click("#profile-clear")
    page.reload()
    assert not page.is_visible("#profile") and "Mira" not in page.inner_text(".greet")
    # Home keeps examples available without filling the opening screen.
    # Home: one line saying any format is taken, three questions to try, and no sample-data link.
    assert page.locator("#try-sample").count() == 0 and "all analysed here" in page.inner_text("#quick-line")
    assert page.locator("#modes").count() == 0 and page.is_visible("#mode-chip")      # the way of working is chosen from the button at the top
    if page.locator(".studio-signature.orb-on").count():                     # the orb: its picture changes from one moment to the next
        d0 = page.locator("#orb").screenshot(); page.wait_for_timeout(700)
        assert page.locator("#orb").screenshot() != d0, "the waves through the orb should move"
    else:
        d0 = page.get_attribute(".studio-signature svg path", "d"); page.wait_for_timeout(400)
        assert page.get_attribute(".studio-signature svg path", "d") != d0, "the waves behind the logo should move"
    page.click("#analysis-settings")
    assert page.is_visible("#privacy-dialog") and not page.is_checked("#cloud-help")
    page.keyboard.press("Escape")
    page.click("#paste-btn")
    assert page.is_visible("#paste") and not page.is_visible("#quick")
    page.press("#paste", "Escape")
    assert page.is_visible("#quick") and not page.is_visible("#pastebox")
    page.click("#side-open")
    page.wait_for_function("document.querySelector('.pane').inert")
    page.keyboard.press("Escape")
    page.wait_for_function("!document.querySelector('.pane').inert")
    assert not page.is_visible("#fc-brain")
    page.set_input_files("#file", {"name":"table.csv","mimeType":"text/csv","buffer":b"city,units,price\nAustin,22,44\nDallas,33,55\nDenver,43,45\nMiami,33,83\n"})
    page.wait_for_selector("#viewtabs:not([hidden])", state="attached")
    assert not page.is_visible("#quick") and not page.is_visible("#paste-btn")
    page.fill("#fc-q", "Average @pr")
    page.press("#fc-q", "Enter")
    assert page.input_value("#fc-q").strip() == "Average price"
    assert page.locator(".msg.user").count() == 0
    page.fill("#fc-q", "")
    page.click("#insert-col")
    page.click("#insert-option-1")
    assert page.input_value("#fc-q").strip() == "units"
    page.fill("#fc-q", "")
    page.select_option(".preview-heading select", label="units")
    assert page.locator(".bins span").count() == 18
    page.click(".preview-foot button")
    assert page.is_visible("#column-detail-1") and "Median" in page.inner_text("#column-detail-1")
    page.click("#column-detail-1 button")
    assert page.input_value("#toolform select") == "units"
    assert page.input_value("#tool-choice") == "one"
    assert page.locator("#suggest button").count() == 0
    page.click(".analysis-choices summary")
    page.wait_for_selector("#suggest button")
    page.click(".analysis-choices summary")
    page.click("#run")
    page.wait_for_selector("#results > *")
    page.click('[data-t="pane-cols"]')
    page.fill("#col-search", "UNIT")
    assert page.locator("#coltable tbody:visible").count() == 1
    page.fill("#col-search", "unmatched")
    page.click("#col-empty button")
    page.select_option("#col-type", "num")
    assert page.locator("#coltable tbody:visible").count() == 2
    page.click('[data-t="pane-rows"]')
    assert page.locator("#rowtable tbody tr").count() == 4
    assert page.locator("#extra-tools button:visible").count() >= 4          # every data tool is in the row, which scrolls sideways
    page.click('[data-t="projects"]')
    assert page.is_visible("#pr-add")
    page.click('[data-t="pane-cols"]')
    assert not page.is_visible("#filebar .exports")
    page.click("#filebar summary")
    assert page.locator("#filebar .exports button:visible").count() == 7      # CSV, Excel, OpenDocument, tabs, JSON, Stata, Parquet
    page.click("#filebar summary")
    (page.locator("#os-menu").is_visible() and page.click("#os-menu"), page.click("#os-tabs [data-k=chat]")) if page.locator("#os-tabs").is_visible() or page.locator("#os-menu").is_visible() else page.evaluate("FileChat.view('chat')")
    for width in (320, 390, 768, 820, 1024, 1440, 390):
        page.set_viewport_size({"width":width,"height":850})
        page.wait_for_timeout(450)  # sidebar transition
        wb = width >= 901                                   # the workbench: rail, data, results and one command bar, always side by side
        assert page.evaluate("document.documentElement.classList.contains('wb')") == wb, width
        assert page.is_visible("#split-view") == (768 <= width < 901), width
        if wb:
            assert page.is_visible("#explore") and page.is_visible("#filechat") and page.is_visible("#rail-history") and page.is_visible("#wb-soft")
            assert page.evaluate("(() => { const r = s => document.querySelector(s).getBoundingClientRect(), rail = r('#view-switch'), data = r('#explore'), res = r('#filechat'), bar = r('.askbar'); return rail.right <= data.left + 1 && data.right <= res.left + 1 && bar.left >= rail.right - 1 && bar.right <= res.left + 1 && bar.bottom <= innerHeight && rail.height > rail.width * 3; })()"), width
        elif width >= 768:
            page.click("#split-view")
            assert page.is_visible("#explore") and page.is_visible("#filechat")
            assert page.evaluate("document.querySelector('#filechat').getBoundingClientRect().right <= document.querySelector('#explore').getBoundingClientRect().left")
        if width >= 768:
            if width == 1440:
                page.select_option("#col-type", "")
                page.click("#coltable tbody:first-of-type button")
                assert page.input_value(".preview-heading select") == "0"
                page.select_option(".preview-heading select", label="price")
                assert "price" in page.inner_text(".current-column")
                before = int(page.get_attribute("#divider", "aria-valuenow"))
                page.press("#divider", "ArrowLeft")           # the divider moves left: the results on the right grow
                assert int(page.get_attribute("#divider", "aria-valuenow")) > before
                page.press("#divider", "Enter")
                assert int(page.get_attribute("#divider", "aria-valuenow")) == before
        assert page.evaluate("['.ctools','.sbar','.pane'].every(s=>{const e=document.querySelector(s);return e.scrollWidth<=e.clientWidth+1})"), width
        page.locator("#os-menu").is_visible() and page.click("#os-menu"); page.click("#os-tabs [data-k=data]" if page.locator("#os-tabs").is_visible() else "#v-explore")
        assert page.is_visible("#filechat") == wb
        (page.locator("#os-menu").is_visible() and page.click("#os-menu"), page.click("#os-tabs [data-k=chat]")) if page.locator("#os-tabs").is_visible() or page.locator("#os-menu").is_visible() else page.evaluate("FileChat.view('chat')")
        assert page.is_visible("#fc-q")
    page.fill("#fc-q","how many rows are there?")
    page.click("#fc-go")
    page.wait_for_function("document.querySelector('#fc-go').dataset.state === 'send' && document.querySelector('#fc-thread .aitext')")
    assert "4" in page.locator("#fc-thread .aitext").last.inner_text()
    page.wait_for_function("Chats.list().length > 0")
    page.click("#side-open")
    page.click("#side-new")
    page.click("#pickup .pk")
    page.wait_for_function("FileChat.S.log.length === 1 && !FileChat.S.busy")
    assert "table.csv" in page.inner_text("#fc-file")
    page.click("#side-open")
    page.click("#side-new")
    page.set_input_files("#file", {"name": "Sample shop sales.csv", "mimeType": "text/csv", "buffer": open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "docs", "data", "sample-shop-sales.csv"), "rb").read()})
    page.wait_for_function("() => T && T.n > 3000")
    page.get_by_text("View rows",exact=True).click()
    page.click("#rows-next")
    assert page.inner_text("#rowtable tbody tr:first-child th") == "51"
    page.click("#rows-prev")
    assert page.inner_text("#rowtable tbody tr:first-child th") == "1"
    page.fill("#row-query","coffee")
    page.wait_for_function("document.querySelector('#rownote').textContent.includes('matching')")
    assert page.locator("#rowtable tbody tr").count() == 50
    page.click("#rows-next")
    assert int(page.inner_text("#rowtable tbody tr:first-child th")) > 50
    page.fill("#row-query","no result here")
    page.click("#row-empty button")
    assert page.inner_text("#rowtable tbody tr:first-child th") == "1"
    page.click("#side-open")
    page.click("#side-new")
    page.locator("#fc-q").evaluate(r"""el => {
      const data = new DataTransfer();
      data.setData("text/plain","city\tprice\nAustin\t2\nDenver\t\nDallas\t4");
      el.dispatchEvent(new ClipboardEvent("paste",{clipboardData:data,cancelable:true}));
    }""")
    assert page.is_visible("#paste") and not page.input_value("#fc-q")
    page.press("#paste","Control+Enter")
    try:
        page.get_by_text("View rows",exact=True).click()
    except Exception:                                    # slow machines have failed here: say what the page showed
        print("STATE", page.evaluate("""[typeof T !== 'undefined' && T ? [T.name, T.n] : null, document.querySelector('#fc-thread').innerText.slice(-500), document.querySelector('#paste').value, document.querySelector('#status').textContent, FileChat.S.kind, !!FileChat.S.busy, document.activeElement.id || document.activeElement.tagName, document.querySelector('#pastebox').hidden]"""))
        raise
    page.click("#row-gaps")
    page.wait_for_function("document.querySelectorAll('#rowtable tbody tr').length === 1")
    assert "Denver" in page.inner_text("#rowtable tbody") and page.evaluate("T.n") == 3
    browser.close()
    print("Workspace checks passed")
