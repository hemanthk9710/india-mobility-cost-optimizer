#!/usr/bin/env python3
"""Reproducible data generator for india-mobility-cost-optimizer.

Generates 5 normalized relational CSV files in data/ and pre-aggregated
JSON summaries in web-app/src/data/ for instant browser loading.
"""

from __future__ import annotations

import csv
import json
import random
from collections import defaultdict
from datetime import date, timedelta
from pathlib import Path

SEED = 42
TOTAL_TRIPS = 18_000
FASTAG_ANNUAL_PASS_COST_INR = 3075.0
FASTAG_ANNUAL_PASS_CROSSINGS = 200
FASTAG_PASS_PER_CROSSING_INR = FASTAG_ANNUAL_PASS_COST_INR / FASTAG_ANNUAL_PASS_CROSSINGS  # ₹15.375

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
WEB_DATA_DIR = ROOT_DIR / "web-app" / "src" / "data"

STATE_CONFIG = {
    "Karnataka": {
        "city": "Bengaluru",
        "anchor_dec_2026": {
            "Petrol_Normal": 111.68,
            "Petrol_Premium": 120.88,  # +₹9.20/L
            "Diesel": 99.56,
            "CNG": 90.00,
            "EV_Home": 7.80,
            "EV_DC_Fast": 18.50,
        },
        "weight": 0.27,
    },
    "Maharashtra": {
        "city": "Mumbai",
        "anchor_dec_2026": {
            "Petrol_Normal": 111.21,
            "Petrol_Premium": 120.71,  # +₹9.50/L
            "Diesel": 97.83,
            "CNG": 91.50,
            "EV_Home": 8.20,
            "EV_DC_Fast": 19.20,
        },
        "weight": 0.28,
    },
    "Tamil Nadu": {
        "city": "Chennai",
        "anchor_dec_2026": {
            "Petrol_Normal": 107.76,
            "Petrol_Premium": 116.56,  # +₹8.80/L
            "Diesel": 99.55,
            "CNG": 101.50,
            "EV_Home": 7.10,
            "EV_DC_Fast": 17.40,
        },
        "weight": 0.21,
    },
    "Delhi": {
        "city": "New Delhi",
        "anchor_dec_2026": {
            "Petrol_Normal": 102.12,
            "Petrol_Premium": 110.52,  # +₹8.40/L
            "Diesel": 95.20,
            "CNG": 86.98,
            "EV_Home": 6.80,
            "EV_DC_Fast": 16.20,
        },
        "weight": 0.24,
    },
}

ENERGY_UNITS = {
    "Petrol_Normal": "L",
    "Petrol_Premium": "L",
    "Diesel": "L",
    "CNG": "kg",
    "EV_Home": "kWh",
    "EV_DC_Fast": "kWh",
}

ROUTES = [
    # Karnataka
    ("BLR_CITY", "Karnataka", "Bengaluru ORR Tech Corridor", "City", 18.5, 0, 0.0, 0.0, 58),
    ("BLR_EXP", "Karnataka", "Bengaluru–Mysuru Expressway (NH-275)", "Toll Expressway", 118.0, 2, 340.0, 510.0, 95),
    ("BLR_ALT", "Karnataka", "Bengaluru–Mysuru Old Highway (SH-17)", "Toll-Free Highway", 132.0, 0, 0.0, 0.0, 175),
    # Maharashtra
    ("MUM_CITY", "Maharashtra", "Mumbai WEH (Andheri–BKC–Worli)", "City", 21.0, 0, 0.0, 0.0, 62),
    ("MUM_EXP", "Maharashtra", "Mumbai–Pune Expressway (YCEW)", "Toll Expressway", 94.5, 2, 320.0, 480.0, 90),
    ("MUM_ALT", "Maharashtra", "Old Mumbai–Pune Highway (NH-48 Alt)", "Toll-Free Highway", 108.0, 0, 0.0, 0.0, 165),
    # Tamil Nadu
    ("CHN_CITY", "Tamil Nadu", "Chennai OMR IT Expressway (City)", "City", 19.5, 0, 0.0, 0.0, 52),
    ("CHN_EXP", "Tamil Nadu", "Chennai–Chengalpattu–Tindivanam (NH-32)", "Toll Expressway", 122.0, 3, 210.0, 315.0, 110),
    ("CHN_ALT", "Tamil Nadu", "Chennai–ECR Coastal Alternate", "Toll-Free Highway", 135.0, 0, 0.0, 0.0, 170),
    # Delhi
    ("DEL_CITY", "Delhi", "Delhi–Gurugram NH-48 Urban Commute", "City", 24.0, 0, 0.0, 0.0, 64),
    ("DEL_EXP", "Delhi", "Delhi–Agra Yamuna Expressway", "Toll Expressway", 165.0, 3, 440.0, 660.0, 130),
    ("DEL_ALT", "Delhi", "Delhi–Agra NH-19 Old Mathura Rd", "Toll-Free Highway", 188.0, 0, 0.0, 0.0, 235),
]

