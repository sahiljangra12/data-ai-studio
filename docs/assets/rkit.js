/* Data AI Studio: what makes R packages work in the browser's R (webR). Used by code.js.

   RKit.LOADER   JavaScript for R's own worker (webr::eval_js). R's package loader there has two faults. A compiled package that
                 fails to load leaves half its symbols behind, and every compiled package after it then fails too; the
                 leftovers are cleared. And packages built for several threads (xgboost, lightgbm) are refused because this
                 page has one: they run well on one, so their memory is marked as ordinary memory as they load.
   RKit.SETUP    R code run once: installs while a script runs,
                 and widgets (plotly, leaflet, DT, gt, kableExtra) saved as pages for the studio to show.
   RKit.wanted(code)  the packages a script names, so they can be fetched before it runs.
   RKit.why(name)     what to use for a package that has no browser build. */
const RKit = (() => {
  const LOADER = `(() => { try {
    if (typeof loadWebAssemblyModule !== "function" || globalThis.__studioLoader) return 0;
    const ordinary = bin => {
      const u = new Uint8Array(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength)); let p = 8;
      const leb = () => { let r = 0, s = 0, b; do { b = u[p++]; r += (b & 127) * 2 ** s; s += 7; } while (b & 128); return r; };
      const limits = () => { const f = leb(); leb(); if (f & 1) leb(); };
      while (p < u.length) {
        const id = u[p++], size = leb(), end = p + size;
        if (id === 2) {
          for (let c = leb(); c > 0; c--) {
            let n = leb(); p += n; n = leb(); p += n; const kind = u[p++];
            if (kind === 0) leb(); else if (kind === 1) { p++; limits(); } else if (kind === 2) { u[p] &= ~2; limits(); } else if (kind === 3) p += 2; else { p++; leb(); }
          }
          return u;
        }
        p = end;
      }
      return u;
    };
    const load = loadWebAssemblyModule;
    loadWebAssemblyModule = (bin, ...rest) => {
      let b = bin; try { if (ArrayBuffer.isView(bin)) b = ordinary(bin); } catch (e) { b = bin; }
      const tidy = e => { for (const [k, g] of Object.entries(GOT)) if (g.value == -1) delete GOT[k]; for (const [k, d] of Object.entries(LDSO.loadedLibsByName)) if (d.exports === "loading") delete LDSO.loadedLibsByName[k]; throw e; };
      try { const r = load(b, ...rest); return r && typeof r.then === "function" ? r.catch(tidy) : r; } catch (e) { tidy(e); }
    };
    globalThis.__studioLoader = 1; return 1;
  } catch (e) { return 0; } })()`;
  const SETUP = `
.studio <- new.env()
.studio$pages <- character()
.studio$tried <- character()
.studio$install <- function(pkgs, ...) {
  pkgs <- setdiff(as.character(unlist(pkgs)), rownames(installed.packages()))
  if (length(pkgs)) suppressWarnings(webr::install(pkgs, quiet = TRUE))
  invisible(NULL)
}
.studio$page <- function(x) {
  d <- tempfile("widget"); dir.create(d); f <- file.path(d, "index.html")
  if (inherits(x, "gt_tbl")) writeLines(gt::as_raw_html(x, inline_css = FALSE), f)
  else if (inherits(x, c("shiny.tag", "shiny.tag.list", "htmlwidget"))) htmltools::save_html(htmltools::as.tags(x, standalone = TRUE), f, libdir = "lib")
  else writeLines(as.character(x), f)
  .studio$pages <- c(.studio$pages, d)
  invisible(x)
}
.studio$draw <- function(pkg, classes) {
  g <- function(...) for (k in classes) registerS3method("print", k, function(x, ...) .studio$page(x), envir = baseenv())
  if (isNamespaceLoaded(pkg)) g()
  setHook(packageEvent(pkg, "onLoad"), g)
}
.studio$draw("htmlwidgets", "htmlwidget"); .studio$draw("gt", "gt_tbl"); .studio$draw("kableExtra", "kableExtra"); .studio$draw("htmltools", c("shiny.tag", "shiny.tag.list"))
.studio$draw("reactable", "reactable")
.studio$shims <- new.env()
.studio$shims$install.packages <- function(pkgs, ...) .studio$install(pkgs)
.studio$shims$View <- function(x, ...) print(utils::head(as.data.frame(x), 50))
.studio$shims$dev.new <- function(...) invisible(NULL)
.studio$shims$x11 <- .studio$shims$windows <- .studio$shims$quartz <- .studio$shims$dev.new
.studio$need <- function(p) if (length(p) == 1 && !is.na(p) && !(p %in% .studio$tried) && !nzchar(system.file(package = p))) {
  .studio$tried <- c(.studio$tried, p)
  .studio$install(p)
}
.studio$shims$library <- function(package, ..., character.only = FALSE) {
  if (missing(package)) return(base::library(...))
  if (!character.only) package <- as.character(substitute(package))
  .studio$need(package)
  base::library(package, ..., character.only = TRUE)
}
.studio$shims$require <- function(package, ..., character.only = FALSE) {
  if (!character.only) package <- as.character(substitute(package))
  .studio$need(package)
  base::require(package, ..., character.only = TRUE)
}
.studio$shims$requireNamespace <- function(package, ...) { .studio$need(package); base::requireNamespace(package, ...) }
.studio$shims$loadNamespace <- function(package, ...) { if (is.character(package)) .studio$need(package); base::loadNamespace(package, ...) }
attach(.studio$shims, name = "studio", warn.conflicts = FALSE)
`;
  const plain = code => code.replace(/("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')|#.*$/gm, (m, s) => s || "");
  const NAME = /^[A-Za-z][\w.]*$/;
  function wanted(code) {
    const t = plain(String(code)), out = new Set(); let m;
    const one = /\b(?:library|require)\s*\(\s*(?:package\s*=\s*)?(["']?)([A-Za-z][\w.]*)\1\s*([,)][^\n]*)/g; while ((m = one.exec(t))) if (m[1] || !/character\.only\s*=\s*T/.test(m[3])) out.add(m[2]);
    const ns = /\b(?:requireNamespace|loadNamespace|install\.packages|webr::install)\s*\(\s*(["'])([A-Za-z][\w.]*)\1/g; while ((m = ns.exec(t))) out.add(m[2]);
    const many = /\b(?:p_load|install\.packages|webr::install|lapply|sapply|purrr::walk|walk)\s*\(\s*(?:c\s*\()?([^()]*)\)/g;
    while ((m = many.exec(t))) { const load = /p_load/.test(m[0]); if (!load && /apply|walk/.test(m[0]) && !/^\s*,\s*(?:FUN\s*=\s*)?(?:library|require|(?:function\s*|\\)\([^)]*\)[^\n]{0,40}(?:library|require))/.test(t.slice(m.index + m[0].length))) continue; for (const w of m[1].split(",")) { const q = /^\s*(["'])([A-Za-z][\w.]*)\1\s*$/.exec(w), b = load && /^\s*([A-Za-z][\w.]*)\s*$/.exec(w); if (q) out.add(q[2]); else if (b) out.add(b[1]); } }
    const vec = /\b(?:packages|pkgs|libs|libraries)\s*(?:<-|=)\s*c\s*\(([^()]*)\)/gi; while ((m = vec.exec(t))) for (const w of m[1].split(",")) { const q = /^\s*(["'])([A-Za-z][\w.]*)\1\s*$/.exec(w); if (q) out.add(q[2]); }
    const use = /\b([A-Za-z][\w.]*):{2,3}[A-Za-z.]/g, bare = t.replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, '""'); while ((m = use.exec(bare))) out.add(m[1]);
    return [...out].filter(n => NAME.test(n) && !BASE.has(n));
  }
  const BASE = new Set(["base", "stats", "utils", "graphics", "grDevices", "methods", "datasets", "tools", "parallel", "compiler", "grid", "splines", "stats4", "tcltk", "webr"]);
  const STAN = "It writes a model in Stan and compiles it, which a browser cannot do. For mixed models use lme4 or mgcv; for simple Bayesian regression use MCMCpack or BayesFactor.";
  const WHY = { rstan: STAN, rstanarm: STAN, cmdstanr: STAN, prophet: "It needs Stan, which a browser cannot run. For forecasts use forecast (auto.arima, ets) or fable.", INLA: "It ships desktop programs. Use mgcv or lme4.", arrow: "It has no browser build. The studio reads Parquet files itself: upload the file.",
    DESeq2: "It is a Bioconductor package, and those are not built for R in the browser.", edgeR: "It is a Bioconductor package, and those are not built for R in the browser.", limma: "It is a Bioconductor package, and those are not built for R in the browser.", BiocManager: "Bioconductor packages are not built for R in the browser.",
    rJava: "It needs Java.", xlsx: "It needs Java. Use openxlsx or readxl.", reticulate: "It needs Python on the same machine. The Python tab runs Python on the same table.", tensorflow: "It needs Python and TensorFlow. Use nnet, xgboost or lightgbm.", shiny: "A Shiny app needs a server. Use plotly or DT for an interactive figure or table." };
  const LATE = { brms: STAN, keras: "It needs Python and TensorFlow. Use nnet, xgboost or lightgbm.", keras3: "It needs Python and TensorFlow. Use nnet, xgboost or lightgbm.", torch: "It needs a desktop library. Use nnet, xgboost or lightgbm." };
  const FULL = /maximal number of DLLs/;
  const why = n => WHY[n] || LATE[n] || "";
  /* a sentence to add to an error, when the browser is the reason for it */
  function hint(msg, code) {
    const t = String(msg);
    if (FULL.test(t)) return "R in the browser holds about 100 compiled packages at once, and this session has loaded that many. Restart R, then load only the packages this script needs.";
    if (/thread constructor failed|unable to start thread|pthread|cannot open the connection to|mclapply|makeCluster|fork/i.test(t) && !/http/i.test(t)) return "A browser page runs R on one thread, and this function asks for more. If it has an option such as num.threads, nthreads or cores, set it to 1; a few packages (grf among them) need threads whatever is set.";
    if (/cannot open URL|internet|resolve host|Could not resolve|curl|download/i.test(t)) return "R here has no general internet access. Download the file yourself and upload it to the studio; it is then the data frame data.";
    for (const n of Object.keys(LATE)) if (new RegExp("\\b(?:library|require)\\s*\\(\\s*[\"']?" + n + "\\b|\\b" + n + "::").test(code || "")) return `${n} loads here but cannot fit a model. ${LATE[n]}`;
    if (/cannot open file|No such file/i.test(t)) return "R here cannot see the files on your computer. The table open in the studio is already the data frame data; to use another file, upload it to the studio.";
    return "";
  }
  return { LOADER, SETUP, FULL, wanted, why, hint, BASE };
})();
if (typeof module !== "undefined" && module.exports) module.exports = RKit;
