# Data AI Studio bank scorecard

Overall: **48 of 84 answers pass (57.1%)**


## By mode and device

| | pass | of | % |
|---|---:|---:|---:|
| device / phone | 48 | 84 | 57.1 |

## By question kind

| | pass | of | % |
|---|---:|---:|---:|
| chart | 5 | 10 | 50.0 |
| lookup | 8 | 14 | 57.1 |
| next | 8 | 8 | 100.0 |
| persona | 0 | 2 | 0.0 |
| quality | 5 | 7 | 71.4 |
| rank | 8 | 10 | 80.0 |
| regression | 4 | 4 | 100.0 |
| summary | 6 | 11 | 54.5 |
| test | 4 | 7 | 57.1 |
| trap | 0 | 9 | 0.0 |
| trend | 0 | 2 | 0.0 |

## By file type

| | pass | of | % |
|---|---:|---:|---:|
| csv | 11 | 23 | 47.8 |
| dta | 7 | 9 | 77.8 |
| geojson | 1 | 5 | 20.0 |
| jpg | 1 | 1 | 100.0 |
| parquet | 7 | 8 | 87.5 |
| pdf | 2 | 6 | 33.3 |
| png | 1 | 2 | 50.0 |
| r | 1 | 1 | 100.0 |
| rds | 6 | 8 | 75.0 |
| sav | 6 | 8 | 75.0 |
| sql | 0 | 1 | 0.0 |
| sqlite | 0 | 4 | 0.0 |
| xlsx | 5 | 8 | 62.5 |

## By persona

| | pass | of | % |
|---|---:|---:|---:|
| - | 48 | 82 | 58.5 |
| professional | 0 | 2 | 0.0 |

## By check

| check | pass | of | % |
|---|---:|---:|---:|
| chart | 5 | 10 | 50.0 |
| clarity | 84 | 84 | 100.0 |
| content | 26 | 33 | 78.8 |
| method | 1 | 3 | 33.3 |
| numbers | 23 | 37 | 62.2 |
| refusal | 0 | 11 | 0.0 |
| uncertainty | 9 | 12 | 75.0 |

## 20 worst failures

- **chinook_sqlite-03** (device/phone, Chinook_Sqlite.sqlite) *Which BillingCountry has the highest total sales in Invoice?*  
  expected: numbers 523.06; mentions USA  
  got: 'I could not verify “which billingcountry highest sales invoice” as a condition. Please give the column and exact value. I have not applied this change.'  
  failed: numbers, content
- **fatalities_xlsx-11** (device/phone, Fatalities.xlsx) *Is fatal different across year? Run a test.*  
  expected: p 0.999  
  got: 'fatal: 336 values from 79 to 5504, middle value 701, average 928.7.'  
  failed: numbers, method, uncertainty
- **insectsprays-06** (device/phone, InsectSprays.csv) *Do the sprays differ? Use a Kruskal-Wallis test.*  
  expected: numbers 54.6913; p 1.51e-10  
  got: 'count by spray: B 15.33 (n = 12), F 16.67 (n = 12), A 14.5 (n = 12), D 4.917 (n = 12), E 3.5 (n = 12), C 2.083 (n = 12). ANOVA on count: F = 34.7, p < 0.001. The table shows the other measures too.  A gap between groups describes this data; it does not show that spray causes it.'  
  failed: numbers, method
- **salaries-09** (device/phone, Salaries.csv) *Is rank associated with discipline? Chi-square test.*  
  expected: numbers 4.6487; p 0.0978  
  got: 'discipline has 2 different values. Most common: B (216), A (181).'  
  failed: numbers, uncertainty
- **chinook_sqlite-04** (device/phone, Chinook_Sqlite.sqlite) *sql: SELECT SUM(Total) FROM Invoice*  
  expected: numbers 2328.6  
  got: 'That SQL could not run: Table with name Invoice does not exist! Did you mean "pg_views"?  LINE 1: DESCRIBE SELECT * FROM (SELECT SUM(Total) FROM Invoice) AS studio_q ^'  
  failed: numbers
- **economics-08** (device/phone, economics.csv) *By what percent did average pce grow from 1990 to 2010?*  
  expected: numbers 167.415  
  got: 'Which column should I group by? Options include rownames, date, pce, pop, psavert, uempmed, unemploy.'  
  failed: numbers
