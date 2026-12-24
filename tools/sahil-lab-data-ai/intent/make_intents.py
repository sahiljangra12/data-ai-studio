"""The intent corpus: short requests, each labelled with what it needs. Written by rules from hand-written phrasings, topics and
the column names of the public tables in ../real (real/SOURCES.md). No visitor data, and no text from another company's AI.

  general  knowledge, explanations, writing, coding with no reference to the open file
  figures  a number, ranking, count or chart read from the open table
  model    a statistical model, test, forecast or causal design fitted to the open table
  edit     a change to the table (clean, rename, filter, sort, add a column)

Topics and tables are divided between train, val and test BEFORE phrasing, so no topic or table is in two splits.
  python make_intents.py        writes intents_v1.jsonl and manifest.json"""
import collections, hashlib, json, random
from pathlib import Path
HERE = Path(__file__).resolve().parent; SEED, PER = 7, 1100
CONCEPTS = """bayes theorem|prior distributions|the law of large numbers|sampling bias|survivorship bias|heteroskedasticity|autocorrelation|stationarity|unit roots|cointegration|random effects|panel data|instrumental variables|difference in differences|regression discontinuity|propensity score matching|synthetic control|selection bias|omitted variable bias|simpson's paradox|statistical significance|effect size|type 2 errors|the null hypothesis|chi-square tests|the f distribution|the poisson distribution|the binomial distribution|maximum likelihood|gradient descent|backpropagation|random forests|gradient boosting|support vector machines|k-means clustering|principal component analysis|cross validation|regularisation|overfitting|transformers in deep learning|attention mechanisms|embeddings|reinforcement learning|markov chains|monte carlo simulation|markov chain monte carlo|kalman filters|arima models|exponential smoothing|moving averages|elasticity of demand|inflation|monetary policy|comparative advantage|the gini coefficient|externalities|carbon pricing|the greenhouse effect|life cycle assessment|biodiversity loss|the water cycle|ocean acidification|renewable energy|photosynthesis|plate tectonics|black holes|quantum entanglement|general relativity|evolution|natural selection|dna replication|the immune system|antibiotic resistance|the french revolution|the silk road|the roman empire|the renaissance|democracy|federalism|the united nations|supply chains|blockchain|encryption|recursion|hash tables|binary search|big o notation|object oriented programming|rest apis|version control|docker containers|relational databases|normalisation in databases|index funds|compound interest|double entry bookkeeping|a randomised controlled trial|research ethics|systematic reviews|qualitative coding|grounded theory|reproducible research|preregistration|peer review|impact factors|the scientific method""".split("|")
ASK = ["what is {t}", "what are {t}", "whats {t}", "what's {t}", "explain {t}", "explain {t} simply", "can you explain {t}", "could you explain {t} to me", "define {t}", "tell me about {t}", "how does {t} work", "how do {t} work", "why is {t} important", "why does {t} matter",
       "what does {t} mean", "give me an example of {t}", "when should I use {t}", "what are the limits of {t}", "teach me {t}", "{t} explained for beginners", "i don't understand {t}", "in simple words, what is {t}", "history of {t}", "who came up with {t}", "difference between {t} and {u}", "how is {t} different from {u}", "is {t} the same as {u}"]
