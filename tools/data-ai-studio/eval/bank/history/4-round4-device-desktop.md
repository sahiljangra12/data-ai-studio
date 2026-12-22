# Data AI Studio bank scorecard

Overall: **482 of 529 answers pass (91.1%)**


## By mode and device

| | pass | of | % |
|---|---:|---:|---:|
| device / desktop | 482 | 529 | 91.1 |

## By question kind

| | pass | of | % |
|---|---:|---:|---:|
| chart | 30 | 35 | 85.7 |
| lookup | 102 | 114 | 89.5 |
| next | 41 | 41 | 100.0 |
| persona | 6 | 12 | 50.0 |
| quality | 45 | 45 | 100.0 |
| rank | 48 | 51 | 94.1 |
| regression | 30 | 30 | 100.0 |
| summary | 48 | 62 | 77.4 |
| test | 42 | 43 | 97.7 |
| trap | 79 | 82 | 96.3 |
| trend | 11 | 14 | 78.6 |

## By file type

| | pass | of | % |
|---|---:|---:|---:|
| csv | 337 | 360 | 93.6 |
| dta | 33 | 36 | 91.7 |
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
| xlsx | 27 | 31 | 87.1 |

## By persona

| | pass | of | % |
|---|---:|---:|---:|
| - | 476 | 517 | 92.1 |
| professional | 2 | 4 | 50.0 |
| researcher | 2 | 4 | 50.0 |
| student | 2 | 4 | 50.0 |

## By check

| check | pass | of | % |
|---|---:|---:|---:|
| chart | 30 | 35 | 85.7 |
| clarity | 525 | 529 | 99.2 |
| content | 170 | 180 | 94.4 |
| method | 26 | 26 | 100.0 |
| numbers | 238 | 259 | 91.9 |
| refusal | 83 | 89 | 93.3 |
| uncertainty | 80 | 84 | 95.2 |

## 20 worst failures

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
- **hoops-06** (device/desktop, Hoops.csv) *Average GrPoint at home vs away (Home)*  
  expected: numbers 107, 117.48  
  got: 'GrPoint and Home have a correlation of 0.2679 (weak, they rise together), p = 0.00104, 95% CI 0.1108 to 0.4119, over 147 rows. The rank correlation is 0.2555. A correlation does not show that one causes the other.'  
  failed: numbers
- **hoops-07** (device/desktop, Hoops.csv) *How many games did Grinnell win (WinLoss)?*  
  expected: numbers 77  
  got: 'There are 147 different Game values across 147 rows.  By "games", did you mean the column Game? Yes, remember that No'  
  failed: numbers
- **horror-06** (device/desktop, horror_movies.csv) *What is the median budget of the movies with a budget in US dollars?*  
  expected: numbers 500000  
  got: 'I could not verify “budget movies budget us dollars” as a condition. Please give the column and exact value. I have not applied this change.  By "dollars", did you mean the column budget? Yes, remember that No'  
  failed: numbers
- **netflix-06** (device/desktop, netflix_titles.csv) *How many Movies and how many TV Shows?*  
  expected: numbers 5377, 2410  
  got: 'Please specify one value and column for “movie”.'  
  failed: numbers
- **nycflights-07** (device/desktop, flights.csv) *How many flights left from each origin?*  
  expected: numbers 120835, 111279, 104662  
  got: 'I could not verify “origin” as a condition. Please give the column and exact value. I have not applied this change.'  
  failed: numbers
- **pdf_health-03** (device/desktop, health.pdf) *What is the total for Kerala?*  
  expected: numbers 3.31736e+07  
  got: 'Kerala, the last column (Total): 33,173,581. From the table on page 1 of health.pdf; the whole row reads 27,923,965, 3,985,473, 929,503, 0, 32,838,941, 334,640, 33,173,581.'  
  failed: numbers
- **pdf_health-06** (device/desktop, health.pdf) *What is the total Family Welfare revenue for Bihar?*  
  expected: numbers 4.33214e+06  
  got: 'Bihar, the last column (Total): 32,929,420. From the table on page 1 of health.pdf; the whole row reads 21,016,708, 4,332,141, 5,329,000, 0, 30,677,849, 2,251,571, 32,929,420.'  
  failed: numbers
- **spotify-02** (device/desktop, spotify_songs.csv) *How many missing values does track_name have?*  
  expected: numbers 5  
  got: '6 of 32,833 rows have no track_name (0.02%). Filter them under Rows, or ask "fill missing track_name".'  
  failed: numbers
- **spotify_tsv_semicolon-08** (device/desktop, spotify_eu.csv) *What is the mean and median of track_popularity?*  
  expected: numbers 49.1788, 54  
  got: 'The average of track_popularity is 49.18, over 5,000 non-empty rows.'  
  failed: numbers
- **stata_educ-03** (device/desktop, S4_EDUC1.dta) *Tabulate pri_schl*  
  expected: numbers 236, 98  
  got: 'pri_schl: 334 values from 1 to 2, middle value 1, average 1.293.'  
  failed: numbers
- **usarrests_png-02** (device/desktop, usarrests_table.png) *Turn this into a table and give the total of Assault*  
  expected: numbers 2523  
  got: 'Total value 1: 106.9.  I turned the table on picture 1 of usarrests_table.png into data (12 rows: Name, Value 1, Value 2, Value 3, Value 4). You can keep asking about the document or the table, or save it as Excel.'  
  failed: numbers
