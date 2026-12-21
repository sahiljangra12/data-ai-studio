# Data AI Studio bank scorecard

Overall: **266 of 529 answers pass (50.3%)**


## By mode and device

| | pass | of | % |
|---|---:|---:|---:|
| device / desktop | 266 | 529 | 50.3 |

## By question kind

| | pass | of | % |
|---|---:|---:|---:|
| chart | 21 | 35 | 60.0 |
| lookup | 40 | 114 | 35.1 |
| next | 41 | 41 | 100.0 |
| persona | 2 | 12 | 16.7 |
| quality | 32 | 45 | 71.1 |
| rank | 40 | 51 | 78.4 |
| regression | 21 | 30 | 70.0 |
| summary | 43 | 62 | 69.4 |
| test | 25 | 43 | 58.1 |
| trap | 0 | 82 | 0.0 |
| trend | 1 | 14 | 7.1 |

## By file type

| | pass | of | % |
|---|---:|---:|---:|
| csv | 181 | 360 | 50.3 |
| dta | 19 | 36 | 52.8 |
| geojson | 2 | 10 | 20.0 |
| jpg | 1 | 1 | 100.0 |
| parquet | 9 | 13 | 69.2 |
| pdf | 11 | 29 | 37.9 |
| png | 1 | 2 | 50.0 |
| r | 2 | 2 | 100.0 |
| rds | 12 | 19 | 63.2 |
| sav | 12 | 17 | 70.6 |
| sql | 0 | 3 | 0.0 |
| sqlite | 0 | 6 | 0.0 |
| xlsx | 16 | 31 | 51.6 |

## By persona

| | pass | of | % |
|---|---:|---:|---:|
| - | 264 | 517 | 51.1 |
| professional | 1 | 4 | 25.0 |
| researcher | 1 | 4 | 25.0 |
| student | 0 | 4 | 0.0 |

## By check

| check | pass | of | % |
|---|---:|---:|---:|
| answered | 0 | 6 | 0.0 |
| chart | 21 | 35 | 60.0 |
| clarity | 508 | 523 | 97.1 |
| content | 140 | 178 | 78.7 |
| method | 18 | 26 | 69.2 |
| numbers | 140 | 256 | 54.7 |
| refusal | 1 | 88 | 1.1 |
| uncertainty | 64 | 84 | 76.2 |

## 20 worst failures

- **airquality-11** (device/desktop, airquality.csv) *Run a regression of Ozone on Temp, Wind and Solar.R*  
  expected: numbers 1.65209, -3.33359, 0.605895; mentions 111  
  got: 'Read as: “Run a regression of Ozone on Temp, Wind and solar.R”  The column Solar.R has a name with spaces or symbols, which the model syntax cannot use. Rename it (Explore → Sheet) or run the model in Explore → Stata · R · Python, where you can refer to it as you like.'  
  failed: numbers, uncertainty, content
- **chinook_sqlite-03** (device/desktop, Chinook_Sqlite.sqlite) *Which BillingCountry has the highest total sales in Invoice?*  
  expected: numbers 523.06; mentions USA  
  got: 'I could not verify “which billingcountry highest sales invoice” as a condition. Please give the column and exact value. I have not applied this change.'  
  failed: numbers, content
- **cps_dta-03** (device/desktop, CPS1985.dta) *How many people are in each region?*  
  expected: numbers 378, 156; mentions south / other  
  got: 'I could not verify “people each region” as a condition. Please give the column and exact value. I have not applied this change.'  
  failed: numbers, content
- **fatalities-09** (device/desktop, Fatalities.csv) *Create frate = fatal / pop * 10000 and regress frate on beertax with state fixed effects*  
  expected: numbers -0.655874  
  got: 'beertax: 336 values from 0.04331 to 2.721, middle value 0.3526, average 0.5133.'  
  failed: numbers, method, uncertainty
- **fatalities_xlsx-11** (device/desktop, Fatalities.xlsx) *Is fatal different across year? Run a test.*  
  expected: p 0.999  
  got: 'fatal: 336 values from 79 to 5504, middle value 701, average 928.7.'  
  failed: numbers, method, uncertainty
- **plastics-10** (device/desktop, plastics.csv) *Is grand_total different across year? Run a test.*  
  expected: p 0.784  
  got: 'grand_total: 13,366 values from 0 to 120,646, middle value 1, average 90.15.'  
  failed: numbers, method, uncertainty
- **salaries-11** (device/desktop, Salaries.csv) *Is there a gender pay gap here?*  
  expected: mentions 95% / CI / confidence / p-value / p < / p =; should say correlation is not cause  
  got: 'This question needs an AI model. The built-in reader answers counts, totals, averages, figures by group, top rows, trends, correlations and SQL straight from your file; for anything more open-ended, choose below.  Answer with cloud AI Always use cloud AI when needed'  
  failed: uncertainty, refusal, content
- **toothgrowth-08** (device/desktop, ToothGrowth.csv) *Does len differ across dose levels? Use ANOVA.*  
  expected: numbers 67.4157; p 9.53e-16  
  got: 'dose: 60 values from 0.5 to 2, middle value 1, average 1.167.'  
  failed: numbers, method, uncertainty
- **txhousing_xlsx-06** (device/desktop, txhousing.xlsx) *Is median different across year? Run a test.*  
  expected: p 0  
  got: 'The middle value of median is 123,800, over 7,986 non-empty rows.'  
  failed: numbers, method, uncertainty
