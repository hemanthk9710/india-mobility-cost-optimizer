import React, { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import {
  Car,
  Fuel,
  Zap,
  Route,
  Calculator,
  TrendingUp,
  BadgeCheck,
  AlertTriangle,
  MapPin,
  Gauge,
  IndianRupee,
  Ticket,
} from 'lucide-react';

import metadata from './data/metadata.json';
import monthlyFuelPrices from './data/monthly_fuel_prices.json';
import summaryStats from './data/summary_stats.json';

const STATE_OPTIONS = ['All', 'Karnataka', 'Maharashtra', 'Tamil Nadu', 'Delhi'];

const STATE_COLORS = {
  Karnataka: '#10b981',
  Maharashtra: '#3b82f6',
  'Tamil Nadu': '#f59e0b',
  Delhi: '#a855f7',
};

const FUEL_TYPE_LABELS = {
  Petrol_Normal: 'Petrol (Normal) ₹/L',
  Petrol_Premium: 'Petrol (Premium) ₹/L',
  Diesel: 'Diesel ₹/L',
  CNG: 'CNG ₹/kg',
  EV_Home: 'EV Home ₹/kWh',
  EV_DC_Fast: 'EV DC Fast ₹/kWh',
};

const POWERTRAIN_ORDER = ['Petrol', 'Diesel', 'CNG', 'EV'];

const formatINR = (val) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(val));