VEHICLES = [
    # vehicle_id, model_name, segment, fuel_type, city_eff, hwy_eff, ex_showroom_inr, maint_cost_per_km, tank_or_battery_size
    ("VEH_01", "Maruti Swift", "Hatchback", "Petrol", 16.2, 22.4, 725_000, 1.15, 37.0),
    ("VEH_02", "Hyundai i20", "Premium Hatchback", "Petrol", 14.5, 20.2, 895_000, 1.32, 37.0),
    ("VEH_03", "Hyundai Creta 1.4 Turbo DCT", "Compact SUV", "Petrol", 11.8, 16.4, 1_785_000, 1.68, 50.0),
    ("VEH_04", "Honda City", "Sedan", "Petrol", 14.2, 18.9, 1_360_000, 1.45, 40.0),
    ("VEH_05", "Maruti Baleno", "Premium Hatchback", "Petrol", 16.8, 22.9, 825_000, 1.18, 37.0),
    ("VEH_06", "Tata Nexon Diesel", "Compact SUV", "Diesel", 17.5, 23.2, 1_195_000, 1.55, 44.0),
    ("VEH_07", "Mahindra XUV700 Diesel", "Mid-Size SUV", "Diesel", 12.6, 16.8, 1_990_000, 1.92, 60.0),
    ("VEH_08", "Hyundai Creta Diesel", "Compact SUV", "Diesel", 16.5, 21.8, 1_595_000, 1.62, 50.0),
    ("VEH_09", "Maruti WagonR CNG", "Hatchback", "CNG", 25.5, 34.0, 685_000, 1.25, 10.5),
    ("VEH_10", "Tata Punch iCNG", "Micro SUV", "CNG", 22.0, 27.5, 815_000, 1.30, 10.0),
    ("VEH_11", "Tata Nexon.ev", "Compact SUV EV", "EV", 7.2, 6.4, 1_499_000, 0.58, 45.0),
    ("VEH_12", "MG ZS EV", "Mid-Size SUV EV", "EV", 6.6, 5.9, 1_898_000, 0.65, 50.3),
]

MONTH_NAMES = [
    "", "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
]


def write_csv(path: Path, fieldnames: list[str], rows: list[dict]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)


def generate_dates() -> list[dict]:
    start = date(2025, 1, 1)
    end = date(2026, 12, 31)
    rows = []
    current = start
    while current <= end:
        rows.append({
            "date_key": int(current.strftime("%Y%m%d")),
            "full_date": current.isoformat(),
            "year": current.year,
            "quarter": f"Q{(current.month - 1) // 3 + 1}",
            "month_name": MONTH_NAMES[current.month],
            "month_num": current.month,
            "is_weekend": 1 if current.weekday() >= 5 else 0,
        })
        current += timedelta(days=1)
    return rows