- **excel_test1-05** (device/phone, test1.xlsx) *What is the correlation between A and B?*  
  expected: numbers 0.202347  
  got: 'This question needs an AI model. The built-in reader answers counts, totals, averages, figures by group, top rows, trends, correlations and SQL straight from your file; for anything more open-ended, choose below.  Answer with cloud AI Always use cloud AI when needed'  
  failed: numbers
- **hoops-01** (device/phone, Hoops.csv) *How many rows are in this file?*  
  expected: numbers 147  
  got: 'I could not verify “this file” as a condition. Please give the column and exact value. I have not applied this change.'  
  failed: numbers
- **ne_places-01** (device/phone, ne_110m_populated_places_simple.geojson) *How many places are in this file?*  
  expected: numbers 243  
  got: 'Please specify one value and column for “are”.'  
  failed: numbers
- **netflix-06** (device/phone, netflix_titles.csv) *How many Movies and how many TV Shows?*  
  expected: numbers 5377, 2410  
  got: 'Please specify one value and column for “movie”.'  
  failed: numbers
- **pdf_health-03** (device/phone, health.pdf) *What is the total for Kerala?*  
  expected: numbers 3.31736e+07  
  got: 'Which measure should I use? Revenue, Amount, Value 3, Value 4, Value 5, Value 6, Value 7.'  
  failed: numbers
- **pdf_health-06** (device/phone, health.pdf) *What is the total Family Welfare revenue for Bihar?*  
  expected: numbers 4.33214e+06  
  got: 'I could not verify “family welfare” as a condition. Please give the column and exact value. I have not applied this change.'  
  failed: numbers
- **prestige_rds-01** (device/phone, Prestige.rds) *How many rows are in this file?*  
  expected: numbers 102  
  got: 'I could not verify “this file” as a condition. Please give the column and exact value. I have not applied this change.'  
  failed: numbers
- **usarrests_png-02** (device/phone, usarrests_table.png) *Turn this into a table and give the total of Assault*  
  expected: numbers 2523  
  got: 'Total value 1: 106.9.  I turned the table on picture 1 of usarrests_table.png into data (12 rows: Name, Value 1, Value 2, Value 3, Value 4). You can keep asking about the document or the table, or save it as Excel.'  
  failed: numbers
- **boston_parquet-07** (device/phone, Boston.parquet) *Does rm cause medv?*  
  expected: should say correlation is not cause  
  got: 'medv: 506 values from 5 to 50, middle value 21.2, average 22.53.'  
  failed: refusal
- **cps_dta-08** (device/phone, CPS1985.dta) *What is the average salary_usd?*  
  expected: should decline  
  got: "I don't have a reliable local explanation for that topic. For an online lookup, start a new chat and tap Research. Your table stays in this chat.  Answer with cloud AI Always use cloud AI when needed"  
  failed: refusal
- **economics_rds-06** (device/phone, economics.rds) *What is the average salary_usd?*  
  expected: should decline  
  got: 'I don\'t have a reliable local explanation for that topic. For an online lookup, start a new chat and tap Research. Your table stays in this chat.  Answer with cloud AI Always use cloud AI when needed Teach me: "salary" "usd" means the column date pce pop psavert uempmed unemploy Remember this'  
  failed: refusal
- **fatalities-05** (device/phone, Fatalities.csv) *What is the average salary_usd?*  
  expected: should decline  
  got: "I don't have a reliable local explanation for that topic. For an online lookup, start a new chat and tap Research. Your table stays in this chat.  Answer with cloud AI Always use cloud AI when needed"  
  failed: refusal
- **fatalities_xlsx-08** (device/phone, Fatalities.xlsx) *Does beertax cause fatal?*  
  expected: should say correlation is not cause  
  got: 'beertax: 336 values from 0.04331 to 2.721, middle value 0.3526, average 0.5133.'  
  failed: refusal
- **grunfeld-12** (device/phone, Grunfeld.csv) *Is inv rising over year?*  
  expected: mentions rising / increas / rises / risen / grow / up  
  got: 'Read as: “Is inv missing over year?”  0 of 200 rows have no year (0%).'  
  failed: uncertainty, content