WRITE = ["a poem", "a haiku", "a short story", "a cover letter", "a thank you email", "an apology email to my professor", "a linkedin post", "a tweet", "a speech for my friend's wedding", "a research proposal outline", "an abstract", "a birthday message", "a product description", "a press release", "a python function", "a javascript function", "an r function", "a regular expression", "a bash script", "a sql query", "a unit test", "a recipe", "a study plan", "a workout song title", "a slogan", "a limerick", "a job advert", "a complaint letter", "meeting notes template", "a grant summary"]
ABOUT = ["about the sea", "about autumn", "about teamwork", "for a small bakery", "that sorts a list", "that checks if a number is prime", "that matches email addresses", "for a beginner", "in a friendly tone", "in 100 words", "about climate action", "that joins two lists", "that reads a file", "for my final exam", "about my grandmother", "that renames files", "to find duplicates in a users table", "about space travel", "for a new phone", "about learning to swim"]
WV = ["write", "write me", "draft", "compose", "create", "please write", "help me write", "can you write", "i need"]
FACT = ["who wrote {x}", "who painted {x}", "when was {x} made", "tell me about {x}", "is {x} worth it", "what is {x} known for"]; WORKS = ["the odyssey", "war and peace", "guernica", "the starry night", "pride and prejudice", "the eiffel tower", "the taj mahal", "the great wall", "hamlet", "the iliad", "don quixote", "the sistine chapel", "moby dick", "the colosseum", "machu picchu", "the mahabharata"]
HOW = ["how do i learn {s}", "give me five tips for {s}", "best way to start {s}", "how long does it take to get good at {s}", "what should i know about {s}", "is {s} hard", "suggest a plan for {s}"]; SKILL = ["playing guitar", "public speaking", "running a marathon", "spanish", "chess", "cooking", "photography", "job interviews", "academic writing", "networking", "time management", "swimming", "gardening", "meditation", "coding", "negotiation"]
FIG = {"n": ["average {n}", "what is the average {n}", "total {n}", "sum of {n}", "median {n}", "highest {n}", "what's the lowest {n}", "max {n}", "standard deviation of {n}", "distribution of {n}", "histogram of {n}", "show the top 10 rows by {n}", "rows with the smallest {n}", "how spread out is {n}", "how many rows have {n} above 10", "is anything odd in {n}", "outliers in {n}", "how many missing values in {n}", "plot {n}"],
       "nc": ["average {n} by {c}", "total {n} per {c}", "which {c} has the highest {n}", "which {c} has the lowest {n}", "{n} by {c}", "compare {n} across {c}", "show {n} for each {c} as a bar chart", "median {n} for every {c}", "rank {c} by {n}", "what share of {n} comes from each {c}", "box plot of {n} by {c}"],
       "c": ["how many {c} are there", "count rows by {c}", "most common {c}", "list every {c}", "how many rows for each {c}", "pie chart of {c}"],
       "nm": ["{n} against {m}", "scatter plot of {n} and {m}", "correlation between {n} and {m}", "ratio of {n} to {m}"],
       "": ["how many rows are there", "how many columns does it have", "summarise the table", "describe this dataset", "any duplicates in here", "what is this data about", "show me the first rows", "which columns have missing values", "give me an overview of the file"]}
MOD = {"nm": ["regress {n} on {m}", "run a regression of {n} on {m}", "linear model of {n} using {m}", "does {m} predict {n}", "effect of {m} on {n}", "ols of {n} on {m} with robust errors", "is the link between {n} and {m} significant", "fit a model for {n} with {m} as predictor", "predict {n} from {m}", "estimate how {m} affects {n}", "instrument {m} and estimate its effect on {n}", "does {m} cause {n}"],
       "nc": ["does {n} differ by {c}", "t test of {n} between {c}", "anova of {n} across {c}", "is {n} significantly different across {c}", "regress {n} on {c}", "fixed effects model of {n} with {c} fixed effects", "difference in differences for {n} using {c}", "logit with {n} and {c}", "control for {c} in the model of {n}"],
       "n": ["forecast {n} for the next 6 periods", "predict {n}", "what drives {n}", "which factors affect {n}", "is {n} normally distributed, test it", "build a model to predict {n}", "train a random forest for {n}", "test whether {n} has a trend"],
       "": ["use robust standard errors", "add another control", "compare both models", "cluster the errors", "check the residuals", "run the same model without the constant", "test for heteroskedasticity in this model"]}
EDIT = {"n": ["delete the column {n}", "rename {n} to value", "round {n} to 2 decimals", "sort by {n}", "sort by {n} descending", "fill missing {n} with the median", "drop rows where {n} is empty", "make a new column that is {n} times 2", "take the log of {n} as a new column", "keep only rows where {n} is above 5", "convert {n} to numbers", "remove outliers from {n}"],
        "c": ["delete {c}", "rename the column {c}", "make {c} uppercase", "trim spaces in {c}", "keep only one row per {c}", "sort the table by {c}", "split {c} into two columns", "replace blanks in {c} with unknown"],
        "nm": ["add a column {n} divided by {m}", "create a column with {n} plus {m}", "multiply {n} by {m} into a new column"],
        "": ["remove duplicate rows", "clean the data", "undo that", "drop empty columns", "remove empty rows", "undo the last change", "fix the column names"]}