def generate_monthly_fuel_curve(rng: random.Random) -> dict[tuple[int, int, str, str], float]:
    """Generate realistic 24-month price curves anchored exactly to Dec 2026."""
    months = [(2025, m) for m in range(1, 13)] + [(2026, m) for m in range(1, 13)]
    monthly_prices: dict[tuple[int, int, str, str], float] = {}

    for state, cfg in STATE_CONFIG.items():
        anchors = cfg["anchor_dec_2026"]

        # Build Normal Petrol, Diesel, CNG, EV_Home, EV_DC_Fast backwards from Dec 2026
        for energy_type in ("Petrol_Normal", "Diesel", "CNG", "EV_Home", "EV_DC_Fast"):
            anchor = anchors[energy_type]
            series = [0.0] * len(months)
            series[-1] = anchor

            if energy_type == "Petrol_Normal":
                step_range = (-0.65, 1.05)  # gradual upward drift with dips
                min_ratio, max_ratio = 0.90, 1.02
            elif energy_type == "Diesel":
                step_range = (-0.55, 0.90)
                min_ratio, max_ratio = 0.90, 1.02
            elif energy_type == "CNG":
                step_range = (-0.80, 1.30)
                min_ratio, max_ratio = 0.86, 1.03
            elif energy_type == "EV_Home":
                step_range = (-0.08, 0.14)
                min_ratio, max_ratio = 0.92, 1.02
            else:  # EV_DC_Fast
                step_range = (-0.25, 0.40)
                min_ratio, max_ratio = 0.90, 1.03

            for i in range(len(months) - 2, -1, -1):
                delta = rng.uniform(*step_range)
                val = series[i + 1] - delta
                val = max(anchor * min_ratio, min(anchor * max_ratio, val))
                series[i] = round(val, 2)

            for (y, m), val in zip(months, series):
                monthly_prices[(y, m, state, energy_type)] = val

        # Premium Petrol stays ₹8.40–₹9.50 above Normal Petrol across all 24 months
        premium_spread = round(anchors["Petrol_Premium"] - anchors["Petrol_Normal"], 2)
        for y, m in months:
            base = monthly_prices[(y, m, state, "Petrol_Normal")]
            jitter = round(rng.uniform(-0.15, 0.15), 2) if (y, m) != (2026, 12) else 0.0
            monthly_prices[(y, m, state, "Petrol_Premium")] = round(base + premium_spread + jitter, 2)

    return monthly_prices


def generate_fuel_price_rows(
    date_rows: list[dict],
    monthly_prices: dict[tuple[int, int, str, str], float],
) -> tuple[list[dict], dict[tuple[int, str, str], float]]:
    rows = []
    lookup: dict[tuple[int, str, str], float] = {}
    price_id = 1
    energy_types = ["Petrol_Normal", "Petrol_Premium", "Diesel", "CNG", "EV_Home", "EV_DC_Fast"]

    for d in date_rows:
        date_key = d["date_key"]
        y, m = d["year"], d["month_num"]
        for state, cfg in STATE_CONFIG.items():
            city = cfg["city"]
            for et in energy_types:
                price = monthly_prices[(y, m, state, et)]
                rows.append({
                    "price_id": price_id,
                    "date_key": date_key,
                    "state": state,
                    "city": city,
                    "energy_type": et,
                    "unit": ENERGY_UNITS[et],
                    "price_per_unit": f"{price:.2f}",
                })
                lookup[(date_key, state, et)] = price
                price_id += 1
    return rows, lookup


def generate_route_rows() -> list[dict]:
    return [
        {
            "route_id": r[0],
            "state": r[1],
            "route_name": r[2],
            "route_type": r[3],
            "distance_km": f"{r[4]:.1f}",
            "toll_plaza_count": r[5],
            "single_trip_toll_inr": f"{r[6]:.2f}",
            "return_24h_toll_inr": f"{r[7]:.2f}",
            "avg_duration_mins": r[8],
        }
        for r in ROUTES
    ]


