# Data AI Studio bank scorecard

Overall: **465 of 529 answers pass (87.9%)**


## By mode and device

| | pass | of | % |
|---|---:|---:|---:|
| device / desktop | 465 | 529 | 87.9 |

## By question kind

| | pass | of | % |
|---|---:|---:|---:|
| chart | 30 | 35 | 85.7 |
| lookup | 101 | 114 | 88.6 |
| next | 41 | 41 | 100.0 |
| persona | 3 | 12 | 25.0 |
| quality | 42 | 45 | 93.3 |
| rank | 46 | 51 | 90.2 |
| regression | 28 | 30 | 93.3 |
| summary | 48 | 62 | 77.4 |
| test | 36 | 43 | 83.7 |
| trap | 79 | 82 | 96.3 |
| trend | 11 | 14 | 78.6 |

## By file type

| | pass | of | % |
|---|---:|---:|---:|
| csv | 327 | 360 | 90.8 |
| dta | 32 | 36 | 88.9 |
| geojson | 6 | 10 | 60.0 |
| jpg | 1 | 1 | 100.0 |
| parquet | 13 | 13 | 100.0 |
| pdf | 19 | 29 | 65.5 |
| png | 1 | 2 | 50.0 |
| r | 2 | 2 | 100.0 |
| rds | 19 | 19 | 100.0 |
| sav | 12 | 17 | 70.6 |
| sql | 2 | 3 | 66.7 |
| sqlite | 6 | 6 | 100.0 |
| xlsx | 25 | 31 | 80.6 |

## By persona

| | pass | of | % |
|---|---:|---:|---:|
| - | 462 | 517 | 89.4 |
| professional | 1 | 4 | 25.0 |
| researcher | 1 | 4 | 25.0 |
| student | 1 | 4 | 25.0 |

## By check

| check | pass | of | % |
|---|---:|---:|---:|
| chart | 30 | 35 | 85.7 |
| clarity | 525 | 529 | 99.2 |
| content | 162 | 180 | 90.0 |
| method | 21 | 26 | 80.8 |
| numbers | 229 | 259 | 88.4 |
| refusal | 80 | 89 | 89.9 |
| uncertainty | 74 | 84 | 88.1 |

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
- **txhousing_xlsx-06** (device/desktop, txhousing.xlsx) *Is median different across year? Run a test.*  
  expected: p 0  
  got: 'The middle value of median is 123,800, over 7,986 non-empty rows.'  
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
  got: 'educ: 526 values from 0 to 18, middle value 12, average 12.56.'  
  failed: refusal, content
- **salaries-07** (device/desktop, Salaries.csv) *Do men and women earn different salaries? Test it.*  
  expected: numbers 14088; p 0.00266  
  got: 'salary: 397 values from 57,800 to 231,545, middle value 107,300, average 113,706.  By "earn", did you mean the column salary? Yes, remember that No'  
  failed: numbers, uncertainty
- **affairs_dta-02** (device/desktop, Affairs.dta) *summarize age yearsmarried*  
  expected: numbers 32.4875, 8.1777  
  got: 'That SQL could not run: syntax error at or near "yearsmarried"  LINE 1: summarize age yearsmarried ^'  
  failed: numbers
- **airquality-07** (device/desktop, airquality.csv) *How many rows have no missing values at all?*  
  expected: numbers 111  
  got: '2 columns have empty cells. The most: Ozone 37 (24%), Solar.R 7 (5%).'  
  failed: numbers
- **airquality-10** (device/desktop, airquality.csv) *Correlation between Temp and Ozone, with p-value and confidence interval*  
  expected: numbers 0.69836, 0.591334, 0.781211; p 2.93e-18  
  got: 'Ozone and Temp have a correlation of 0.6984 (strong, they rise together), p < 0.0001, over 116 rows. The rank correlation is 0.774. A correlation does not show that one causes the other.'  
  failed: numbers
- **boston-08** (device/desktop, Boston.csv) *What is the highest medv and how many tracts have it?*  
  expected: numbers 50, 16  
  got: 'The highest medv is 50 (row 162). Next: 50, 50.'  
  failed: numbers
- **chinook_sql-02** (device/desktop, Chinook_Sqlite.sql) *How many rows are in the Invoice table?*  
  expected: numbers 412  
  got: 'I could not verify “invoice” as a condition. Please give the column and exact value. I have not applied this change.  By "invoice", did you mean the column InvoiceId? Yes, remember that No'  
  failed: numbers
- **coffee-02** (device/desktop, coffee_ratings.csv) *How many missing values does lot_number have?*  
  expected: numbers 1063  
  got: '1,064 of 1,339 rows have no lot_number (79.46%). Filter them under Rows, or ask "fill missing lot_number".'  
  failed: numbers
- **cps1985-07** (device/desktop, CPS1985.csv) *Regress log(wage) on education and experience*  
  expected: numbers 0.0964137, 0.011774  
  got: 'Linear regression of wage on education, experience: 534 rows, R² = 0.202 (adjusted 0.199). Standard errors: conventional (they assume constant error variance).  Holding the other variables in the model constant:  One more unit of education goes with higher wage by 0.926 (95% CI 0.7661 to 1.086; p < '  
  failed: numbers
- **esoph-06** (device/desktop, esoph.csv) *What percent of all ncases are in the 75+ age group?*  
  expected: numbers 6.5  
  got: 'ncases: 88 values from 0 to 17, middle value 1, average 2.273.  By "age", did you mean the column agegp? Yes, remember that No'  
  failed: numbers
- **excel_test1-01** (device/desktop, test1.xlsx) *How many rows are in Sheet1?*  
  expected: numbers 7  
  got: 'I could not verify “sheet1” as a condition. Please give the column and exact value. I have not applied this change.'  
  failed: numbers
- **excel_test1-02** (device/desktop, test1.xlsx) *What is the mean of column A?*  
  expected: numbers 0.54848  
  got: 'column 1: date / time — inferred from its name and values; the file does not say, so check its documentation.  It has 7 different values; the most common are . You can write what it means in the data dictionary above, and it will be used from then on.'  
  failed: numbers
- **excel_test1-05** (device/desktop, test1.xlsx) *What is the correlation between A and B?*  
  expected: numbers 0.202347  
  got: 'This question needs an AI model. The built-in reader answers counts, totals, averages, figures by group, top rows, trends, correlations and SQL straight from your file; for anything more open-ended, choose below.  Answer with cloud AI Always use cloud AI when needed'  
  failed: numbers

score 87.9% (floor 0%)