const formatNum = (val, digits = 2) =>
  Number(val).toLocaleString('en-IN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

function avgEnergyRatesForState(selectedState) {
  const states =
    selectedState === 'All'
      ? metadata.states
      : metadata.states.filter((s) => s.state === selectedState);

  const keys = ['Petrol_Normal', 'Petrol_Premium', 'Diesel', 'CNG', 'EV_Home', 'EV_DC_Fast'];
  const result = {};
  for (const k of keys) {
    result[k] = states.reduce((acc, s) => acc + s.anchor_dec_2026[k], 0) / states.length;
  }
  return result;
}

function getRoutesForState(selectedState) {
  if (selectedState === 'All') {
    const byType = {};
    for (const r of metadata.routes) {
      if (!byType[r.route_type]) byType[r.route_type] = [];
      byType[r.route_type].push(r);
    }
    return ['City', 'Toll Expressway', 'Toll-Free Highway'].map((rt) => {
      const list = byType[rt];
      const n = list.length;
      return {
        route_type: rt,
        route_name: `All-India Avg (${rt})`,
        distance_km: list.reduce((a, b) => a + b.distance_km, 0) / n,
        toll_plaza_count: list.reduce((a, b) => a + b.toll_plaza_count, 0) / n,
        single_trip_toll_inr: list.reduce((a, b) => a + b.single_trip_toll_inr, 0) / n,
        avg_duration_mins: list.reduce((a, b) => a + b.avg_duration_mins, 0) / n,
      };
    });
  }
  return ['City', 'Toll Expressway', 'Toll-Free Highway'].map((rt) =>
    metadata.routes.find((r) => r.state === selectedState && r.route_type === rt),
  );
}

function energyRateForVehicle(vehicle, rates, evChargingMode) {
  if (vehicle.fuel_type === 'Petrol') return rates.Petrol_Normal;
  if (vehicle.fuel_type === 'Diesel') return rates.Diesel;
  if (vehicle.fuel_type === 'CNG') return rates.CNG;
  return evChargingMode === 'dc' ? rates.EV_DC_Fast : rates.EV_Home;
}

const DarkTooltip = ({ active, payload, label, prefix = '₹', suffix = '' }) => {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="rounded-xl border border-slate-700/80 bg-slate-900/95 px-3.5 py-2.5 shadow-xl backdrop-blur">
      <p className="mb-1.5 text-xs font-semibold text-slate-200">{label}</p>
      <div className="space-y-1">
        {payload.map((entry) => (
          <div key={entry.dataKey} className="flex items-center justify-between gap-4 text-xs">
            <span className="flex items-center gap-1.5 text-slate-300">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: entry.color || entry.fill }}
              />
              {entry.name}
            </span>
            <span className="font-semibold text-slate-100">
              {prefix}
              {Number(entry.value).toLocaleString('en-IN', {
                maximumFractionDigits: prefix === '₹' && Number(entry.value) > 500 ? 0 : 2,
              })}
              {suffix}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default function App() {
  const [selectedState, setSelectedState] = useState('Karnataka');
  const [selectedVehicleId, setSelectedVehicleId] = useState('VEH_01');
  const [annualDistance, setAnnualDistance] = useState(15000);
  const [useAnnualPass, setUseAnnualPass] = useState(true);
  const [evChargingMode, setEvChargingMode] = useState('home'); // 'home' | 'dc'
  const [fuelChartType, setFuelChartType] = useState('Petrol_Normal');

  const selectedVehicle = useMemo(
    () => metadata.vehicles.find((v) => v.vehicle_id === selectedVehicleId) || metadata.vehicles[0],
    [selectedVehicleId],
  );

  const vehiclesByPowertrain = useMemo(() => {
    const groups = {};
    for (const pt of POWERTRAIN_ORDER) {
      groups[pt] = metadata.vehicles.filter((v) => v.fuel_type === pt);
    }
    return groups;
  }, []);

  const rates = useMemo(() => avgEnergyRatesForState(selectedState), [selectedState]);
  const stateRoutes = useMemo(() => getRoutesForState(selectedState), [selectedState]);

  const expressway = useMemo(
    () => stateRoutes.find((r) => r.route_type === 'Toll Expressway'),
    [stateRoutes],
  );
  const alternateHwy = useMemo(
    () => stateRoutes.find((r) => r.route_type === 'Toll-Free Highway'),
    [stateRoutes],
  );

  // Annual distance split: 60% City, 25% Toll Expressway, 15% Toll-Free Highway
  const ANNUAL_MIX = { City: 0.6, 'Toll Expressway': 0.25, 'Toll-Free Highway': 0.15 };

  const passFee = metadata.fastag_annual_pass.cost_inr; // 3075
  const passCrossingsCap = metadata.fastag_annual_pass.crossings; // 200
  const passPerCrossing = metadata.fastag_annual_pass.effective_per_crossing_inr; // 15.38

  // Core KPI & Expressway Toll Calculations
  const metrics = useMemo(() => {
    const energyRate = energyRateForVehicle(selectedVehicle, rates, evChargingMode);
    const expresswayKm = annualDistance * ANNUAL_MIX['Toll Expressway'];
    const cityKm = annualDistance * ANNUAL_MIX.City;
    const altKm = annualDistance * ANNUAL_MIX['Toll-Free Highway'];

    const annualEnergySpend =
      (cityKm / selectedVehicle.city_efficiency +
        (expresswayKm + altKm) / selectedVehicle.highway_efficiency) *
      energyRate;

    const annualMaintSpend = annualDistance * selectedVehicle.maint_cost_per_km;

    const expresswayTrips = expresswayKm / expressway.distance_km;
    const annualCrossings = Math.round(expresswayTrips * expressway.toll_plaza_count);
    const regularTollPerCrossing = expressway.single_trip_toll_inr / expressway.toll_plaza_count;
    const regularAnnualToll = annualCrossings * regularTollPerCrossing;

    // FASTag Annual Pass covers up to 200 crossings for ₹3,075; excess crossings billed at regular rate
    const excessCrossings = Math.max(0, annualCrossings - passCrossingsCap);
    const passAnnualToll =
      annualCrossings > 0
        ? passFee * Math.ceil(annualCrossings / passCrossingsCap > 1 ? 1 : 1) +
          excessCrossings * regularTollPerCrossing
        : 0;
    const annualTollSpend = useAnnualPass ? passAnnualToll : regularAnnualToll;
    const passSavings = regularAnnualToll - passAnnualToll;
    const breakEvenCrossings = Math.ceil(passFee / regularTollPerCrossing);

    const totalAnnualRunning = annualEnergySpend + annualTollSpend + annualMaintSpend;
    const blendedCostPerKm = totalAnnualRunning / annualDistance;

    // Cost/km breakdown across the 3 route types for Stacked Bar Chart
    const routeBreakdown = stateRoutes.map((r) => {
      const eff =
        r.route_type === 'City'
          ? selectedVehicle.city_efficiency
          : selectedVehicle.highway_efficiency;
      const energyPerKm = energyRate / eff;
      const maintPerKm = selectedVehicle.maint_cost_per_km;
      let tollPerKm = 0;
      if (r.route_type === 'Toll Expressway' && r.toll_plaza_count > 0) {
        const effTollPerTrip = useAnnualPass
          ? r.toll_plaza_count * passPerCrossing
          : r.single_trip_toll_inr;
        tollPerKm = effTollPerTrip / r.distance_km;
      }
      return {
        route: r.route_type,
        Energy: Number(energyPerKm.toFixed(2)),
        Tolls: Number(tollPerKm.toFixed(2)),
        Maintenance: Number(maintPerKm.toFixed(2)),
        total: Number((energyPerKm + tollPerKm + maintPerKm).toFixed(2)),
      };
    });

    // Powertrain Annualized TCO Comparison (average across models in each powertrain)
    const powertrainComparison = POWERTRAIN_ORDER.map((pt) => {
      const models = metadata.vehicles.filter((v) => v.fuel_type === pt);
      const n = models.length;
      const avgCityEff = models.reduce((a, m) => a + m.city_efficiency, 0) / n;
      const avgHwyEff = models.reduce((a, m) => a + m.highway_efficiency, 0) / n;
      const avgMaint = models.reduce((a, m) => a + m.maint_cost_per_km, 0) / n;
      const avgShowroom = models.reduce((a, m) => a + m.ex_showroom_inr, 0) / n;

      let ptRate = rates.Petrol_Normal;
      if (pt === 'Diesel') ptRate = rates.Diesel;
      if (pt === 'CNG') ptRate = rates.CNG;
      if (pt === 'EV') ptRate = evChargingMode === 'dc' ? rates.EV_DC_Fast : rates.EV_Home;

      const energy =
        (cityKm / avgCityEff + (expresswayKm + altKm) / avgHwyEff) * ptRate;
      const maint = annualDistance * avgMaint;
      const toll = annualTollSpend;
      // 7-year straight-line vehicle depreciation proxy for realistic TCO view
      const depreciation = (avgShowroom * 0.65) / 7;

      return {
        powertrain: pt,
        Energy: Math.round(energy),
        Tolls: Math.round(toll),
        Maintenance: Math.round(maint),
        'CapEx/Depr.': Math.round(depreciation),
        total: Math.round(energy + toll + maint + depreciation),
      };
    });

    // Premium vs Normal Petrol break-even calculation
    const refPetrol =
      selectedVehicle.fuel_type === 'Petrol'
        ? selectedVehicle
        : metadata.vehicles.find((v) => v.vehicle_id === 'VEH_01');
    const baseKmL = (refPetrol.city_efficiency + refPetrol.highway_efficiency) / 2;
    const priceRatio = rates.Petrol_Premium / rates.Petrol_Normal;
    const requiredPremiumKmL = baseKmL * priceRatio;
    const requiredGainPct = (priceRatio - 1) * 100;

    return {
      annualEnergySpend,
      annualMaintSpend,
      annualTollSpend,
      annualCrossings,
      regularTollPerCrossing,
      regularAnnualToll,
      passAnnualToll,
      passSavings,
      breakEvenCrossings,
      totalAnnualRunning,
      blendedCostPerKm,
      routeBreakdown,
      powertrainComparison,
      refPetrol,
      baseKmL,
      requiredPremiumKmL,
      requiredGainPct,
      energyRate,
    };
  }, [
    selectedVehicle,
    rates,
    evChargingMode,
    annualDistance,
    expressway,
    useAnnualPass,
    passFee,
    passCrossingsCap,
    passPerCrossing,
    stateRoutes,
  ]);

  // 24-month fuel trend chart data
  const fuelTrendData = useMemo(() => {
    return monthlyFuelPrices.map((row) => ({
      month: row.month,
      Karnataka: row.Karnataka[fuelChartType],
      Maharashtra: row.Maharashtra[fuelChartType],
      'Tamil Nadu': row['Tamil Nadu'][fuelChartType],
      Delhi: row.Delhi[fuelChartType],
    }));
  }, [fuelChartType]);

  // Expressway vs Alternate trade-off
  const routeTradeOff = useMemo(() => {
    const minsSaved = alternateHwy.avg_duration_mins - expressway.avg_duration_mins;
    const hoursSaved = minsSaved / 60;
    const energyRate = energyRateForVehicle(selectedVehicle, rates, evChargingMode);
    const expToll = useAnnualPass
      ? expressway.toll_plaza_count * passPerCrossing
      : expressway.single_trip_toll_inr;
    const expCost =
      expressway.distance_km * (energyRate / selectedVehicle.highway_efficiency + selectedVehicle.maint_cost_per_km) +
      expToll;
    const altCost =
      alternateHwy.distance_km * (energyRate / selectedVehicle.highway_efficiency + selectedVehicle.maint_cost_per_km);
    const extraCost = expCost - altCost;
    const costPerHourSaved = hoursSaved > 0 ? extraCost / hoursSaved : 0;
    return { minsSaved, extraCost, costPerHourSaved };
  }, [expressway, alternateHwy, selectedVehicle, rates, evChargingMode, useAnnualPass, passPerCrossing]);

  const isPassBeneficial = metrics.passSavings >= 0;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 shadow-lg shadow-emerald-500/20">
              <Gauge className="h-5 w-5 text-slate-950" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-white">
                India Mobility Cost Optimizer
              </h1>
              <p className="text-xs text-slate-400">
                24-Month Analytics (Jan 2025 – Dec 2026) · 18,000 Simulated Trips · FY 2026-27 FASTag Pass
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-medium text-emerald-300">
              Dec 2026 Retail Anchors
            </span>
            <span className="rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-slate-300">
              {selectedState === 'All' ? '4 States Combined' : selectedState}
            </span>
            <span className="rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-slate-300">
              {metadata.total_trips.toLocaleString('en-IN')} Trips Analyzed
            </span>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-6 px-5 py-6 lg:grid-cols-12">
        {/* Interactive Control Panel (Sidebar) */}
        <aside className="lg:col-span-3">
          <div className="sticky top-20 space-y-5 rounded-2xl border border-slate-800/80 bg-slate-900/70 p-5 shadow-xl">
            <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
              <Route className="h-4 w-4 text-emerald-400" />
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
                Scenario Controls
              </h2>
            </div>

            {/* State Selector */}
            <div>
              <label className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-400">
                <MapPin className="h-3.5 w-3.5 text-emerald-400" />
                State / Metro Region
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {STATE_OPTIONS.map((st) => (
                  <button
                    key={st}
                    onClick={() => setSelectedState(st)}
                    className={`rounded-lg px-2.5 py-2 text-xs font-medium transition ${
                      st === 'All' ? 'col-span-2' : ''
                    } ${
                      selectedState === st
                        ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                        : 'border border-slate-700/70 bg-slate-800/60 text-slate-300 hover:border-slate-600 hover:bg-slate-800'
                    }`}
                  >
                    {st === 'All' ? 'All India (4-State Avg)' : st}
                  </button>
                ))}
              </div>
            </div>

            {/* Vehicle Selector */}
            <div>
              <label
                htmlFor="vehicle-select"
                className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-400"
              >
                <Car className="h-3.5 w-3.5 text-emerald-400" />
                Vehicle Model (12 Cars)
              </label>
              <select
                id="vehicle-select"
                value={selectedVehicleId}
                onChange={(e) => setSelectedVehicleId(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2.5 text-xs font-medium text-slate-100 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
              >
                {POWERTRAIN_ORDER.map((pt) => (
                  <optgroup key={pt} label={`${pt} Powertrain`}>
                    {vehiclesByPowertrain[pt].map((v) => (
                      <option key={v.vehicle_id} value={v.vehicle_id}>
                        {v.model_name} ({v.segment})
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>

              <div className="mt-2.5 grid grid-cols-3 gap-2 rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 text-center">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-slate-500">Type</p>
                  <p className="text-xs font-semibold text-emerald-400">{selectedVehicle.fuel_type}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-slate-500">City</p>
                  <p className="text-xs font-semibold text-slate-200">
                    {selectedVehicle.city_efficiency}
                    <span className="ml-0.5 text-[10px] text-slate-400">
                      {selectedVehicle.fuel_type === 'EV' ? 'km/u' : selectedVehicle.fuel_type === 'CNG' ? 'km/kg' : 'km/L'}
                    </span>
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-slate-500">Hwy</p>
                  <p className="text-xs font-semibold text-slate-200">
                    {selectedVehicle.highway_efficiency}
                    <span className="ml-0.5 text-[10px] text-slate-400">
                      {selectedVehicle.fuel_type === 'EV' ? 'km/u' : selectedVehicle.fuel_type === 'CNG' ? 'km/kg' : 'km/L'}
                    </span>
                  </p>
                </div>
              </div>
            </div>

            {/* Annual Distance Slider */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <label className="text-xs font-medium text-slate-400">Annual Distance</label>
                <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-xs font-bold text-emerald-300">
                  {annualDistance.toLocaleString('en-IN')} km/yr
                </span>
              </div>
              <input
                type="range"
                min={5000}
                max={40000}
                step={1000}
                value={annualDistance}
                onChange={(e) => setAnnualDistance(Number(e.target.value))}
                className="accent-slider w-full"
              />
              <div className="mt-1 flex justify-between text-[10px] text-slate-500">
                <span>5,000 km</span>
                <span>22,500 km</span>
                <span>40,000 km</span>
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">
                Mix: 60% City · 25% Toll Expressway · 15% Alternate Hwy
              </p>
            </div>

            {/* FASTag Annual Pass Toggle */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <Ticket className="h-3.5 w-3.5 text-amber-400" />
                  FASTag Annual Pass
                </span>
                <button
                  onClick={() => setUseAnnualPass((prev) => !prev)}
                  className={`relative h-6 w-11 rounded-full transition-colors ${
                    useAnnualPass ? 'bg-emerald-500' : 'bg-slate-700'
                  }`}
                  aria-label="Toggle FASTag Annual Pass"
                >
                  <span
                    className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                      useAnnualPass ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-400">
                {useAnnualPass
                  ? 'Active: ₹3,075 for 200 crossings (~₹15.38/crossing effective)'
                  : 'Off: Regular Pay-per-Trip FASTag toll rates applied'}
              </p>
            </div>

            {/* EV Charging Mode Toggle */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
              <span className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <Zap className="h-3.5 w-3.5 text-sky-400" />
                EV Charging Source
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => setEvChargingMode('home')}
                  className={`rounded-lg px-2 py-2 text-[11px] font-medium transition ${
                    evChargingMode === 'home'
                      ? 'bg-sky-500 text-slate-950'
                      : 'border border-slate-700 bg-slate-800/70 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  Home (₹{formatNum(rates.EV_Home, 1)}/u)
                </button>
                <button
                  onClick={() => setEvChargingMode('dc')}
                  className={`rounded-lg px-2 py-2 text-[11px] font-medium transition ${
                    evChargingMode === 'dc'
                      ? 'bg-sky-500 text-slate-950'
                      : 'border border-slate-700 bg-slate-800/70 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  DC Fast (₹{formatNum(rates.EV_DC_Fast, 1)}/u)
                </button>
              </div>
            </div>

            {/* Current Dec 2026 Anchor Snapshot */}
            <div className="border-t border-slate-800 pt-3">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Dec 2026 Retail Rates
              </p>
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Petrol Normal</span>
                  <span className="font-mono text-slate-200">₹{formatNum(rates.Petrol_Normal)}/L</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Petrol Premium</span>
                  <span className="font-mono text-slate-200">₹{formatNum(rates.Petrol_Premium)}/L</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Diesel</span>
                  <span className="font-mono text-slate-200">₹{formatNum(rates.Diesel)}/L</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">CNG</span>
                  <span className="font-mono text-slate-200">₹{formatNum(rates.CNG)}/kg</span>
                </div>
              </div>
            </div>
          </div>
        </aside>

        {/* Main Content Grid */}
        <main className="space-y-6 lg:col-span-9">
          {/* KPI Cards */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-4 shadow-lg">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Blended Cost / km</span>
                <IndianRupee className="h-4 w-4 text-emerald-400" />
              </div>
              <p className="text-2xl font-bold tracking-tight text-white">
                ₹{formatNum(metrics.blendedCostPerKm)}
                <span className="ml-1 text-xs font-normal text-slate-400">/km</span>
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Total running: {formatINR(metrics.totalAnnualRunning)}/yr
              </p>
            </div>

            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-4 shadow-lg">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Annual Fuel / Energy</span>
                <Fuel className="h-4 w-4 text-sky-400" />
              </div>
              <p className="text-2xl font-bold tracking-tight text-white">
                {formatINR(metrics.annualEnergySpend)}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                {selectedVehicle.fuel_type} @ ₹{formatNum(metrics.energyRate)}/
                {selectedVehicle.fuel_type === 'EV' ? 'kWh' : selectedVehicle.fuel_type === 'CNG' ? 'kg' : 'L'}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-4 shadow-lg">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Annual Toll Spend</span>
                <Ticket className="h-4 w-4 text-amber-400" />
              </div>
              <p className="text-2xl font-bold tracking-tight text-white">
                {formatINR(metrics.annualTollSpend)}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                ~{metrics.annualCrossings} plaza crossings/yr · {useAnnualPass ? 'Pass Active' : 'Pay-per-Trip'}
              </p>
            </div>

            <div
              className={`rounded-2xl border p-4 shadow-lg ${
                isPassBeneficial
                  ? 'border-emerald-500/40 bg-emerald-950/25'
                  : 'border-amber-500/40 bg-amber-950/20'
              }`}
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300">Pass Break-Even</span>
                {isPassBeneficial ? (
                  <BadgeCheck className="h-4 w-4 text-emerald-400" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-amber-400" />
                )}
              </div>
              <p
                className={`text-2xl font-bold tracking-tight ${
                  isPassBeneficial ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                {isPassBeneficial ? 'WORTH IT' : 'SKIP PASS'}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">
                Break-even at <strong className="text-slate-200">{metrics.breakEvenCrossings}</strong> crossings
                ({isPassBeneficial ? `save ${formatINR(metrics.passSavings)}` : `lose ${formatINR(Math.abs(metrics.passSavings))}`})
              </p>
            </div>
          </section>

          {/* Charts Row 1: Stacked Bar + Break-Even Card */}
          <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-5 shadow-lg xl:col-span-7">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Cost/km Breakdown Across Routes
                  </h3>
                  <p className="text-xs text-slate-400">
                    {selectedVehicle.model_name} · Energy vs. Tolls vs. Maintenance (₹/km)
                  </p>
                </div>
              </div>
              <div className="h-[290px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={metrics.routeBreakdown} barSize={56}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="route" stroke="#94a3b8" fontSize={12} tickLine={false} />
                    <YAxis
                      stroke="#94a3b8"
                      fontSize={12}
                      tickLine={false}
                      tickFormatter={(v) => `₹${v}`}
                    />
                    <Tooltip content={<DarkTooltip prefix="₹" suffix="/km" />} />
                    <Legend wrapperStyle={{ fontSize: '12px', color: '#cbd5e1' }} />
                    <Bar dataKey="Energy" stackId="a" fill="#10b981" radius={[0, 0, 0, 0]} />
                    <Bar dataKey="Tolls" stackId="a" fill="#f59e0b" radius={[0, 0, 0, 0]} />
                    <Bar dataKey="Maintenance" stackId="a" fill="#6366f1" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Break-Even Calculator Card */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-800/80 bg-slate-900/70 p-5 shadow-lg xl:col-span-5">
              <div>
                <div className="mb-4 flex items-center gap-2">
                  <Calculator className="h-4 w-4 text-emerald-400" />
                  <h3 className="text-sm font-semibold text-white">Break-Even Calculators</h3>
                </div>

                {/* FASTag Annual Pass Box */}
                <div className="mb-4 rounded-xl border border-slate-800 bg-slate-950/70 p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-200">
                      FASTag Annual Pass (₹3,075 / 200)
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        isPassBeneficial
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {isPassBeneficial ? 'Net Savings' : 'Net Loss'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <p className="text-slate-500">Pay-per-Trip Toll</p>
                      <p className="font-semibold text-slate-200">{formatINR(metrics.regularAnnualToll)}</p>
                    </div>
                    <div>
                      <p className="text-slate-500">Annual Pass Cost</p>
                      <p className="font-semibold text-slate-200">{formatINR(metrics.passAnnualToll)}</p>
                    </div>
                    <div>
                      <p className="text-slate-500">Avg Toll / Crossing</p>
                      <p className="font-semibold text-slate-200">₹{formatNum(metrics.regularTollPerCrossing)}</p>
                    </div>
                    <div>
                      <p className="text-slate-500">Net Delta</p>
                      <p
                        className={`font-bold ${
                          isPassBeneficial ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      >
                        {isPassBeneficial ? '+' : '-'}
                        {formatINR(Math.abs(metrics.passSavings))}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Premium vs Normal Petrol Break-Even Box */}
                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-200">
                      Premium vs. Normal Petrol
                    </span>
                    <span className="text-[10px] font-medium text-sky-400">
                      {metrics.refPetrol.model_name}
                    </span>
                  </div>
                  <p className="mb-2.5 text-[11px] text-slate-400">
                    Price delta:{' '}
                    <strong className="text-slate-200">
                      +₹{formatNum(rates.Petrol_Premium - rates.Petrol_Normal)}/L
                    </strong>{' '}
                    (₹{formatNum(rates.Petrol_Normal)} → ₹{formatNum(rates.Petrol_Premium)})
                  </p>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg bg-slate-900 p-2">
                      <p className="text-[10px] text-slate-500">Normal km/L</p>
                      <p className="text-sm font-bold text-slate-200">{formatNum(metrics.baseKmL, 1)}</p>
                    </div>
                    <div className="rounded-lg bg-slate-900 p-2">
                      <p className="text-[10px] text-slate-500">Required km/L</p>
                      <p className="text-sm font-bold text-emerald-400">
                        {formatNum(metrics.requiredPremiumKmL, 1)}
                      </p>
                    </div>
                    <div className="rounded-lg bg-slate-900 p-2">
                      <p className="text-[10px] text-slate-500">Gain Needed</p>
                      <p className="text-sm font-bold text-amber-400">
                        +{formatNum(metrics.requiredGainPct, 1)}%
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Expressway Time vs Money Trade-Off Footer */}
              <div className="mt-4 flex items-center justify-between rounded-lg border border-slate-800/80 bg-slate-950/40 px-3.5 py-2.5 text-xs">
                <span className="text-slate-400">
                  Expressway vs. Alt ({Math.round(routeTradeOff.minsSaved)} mins saved):
                </span>
                <span className="font-semibold text-slate-200">
                  {routeTradeOff.costPerHourSaved <= 0
                    ? 'Expressway Cheaper & Faster'
                    : `₹${formatNum(routeTradeOff.costPerHourSaved, 0)} / hr saved`}
                </span>
              </div>
            </div>
          </section>

          {/* Charts Row 2: 24-Month Fuel Trend Line Chart + Powertrain TCO */}
          <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            {/* 24-Month Fuel Trend */}
            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-5 shadow-lg xl:col-span-7">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                    <TrendingUp className="h-4 w-4 text-emerald-400" />
                    24-Month State Fuel Price Trend
                  </h3>
                  <p className="text-xs text-slate-400">Jan 2025 – Dec 2026 retail rates by state</p>
                </div>
                <select
                  value={fuelChartType}
                  onChange={(e) => setFuelChartType(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 outline-none focus:border-emerald-500"
                >
                  {Object.entries(FUEL_TYPE_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="h-[290px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={fuelTrendData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis
                      dataKey="month"
                      stroke="#94a3b8"
                      fontSize={11}
                      tickLine={false}
                      interval={3}
                    />
                    <YAxis
                      stroke="#94a3b8"
                      fontSize={11}
                      tickLine={false}
                      domain={['auto', 'auto']}
                      tickFormatter={(v) => `₹${v}`}
                    />
                    <Tooltip content={<DarkTooltip prefix="₹" />} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    {Object.entries(STATE_COLORS).map(([state, color]) => (
                      <Line
                        key={state}
                        type="monotone"
                        dataKey={state}
                        stroke={color}
                        strokeWidth={selectedState === 'All' || selectedState === state ? 2.5 : 1}
                        strokeOpacity={selectedState === 'All' || selectedState === state ? 1 : 0.25}
                        dot={false}
                        activeDot={{ r: 4 }}
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Powertrain TCO Comparison */}
            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-5 shadow-lg xl:col-span-5">
              <div className="mb-4">
                <h3 className="text-sm font-semibold text-white">
                  Annualized TCO by Powertrain
                </h3>
                <p className="text-xs text-slate-400">
                  {annualDistance.toLocaleString('en-IN')} km/yr · Running + 7-yr Depreciation Proxy
                </p>
              </div>
              <div className="h-[290px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={metrics.powertrainComparison} barSize={40}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="powertrain" stroke="#94a3b8" fontSize={12} tickLine={false} />
                    <YAxis
                      stroke="#94a3b8"
                      fontSize={11}
                      tickLine={false}
                      tickFormatter={(v) => `₹${Math.round(v / 1000)}k`}
                    />
                    <Tooltip content={<DarkTooltip prefix="₹" />} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="Energy" stackId="tco" fill="#10b981" />
                    <Bar dataKey="Tolls" stackId="tco" fill="#f59e0b" />
                    <Bar dataKey="Maintenance" stackId="tco" fill="#6366f1" />
                    <Bar dataKey="CapEx/Depr." stackId="tco" fill="#475569" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          {/* Empirical Dataset Summary Strip (from 18,000 simulated trips) */}
          <section className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-5 shadow-lg">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-white">
                Empirical Dataset Benchmark (18,000 Trips · 2025–2026)
              </h3>
              <span className="text-xs text-slate-400">
                Pre-aggregated from <code className="rounded bg-slate-800 px-1.5 py-0.5 text-emerald-300">fact_trips.csv</code>
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 pr-4 font-medium">Powertrain</th>
                    <th className="px-4 py-2 font-medium text-right">Trips</th>
                    <th className="px-4 py-2 font-medium text-right">Energy / km</th>
                    <th className="px-4 py-2 font-medium text-right">Tolls / km</th>
                    <th className="px-4 py-2 font-medium text-right">Maint. / km</th>
                    <th className="py-2 pl-4 font-medium text-right">Blended Cost / km</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {summaryStats.by_powertrain
                    .slice()
                    .sort((a, b) => a.avg_cost_per_km - b.avg_cost_per_km)
                    .map((row) => (
                      <tr key={row.powertrain} className="hover:bg-slate-800/40">
                        <td className="py-2.5 pr-4 font-semibold text-slate-200">
                          {row.powertrain}
                        </td>
                        <td className="px-4 py-2.5 text-right text-slate-400">
                          {row.trips.toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-emerald-300">
                          ₹{formatNum(row.energy_per_km)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-amber-300">
                          ₹{formatNum(row.toll_per_km)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-indigo-300">
                          ₹{formatNum(row.maint_per_km)}
                        </td>
                        <td className="py-2.5 pl-4 text-right font-mono font-bold text-white">
                          ₹{formatNum(row.avg_cost_per_km)}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