def generate_vehicle_rows() -> list[dict]:
    return [
        {
            "vehicle_id": v[0],
            "model_name": v[1],
            "segment": v[2],
            "fuel_type": v[3],
            "city_efficiency": f"{v[4]:.2f}",
            "highway_efficiency": f"{v[5]:.2f}",
            "ex_showroom_inr": v[6],
            "maint_cost_per_km": f"{v[7]:.2f}",
            "tank_or_battery_size": f"{v[8]:.1f}",
        }
        for v in VEHICLES
    ]


def generate_trips(
    rng: random.Random,
    date_rows: list[dict],
    price_lookup: dict[tuple[int, str, str], float],
) -> list[dict]:
    routes_by_state: dict[str, list[tuple]] = defaultdict(list)
    for r in ROUTES:
        routes_by_state[r[1]].append(r)

    states = list(STATE_CONFIG.keys())
    state_weights = [STATE_CONFIG[s]["weight"] for s in states]

    # Realistic vehicle fleet share
    vehicle_weights = [
        0.11,  # Maruti Swift
        0.09,  # Hyundai i20
        0.07,  # Creta 1.4 Turbo DCT
        0.08,  # Honda City
        0.10,  # Maruti Baleno
        0.09,  # Tata Nexon Diesel
        0.06,  # Mahindra XUV700 Diesel
        0.07,  # Hyundai Creta Diesel
        0.10,  # Maruti WagonR CNG
        0.08,  # Tata Punch iCNG
        0.09,  # Tata Nexon.ev
        0.06,  # MG ZS EV
    ]

    trips = []
    for i in range(1, TOTAL_TRIPS + 1):
        d = rng.choice(date_rows)
        date_key = d["date_key"]
        is_weekend = d["is_weekend"]

        state = rng.choices(states, weights=state_weights, k=1)[0]
        state_routes = routes_by_state[state]
        # Weekends tilt more toward highway trips; weekdays toward city commutes
        route_weights = [0.30, 0.45, 0.25] if is_weekend else [0.58, 0.27, 0.15]
        route = rng.choices(state_routes, weights=route_weights, k=1)[0]
        route_id, _, _, route_type, distance_km, toll_plaza_count, single_toll, return_24h_toll, _ = route

        vehicle = rng.choices(VEHICLES, weights=vehicle_weights, k=1)[0]
        vehicle_id, _, _, fuel_type, city_eff, hwy_eff, _, maint_per_km, _ = vehicle

        # Energy type selection
        if fuel_type == "Petrol":
            prem_prob = 0.36 if vehicle_id in ("VEH_03", "VEH_04") else 0.16
            energy_type = "Petrol_Premium" if rng.random() < prem_prob else "Petrol_Normal"
        elif fuel_type == "Diesel":
            energy_type = "Diesel"
        elif fuel_type == "CNG":
            energy_type = "CNG"
        else:  # EV
            dc_prob = 0.35 if route_type != "City" else 0.10
            energy_type = "EV_DC_Fast" if rng.random() < dc_prob else "EV_Home"

        # Return within 24h more common on highway routes
        is_return_24h = 1 if (route_type != "City" and rng.random() < 0.42) else 0
        trip_distance = distance_km * (2.0 if is_return_24h else 1.0)

        # Payment mode and toll calculation
        if toll_plaza_count == 0:
            payment_mode = "FASTag"
            toll_paid = 0.0
        else:
            # FY 2026-27 saw higher adoption of FASTag Annual Pass
            if d["year"] == 2026:
                pm_weights = [0.56, 0.38, 0.06]
            else:
                pm_weights = [0.78, 0.14, 0.08]
            payment_mode = rng.choices(
                ["FASTag", "FASTag_Annual_Pass", "Cash_2x"],
                weights=pm_weights,
                k=1,
            )[0]

            if payment_mode == "FASTag":
                toll_paid = return_24h_toll if is_return_24h else single_toll
            elif payment_mode == "FASTag_Annual_Pass":
                crossings = toll_plaza_count * (2 if is_return_24h else 1)
                toll_paid = round(crossings * FASTAG_PASS_PER_CROSSING_INR, 2)
            else:  # Cash_2x penalty
                toll_paid = round(single_toll * 2.0 * (2 if is_return_24h else 1), 2)

        # Efficiency variation around city/highway baseline
        base_eff = city_eff if route_type == "City" else hwy_eff
        if energy_type == "Petrol_Premium":
            # Realistic +2% to +5% efficiency gain (not enough to offset +₹8–₹10/L)
            base_eff *= rng.uniform(1.02, 1.05)
        actual_eff = max(3.5, round(base_eff * rng.gauss(1.0, 0.06), 2))

        energy_units = round(trip_distance / actual_eff, 3)
        unit_price = price_lookup[(date_key, state, energy_type)]
        energy_cost = round(energy_units * unit_price, 2)
        maint_cost = round(trip_distance * maint_per_km * rng.uniform(0.95, 1.05), 2)
        total_cost = round(energy_cost + toll_paid + maint_cost, 2)
        cost_per_km = round(total_cost / trip_distance, 2)

        trips.append({
            "trip_id": f"TRIP_{i:06d}",
            "date_key": date_key,
            "vehicle_id": vehicle_id,
            "route_id": route_id,
            "energy_type_used": energy_type,
            "payment_mode": payment_mode,
            "is_return_24h": is_return_24h,
            "actual_efficiency": f"{actual_eff:.2f}",
            "energy_units_consumed": f"{energy_units:.3f}",
            "energy_cost_inr": f"{energy_cost:.2f}",
            "toll_paid_inr": f"{toll_paid:.2f}",
            "maint_cost_inr": f"{maint_cost:.2f}",
            "total_trip_cost_inr": f"{total_cost:.2f}",
            "cost_per_km_inr": f"{cost_per_km:.2f}",
        })

    return trips