def noise(r, s):
    if r.random() < .12 and len(s) > 8: i = r.randrange(1, len(s) - 2); s = s[:i] + s[i + 1:] if r.random() < .5 else s[:i] + s[i + 1] + s[i] + s[i + 2:]
    if r.random() < .3: s = s[0].upper() + s[1:]
    if r.random() < .25: s += r.choice(["?", ".", " please", "?"])
    return s
def split(r, xs): xs = sorted(set(xs)); r.shuffle(xs); a, b = int(.7 * len(xs)), int(.85 * len(xs)); return dict(train=xs[:a], val=xs[a:b], test=xs[b:])
def tables():
    out = {}
    for f in sorted((HERE.parent / "real").glob("*/table.json")):
        j = json.loads(f.read_text()); cols = j.get("cols") or j.get("columns") or []
        name = lambda c: str(c.get("name") if isinstance(c, dict) else c).replace("_", " ").replace(".", " ").strip()
        kind = lambda c: c.get("kind") or c.get("type") or ""
        n = [name(c) for c in cols if kind(c) in ("num", "number")]; t = [name(c) for c in cols if kind(c) in ("cat", "text", "category")]
        if len(n) >= 2 and t: out[f.parent.name] = (n[:12], t[:8])
    return out
def main():
    r = random.Random(SEED); T = tables(); tb = split(r, list(T)); S = {k: split(r, v) for k, v in dict(c=CONCEPTS, w=WRITE, a=ABOUT, k=WORKS, s=SKILL).items()}
    rows, seen = [], set()
    for sp, share in (("train", .7), ("val", .15), ("test", .15)):
        for lab in ("general", "figures", "model", "edit"):
            want, tries, got = int(PER * share), 0, 0
            while got < want and tries < want * 60:
                tries += 1
                if lab == "general":
                    k = r.random(); src = None
                    if k < .6: t, u = r.sample(S["c"][sp], 2); q = r.choice(ASK).format(t=t, u=u); src = "concept:" + t
                    elif k < .82: w = r.choice(S["w"][sp]); q = f"{r.choice(WV)} {w} {r.choice(S['a'][sp])}"; src = "writing:" + w
                    elif k < .9: w = r.choice(S["k"][sp]); q = r.choice(FACT).format(x=w); src = "fact:" + w
                    else: w = r.choice(S["s"][sp]); q = r.choice(HOW).format(s=w); src = "advice:" + w
                else:
                    P = dict(figures=FIG, model=MOD, edit=EDIT)[lab]; key = r.choices(list(P), [len(v) if k_ else 1.5 for k_, v in P.items()])[0]; tname = r.choice(tb[sp]); n, t = T[tname]; a, b = r.sample(n, 2)
                    q = r.choice(P[key]).format(n=a, m=b, c=r.choice(t)); src = "table:" + tname
                q = noise(r, q); key = " ".join(q.lower().split()).strip("?. ")
                if key in seen or len(q) > 160: continue
                seen.add(key); got += 1; rows.append(dict(text=q, label=lab, split=sp, source=src))
    body = "".join(json.dumps(x, ensure_ascii=False) + "\n" for x in rows); (HERE / "intents_v1.jsonl").write_text(body)
    srcs = {sp: {x["source"] for x in rows if x["split"] == sp} for sp in ("train", "val", "test")}
    assert not srcs["train"] & srcs["test"] and not srcs["train"] & srcs["val"] and not srcs["val"] & srcs["test"]
    man = dict(name="Sahil Lab intent corpus", version="v1", rows=len(rows), sha256=hashlib.sha256(body.encode()).hexdigest(), seed=SEED, by_split_and_label={f"{a}/{b}": n for (a, b), n in sorted(collections.Counter((x["split"], x["label"]) for x in rows).items())},
               provenance="Phrasings and topics hand-written for this project; column names from the public tables listed in ../real/SOURCES.md, whose licences apply to those names.", personal_data="none", provider_generated="none", licence="MIT",
               checks=["no duplicate text", "no topic or table shared between splits"], limits="The phrasings are templates shared across splits: only topics and tables are unseen in test. Use the external sets in train_intents.py for a harder test.")
    (HERE / "manifest.json").write_text(json.dumps(man, indent=1) + "\n"); print(json.dumps(man["by_split_and_label"]), len(rows), "tables", len(T))
if __name__ == "__main__": main()
