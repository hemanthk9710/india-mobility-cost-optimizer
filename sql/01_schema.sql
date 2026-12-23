-- ============================================================================
-- india-mobility-cost-optimizer | 01_schema.sql
-- MySQL 8.0+ Star Schema DDL (PKs, FKs, Indexes, Constraints)
-- Data Coverage: Jan 2025 – Dec 2026 (24 Months)
-- ============================================================================

CREATE DATABASE IF NOT EXISTS india_mobility_cost_optimizer
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE india_mobility_cost_optimizer;

-- Drop fact table first to respect foreign keys
DROP TABLE IF EXISTS fact_trips;
DROP TABLE IF EXISTS dim_fuel_prices;
DROP TABLE IF EXISTS dim_vehicles;
DROP TABLE IF EXISTS dim_routes;
DROP TABLE IF EXISTS dim_date;

-- 1. Date Dimension (730 rows: 2025-01-01 to 2026-12-31)
CREATE TABLE dim_date (
    date_key    INT          NOT NULL,
    full_date   DATE         NOT NULL,
    year        SMALLINT     NOT NULL,
    quarter     CHAR(2)      NOT NULL,
    month_name  CHAR(3)      NOT NULL,
    month_num   TINYINT      NOT NULL,
    is_weekend  TINYINT(1)   NOT NULL DEFAULT 0,
    CONSTRAINT pk_dim_date PRIMARY KEY (date_key),
    CONSTRAINT uq_dim_date_full_date UNIQUE (full_date),
    CONSTRAINT chk_month_num CHECK (month_num BETWEEN 1 AND 12),
    CONSTRAINT chk_is_weekend CHECK (is_weekend IN (0, 1))
) ENGINE=InnoDB;

CREATE INDEX idx_dim_date_year_month ON dim_date (year, month_num);

-- 2. Fuel & Energy Prices Dimension (17,520 rows: daily x 4 states x 6 types)
CREATE TABLE dim_fuel_prices (
    price_id        INT           NOT NULL,
    date_key        INT           NOT NULL,
    state           VARCHAR(32)   NOT NULL,
    city            VARCHAR(32)   NOT NULL,
    energy_type     ENUM(
                        'Petrol_Normal',
                        'Petrol_Premium',
                        'Diesel',
                        'CNG',
                        'EV_Home',
                        'EV_DC_Fast'
                    )             NOT NULL,
    unit            ENUM('L', 'kg', 'kWh') NOT NULL,
    price_per_unit  DECIMAL(8,2)  NOT NULL,
    CONSTRAINT pk_dim_fuel_prices PRIMARY KEY (price_id),
    CONSTRAINT fk_fuel_prices_date FOREIGN KEY (date_key) REFERENCES dim_date (date_key),
    CONSTRAINT uq_fuel_price_key UNIQUE (date_key, state, energy_type),
    CONSTRAINT chk_price_positive CHECK (price_per_unit > 0)
) ENGINE=InnoDB;

CREATE INDEX idx_fuel_prices_state_type ON dim_fuel_prices (state, energy_type, date_key);

-- 3. Routes Dimension (12 routes: 3 per state)
CREATE TABLE dim_routes (
    route_id              VARCHAR(16)   NOT NULL,
    state                 VARCHAR(32)   NOT NULL,
    route_name            VARCHAR(100)  NOT NULL,
    route_type            ENUM(
                              'City',
                              'Toll Expressway',
                              'Toll-Free Highway'
                          )             NOT NULL,
    distance_km           DECIMAL(6,2)  NOT NULL,
    toll_plaza_count      TINYINT       NOT NULL DEFAULT 0,
    single_trip_toll_inr  DECIMAL(8,2)  NOT NULL DEFAULT 0.00,
    return_24h_toll_inr   DECIMAL(8,2)  NOT NULL DEFAULT 0.00,
    avg_duration_mins     SMALLINT      NOT NULL,
    CONSTRAINT pk_dim_routes PRIMARY KEY (route_id),
    CONSTRAINT chk_distance_positive CHECK (distance_km > 0),
    CONSTRAINT chk_duration_positive CHECK (avg_duration_mins > 0)
) ENGINE=InnoDB;

CREATE INDEX idx_dim_routes_state_type ON dim_routes (state, route_type);