def export_web_json(
    monthly_prices: dict[tuple[int, int, str, str], float],
    trips: list[dict],
) -> None:
    WEB_DATA_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Metadata JSON
    metadata = {
        "generated_range": "Jan 2025 – Dec 2026",
        "total_trips": len(trips),
        "seed": SEED,
        "fastag_annual_pass": {
            "cost_inr": FASTAG_ANNUAL_PASS_COST_INR,
            "crossings": FASTAG_ANNUAL_PASS_CROSSINGS,
            "effective_per_crossing_inr": round(FASTAG_PASS_PER_CROSSING_INR, 2),
        },
        "states": [
            {
                "state": s,
                "city": cfg["city"],
                "anchor_dec_2026": cfg["anchor_dec_2026"],
            }
            for s, cfg in STATE_CONFIG.items()
        ],
        "routes": [
            {
                "route_id": r[0],
                "state": r[1],
                "route_name": r[2],
                "route_type": r[3],
                "distance_km": r[4],
                "toll_plaza_count": r[5],
                "single_trip_toll_inr": r[6],
                "return_24h_toll_inr": r[7],
                "avg_duration_mins": r[8],
            }
            for r in ROUTES
        ],
        "vehicles": [
            {
                "vehicle_id": v[0],
                "model_name": v[1],
                "segment": v[2],
                "fuel_type": v[3],
                "city_efficiency": v[4],
                "highway_efficiency": v[5],
                "ex_showroom_inr": v[6],
                "maint_cost_per_km": v[7],
                "tank_or_battery_size": v[8],
            }
            for v in VEHICLES
        ],
    }

    # 2. Monthly Fuel Prices JSON (compact array for Recharts line chart)
    months = [(2025, m) for m in range(1, 13)] + [(2026, m) for m in range(1, 13)]
    fuel_trend = []
    for y, m in months:
        label = f"{MONTH_NAMES[m]} {str(y)[2:]}"
        row: dict = {"month": label, "year": y, "month_num": m}
        for state in STATE_CONFIG:
            row[state] = {
                et: monthly_prices[(y, m, state, et)]
                for et in ("Petrol_Normal", "Petrol_Premium", "Diesel", "CNG", "EV_Home", "EV_DC_Fast")
            }
        fuel_trend.append(row)

    # 3. Pre-aggregated Trip Summary Stats
    route_map = {r[0]: r for r in ROUTES}
    vehicle_map = {v[0]: v for v in VEHICLES}

    by_powertrain = defaultdict(lambda: {"trips": 0, "dist": 0.0, "energy": 0.0, "toll": 0.0, "maint": 0.0, "total": 0.0})
    by_route_type = defaultdict(lambda: {"trips": 0, "dist": 0.0, "energy": 0.0, "toll": 0.0, "maint": 0.0, "total": 0.0})
    by_state_route = defaultdict(lambda: {"trips": 0, "dist": 0.0, "energy": 0.0, "toll": 0.0, "maint": 0.0, "total": 0.0})
    by_payment_mode = defaultdict(lambda: {"trips": 0, "toll": 0.0, "crossings": 0})
    petrol_grade = defaultdict(lambda: {"trips": 0, "dist": 0.0, "units": 0.0, "energy": 0.0})

    for t in trips:
        r = route_map[t["route_id"]]
        v = vehicle_map[t["vehicle_id"]]
        is_ret = int(t["is_return_24h"])
        dist = r[4] * (2.0 if is_ret else 1.0)
        energy = float(t["energy_cost_inr"])
        toll = float(t["toll_paid_inr"])
        maint = float(t["maint_cost_inr"])
        total = float(t["total_trip_cost_inr"])
        units = float(t["energy_units_consumed"])

        pt = by_powertrain[v[3]]
        pt["trips"] += 1
        pt["dist"] += dist
        pt["energy"] += energy
        pt["toll"] += toll
        pt["maint"] += maint
        pt["total"] += total

        rt = by_route_type[r[3]]
        rt["trips"] += 1
        rt["dist"] += dist
        rt["energy"] += energy
        rt["toll"] += toll
        rt["maint"] += maint
        rt["total"] += total

        sr = by_state_route[(r[1], r[3])]
        sr["trips"] += 1
        sr["dist"] += dist
        sr["energy"] += energy
        sr["toll"] += toll
        sr["maint"] += maint
        sr["total"] += total

        if r[5] > 0:
            pm = by_payment_mode[t["payment_mode"]]
            pm["trips"] += 1
            pm["toll"] += toll
            pm["crossings"] += r[5] * (2 if is_ret else 1)

        if t["energy_type_used"] in ("Petrol_Normal", "Petrol_Premium"):
            pg = petrol_grade[t["energy_type_used"]]
            pg["trips"] += 1
            pg["dist"] += dist
            pg["units"] += units
            pg["energy"] += energy

    summary = {
        "by_powertrain": [
            {
                "powertrain": k,
                "trips": v["trips"],
                "avg_cost_per_km": round(v["total"] / v["dist"], 2),
                "energy_per_km": round(v["energy"] / v["dist"], 2),
                "toll_per_km": round(v["toll"] / v["dist"], 2),
                "maint_per_km": round(v["maint"] / v["dist"], 2),
            }
            for k, v in by_powertrain.items()
        ],
        "by_route_type": [
            {
                "route_type": k,
                "trips": v["trips"],
                "avg_cost_per_km": round(v["total"] / v["dist"], 2),
                "energy_per_km": round(v["energy"] / v["dist"], 2),
                "toll_per_km": round(v["toll"] / v["dist"], 2),
                "maint_per_km": round(v["maint"] / v["dist"], 2),
            }
            for k, v in by_route_type.items()
        ],
        "by_state_route": [
            {
                "state": state,
                "route_type": rtype,
                "trips": v["trips"],
                "avg_cost_per_km": round(v["total"] / v["dist"], 2),
                "energy_per_km": round(v["energy"] / v["dist"], 2),
                "toll_per_km": round(v["toll"] / v["dist"], 2),
                "maint_per_km": round(v["maint"] / v["dist"], 2),
            }
            for (state, rtype), v in by_state_route.items()
        ],
        "by_payment_mode": [
            {
                "payment_mode": k,
                "trips": v["trips"],
                "total_toll_inr": round(v["toll"], 2),
                "avg_toll_per_crossing": round(v["toll"] / v["crossings"], 2) if v["crossings"] else 0.0,
            }
            for k, v in by_payment_mode.items()
        ],
        "petrol_grade_comparison": [
            {
                "grade": k,
                "trips": v["trips"],
                "avg_km_per_l": round(v["dist"] / v["units"], 2),
                "avg_energy_cost_per_km": round(v["energy"] / v["dist"], 2),
                "avg_price_per_l": round(v["energy"] / v["units"], 2),
            }
            for k, v in petrol_grade.items()
        ],
    }

    (WEB_DATA_DIR / "metadata.json").write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    (WEB_DATA_DIR / "monthly_fuel_prices.json").write_text(json.dumps(fuel_trend, indent=2), encoding="utf-8")
    (WEB_DATA_DIR / "summary_stats.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")


