"""The files the core evaluation asks about. All are made here from fixed seeds; none holds a real person."""
import os
import numpy as np, pandas as pd

def insurance():
    r = np.random.default_rng(101); n = 420
    d = pd.DataFrame(dict(age=r.integers(18, 65, n), sex=r.choice(["female", "male"], n), bmi=np.round(r.normal(30, 6, n), 1), children=r.integers(0, 5, n),
                          smoker=r.choice(["yes", "no"], n, p=[.22, .78]), region=r.choice(["northeast", "northwest", "southeast", "southwest"], n)))
    d["charges"] = np.round(1800 + 245 * d.age + 190 * d.bmi + 420 * d.children + 17500 * (d.smoker == "yes") + r.normal(0, 3200, n), 2)
    d.loc[r.choice(n, 9, replace=False), "bmi"] = np.nan
    return d
def survey():
    r = np.random.default_rng(202); n = 360
    d = pd.DataFrame(dict(respondent_age=r.integers(21, 66, n), gender=r.choice(["Women", "Men"], n), years_of_schooling=r.integers(8, 21, n), city=r.choice(["Pune", "Delhi", "Baltimore"], n, p=[.45, .35, .2]),
                          employed=r.choice(["yes", "no"], n, p=[.7, .3]), satisfaction=r.integers(1, 11, n)))
    d["annual_income"] = np.round(9000 + 2100 * d.years_of_schooling + 310 * d.respondent_age + 2600 * (d.gender == "Men") + r.normal(0, 7000, n), 0)
    d.loc[r.choice(n, 14, replace=False), "satisfaction"] = np.nan
    return d
def housing():
    r = np.random.default_rng(303); n = 380
    d = pd.DataFrame(dict(living_area_sqft=np.round(r.normal(1700, 420, n)).clip(500), bedrooms=r.integers(1, 6, n), year_built=r.integers(1930, 2021, n), neighborhood=r.choice(["Hampden", "Canton", "Roland Park"], n, p=[.4, .35, .25]),
                          has_garage=r.choice(["yes", "no"], n), days_on_market=r.integers(2, 140, n)))
    d["sale_price"] = np.round(40000 + 135 * d.living_area_sqft + 6500 * d.bedrooms + 21000 * (d.has_garage == "yes") + r.normal(0, 28000, n), 0)
    d.loc[r.choice(n, 11, replace=False), "days_on_market"] = np.nan
    return d
def trial():
    r = np.random.default_rng(404); n = 300
    d = pd.DataFrame(dict(patient_id=np.arange(5001, 5001 + n), age_years=r.integers(30, 80, n), sex=r.choice(["F", "M"], n), weight_kg=np.round(r.normal(74, 12, n), 1), treatment=r.choice(["drug", "placebo"], n), clinic=r.choice(["Eastside", "Harbor", "Uptown"], n)))
    d["systolic_bp"] = np.round(92 + .55 * d.age_years + .22 * d.weight_kg - 6 * (d.treatment == "drug") + r.normal(0, 9, n), 1)
    d["relapse"] = (r.random(n) < 1 / (1 + np.exp(-(-3.2 + .035 * d.age_years - .8 * (d.treatment == "drug"))))).astype(int)
    d.loc[r.choice(n, 8, replace=False), "weight_kg"] = np.nan
    return d
def visits():
    r = np.random.default_rng(505); t = trial(); ids = r.choice(t.patient_id, 220, replace=False)
    return pd.DataFrame(dict(patient_id=ids, visits=r.integers(1, 12, 220), cost=np.round(r.gamma(4, 120, 220), 2)))
def members():
    r = np.random.default_rng(606); return pd.DataFrame(dict(participant_id=np.arange(1, 161), age=r.integers(18, 70, 160), gender=r.choice(["female", "male"], 160)))
def scores():
    r = np.random.default_rng(707); m = members(); ids = r.choice(m.participant_id, 120, replace=False); a = m.set_index("participant_id").age.loc[ids].to_numpy()
    d = pd.DataFrame(dict(participant_id=ids, hours=np.round(r.uniform(1, 30, 120), 1))); d["score"] = np.round(40 + 1.3 * d.hours + .15 * a + r.normal(0, 5, 120), 1); return d

RESUME = ["Meera Kulkarni", "Data Analyst", "Baltimore, MD | meera.k@example.com | (410) 555-0142", "EDUCATION", "Master of Public Health, Johns Hopkins University, 2024", "Bachelor of Statistics, University of Pune, 2021",
          "EXPERIENCE", "Research Assistant, Harbor Health Lab, June 2023 to May 2024", "Cleaned survey data for 1,240 households and built weekly dashboards.", "Data Intern, Orchid Foods, 2021 to 2022", "Automated sales reports in Python and SQL.",
          "SKILLS", "Python, R, Stata, SQL, Tableau", "LANGUAGES", "English, Hindi, Marathi"]