-- 4. Vehicles Dimension (12 vehicles across 4 powertrains)
CREATE TABLE dim_vehicles (
    vehicle_id            VARCHAR(16)    NOT NULL,
    model_name            VARCHAR(64)    NOT NULL,
    segment               VARCHAR(32)    NOT NULL,
    fuel_type             ENUM('Petrol', 'Diesel', 'CNG', 'EV') NOT NULL,
    city_efficiency       DECIMAL(5,2)   NOT NULL,
    highway_efficiency    DECIMAL(5,2)   NOT NULL,
    ex_showroom_inr       INT            NOT NULL,
    maint_cost_per_km     DECIMAL(5,2)   NOT NULL,
    tank_or_battery_size  DECIMAL(5,1)   NOT NULL,
    CONSTRAINT pk_dim_vehicles PRIMARY KEY (vehicle_id),
    CONSTRAINT chk_eff_positive CHECK (city_efficiency > 0 AND highway_efficiency > 0)
) ENGINE=InnoDB;

CREATE INDEX idx_dim_vehicles_fuel_type ON dim_vehicles (fuel_type);

-- 5. Fact Table: Trips (~18,000 rows across 2025–2026)
CREATE TABLE fact_trips (
    trip_id                VARCHAR(16)    NOT NULL,
    date_key               INT            NOT NULL,
    vehicle_id             VARCHAR(16)    NOT NULL,
    route_id               VARCHAR(16)    NOT NULL,
    energy_type_used       ENUM(
                               'Petrol_Normal',
                               'Petrol_Premium',
                               'Diesel',
                               'CNG',
                               'EV_Home',
                               'EV_DC_Fast'
                           )              NOT NULL,
    payment_mode           ENUM(
                               'FASTag',
                               'FASTag_Annual_Pass',
                               'Cash_2x'
                           )              NOT NULL,
    is_return_24h          TINYINT(1)     NOT NULL DEFAULT 0,
    actual_efficiency      DECIMAL(6,2)   NOT NULL,
    energy_units_consumed  DECIMAL(8,3)   NOT NULL,
    energy_cost_inr        DECIMAL(10,2)  NOT NULL,
    toll_paid_inr          DECIMAL(10,2)  NOT NULL DEFAULT 0.00,
    maint_cost_inr         DECIMAL(10,2)  NOT NULL,
    total_trip_cost_inr    DECIMAL(10,2)  NOT NULL,
    cost_per_km_inr        DECIMAL(8,2)   NOT NULL,
    CONSTRAINT pk_fact_trips PRIMARY KEY (trip_id),
    CONSTRAINT fk_trips_date FOREIGN KEY (date_key) REFERENCES dim_date (date_key),
    CONSTRAINT fk_trips_vehicle FOREIGN KEY (vehicle_id) REFERENCES dim_vehicles (vehicle_id),
    CONSTRAINT fk_trips_route FOREIGN KEY (route_id) REFERENCES dim_routes (route_id),
    CONSTRAINT chk_return_flag CHECK (is_return_24h IN (0, 1)),
    CONSTRAINT chk_costs_non_negative CHECK (
        energy_cost_inr >= 0 AND toll_paid_inr >= 0 AND maint_cost_inr >= 0
    )
) ENGINE=InnoDB;

CREATE INDEX idx_fact_trips_date_route ON fact_trips (date_key, route_id);
CREATE INDEX idx_fact_trips_vehicle_date ON fact_trips (vehicle_id, date_key);
CREATE INDEX idx_fact_trips_payment_mode ON fact_trips (payment_mode);
CREATE INDEX idx_fact_trips_energy_type ON fact_trips (energy_type_used);

-- ============================================================================
-- Optional CSV Bulk Load Reference (MySQL Client with --local-infile=1)
-- ============================================================================
/*
LOAD DATA LOCAL INFILE 'data/dim_date.csv'
INTO TABLE dim_date
FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"'
LINES TERMINATED BY '\n' IGNORE 1 ROWS;

LOAD DATA LOCAL INFILE 'data/dim_fuel_prices.csv'
INTO TABLE dim_fuel_prices
FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"'
LINES TERMINATED BY '\n' IGNORE 1 ROWS;

LOAD DATA LOCAL INFILE 'data/dim_routes.csv'
INTO TABLE dim_routes
FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"'
LINES TERMINATED BY '\n' IGNORE 1 ROWS;

LOAD DATA LOCAL INFILE 'data/dim_vehicles.csv'
INTO TABLE dim_vehicles
FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"'
LINES TERMINATED BY '\n' IGNORE 1 ROWS;

LOAD DATA LOCAL INFILE 'data/fact_trips.csv'
INTO TABLE fact_trips
FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"'
LINES TERMINATED BY '\n' IGNORE 1 ROWS;
*/
