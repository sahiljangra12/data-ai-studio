/* Data AI Studio: interactive figures, maps and tables made by Python or R code (Plotly, Bokeh, Folium, leaflet, DT, gt).

   Widgets.show(host, html, title) draws a whole HTML page in a sandboxed frame (widget.html): it runs apart from the studio,
   cannot read the page, the table or anything saved, and can send nothing out. Widgets.gather(read, dir) makes one page of an
   R widget and the scripts and styles beside it. Needs core.js (el). */
const Widgets = (() => {
  const inFrame = new Map();
  addEventListener("message", e => {
    const w = e.data && e.data.widget && inFrame.get(e.source); if (!w) return;
    if (e.data.widget === "ready") w.frame.contentWindow.postMessage({ html: w.html }, "*");
    else if (e.data.widget === "height") w.frame.style.height = Math.min(900, Math.max(80, Math.ceil(+e.data.height || 0) + 2)) + "px";
  });
  function show(host, html, title) {
    const fig = el("figure", "cd-fig cd-widget"), frame = document.createElement("iframe"), name = (title || "figure").replace(/[^\w -]+/g, "").trim().slice(0, 60) || "figure";
    frame.setAttribute("sandbox", "allow-scripts allow-downloads"); frame.title = title || "Interactive figure"; frame.src = "widget.html"; frame.style.height = "460px";
    const save = el("a", "", "Save as a web page"); save.href = URL.createObjectURL(new Blob([html], { type: "text/html" })); save.download = name + ".html";
    fig.append(frame, save); host.append(fig); inFrame.set(frame.contentWindow, { frame, html }); return fig;
  }
  const b64 = u8 => { let s = ""; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode(...u8.subarray(i, i + 32768)); return btoa(s); };
  const TYPES = { png: "image/png", gif: "image/gif", jpg: "image/jpeg", svg: "image/svg+xml", woff: "font/woff", woff2: "font/woff2", ttf: "font/ttf" };
  /* read(path) -> Uint8Array. Scripts and styles named in the page are put inside it. */
  async function gather(read, dir) {
    const text = async p => new TextDecoder().decode(await read(p)), local = u => u && !/^(?:[a-z]+:|\/\/|#)/i.test(u), join = (a, b) => { const out = []; (a + "/" + decodeURIComponent(b.split(/[?#]/)[0])).split("/").forEach(x => { if (x === "..") out.pop(); else if (x !== ".") out.push(x); }); return out.join("/"); };
    const doc = new DOMParser().parseFromString(await text(dir + "/index.html"), "text/html");
    for (const s of doc.querySelectorAll("script[src]")) if (local(s.getAttribute("src"))) { try { const t = await text(join(dir, s.getAttribute("src"))); s.removeAttribute("src"); s.textContent = t.replace(/<\/(script)/gi, "<\\/$1").replace(/<!--/g, "<\\!--"); } catch (e) { s.remove(); } }
    for (const l of doc.querySelectorAll('link[rel="stylesheet"][href]')) if (local(l.getAttribute("href"))) {
      try {
        const at = join(dir, l.getAttribute("href")), base = at.replace(/\/[^/]*$/, ""); let css = await text(at); const urls = [...new Set([...css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)].map(m => m[1]).filter(local))];
        for (const u of urls) { const type = TYPES[(/\.(\w+)(?:[?#]|$)/.exec(u) || [])[1]]; if (!type) continue; try { css = css.split(u).join(`data:${type};base64,${b64(await read(join(base, u)))}`); } catch (e) { /* that picture is not there */ } }
        const st = doc.createElement("style"); st.textContent = css.replace(/<\/style/gi, "<\\/style"); l.replaceWith(st);
      } catch (e) { l.remove(); }
    }
    return "<!DOCTYPE html>\n" + doc.documentElement.outerHTML;
  }
  return { show, gather };
})();
