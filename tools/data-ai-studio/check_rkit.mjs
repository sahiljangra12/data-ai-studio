// The packages an R script asks for, and what is said when one cannot be had (docs/assets/rkit.js).   node tools/data-ai-studio/check_rkit.mjs
import { createRequire } from "node:module";
const R = createRequire(import.meta.url)("../../docs/assets/rkit.js"); let pass = 0, fail = 0;
const check = (name, ok, d) => { ok ? pass++ : fail++; if (!ok) console.log("FAIL " + name, JSON.stringify(d)); };
for (const [code, want] of [
  ["library(ggplot2)\nlibrary(\"dplyr\") # library(nope)\nfor (p in x) library(p, character.only = TRUE)\nloadNamespace(p)\ntidyr::pivot_longer(d)", "ggplot2,dplyr,tidyr"],
  ["pacman::p_load(sf, tmap, \"DT\")", "sf,tmap,DT,pacman"], ["install.packages(c(\"zoo\",\"xts\")); install.packages('fixest', repos = 'http://x')", "fixest,zoo,xts"],
  ["packages <- c(\"lme4\", \"car\")\nlapply(packages, library, character.only = TRUE)", "lme4,car"], ["lapply(c('mgcv','nlme'), require, character.only = TRUE)", "mgcv,nlme"],
  ["x <- 'a::b'; suppressPackageStartupMessages(library(caret)); requireNamespace('ranger', quietly = TRUE)", "caret,ranger"], ["sapply(c('a','b'), nchar); stats::lm(y ~ x); library(stats)", ""], ["if (!require(broom)) install.packages('broom')", "broom"],
]) { const got = R.wanted(code).join(); check("packages in: " + code.slice(0, 40), got === want, got); }
check("a package with no browser build has an alternative", /lme4/.test(R.why("rstanarm")) && /Bioconductor/.test(R.why("DESeq2")) && R.why("ggplot2") === "");
check("hints: threads, files, internet, too many packages", /one thread/.test(R.hint("thread constructor failed: Not supported", "")) && /cannot see the files/.test(R.hint("cannot open file 'x.csv': No such file or directory", "")) && /internet/.test(R.hint("cannot open URL 'https://x'", "")) && /Restart R/.test(R.hint("maximal number of DLLs reached...", "")) && R.hint("object 'x' not found", "") === "");
/* the loader patch: shared memory becomes ordinary, everything else is untouched */
const mod = shared => new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 4, 1, 96, 0, 0, 2, shared ? 25 : 24, 2, 3, 101, 110, 118, 1, 102, 0, 0, 3, 101, 110, 118, 3, 109, 101, 109, 2, shared ? 3 : 1, 1, ...(shared ? [16, 16] : [16]), 3, 2, 1, 0, 10, 4, 1, 2, 0, 11].map(x => x));
{
  const bin = mod(true); bin[15] = bin.length - 16 - 10; const plain = bin.slice(); plain[34] = 1;
  const run = new Function("loadWebAssemblyModule", "GOT", "LDSO", `const r = ${R.LOADER}; return [r, loadWebAssemblyModule, GOT, LDSO];`);
  delete globalThis.__studioLoader; let seen = null; const GOT = { a: { value: -1 }, b: { value: 5 } }, LDSO = { loadedLibsByName: { bad: { exports: "loading" }, good: { exports: {} } } };
  const [r, load] = run(b => { seen = b; if (b.length < 20) throw new Error("no"); return "ok"; }, GOT, LDSO);
  check("the loader patch goes in once", r === 1 && load(bin) === "ok"); check("shared memory is marked ordinary and nothing else changes", seen && seen.length === bin.length && [...seen].filter((x, i) => x !== bin[i]).length === 1 && seen[34] === 1, seen && [...seen]);
  let threw = false; try { load(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0])); } catch (e) { threw = true; }
  check("a failed load leaves nothing half done", threw && !("a" in GOT) && "b" in GOT && !LDSO.loadedLibsByName.bad && !!LDSO.loadedLibsByName.good);
}
console.log(`${pass} of ${pass + fail} checks passed`); process.exit(fail ? 1 : 0);
