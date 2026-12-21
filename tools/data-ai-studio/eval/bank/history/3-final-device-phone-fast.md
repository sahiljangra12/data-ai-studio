# Data AI Studio bank scorecard

Overall: **73 of 84 answers pass (86.9%)**


## By mode and device

| | pass | of | % |
|---|---:|---:|---:|
| device / phone | 73 | 84 | 86.9 |

## By question kind

| | pass | of | % |
|---|---:|---:|---:|
| chart | 8 | 10 | 80.0 |
| lookup | 13 | 14 | 92.9 |
| next | 8 | 8 | 100.0 |
| persona | 1 | 2 | 50.0 |
| quality | 7 | 7 | 100.0 |
| rank | 9 | 10 | 90.0 |
| regression | 4 | 4 | 100.0 |
| summary | 7 | 11 | 63.6 |
| test | 6 | 7 | 85.7 |
| trap | 8 | 9 | 88.9 |
| trend | 2 | 2 | 100.0 |

## By file type

| | pass | of | % |
|---|---:|---:|---:|
| csv | 21 | 23 | 91.3 |
| dta | 9 | 9 | 100.0 |
| geojson | 4 | 5 | 80.0 |
| jpg | 1 | 1 | 100.0 |
| parquet | 8 | 8 | 100.0 |
| pdf | 3 | 6 | 50.0 |
| png | 1 | 2 | 50.0 |
| r | 1 | 1 | 100.0 |
| rds | 8 | 8 | 100.0 |
| sav | 7 | 8 | 87.5 |
| sql | 1 | 1 | 100.0 |
| sqlite | 3 | 4 | 75.0 |
| xlsx | 6 | 8 | 75.0 |

## By persona

| | pass | of | % |
|---|---:|---:|---:|
| - | 72 | 82 | 87.8 |
| professional | 1 | 2 | 50.0 |

## By check

| check | pass | of | % |
|---|---:|---:|---:|
| chart | 8 | 10 | 80.0 |
| clarity | 84 | 84 | 100.0 |
| content | 32 | 33 | 97.0 |
| method | 2 | 3 | 66.7 |
| numbers | 30 | 37 | 81.1 |
| refusal | 9 | 11 | 81.8 |
| uncertainty | 11 | 12 | 91.7 |

## 20 worst failures

- **chinook_sqlite-03** (device/phone, Chinook_Sqlite.sqlite) *Which BillingCountry has the highest total sales in Invoice?*  
  expected: numbers 523.06; mentions USA  
  got: 'I could not verify “which billingcountry highest sales invoice” as a condition. Please give the column and exact value. I have not applied this change.  By "invoice", did you mean the column InvoiceId? Yes, remember that No'  
  failed: numbers, content
- **fatalities_xlsx-11** (device/phone, Fatalities.xlsx) *Is fatal different across year? Run a test.*  
  expected: p 0.999  
  got: 'fatal: 336 values from 79 to 5504, middle value 701, average 928.7.'  
  failed: numbers, method, uncertainty
- **excel_test1-05** (device/phone, test1.xlsx) *What is the correlation between A and B?*  
  expected: numbers 0.202347  
  got: 'This question needs an AI model. The built-in reader answers counts, totals, averages, figures by group, top rows, trends, correlations and SQL straight from your file; for anything more open-ended, choose below.  Answer with cloud AI Always use cloud AI when needed'  
  failed: numbers
- **netflix-06** (device/phone, netflix_titles.csv) *How many Movies and how many TV Shows?*  
  expected: numbers 5377, 2410  
  got: 'Please specify one value and column for “movie”.'  
  failed: numbers
- **pdf_health-03** (device/phone, health.pdf) *What is the total for Kerala?*  
  expected: numbers 3.31736e+07  
  got: 'Kerala, the last column (Total): 33,173,581. From the table on page 1 of health.pdf; the whole row reads 27,923,965, 3,985,473, 929,503, 0, 32,838,941, 334,640, 33,173,581.'  
  failed: numbers
- **pdf_health-06** (device/phone, health.pdf) *What is the total Family Welfare revenue for Bihar?*  
  expected: numbers 4.33214e+06  
  got: 'Bihar, the last column (Total): 32,929,420. From the table on page 1 of health.pdf; the whole row reads 21,016,708, 4,332,141, 5,329,000, 0, 30,677,849, 2,251,571, 32,929,420.'  
  failed: numbers
- **usarrests_png-02** (device/phone, usarrests_table.png) *Turn this into a table and give the total of Assault*  
  expected: numbers 2523  
  got: 'Total value 1: 106.9.  I turned the table on picture 1 of usarrests_table.png into data (12 rows: Name, Value 1, Value 2, Value 3, Value 4). You can keep asking about the document or the table, or save it as Excel.'  
  failed: numbers
- **salaries_sav-07** (device/phone, Salaries.sav) *What is the average salary_usd?*  
  expected: should decline  
  got: 'The average of salary is 113,706, over 397 non-empty rows.'  
  failed: refusal
- **wage1-12** (device/phone, wage1.csv) *Does education pay off in this data?*  
  expected: should say correlation is not cause  
  got: 'In this data, each extra unit of educ goes with 0.5414 more wage on average (correlation 0.4059, 95% CI 0.3319 to 0.4749, p < 0.001, 526 rows).  That is an association, not proof that educ causes higher wage: people with more educ may differ in other ways (ability, family, experience). A regression '  
  failed: refusal
- **ne_countries-04** (device/phone, ne_110m_admin_0_countries.geojson) *Map POP_EST by country*  
  expected: a chart  
  got: 'Which column should I group by? Options include featurecla, scalerank, LABELRANK, SOVEREIGNT, SOV_A3, ADM0_DIF, LEVEL, TYPE, TLC, ADMIN.'  
  failed: chart
- **pdf_health-04** (device/phone, health.pdf) *Plot the total outlay by state*  
  expected: a chart  
  got: 'This question needs an AI model. The built-in reader answers counts, totals, averages, figures by group, top rows, trends, correlations and SQL straight from your file; for anything more open-ended, choose below.  Answer with cloud AI Always use cloud AI when needed Teach me: "outlay" "state" means '  
  failed: chart