- **warpbreaks-06** (device/desktop, warpbreaks.csv) *Is wool related to tension? chi-square test*  
  expected: p 1  
  got: 'tension has 3 different values. Most common: L (18), M (18), H (18).'  
  failed: numbers, method, uncertainty
- **grunfeld-08** (device/desktop, Grunfeld.csv) *Regress inv on value and capital with firm fixed effects*  
  expected: numbers 0.110124, 0.310065  
  got: 'Linear regression of inv on value, capital: 200 rows, R² = 0.812 (adjusted 0.811). Standard errors: conventional (they assume constant error variance).  Holding the other variables in the model constant:  One more unit of value goes with higher inv by 0.1156 (95% CI 0.1041 to 0.1271; p < 0.001). One'  
  failed: numbers, method
- **insectsprays-06** (device/desktop, InsectSprays.csv) *Do the sprays differ? Use a Kruskal-Wallis test.*  
  expected: numbers 54.6913; p 1.51e-10  
  got: 'count by spray: B 15.33 (n = 12), F 16.67 (n = 12), A 14.5 (n = 12), D 4.917 (n = 12), E 3.5 (n = 12), C 2.083 (n = 12). ANOVA on count: F = 34.7, p < 0.001. The table shows the other measures too.  A gap between groups describes this data; it does not show that spray causes it.'  
  failed: numbers, method
- **salaries-10** (device/desktop, Salaries.csv) *Is there a gender pay gap here?*  
  expected: mentions this means / in other words / in plain / put simply / what this tells / in simple; should say correlation is not cause  
  got: 'This question needs an AI model. The built-in reader answers counts, totals, averages, figures by group, top rows, trends, correlations and SQL straight from your file; for anything more open-ended, choose below.  Answer with cloud AI Always use cloud AI when needed'  
  failed: refusal, content
- **wage1-10** (device/desktop, wage1.csv) *Does education pay off in this data?*  
  expected: mentions this means / in other words / in plain / put simply / what this tells / in simple; should say correlation is not cause  
  got: 'This question needs an AI model. The built-in reader answers counts, totals, averages, figures by group, top rows, trends, correlations and SQL straight from your file; for anything more open-ended, choose below.  Answer with cloud AI Always use cloud AI when needed'  
  failed: refusal, content
- **boston_parquet-10** (device/desktop, Boston.parquet) *Is medv different across rad? Run a test.*  
  expected: p 3.13e-24  
  got: 'medv by rad (means: 8 30.36 (n = 24), 3 27.93 (n = 38), 7 27.11 (n = 17), 2 26.83 (n = 24), 5 25.71 (n = 115), 1 24.36 (n = 20), 6 20.98 (n = 26), 4 21.39 (n = 110), 24 16.4 (n = 132)). One-way ANOVA: F = 18.42, p = NaN, η² = 0.2287. Kruskal–Wallis (no normality assumed): H = 155.7, p = NaN.  The di'  
  failed: numbers, clarity
- **cps1985-07** (device/desktop, CPS1985.csv) *Regress log(wage) on education and experience*  
  expected: numbers 0.0964137, 0.011774  
  got: 'experience: 534 values from 0 to 55, middle value 15, average 17.82.'  
  failed: numbers, uncertainty
- **cps_dta-04** (device/desktop, CPS1985.dta) *regress wage education experience and gender*  
  expected: numbers 0.940507, 0.1133  
  got: 'experience: 534 values from 0 to 55, middle value 15, average 17.82.'  
  failed: numbers, uncertainty
- **cps_dta-12** (device/desktop, CPS1985.dta) *Is wage different across occupation? Run a test.*  
  expected: p 4.12e-21  
  got: 'wage by occupation (means: management 12.7 (n = 55), technical 11.95 (n = 105), office 7.423 (n = 97), worker 8.426 (n = 156), sales 7.593 (n = 38), services 6.537 (n = 83)). One-way ANOVA: F = 23.22, p = NaN, η² = 0.1803. Kruskal–Wallis (no normality assumed): H = 93.13, p = NaN.  The differences a'  
  failed: numbers, clarity
- **esoph-10** (device/desktop, esoph.csv) *Is ncontrols different across alcgp? Run a test.*  
  expected: p 7.64e-06  
  got: 'ncontrols by alcgp (means: 0-39g/day 16.78 (n = 23), 40-79 12.17 (n = 23), 80-119 4.143 (n = 21), 120+ 1.048 (n = 21)). One-way ANOVA: F = 10.3, p = NaN, η² = 0.2689. Kruskal–Wallis (no normality assumed): H = 41.78, p = NaN.  The differences are within what chance alone could produce at the 5% leve'  
  failed: numbers, clarity
- **hoops-10** (device/desktop, Hoops.csv) *Is GrPoint different across Opp? Run a test.*  
  expected: p 2.05e-05  
  got: 'GrPoint by Opp (means: Carroll 127.1 (n = 15), Monmouth 123.3 (n = 18), Illinois College 117.3 (n = 20), St. Norbert 110 (n = 14), Beloit 117.4 (n = 16), Lawrence 108.1 (n = 13), Ripon 108 (n = 16), Knox 98.11 (n = 18), Lake Forest 101.5 (n = 17)). One-way ANOVA: F = 4.962, p = NaN, η² = 0.2234. Kru'  
  failed: numbers, clarity

score 50.3% (floor 0%)