PAPER = [["Shade and Heat: Street Trees in Forty Neighborhoods", "Lena Ortiz, Samuel Boateng and Priya Nair", "Abstract", "We study whether street trees lower summer afternoon temperature. Neighborhoods that gained trees were 0.8 degrees Celsius cooler after three years.",
          "1. Introduction", "Cities are warmer than the land around them. Trees may help, but the evidence is mixed.", "2. Data", "We use hourly readings from 212 sensors in 40 neighborhoods between 2016 and 2022. Tree planting records come from the city forestry office."],
         ["3. Methodology", "We estimate a difference-in-differences model with neighborhood and month fixed effects. Standard errors are clustered by neighborhood. The treated group is the 18 neighborhoods that received at least 200 trees in 2019.",
          "4. Results", "Treated neighborhoods were 0.8 degrees Celsius cooler (95% confidence interval 0.5 to 1.1). The effect was larger where canopy cover was already above 20 percent."],
         ["5. Limitations", "Sensors were not placed at random, and we cannot rule out that treated neighborhoods also received lighter roofs.", "6. Conclusion", "Planting at least 200 trees lowered afternoon temperature within three years.", "Funding: this work was funded by the Lakeside Foundation."]]
TABLE = [["Station", "Rainfall_mm", "Days"], ["Alder", "812", "96"], ["Birch", "640", "81"], ["Cedar", "1015", "120"], ["Dogwood", "498", "63"], ["Elm", "733", "88"], ["Fir", "904", "109"]]
SCRIPT = '''"""Wage study: a wage regression with robust standard errors."""
import pandas as pd
import statsmodels.formula.api as smf

df = pd.read_csv("wages.csv")
df = df.dropna(subset=["wage", "schooling"])
df = df[df["wage"] > 0]

def fit(data):
    """Regress wage on schooling, experience and union membership."""
    return smf.ols("wage ~ schooling + experience + union", data=data).fit(cov_type="HC1")

model = fit(df)
print(model.summary())
'''
def pdf(path, pages, table=None):
    from reportlab.lib.pagesizes import letter
    from reportlab.pdfgen import canvas
    c = canvas.Canvas(path, pagesize=letter)
    for ls in pages:
        y = 740
        for l in ls:
            words, line = l.split(), ""
            for w in words:
                if len(line) + len(w) > 88: c.drawString(60, y, line); y -= 16; line = ""
                line = (line + " " + w).strip()
            c.drawString(60, y, line); y -= 24
        c.showPage()
    if table:
        c.drawString(60, 740, "Rainfall by station, 2024"); y = 700
        for row in table:
            for k, v in enumerate(row): c.drawString(60 + 150 * k, y, v)
            y -= 20
        c.showPage()
    c.save()
def make(folder):
    F = {}; p = lambda n: os.path.join(folder, n)
    for f in (insurance, survey, housing, trial, visits, members, scores): F[f.__name__] = p(f.__name__ + ".csv"); f().to_csv(F[f.__name__], index=False)
    F["trial_dta"] = p("trial_stata.dta"); trial().to_stata(F["trial_dta"], write_index=False)
    F["insurance_dta"] = p("insurance_stata.dta"); insurance().to_stata(F["insurance_dta"], write_index=False)
    F["resume"] = p("resume.pdf"); pdf(F["resume"], [RESUME]); F["paper"] = p("street_trees.pdf"); pdf(F["paper"], PAPER)
    F["table_pdf"] = p("rainfall.pdf"); pdf(F["table_pdf"], [], TABLE); F["script"] = p("wage_study.py"); open(F["script"], "w").write(SCRIPT)
    import fresh; F["pupils"] = p("pupils.csv"); fresh.pupils().to_csv(F["pupils"], index=False); F["shops"] = p("shops.csv"); fresh.shops().to_csv(F["shops"], index=False); F["night"] = p("night_shifts.pdf"); pdf(F["night"], fresh.NOTE); F["cv2"] = p("okoro.pdf"); pdf(F["cv2"], [fresh.CV])
    from PIL import Image, ImageDraw, ImageFont
    im = Image.new("RGB", (900, 420), "white"); d = ImageDraw.Draw(im); font = ImageFont.load_default(34)
    for i, l in enumerate(["CAFE LUNA RECEIPT", "Coffee 4.50", "Sandwich 9.25", "Total 13.75"]): d.text((60, 50 + 80 * i), l, fill="black", font=font)
    F["receipt"] = p("receipt.png"); im.save(F["receipt"]); return F
