"""Writes the suite's tabular datasets.

Two tables are the studio's own samples (shop sales, countries). Three more are
made here with a fixed seed so every run sees the same dirty, realistic files:
clinic visits, messy orders, and sensor readings.

    python3 make_datasets.py
"""
from __future__ import annotations

import csv
import shutil
from pathlib import Path

import numpy as np
import pandas as pd

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
DATA = HERE / "datasets"
SAMPLES = ROOT / "docs" / "data"
SEED = 20261223


def copy_samples():
    DATA.mkdir(parents=True, exist_ok=True)
    shutil.copy(SAMPLES / "sample-shop-sales.csv", DATA / "shop_sales.csv")
    shutil.copy(SAMPLES / "sample-countries.csv", DATA / "countries.csv")


def clinic_visits(rng: np.random.Generator) -> pd.DataFrame:
    n = 240
    dept = rng.choice(["Emergency", "Outpatient", "Pediatrics"], n, p=[0.4, 0.35, 0.25])
    urgency = np.where(dept == "Emergency", rng.choice(["urgent", "routine"], n, p=[0.7, 0.3]),
                       rng.choice(["urgent", "routine"], n, p=[0.2, 0.8]))
    wait = np.round(rng.gamma(3.2, 8.0, n) + np.where(urgency == "urgent", -4, 6), 1).clip(2, 95)
    sat = np.round(np.clip(8.4 - 0.04 * wait + rng.normal(0, 0.8, n), 1, 10), 1)
    df = pd.DataFrame({
        "visit_id": np.arange(1001, 1001 + n),
        "visit_date": pd.date_range("2025-03-01", periods=n, freq="6h").strftime("%Y-%m-%d"),
        "department": dept,
        "urgency": urgency,
        "wait_minutes": wait,
        "satisfaction": sat,
        "age": rng.integers(1, 90, n),
        "arrival_hour": rng.integers(0, 24, n),
    })
    miss = rng.choice(n, 18, replace=False)
    df.loc[miss, "wait_minutes"] = np.nan
    sat_miss = rng.choice([i for i in range(n) if i not in set(miss)], 9, replace=False)
    df.loc[sat_miss, "satisfaction"] = np.nan
    outliers = [3, 17, 44, 91, 120]
    df.loc[outliers, "wait_minutes"] = [180.0, 210.0, 240.0, 300.0, 360.0]
    mixed = rng.choice(n, 12, replace=False)
    df.loc[mixed, "department"] = df.loc[mixed, "department"].str.lower()
    dups = df.iloc[[5, 11, 22, 40, 55, 70, 88, 101]].copy()
    return pd.concat([df, dups], ignore_index=True)


def messy_orders(rng: np.random.Generator) -> pd.DataFrame:
    n = 160
    region = rng.choice(["North", "South", "East", "West"], n)
    amount = np.round(rng.lognormal(3.4, 0.55, n), 2)
    df = pd.DataFrame({
        "order_id": np.arange(5001, 5001 + n),
        "order_date": pd.date_range("2025-06-01", periods=n, freq="8h").strftime("%Y-%m-%d"),
        "region": region,
        "amount": [f"${v:,.2f}" for v in amount],
        "status": rng.choice(["paid", "pending", "refunded"], n, p=[0.72, 0.18, 0.10]),
        "qty": rng.integers(1, 8, n),
        "channel": rng.choice(["web", "store", "phone"], n),
    })
    case = rng.choice(n, 20, replace=False)
    df.loc[case[:10], "region"] = df.loc[case[:10], "region"].str.lower()
    df.loc[case[10:], "region"] = df.loc[case[10:], "region"].str.upper()
    miss = rng.choice(n, 11, replace=False)
    df.loc[miss, "amount"] = ""
    na = rng.choice([i for i in range(n) if i not in set(miss)], 4, replace=False)
    df.loc[na, "amount"] = "N/A"
    dups = df.iloc[[2, 8, 19, 33, 47]].copy()
    return pd.concat([df, dups], ignore_index=True)


def sensor_readings(rng: np.random.Generator) -> pd.DataFrame:
    n = 200
    station = rng.choice(["Harbour", "Ridge", "Depot"], n)
    temp = np.round(rng.normal(18, 6, n), 1)
    pm = np.round(np.clip(12 + 0.7 * np.maximum(temp - 10, 0) + rng.normal(0, 5, n), 1, 80), 1)
    df = pd.DataFrame({
        "reading_id": np.arange(1, n + 1),
        "taken_at": pd.date_range("2025-07-01", periods=n, freq="3h").strftime("%Y-%m-%d %H:%M"),
        "station": station,
        "temperature_c": temp,
        "pm25": pm,
        "humidity": np.round(rng.uniform(25, 90, n), 1),
    })
    miss = rng.choice(n, 14, replace=False)
    df.loc[miss, "pm25"] = np.nan
    dirty = rng.choice([i for i in range(n) if i not in set(miss)], 6, replace=False)
    df.loc[dirty, "temperature_c"] = -999
    df.loc[[9, 28, 61], "pm25"] = [140.0, 155.0, 172.0]
    return df


def write_csv(df: pd.DataFrame, name: str):
    path = DATA / name
    df.to_csv(path, index=False, quoting=csv.QUOTE_MINIMAL)
    print(f"wrote {path.relative_to(HERE)}  {len(df)} rows  {len(df.columns)} columns")


def main():
    copy_samples()
    rng = np.random.default_rng(SEED)
    write_csv(clinic_visits(rng), "clinic_visits.csv")
    write_csv(messy_orders(rng), "messy_orders.csv")
    write_csv(sensor_readings(rng), "sensor_readings.csv")
    print("shop_sales.csv and countries.csv copied from docs/data/")


if __name__ == "__main__":
    main()
