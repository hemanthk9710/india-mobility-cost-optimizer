# India Mobility Cost Optimizer

An end-to-end data analytics portfolio project analyzing real-world driving economics across **4 Indian states** (Karnataka, Maharashtra, Tamil Nadu, Delhi), **12 vehicles** across **4 powertrains** (Petrol, Diesel, CNG, EV), and **12 routes** over **24 months (Jan 2025 – Dec 2026)**.

Built with **Python** (reproducible star-schema data generator), **MySQL 8.0** (DDL + window-function analytics), and an interactive **React + Vite + Tailwind CSS + Recharts** executive dashboard.

---

## Business Problem

Indian motorists face complex trade-offs when optimizing total mobility cost:
1. **Fuel vs. Powertrain Choice:** With Petrol exceeding ₹102–₹111/L across major metros, when do CNG and EV overcome higher upfront ex-showroom costs?
2. **FASTag Annual Pass (FY 2026-27):** Does the **₹3,075 / 200 crossings** pass (~₹15.38/crossing effective) beat pay-per-trip FASTag rates for a given commute profile?
3. **Premium vs. Normal Petrol:** Does the +₹8 to ₹10/L premium petrol price delta pay for itself through fuel-efficiency gains?
4. **Expressway vs. Toll-Free Alternate:** What is the true incremental ₹ cost per hour saved on tolled highways?

---

## Repository Structure

```text
india-mobility-cost-optimizer/
├── data/                        # 5 normalized relational CSVs (generated)
│   ├── dim_date.csv             # 730 days (Jan 2025 – Dec 2026)
│   ├── dim_fuel_prices.csv      # 17,520 rows (daily × 4 states × 6 energy types)
│   ├── dim_routes.csv           # 12 routes (City, Toll Expressway, Toll-Free Hwy)
│   ├── dim_vehicles.csv         # 12 vehicles across Petrol, Diesel, CNG, EV
│   └── fact_trips.csv           # 18,000 simulated trips with toll & energy costs
├── scripts/
│   └── generate_data.py         # Reproducible generator (seed=42) + JSON exporter
├── sql/
│   ├── 01_schema.sql            # MySQL 8.0 DDL (PKs, FKs, constraints, indexes)
│   └── 02_analysis.sql          # 6 CTE & window-function business queries
├── web-app/                     # React + Vite + Tailwind + Recharts dashboard
│   └── src/data/                # Pre-aggregated JSON summaries (no backend needed)
└── README.md
```

---

## Key Insights (from 18,000 Trips)

| Powertrain | Trips | Energy / km | Tolls / km | Maint. / km | Blended Cost / km |
| :--- | ---: | ---: | ---: | ---: | ---: |
| **EV** | 2,667 | ₹1.67 | ₹1.14 | ₹0.61 | **₹3.41** |
| **CNG** | 3,244 | ₹3.01 | ₹1.13 | ₹1.27 | **₹5.42** |
| **Diesel** | 4,027 | ₹4.73 | ₹1.14 | ₹1.67 | **₹7.54** |
| **Petrol** | 8,062 | ₹5.58 | ₹1.10 | ₹1.33 | **₹8.00** |

- **EVs cut energy cost by 70% vs. Petrol** (₹1.67/km vs. ₹5.58/km blended across home & DC fast charging), with maintenance less than half of Petrol/Diesel.
- **FASTag Annual Pass advantage:** Across tolled expressway trips in the dataset, effective toll per crossing drops from **₹116.00 (regular FASTag)** and **₹274.89 (2x cash penalty)** to **₹15.37/crossing** under the ₹3,075 / 200-crossing annual pass.
- **Toll-Free vs. Expressway:** Toll-free highways average **₹5.51/km**, whereas tolled expressways average **₹7.49/km** (₹1.99/km toll overhead) in exchange for **60–80 minutes** saved per single trip.
- **Dec 2026 Retail Price Anchors:**
  - **Bengaluru (Karnataka):** Petrol ₹111.68/L · Diesel ₹99.56/L · CNG ₹90.00/kg
  - **Mumbai (Maharashtra):** Petrol ₹111.21/L · Diesel ₹97.83/L · CNG ₹91.50/kg
  - **Chennai (Tamil Nadu):** Petrol ₹107.76/L · Diesel ₹99.55/L · CNG ₹101.50/kg
  - **New Delhi (Delhi):** Petrol ₹102.12/L · Diesel ₹95.20/L · CNG ₹86.98/kg

---

## Power BI Dashboard Previews

### 1. Executive Cost Breakdown
![Executive Cost Breakdown](assets/powerbi-page1-executive.png)

### 2. Powertrain & Route Variance
![Powertrain & Route Variance](assets/powerbi-page2-powertrain.png)

### 3. What-If Break-Even Simulator
![What-If Break-Even Simulator](assets/powerbi-page3-simulator.png)

---

## SQL Analytical Queries (`sql/02_analysis.sql`)

1. **Blended Cost/km** by City vs. Highway vs. Powertrain (`RANK()` window function)
2. **Fuel Grade Break-Even** — Required km/L for Premium Petrol to offset ₹8.40–₹9.50/L spread
3. **FASTag Annual Pass Break-Even** — Crossings required per expressway to recover ₹3,075
4. **State-wise MoM Variance** — Fuel price & cost/km shifts (`LAG()` window function)
5. **Powertrain TCO Payback Period** — Years to recover EV/CNG upfront premium vs. Petrol
6. **Expressway Trade-Off** — Incremental ₹ cost per hour saved (`SUM() OVER ()`)

---

## How to Run Locally

### 1. Regenerate CSVs & Dashboard JSONs
```bash
python scripts/generate_data.py
```

### 2. Load into MySQL 8.0+
```bash
mysql -u root -p --local-infile=1 < sql/01_schema.sql
# Uncomment and run the LOAD DATA LOCAL INFILE block in sql/01_schema.sql
mysql -u root -p india_mobility_cost_optimizer < sql/02_analysis.sql
```

### 3. Launch Interactive Web Dashboard
```bash
cd web-app
npm install
npm run dev
```

For production build:
```bash
npm run build
```

---

## Tech Stack
- **Data Generation:** Python 3.14 (standard library, deterministic `seed=42`)
- **Database & Analytics:** MySQL 8.0 (InnoDB, Star Schema, CTEs, Window Functions)
- **Frontend Dashboard:** React 18, Vite 6, Tailwind CSS 4, Recharts, Lucide Icons
