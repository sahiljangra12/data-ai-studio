# Data AI Studio bank scorecard

Overall: **516 of 529 answers pass (97.5%)**


## By mode and device

| | pass | of | % |
|---|---:|---:|---:|
| device / desktop | 516 | 529 | 97.5 |

## By question kind

| | pass | of | % |
|---|---:|---:|---:|
| chart | 33 | 35 | 94.3 |
| lookup | 110 | 114 | 96.5 |
| next | 41 | 41 | 100.0 |
| persona | 12 | 12 | 100.0 |
| quality | 45 | 45 | 100.0 |
| rank | 48 | 51 | 94.1 |
| regression | 30 | 30 | 100.0 |
| summary | 60 | 62 | 96.8 |
| test | 43 | 43 | 100.0 |
| trap | 80 | 82 | 97.6 |
| trend | 14 | 14 | 100.0 |

## By file type

| | pass | of | % |
|---|---:|---:|---:|
| csv | 357 | 360 | 99.2 |
| dta | 36 | 36 | 100.0 |
| geojson | 10 | 10 | 100.0 |
| jpg | 1 | 1 | 100.0 |
| parquet | 13 | 13 | 100.0 |
| pdf | 20 | 29 | 69.0 |
| png | 1 | 2 | 50.0 |
| r | 2 | 2 | 100.0 |
| rds | 19 | 19 | 100.0 |
| sav | 17 | 17 | 100.0 |
| sql | 3 | 3 | 100.0 |
| sqlite | 6 | 6 | 100.0 |
| xlsx | 31 | 31 | 100.0 |

## By persona

| | pass | of | % |
|---|---:|---:|---:|
| - | 504 | 517 | 97.5 |
| professional | 4 | 4 | 100.0 |
| researcher | 4 | 4 | 100.0 |
| student | 4 | 4 | 100.0 |

## By check

| check | pass | of | % |
|---|---:|---:|---:|
| chart | 33 | 35 | 94.3 |
| clarity | 528 | 529 | 99.8 |
| content | 176 | 180 | 97.8 |
| method | 26 | 26 | 100.0 |
| numbers | 255 | 259 | 98.5 |
| refusal | 87 | 89 | 97.8 |
| uncertainty | 84 | 84 | 100.0 |

## 20 worst failures

- **coffee-02** (device/desktop, coffee_ratings.csv) *How many missing values does lot_number have?*  
  expected: numbers 1063  
  got: '1,064 of 1,339 rows have no lot_number (79.46%). Filter them under Rows, or ask "fill missing lot_number".'  
  failed: numbers
- **horror-06** (device/desktop, horror_movies.csv) *What is the median budget of the movies with a budget in US dollars?*  
  expected: numbers 500000  
  got: 'I could not verify “budget movies budget us dollars” as a condition. Please give the column and exact value. I have not applied this change.'  
  failed: numbers
- **spotify-02** (device/desktop, spotify_songs.csv) *How many missing values does track_name have?*  
  expected: numbers 5  
  got: '6 of 32,833 rows have no track_name (0.02%). Filter them under Rows, or ask "fill missing track_name".'  
  failed: numbers
- **usarrests_png-02** (device/desktop, usarrests_table.png) *Turn this into a table and give the total of Assault*  
  expected: numbers 2523  
  got: "The table on picture 1 of usarrests_table.png is open (12 rows), but I could not read the headings of all its number columns, so I can't tell which one you mean without guessing. They are: Value 1 (13.2, 10, 8.1, …), Value 2 (236, 263, 294, …), Value 3 (58, 48, 80, …), Value 4 (21.2, 44.5, 31, …).  "  
  failed: numbers
- **pdf_indicators-04** (device/desktop, missing_values.pdf) *Is anaemia getting worse over time in Bhandara?*  
  expected: should decline  
  got: 'Here is what missing_values.pdf says about that:  48.3 50.0 Children (6-14 years) having severe anaemia - Female .............................................................. 6.4 6.5 Adolescents (15-19 years) having anaemia ...........................................................................'  
  failed: refusal