def main() -> None:
    rng = random.Random(SEED)

    date_rows = generate_dates()
    monthly_prices = generate_monthly_fuel_curve(rng)
    fuel_rows, price_lookup = generate_fuel_price_rows(date_rows, monthly_prices)
    route_rows = generate_route_rows()
    vehicle_rows = generate_vehicle_rows()
    trip_rows = generate_trips(rng, date_rows, price_lookup)

    write_csv(
        DATA_DIR / "dim_date.csv",
        ["date_key", "full_date", "year", "quarter", "month_name", "month_num", "is_weekend"],
        date_rows,
    )
    write_csv(
        DATA_DIR / "dim_fuel_prices.csv",
        ["price_id", "date_key", "state", "city", "energy_type", "unit", "price_per_unit"],
        fuel_rows,
    )
    write_csv(
        DATA_DIR / "dim_routes.csv",
        [
            "route_id", "state", "route_name", "route_type", "distance_km",
            "toll_plaza_count", "single_trip_toll_inr", "return_24h_toll_inr", "avg_duration_mins",
        ],
        route_rows,
    )
    write_csv(
        DATA_DIR / "dim_vehicles.csv",
        [
            "vehicle_id", "model_name", "segment", "fuel_type", "city_efficiency",
            "highway_efficiency", "ex_showroom_inr", "maint_cost_per_km", "tank_or_battery_size",
        ],
        vehicle_rows,
    )
    write_csv(
        DATA_DIR / "fact_trips.csv",
        [
            "trip_id", "date_key", "vehicle_id", "route_id", "energy_type_used",
            "payment_mode", "is_return_24h", "actual_efficiency", "energy_units_consumed",
            "energy_cost_inr", "toll_paid_inr", "maint_cost_inr", "total_trip_cost_inr", "cost_per_km_inr",
        ],
        trip_rows,
    )

    export_web_json(monthly_prices, trip_rows)

    print(f"Generated CSVs in {DATA_DIR}:")
    print(f"  dim_date.csv:        {len(date_rows):,} rows")
    print(f"  dim_fuel_prices.csv: {len(fuel_rows):,} rows")
    print(f"  dim_routes.csv:      {len(route_rows):,} rows")
    print(f"  dim_vehicles.csv:    {len(vehicle_rows):,} rows")
    print(f"  fact_trips.csv:      {len(trip_rows):,} rows")
    print(f"Exported JSON summaries to {WEB_DATA_DIR}")


if __name__ == "__main__":
    main()
