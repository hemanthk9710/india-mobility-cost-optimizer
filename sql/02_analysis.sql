-- ============================================================================
-- india-mobility-cost-optimizer | 02_analysis.sql
-- 6 Analytical Business Queries (CTEs, Window Functions, Variance, Break-Even)
-- Target Engine: MySQL 8.0+
-- ============================================================================

USE india_mobility_cost_optimizer;

-- ----------------------------------------------------------------------------
-- Query 1: Blended Cost/km by City vs. Highway vs. Powertrain
-- Ranks powertrains within each route category using RANK() window function.
-- ----------------------------------------------------------------------------
WITH trip_metrics AS (
    SELECT
        CASE
            WHEN r.route_type = 'City' THEN 'City'
            ELSE 'Highway'
        END AS road_context,
        r.route_type,
        v.fuel_type AS powertrain,
        r.distance_km * CASE WHEN t.is_return_24h = 1 THEN 2 ELSE 1 END AS trip_km,
        t.energy_cost_inr,
        t.toll_paid_inr,
        t.maint_cost_inr,
        t.total_trip_cost_inr
    FROM fact_trips t
    INNER JOIN dim_routes r ON r.route_id = t.route_id
    INNER JOIN dim_vehicles v ON v.vehicle_id = t.vehicle_id
),
aggregated AS (
    SELECT
        road_context,
        powertrain,
        COUNT(*) AS trip_count,
        ROUND(SUM(trip_km), 1) AS total_km,
        ROUND(SUM(energy_cost_inr) / SUM(trip_km), 2) AS energy_cost_per_km,
        ROUND(SUM(toll_paid_inr) / SUM(trip_km), 2) AS toll_cost_per_km,
        ROUND(SUM(maint_cost_inr) / SUM(trip_km), 2) AS maint_cost_per_km,
        ROUND(SUM(total_trip_cost_inr) / SUM(trip_km), 2) AS blended_cost_per_km
    FROM trip_metrics
    GROUP BY road_context, powertrain
)
SELECT
    road_context,
    powertrain,
    trip_count,
    total_km,
    energy_cost_per_km,
    toll_cost_per_km,
    maint_cost_per_km,
    blended_cost_per_km,
    RANK() OVER (
        PARTITION BY road_context
        ORDER BY blended_cost_per_km ASC
    ) AS cost_efficiency_rank
FROM aggregated
ORDER BY road_context, cost_efficiency_rank;


-- ----------------------------------------------------------------------------
-- Query 2: Fuel Grade Break-Even (Normal vs. Premium Petrol Required km/L)
-- Determines the minimum km/L gain needed to justify the ₹8–₹10/L premium.
-- ----------------------------------------------------------------------------
WITH petrol_prices AS (
    SELECT
        fp.state,
        fp.city,
        ROUND(AVG(CASE WHEN fp.energy_type = 'Petrol_Normal' THEN fp.price_per_unit END), 2) AS avg_normal_price,
        ROUND(AVG(CASE WHEN fp.energy_type = 'Petrol_Premium' THEN fp.price_per_unit END), 2) AS avg_premium_price
    FROM dim_fuel_prices fp
    INNER JOIN dim_date d ON d.date_key = fp.date_key
    WHERE d.year = 2026 AND d.month_num = 12
    GROUP BY fp.state, fp.city
),
petrol_vehicles AS (
    SELECT
        v.vehicle_id,
        v.model_name,
        ROUND((v.city_efficiency + v.highway_efficiency) / 2.0, 2) AS baseline_km_per_l
    FROM dim_vehicles v
    WHERE v.fuel_type = 'Petrol'
)
SELECT
    p.state,
    p.city,
    v.model_name,
    p.avg_normal_price,
    p.avg_premium_price,
    ROUND(p.avg_premium_price - p.avg_normal_price, 2) AS price_delta_inr_per_l,
    v.baseline_km_per_l,
    -- Break-even km/L = baseline_km/L * (P_premium / P_normal)
    ROUND(v.baseline_km_per_l * (p.avg_premium_price / p.avg_normal_price), 2) AS required_premium_km_per_l,
    ROUND(((p.avg_premium_price / p.avg_normal_price) - 1) * 100, 2) AS required_eff_gain_pct
FROM petrol_prices p
CROSS JOIN petrol_vehicles v
ORDER BY p.state, required_premium_km_per_l DESC;


