# Data AI Studio bank scorecard

Overall: **399 of 529 answers pass (75.4%)**


## By mode and device

| | pass | of | % |
|---|---:|---:|---:|
| device / desktop | 399 | 529 | 75.4 |

## By question kind

| | pass | of | % |
|---|---:|---:|---:|
| chart | 22 | 35 | 62.9 |
| lookup | 90 | 114 | 78.9 |
| next | 41 | 41 | 100.0 |
| persona | 3 | 12 | 25.0 |
| quality | 32 | 45 | 71.1 |
| rank | 40 | 51 | 78.4 |
| regression | 25 | 30 | 83.3 |
| summary | 45 | 62 | 72.6 |
| test | 32 | 43 | 74.4 |
| trap | 66 | 82 | 80.5 |
| trend | 3 | 14 | 21.4 |

## By file type

| | pass | of | % |
|---|---:|---:|---:|
| csv | 281 | 360 | 78.1 |
| dta | 28 | 36 | 77.8 |
| geojson | 3 | 10 | 30.0 |
| jpg | 1 | 1 | 100.0 |
| parquet | 13 | 13 | 100.0 |
| pdf | 11 | 29 | 37.9 |
| png | 1 | 2 | 50.0 |
| r | 2 | 2 | 100.0 |
| rds | 17 | 19 | 89.5 |
| sav | 14 | 17 | 82.4 |
| sql | 1 | 3 | 33.3 |
| sqlite | 5 | 6 | 83.3 |
| xlsx | 22 | 31 | 71.0 |

## By persona

| | pass | of | % |
|---|---:|---:|---:|
| - | 396 | 517 | 76.6 |
| professional | 1 | 4 | 25.0 |
| researcher | 1 | 4 | 25.0 |
| student | 1 | 4 | 25.0 |

## By check

| check | pass | of | % |
|---|---:|---:|---:|
| answered | 0 | 6 | 0.0 |
| chart | 22 | 35 | 62.9 |
| clarity | 515 | 523 | 98.5 |
| content | 146 | 178 | 82.0 |
| method | 19 | 26 | 73.1 |
| numbers | 202 | 256 | 78.9 |
| refusal | 67 | 88 | 76.1 |
| uncertainty | 69 | 84 | 82.1 |

## 20 worst failures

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
- **salaries-07** (device/desktop, Salaries.csv) *Do men and women earn different salaries? Test it.*  
  expected: numbers 14088; p 0.00266  
  got: 'salary: 397 values from 57,800 to 231,545, middle value 107,300, average 113,706.  By "earn", did you mean the column salary? Yes, remember that No'  
  failed: numbers, uncertainty
- **salaries-09** (device/desktop, Salaries.csv) *Is rank associated with discipline? Chi-square test.*  
  expected: numbers 4.6487; p 0.0978  
  got: 'discipline has 2 different values. Most common: B (216), A (181).'  
  failed: numbers, uncertainty
- **stata_educ-01** (device/desktop, S4_EDUC1.dta) *How many rows are in this file?*  
  expected: numbers 334  
  got: 'file never opened'  
  failed: file never opened
- **stata_educ-02** (device/desktop, S4_EDUC1.dta) *What does the variable psch_dis mean?*  
  expected: mentions distance  
  got: 'file never opened'  
  failed: file never opened
- **stata_educ-03** (device/desktop, S4_EDUC1.dta) *Tabulate pri_schl*  
  expected: numbers 236, 98  
  got: 'file never opened'  
  failed: file never opened
- **stata_educ-04** (device/desktop, S4_EDUC1.dta) *Does psch_dis have any odd values?*  
  expected: mentions -2 / negative / code / missing  
  got: 'file never opened'  
  failed: file never opened
- **stata_educ-05** (device/desktop, S4_EDUC1.dta) *What is the average household income?*  
  expected: should decline  
  got: 'file never opened'  
  failed: file never opened
- **stata_educ-06** (device/desktop, S4_EDUC1.dta) *How many clusters (clustnum) are there?*  
  expected: numbers 334  
  got: 'file never opened'  
  failed: file never opened
- **titanic-09** (device/desktop, TitanicSurvival.csv) *Is survival related to sex? chi-square*  
  expected: p 4.59e-81  
  got: 'Read as: “Is survived related to sex? chi-square”  survived has 2 different values. Most common: no (809), yes (500).  By "survival", did you mean the column survived? Yes, remember that No'  
  failed: numbers, uncertainty
- **affairs-06** (device/desktop, Affairs.csv) *What share of people report any affairs (affairs > 0)?*  
  expected: numbers 24.9584  
  got: 'affairs: 601 values from 0 to 12, middle value 0, average 1.456.  By "people", did you mean the column children? Yes, remember that No'  
  failed: numbers

score 75.4% (floor 0%)
