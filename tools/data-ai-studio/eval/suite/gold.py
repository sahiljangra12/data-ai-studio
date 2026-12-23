"""Ground-truth figures for the suite, computed from the CSV files with pandas and SciPy.

The studio is never asked. Each name is a figure a question can require.
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd
from scipy import stats

HERE = Path(__file__).resolve().parent
DATA = HERE / "datasets"


def _read(name: str) -> pd.DataFrame:
    return pd.read_csv(DATA / name)


def load_tables() -> dict[str, pd.DataFrame]:
    return {
        "shop_sales.csv": _read("shop_sales.csv"),
        "countries.csv": _read("countries.csv"),
        "clinic_visits.csv": _read("clinic_visits.csv"),
        "messy_orders.csv": _read("messy_orders.csv"),
        "sensor_readings.csv": _read("sensor_readings.csv"),
    }


def _amount(series: pd.Series) -> pd.Series:
    return pd.to_numeric(series.astype(str).str.replace(r"[$,]", "", regex=True), errors="coerce")


def figures() -> dict[str, tuple[float, float]]:
    """name -> (value, absolute-or-relative tolerance used as max(tol * |value|, tol) via the grader)."""
    t = load_tables()
    shop, countries = t["shop_sales.csv"], t["countries.csv"]
    clinic, orders, sensor = t["clinic_visits.csv"], t["messy_orders.csv"], t["sensor_readings.csv"]
    amt = _amount(orders["amount"])
    wait = clinic["wait_minutes"]
    q1, q3 = wait.quantile(0.25), wait.quantile(0.75)
    iqr = q3 - q1
    life = countries["life_expectancy"].dropna()
    gdp_life = countries.dropna(subset=["gdp_per_capita", "life_expectancy"])
    sensor_ok = sensor[(sensor["temperature_c"] != -999) & sensor["pm25"].notna()]
    urgent = clinic.loc[clinic["urgency"] == "urgent", "wait_minutes"].dropna()
    routine = clinic.loc[clinic["urgency"] == "routine", "wait_minutes"].dropna()
    store = shop.loc[shop["channel"] == "Store", "revenue"]
    online = shop.loc[shop["channel"] == "Online", "revenue"]
    pearson_gl = stats.pearsonr(gdp_life["gdp_per_capita"], gdp_life["life_expectancy"])
    pearson_sp = stats.pearsonr(sensor_ok["temperature_c"], sensor_ok["pm25"])
    welch_wait = stats.ttest_ind(urgent, routine, equal_var=False)
    welch_ch = stats.ttest_ind(store, online, equal_var=False)
    ols = __import__("statsmodels.formula.api", fromlist=["ols"]).ols(
        "life_expectancy ~ gdp_per_capita", gdp_life
    ).fit()
    ci = stats.t.interval(0.95, len(life) - 1, loc=life.mean(), scale=stats.sem(life))
    jan = shop.loc[shop["date"].str.startswith("2025-01"), "revenue"].sum()
    feb = shop.loc[shop["date"].str.startswith("2025-02"), "revenue"].sum()
    india = countries.loc[countries["country"] == "India"].iloc[0]
    dept = clinic.assign(department=clinic["department"].str.title())

    raw = {
        "shop_rows": (len(shop), 0),
        "shop_revenue_sum": (float(shop["revenue"].sum()), 0.02),
        "shop_revenue_median": (float(shop["revenue"].median()), 0.02),
        "shop_revenue_mean": (float(shop["revenue"].mean()), 0.02),
        "shop_revenue_std": (float(shop["revenue"].std()), 0.05),
        "shop_units_mean": (float(shop["units"].mean()), 0.02),
        "shop_price_std": (float(shop["unit_price"].std()), 0.05),
        "shop_north_rows": (int((shop["region"] == "North").sum()), 0),
        "shop_online_rows": (int((shop["channel"] == "Online").sum()), 0),
        "shop_online_revenue": (float(shop.loc[shop["channel"] == "Online", "revenue"].sum()), 0.02),
        "shop_east_revenue": (float(shop.loc[shop["region"] == "East", "revenue"].sum()), 0.02),
        "shop_north_revenue": (float(shop.loc[shop["region"] == "North", "revenue"].sum()), 0.02),
        "shop_south_revenue": (float(shop.loc[shop["region"] == "South", "revenue"].sum()), 0.02),
        "shop_coffee_share": (float(shop.loc[shop["category"] == "Coffee", "revenue"].sum() / shop["revenue"].sum()), 0.02),
        "shop_units_revenue_corr": (float(shop["units"].corr(shop["revenue"])), 0.02),
        "shop_jan_revenue": (float(jan), 0.02),
        "shop_feb_revenue": (float(feb), 0.02),
        "shop_feb_minus_jan": (float(feb - jan), 0.05),
        "shop_top_product_revenue": (float(shop.groupby("product")["revenue"].sum().max()), 0.02),
        "shop_north_units_mean": (float(shop.loc[shop["region"] == "North", "units"].mean()), 0.02),
        "shop_channel_p": (float(welch_ch.pvalue), 0.05),
        "countries_rows": (len(countries), 0),
        "countries_missing_gdp": (int(countries["gdp_per_capita"].isna().sum()), 0),
        "countries_missing_internet": (int(countries["internet_users"].isna().sum()), 0),
        "countries_india_population": (float(india["population"]), 0),
        "countries_india_life": (float(india["life_expectancy"]), 0.02),
        "countries_life_mean": (float(life.mean()), 0.02),
        "countries_life_median": (float(countries["life_expectancy"].median()), 0.02),
        "countries_life_std": (float(countries["life_expectancy"].std()), 0.05),
        "countries_high_income_life": (float(countries.loc[countries["income_group"] == "High income", "life_expectancy"].mean()), 0.02),
        "countries_europe_life": (float(countries.loc[countries["region"] == "Europe & Central Asia", "life_expectancy"].mean()), 0.02),
        "countries_gdp_life_corr": (float(pearson_gl.statistic), 0.02),
        "countries_gdp_life_p": (float(pearson_gl.pvalue), 0.05),
        "countries_ols_slope": (float(ols.params["gdp_per_capita"]), 0.05),
        "countries_ols_r2": (float(ols.rsquared), 0.03),
        "countries_life_ci_low": (float(ci[0]), 0.03),
        "countries_life_ci_high": (float(ci[1]), 0.03),
        "countries_europe_count": (int((countries["region"] == "Europe & Central Asia").sum()), 0),
        "clinic_rows": (len(clinic), 0),
        "clinic_unique_rows": (int(len(clinic.drop_duplicates())), 0),
        "clinic_duplicate_rows": (int(clinic.duplicated().sum()), 0),
        "clinic_wait_missing": (int(wait.isna().sum()), 0),
        "clinic_sat_missing": (int(clinic["satisfaction"].isna().sum()), 0),
        "clinic_wait_median": (float(wait.median()), 0.02),
        "clinic_wait_mean": (float(wait.mean()), 0.03),
        "clinic_wait_max": (float(wait.max()), 0),
        "clinic_wait_over_120": (int((wait > 120).sum()), 0),
        "clinic_wait_iqr_outliers": (int(((wait < q1 - 1.5 * iqr) | (wait > q3 + 1.5 * iqr)).sum()), 0),
        "clinic_dept_raw_unique": (int(clinic["department"].nunique()), 0),
        "clinic_dept_norm_unique": (int(clinic["department"].str.title().nunique()), 0),
        "clinic_urgent_wait_mean": (float(urgent.mean()), 0.03),
        "clinic_routine_wait_mean": (float(routine.mean()), 0.03),
        "clinic_wait_urgency_p": (float(welch_wait.pvalue), 0.05),
        "clinic_wait_sat_corr": (float(clinic["wait_minutes"].corr(clinic["satisfaction"])), 0.03),
        "clinic_pediatrics_wait_mean": (float(dept.loc[dept["department"] == "Pediatrics", "wait_minutes"].mean()), 0.03),
        "clinic_after_drop_missing_wait": (int(wait.notna().sum()), 0),
        "clinic_age_median": (float(clinic["age"].median()), 0),
        "orders_rows": (len(orders), 0),
        "orders_duplicate_rows": (int(orders.duplicated().sum()), 0),
        "orders_unique_rows": (int(len(orders.drop_duplicates())), 0),
        "orders_amount_missing": (int(amt.isna().sum()), 0),
        "orders_amount_sum": (float(amt.sum()), 0.02),
        "orders_paid_amount_sum": (float(amt[orders["status"] == "paid"].sum()), 0.02),
        "orders_paid_rows": (int((orders["status"] == "paid").sum()), 0),
        "orders_region_raw_unique": (int(orders["region"].nunique()), 0),
        "orders_region_norm_unique": (int(orders["region"].str.lower().nunique()), 0),
        "sensor_rows": (len(sensor), 0),
        "sensor_pm25_missing": (int(sensor["pm25"].isna().sum()), 0),
        "sensor_temp_sentinel": (int((sensor["temperature_c"] == -999).sum()), 0),
        "sensor_pm25_over_100": (int((sensor["pm25"] > 100).sum()), 0),
        "sensor_pm25_median": (float(sensor["pm25"].median()), 0.03),
        "sensor_pm25_mean": (float(sensor["pm25"].mean()), 0.03),
        "sensor_temp_pm25_corr": (float(pearson_sp.statistic), 0.03),
        "sensor_temp_pm25_corr_raw": (float(sensor.dropna(subset=["temperature_c", "pm25"])["temperature_c"].corr(sensor.dropna(subset=["temperature_c", "pm25"])["pm25"])), 0.03),
        "sensor_temp_pm25_p": (float(pearson_sp.pvalue), 0.05),
        "sensor_depot_pm25_mean": (float(sensor.loc[sensor["station"] == "Depot", "pm25"].mean()), 0.03),
    }
    return {k: (float(v), float(tol)) for k, (v, tol) in raw.items()}


GOLD = figures()


def value(name: str) -> float:
    return GOLD[name][0]


def pair(name: str) -> tuple[float, float]:
    return GOLD[name]