-- ----------------------------------------------------------------------------
-- Query 3: FASTag Annual Pass (₹3,075 / 200 crossings) vs. Pay-per-Trip
-- Calculates break-even crossings per tolled corridor.
-- ----------------------------------------------------------------------------
WITH corridor_tolls AS (
    SELECT
        state,
        route_id,
        route_name,
        toll_plaza_count,
        single_trip_toll_inr,
        ROUND(single_trip_toll_inr / toll_plaza_count, 2) AS avg_toll_per_crossing_inr,
        3075.00 AS annual_pass_cost_inr,
        200 AS annual_pass_crossings,
        ROUND(3075.00 / 200.0, 2) AS pass_effective_per_crossing_inr
    FROM dim_routes
    WHERE toll_plaza_count > 0
)
SELECT
    state,
    route_name,
    toll_plaza_count,
    single_trip_toll_inr,
    avg_toll_per_crossing_inr,
    pass_effective_per_crossing_inr,
    -- Crossings needed on this route to recover ₹3,075 pass fee
    CEIL(annual_pass_cost_inr / avg_toll_per_crossing_inr) AS breakeven_crossings,
    -- Net savings if driver uses all 200 crossings on this corridor
    ROUND((200 * avg_toll_per_crossing_inr) - annual_pass_cost_inr, 2) AS net_savings_at_200_crossings_inr,
    CASE
        WHEN avg_toll_per_crossing_inr > pass_effective_per_crossing_inr THEN 'Pass Highly Beneficial'
        ELSE 'Pay-per-Trip Preferred'
    END AS recommendation
FROM corridor_tolls
ORDER BY net_savings_at_200_crossings_inr DESC;


-- ----------------------------------------------------------------------------
-- Query 4: State-wise MoM Fuel Price & Cost/km Variance
-- Uses LAG() window function to compute month-over-month % changes.
-- ----------------------------------------------------------------------------
WITH monthly_fuel AS (
    SELECT
        d.year,
        d.month_num,
        fp.state,
        ROUND(AVG(fp.price_per_unit), 2) AS avg_petrol_price
    FROM dim_fuel_prices fp
    INNER JOIN dim_date d ON d.date_key = fp.date_key
    WHERE fp.energy_type = 'Petrol_Normal'
    GROUP BY d.year, d.month_num, fp.state
),
monthly_trip_cost AS (
    SELECT
        d.year,
        d.month_num,
        r.state,
        ROUND(SUM(t.total_trip_cost_inr) / SUM(r.distance_km * CASE WHEN t.is_return_24h = 1 THEN 2 ELSE 1 END), 2) AS avg_cost_per_km
    FROM fact_trips t
    INNER JOIN dim_date d ON d.date_key = t.date_key
    INNER JOIN dim_routes r ON r.route_id = t.route_id
    WHERE t.energy_type_used = 'Petrol_Normal'
    GROUP BY d.year, d.month_num, r.state
),
combined AS (
    SELECT
        f.state,
        f.year,
        f.month_num,
        f.avg_petrol_price,
        LAG(f.avg_petrol_price) OVER (PARTITION BY f.state ORDER BY f.year, f.month_num) AS prev_petrol_price,
        c.avg_cost_per_km,
        LAG(c.avg_cost_per_km) OVER (PARTITION BY f.state ORDER BY f.year, f.month_num) AS prev_cost_per_km
    FROM monthly_fuel f
    LEFT JOIN monthly_trip_cost c
        ON c.state = f.state AND c.year = f.year AND c.month_num = f.month_num
)
SELECT
    state,
    year,
    month_num,
    avg_petrol_price,
    ROUND(avg_petrol_price - prev_petrol_price, 2) AS mom_price_delta_inr,
    ROUND(((avg_petrol_price - prev_petrol_price) / NULLIF(prev_petrol_price, 0)) * 100, 2) AS mom_price_pct,
    avg_cost_per_km,
    ROUND(avg_cost_per_km - prev_cost_per_km, 2) AS mom_cpk_delta_inr
FROM combined
WHERE prev_petrol_price IS NOT NULL
ORDER BY state, year, month_num;


