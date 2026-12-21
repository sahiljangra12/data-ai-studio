# Data AI Studio bank scorecard

Overall: **473 of 529 answers pass (89.4%)**


## By mode and device

| | pass | of | % |
|---|---:|---:|---:|
| device / desktop | 473 | 529 | 89.4 |

## By question kind

| | pass | of | % |
|---|---:|---:|---:|
| chart | 30 | 35 | 85.7 |
| lookup | 102 | 114 | 89.5 |
| next | 41 | 41 | 100.0 |
| persona | 6 | 12 | 50.0 |
| quality | 45 | 45 | 100.0 |
| rank | 48 | 51 | 94.1 |
| regression | 24 | 30 | 80.0 |
| summary | 48 | 62 | 77.4 |
| test | 39 | 43 | 90.7 |
| trap | 79 | 82 | 96.3 |
| trend | 11 | 14 | 78.6 |

## By file type

| | pass | of | % |
|---|---:|---:|---:|
| csv | 331 | 360 | 91.9 |
| dta | 32 | 36 | 88.9 |
| geojson | 7 | 10 | 70.0 |
| jpg | 1 | 1 | 100.0 |
| parquet | 13 | 13 | 100.0 |
| pdf | 19 | 29 | 65.5 |
| png | 1 | 2 | 50.0 |
| r | 2 | 2 | 100.0 |
| rds | 19 | 19 | 100.0 |
| sav | 15 | 17 | 88.2 |
| sql | 2 | 3 | 66.7 |
| sqlite | 6 | 6 | 100.0 |
| xlsx | 25 | 31 | 80.6 |

## By persona

| | pass | of | % |
|---|---:|---:|---:|
| - | 467 | 517 | 90.3 |
| professional | 2 | 4 | 50.0 |
| researcher | 2 | 4 | 50.0 |
| student | 2 | 4 | 50.0 |

## By check

| check | pass | of | % |
|---|---:|---:|---:|
| answered | 0 | 5 | 0.0 |
| chart | 30 | 35 | 85.7 |
| clarity | 520 | 524 | 99.2 |
| content | 169 | 179 | 94.4 |
| method | 22 | 26 | 84.6 |
| numbers | 229 | 254 | 90.2 |
| refusal | 83 | 89 | 93.3 |
| uncertainty | 71 | 79 | 89.9 |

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
- **txhousing_xlsx-06** (device/desktop, txhousing.xlsx) *Is median different across year? Run a test.*  
  expected: p 0  
  got: 'The middle value of median is 123,800, over 7,986 non-empty rows.'  
  failed: numbers, method, uncertainty
- **affairs-13** (device/desktop, Affairs.csv) *Regress affairs on yearsmarried*  
  expected: numbers 0.110629, 0.0349098  
  got: 'AI Working 2m 31s  Running'  
  failed: no answer in time
- **affairs_dta-13** (device/desktop, Affairs.dta) *Regress affairs on age*  
  expected: numbers 0.033822, 0.00907013  
  got: 'AI Working 2m 31s  Running'  
  failed: no answer in time
- **airquality-11** (device/desktop, airquality.csv) *Run a regression of Ozone on Temp, Wind and Solar.R*  
  expected: numbers 1.65209, -3.33359, 0.605895; mentions 111  
  got: 'AI Working 2m 31s  Running'  
  failed: no answer in time
- **boston-06** (device/desktop, Boston.csv) *Regress medv on rm, lstat and crim*  
  expected: numbers 5.21695, -0.578486, -0.102941, 0.645852  
  got: 'AI Working 2m 31s  Running'  
  failed: no answer in time
- **cps1985-07** (device/desktop, CPS1985.csv) *Regress log(wage) on education and experience*  
  expected: numbers 0.0964137, 0.011774  
  got: 'AI Working 2m 31s  Running'  
  failed: no answer in time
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
- **chinook_sql-02** (device/desktop, Chinook_Sqlite.sql) *How many rows are in the Invoice table?*  
  expected: numbers 412  
  got: 'I could not verify “invoice” as a condition. Please give the column and exact value. I have not applied this change.  By "invoice", did you mean the column InvoiceId? Yes, remember that No'  
  failed: numbers
- **coffee-02** (device/desktop, coffee_ratings.csv) *How many missing values does lot_number have?*  
  expected: numbers 1063  
  got: '1,064 of 1,339 rows have no lot_number (79.46%). Filter them under Rows, or ask "fill missing lot_number".'  
  failed: numbers
- **esoph-06** (device/desktop, esoph.csv) *What percent of all ncases are in the 75+ age group?*  
  expected: numbers 6.5  
  got: 'ncases: 88 values from 0 to 17, middle value 1, average 2.273.'  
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
- **hoops-06** (device/desktop, Hoops.csv) *Average GrPoint at home vs away (Home)*  
  expected: numbers 107, 117.48  
  got: 'GrPoint and Home have a correlation of 0.2679 (weak, they rise together), p = 0.00104, 95% CI 0.1108 to 0.4119, over 147 rows. The rank correlation is 0.2555. A correlation does not show that one causes the other.'  
  failed: numbers
- **hoops-07** (device/desktop, Hoops.csv) *How many games did Grinnell win (WinLoss)?*  
  expected: numbers 77  
  got: 'There are 147 different Game values across 147 rows.'  
  failed: numbers