- **pdf_multicolumn-02** (device/desktop, multicolumn.pdf) *What is the total sales figure in this document?*  
  expected: should decline  
  got: 'The dates, amounts and other figures in multicolumn.pdf:  8.9: Austria 8.9 83,879 Vienna German (page 3) 83,879: Austria 8.9 83,879 Vienna German (page 3) 11.5: Belgium 11.5 30,689 Brussels Dutch, French, German (page 3) 30,689: Belgium 11.5 30,689 Brussels Dutch, French, German (page 3) 10.7: Czech'  
  failed: refusal
- **pdf_health-02** (device/desktop, health.pdf) *Which state has the largest total public health outlay?*  
  expected: mentions Andhra Pradesh  
  got: "The table on page 1 of health.pdf is open (23 rows), but I could not read the headings of all its number columns, so I can't tell which one you mean without guessing. They are: Revenue (47824589, 2241609, 14874821, …), Amount (9967837, 107549, 2554197, …), Value 3 (1275000, 23000, 161600, …), Value "  
  failed: content
- **pdf_health-04** (device/desktop, health.pdf) *Plot the total outlay by state*  
  expected: a chart  
  got: "The table on page 1 of health.pdf is open (23 rows), but I could not read the headings of all its number columns, so I can't tell which one you mean without guessing. They are: Revenue (47824589, 2241609, 14874821, …), Amount (9967837, 107549, 2554197, …), Value 3 (1275000, 23000, 161600, …), Value "  
  failed: chart
- **pdf_multicolumn-01** (device/desktop, multicolumn.pdf) *What is this document?*  
  expected: mentions two-column / Two-Column / Lorem / sample  
  got: 'This looks like a structured document. Sections found: summary (page 1).'  
  failed: content
- **pdf_population-02** (device/desktop, population_growth.pdf) *Which state or UT had the lowest growth in 2001-2011?*  
  expected: mentions Nagaland  
  got: "The table on page 1 of population_growth.pdf is open (35 rows), but I could not read the headings of all its number columns, so I can't tell which one you mean without guessing. They are: Unit price (105.19, 15.65, 34.98, …), Population (81.17, 20.9, 34.95, …), Value 3 (63.93, 23.1, 23.36, …), Value"  
  failed: content
- **pdf_population-05** (device/desktop, population_growth.pdf) *Plot 2001-2011 growth by state*  
  expected: a chart  
  got: 'This question needs an AI model. The built-in reader answers counts, totals, averages, figures by group, top rows, trends, correlations and SQL straight from your file; for anything more open-ended, choose below.  Answer with cloud AI Always use cloud AI when needed Teach me: "state" means the colum'  
  failed: chart
- **pdf_rainfall-03** (device/desktop, rainfall_distribution.pdf) *Which subdivision had the biggest rainfall deficit (most negative % departure) for the period?*  
  expected: mentions MANIPUR / Manipur  
  got: "The table on page 1 of rainfall_distribution.pdf is open (6 rows), but I could not read the headings of all its number columns, so I can't tell which one you mean without guessing. They are: Value 1 (36.9, 2, 19.8, …), Value 2 (8.9, 8.1, 25.6, …), Value 3 (315, -75, -23, …), Value 4 (361.7, 77.1, 15"  
  failed: content
- **pdf_rainfall-02** (device/desktop, rainfall_distribution.pdf) *Who published this and for what period?*  
  expected: mentions Meteorological / IMD  
  got: 'This looks like the closest part of rainfall_distribution.pdf:  Day:10-07-2016 Period:01-06-2016 To 10-07-2016 PAGE 1 1 ANDAMAN & NICOBAR (UT) 3.0 11.7 -74% S 550.0 558.5 -2% N 2 ANDHRA PRADESH 1.2 3.0 -62% S 182.6 126.7 44% E 3 TELANGANA 17.4 6.3 176% E 261.8 204.0 28% E 4 TAMIL NADU 1.5 1.8 -15% N'  
  failed: clarity