-- ----------------------------------------------------------------------------
-- Query 5: Powertrain TCO Payback Period (EV / CNG vs. Petrol Baseline)
-- Compares running cost savings against upfront ex-showroom price premium.
-- Assumptions: 15,000 km/yr driving benchmark.
-- ----------------------------------------------------------------------------
WITH powertrain_running AS (
    SELECT
        v.fuel_type,
        ROUND(AVG(v.ex_showroom_inr), 0) AS avg_ex_showroom_inr,
        ROUND(SUM(t.energy_cost_inr + t.maint_cost_inr) / SUM(r.distance_km * CASE WHEN t.is_return_24h = 1 THEN 2 ELSE 1 END), 2) AS avg_running_cost_per_km
    FROM fact_trips t
    INNER JOIN dim_vehicles v ON v.vehicle_id = t.vehicle_id
    INNER JOIN dim_routes r ON r.route_id = t.route_id
    GROUP BY v.fuel_type
),
petrol_base AS (
    SELECT
        avg_ex_showroom_inr AS petrol_ex_showroom,
        avg_running_cost_per_km AS petrol_running_cpk
    FROM powertrain_running
    WHERE fuel_type = 'Petrol'
)
SELECT
    p.fuel_type,
    p.avg_ex_showroom_inr,
    p.avg_running_cost_per_km,
    ROUND(p.avg_ex_showroom_inr - b.petrol_ex_showroom, 0) AS capex_premium_vs_petrol_inr,
    ROUND(b.petrol_running_cpk - p.avg_running_cost_per_km, 2) AS running_savings_per_km_inr,
    CASE
        WHEN p.fuel_type = 'Petrol' THEN 0.0
        WHEN (b.petrol_running_cpk - p.avg_running_cost_per_km) <= 0 THEN NULL
        WHEN (p.avg_ex_showroom_inr - b.petrol_ex_showroom) <= 0 THEN 0.0
        ELSE ROUND(
            (p.avg_ex_showroom_inr - b.petrol_ex_showroom)
            / ((b.petrol_running_cpk - p.avg_running_cost_per_km) * 15000.0),
            2
        )
    END AS payback_years_at_15k_km_yr
FROM powertrain_running p
CROSS JOIN petrol_base b
ORDER BY avg_running_cost_per_km ASC;


-- ----------------------------------------------------------------------------
-- Query 6: Route Trade-Off (Toll Expressway vs. Toll-Free Alternate)
-- Evaluates incremental ₹ cost per hour saved on expressways using SUM() OVER.
-- ----------------------------------------------------------------------------
WITH route_summary AS (
    SELECT
        r.state,
        r.route_type,
        r.route_name,
        r.distance_km,
        r.avg_duration_mins,
        ROUND(AVG(t.total_trip_cost_inr / CASE WHEN t.is_return_24h = 1 THEN 2 ELSE 1 END), 2) AS avg_single_trip_cost_inr,
        SUM(t.total_trip_cost_inr) AS total_corridor_spend_inr
    FROM fact_trips t
    INNER JOIN dim_routes r ON r.route_id = t.route_id
    WHERE r.route_type IN ('Toll Expressway', 'Toll-Free Highway')
    GROUP BY r.state, r.route_type, r.route_name, r.distance_km, r.avg_duration_mins
),
paired AS (
    SELECT
        e.state,
        e.route_name AS expressway_route,
        a.route_name AS alternate_route,
        e.avg_single_trip_cost_inr AS expressway_cost_inr,
        a.avg_single_trip_cost_inr AS alternate_cost_inr,
        e.avg_duration_mins AS expressway_mins,
        a.avg_duration_mins AS alternate_mins,
        ROUND(e.avg_single_trip_cost_inr - a.avg_single_trip_cost_inr, 2) AS extra_cost_inr,
        ROUND((a.avg_duration_mins - e.avg_duration_mins) / 60.0, 2) AS hours_saved,
        e.total_corridor_spend_inr AS expressway_total_spend
    FROM route_summary e
    INNER JOIN route_summary a
        ON a.state = e.state
       AND e.route_type = 'Toll Expressway'
       AND a.route_type = 'Toll-Free Highway'
)
SELECT
    state,
    expressway_route,
    alternate_route,
    expressway_cost_inr,
    alternate_cost_inr,
    extra_cost_inr,
    hours_saved,
    ROUND(extra_cost_inr / NULLIF(hours_saved, 0), 2) AS cost_per_hour_saved_inr,
    ROUND(
        100.0 * expressway_total_spend / SUM(expressway_total_spend) OVER (),
        2
    ) AS share_of_expressway_spend_pct
FROM paired
ORDER BY cost_per_hour_saved_inr ASC;
