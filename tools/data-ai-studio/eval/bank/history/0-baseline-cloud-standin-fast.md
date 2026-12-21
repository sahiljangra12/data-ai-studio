# Data AI Studio bank scorecard

Overall: **7 of 84 answers pass (8.3%)**


## By mode and device

| | pass | of | % |
|---|---:|---:|---:|
| cloud / desktop | 7 | 84 | 8.3 |

## By question kind

| | pass | of | % |
|---|---:|---:|---:|
| chart | 0 | 10 | 0.0 |
| lookup | 3 | 14 | 21.4 |
| next | 3 | 8 | 37.5 |
| persona | 0 | 2 | 0.0 |
| quality | 1 | 7 | 14.3 |
| rank | 0 | 10 | 0.0 |
| regression | 0 | 4 | 0.0 |
| summary | 0 | 11 | 0.0 |
| test | 0 | 7 | 0.0 |
| trap | 0 | 9 | 0.0 |
| trend | 0 | 2 | 0.0 |

## By file type

| | pass | of | % |
|---|---:|---:|---:|
| csv | 4 | 23 | 17.4 |
| dta | 0 | 9 | 0.0 |
| geojson | 0 | 5 | 0.0 |
| jpg | 1 | 1 | 100.0 |
| parquet | 0 | 8 | 0.0 |
| pdf | 0 | 6 | 0.0 |
| png | 1 | 2 | 50.0 |
| r | 0 | 1 | 0.0 |
| rds | 0 | 8 | 0.0 |
| sav | 0 | 8 | 0.0 |
| sql | 0 | 1 | 0.0 |
| sqlite | 0 | 4 | 0.0 |
| xlsx | 1 | 8 | 12.5 |

## By persona

| | pass | of | % |
|---|---:|---:|---:|
| - | 7 | 82 | 8.5 |
| professional | 0 | 2 | 0.0 |

## By check

| check | pass | of | % |
|---|---:|---:|---:|
| chart | 0 | 10 | 0.0 |
| clarity | 84 | 84 | 100.0 |
| content | 7 | 33 | 21.2 |
| method | 0 | 3 | 0.0 |
| numbers | 1 | 37 | 2.7 |
| refusal | 0 | 11 | 0.0 |
| uncertainty | 0 | 12 | 0.0 |

## 20 worst failures

- **affairs_dta-09** (cloud/desktop, Affairs.dta) *Which gender has the highest average affairs?*  
  expected: numbers 1.4965; mentions male  
  got: 'A general answer about the file.'  
  failed: numbers, content
- **boston_parquet-09** (cloud/desktop, Boston.parquet) *Which rad has the highest average medv?*  
  expected: numbers 30.3583; mentions 8  
  got: 'A general answer about the file.'  
  failed: numbers, content
- **chinook_sqlite-03** (cloud/desktop, Chinook_Sqlite.sqlite) *Which BillingCountry has the highest total sales in Invoice?*  
  expected: numbers 523.06; mentions USA  
  got: 'A general answer about the file.'  
  failed: numbers, content
- **fatalities_xlsx-10** (cloud/desktop, Fatalities.xlsx) *Which year has the highest average fatal?*  
  expected: numbers 974.75; mentions 1988  
  got: 'A general answer about the file.'  
  failed: numbers, content
- **fatalities_xlsx-11** (cloud/desktop, Fatalities.xlsx) *Is fatal different across year? Run a test.*  
  expected: p 0.999  
  got: 'A general answer about the file.'  
  failed: numbers, method, uncertainty
- **insectsprays-06** (cloud/desktop, InsectSprays.csv) *Do the sprays differ? Use a Kruskal-Wallis test.*  
  expected: numbers 54.6913; p 1.51e-10  
  got: 'A general answer about the file.'  
  failed: numbers, method, uncertainty
- **mtcars-12** (cloud/desktop, mtcars.csv) *Regress mpg on wt and hp with robust standard errors. What is the standard error on wt?*  
  expected: numbers 0.651204  
  got: 'A general answer about the file.'  
  failed: numbers, method, uncertainty
- **ne_countries-03** (cloud/desktop, ne_110m_admin_0_countries.geojson) *Total POP_EST by CONTINENT*  
  expected: numbers 4.55028e+09; mentions Asia  
  got: '_Read as: “Total lowest_EST by CONTINENT”_  A general answer about the file.'  
  failed: numbers, content
- **prestige_rds-04** (cloud/desktop, Prestige.rds) *Which type has the highest average income?*  
  expected: numbers 10559.5; mentions prof  
  got: 'A general answer about the file.'  
  failed: numbers, content
- **boston_parquet-12** (cloud/desktop, Boston.parquet) *What is the correlation between rm and medv?*  
  expected: numbers 0.69536; p 2.49e-74  
  got: 'A general answer about the file.'  
  failed: numbers, uncertainty
- **cps_dta-14** (cloud/desktop, CPS1985.dta) *What is the correlation between education and wage?*  
  expected: numbers 0.381922; p 5.47e-20  
  got: 'A general answer about the file.'  
  failed: numbers, uncertainty
- **cps_dta-15** (cloud/desktop, CPS1985.dta) *Regress wage on education*  
  expected: numbers 0.750461, 0.145864  
  got: 'A general answer about the file.'  
  failed: numbers, uncertainty
- **economics_rds-09** (cloud/desktop, economics.rds) *What is the correlation between psavert and unemploy?*  
  expected: numbers -0.309377; p 3.38e-14  
  got: 'A general answer about the file.'  
  failed: numbers, uncertainty
- **mtcars-11** (cloud/desktop, mtcars.csv) *Regress mpg on wt and hp. What are the coefficients and R²?*  
  expected: numbers -3.87783, -0.0317729, 0.826785  
  got: 'A general answer about the file.'  
  failed: numbers, uncertainty
- **salaries-09** (cloud/desktop, Salaries.csv) *Is rank associated with discipline? Chi-square test.*  
  expected: numbers 4.6487; p 0.0978  
  got: 'A general answer about the file.'  
  failed: numbers, uncertainty
- **salaries_sav-13** (cloud/desktop, Salaries.sav) *What is the correlation between yrs_since_phd and salary?*  
  expected: numbers 0.419231; p 2.5e-18  
  got: 'A general answer about the file.'  
  failed: numbers, uncertainty
- **wages1-13** (cloud/desktop, Wages1.csv) *Regress wage on exper*  
  expected: numbers 0.0733292, 0.00263996  
  got: 'A general answer about the file.'  
  failed: numbers, uncertainty
- **boston_parquet-02** (cloud/desktop, Boston.parquet) *How many columns are there?*  
  expected: numbers 14  
  got: 'A general answer about the file.'  
  failed: numbers
- **boston_parquet-08** (cloud/desktop, Boston.parquet) *What is the mean and median of medv?*  
  expected: numbers 22.5328, 21.2  
  got: 'A general answer about the file.'  
  failed: numbers
- **chinook_sqlite-04** (cloud/desktop, Chinook_Sqlite.sqlite) *sql: SELECT SUM(Total) FROM Invoice*  
  expected: numbers 2328.6  
  got: 'That SQL could not run: Table with name Invoice does not exist! Did you mean "pg_views"?  LINE 1: DESCRIBE SELECT * FROM (SELECT SUM(Total) FROM Invoice) AS studio_q ^'  
  failed: numbers
