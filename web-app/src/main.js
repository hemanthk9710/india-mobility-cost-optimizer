import './styles.css';

(function(){
  "use strict";
  var REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var STATES = [
    {code:"KA", name:"Karnataka", city:"Bengaluru", petrol:111.68, premium:120.88, diesel:99.56, cng:90.00},
    {code:"MH", name:"Maharashtra", city:"Mumbai", petrol:111.21, premium:120.71, diesel:97.83, cng:91.50},
    {code:"TN", name:"Tamil Nadu", city:"Chennai", petrol:107.76, premium:116.56, diesel:99.55, cng:101.50},
    {code:"DL", name:"Delhi", city:"New Delhi", petrol:102.12, premium:110.52, diesel:95.20, cng:86.98},
    {code:"IN", name:"All India", city:"4-state average", petrol:108.19, premium:117.17, diesel:98.03, cng:92.50}
  ];
  var FUEL_COLORS = {Petrol:"#e4572e", Diesel:"#38618c", CNG:"#0e9594", EV:"#7da51f"};
  /* eff: km per litre/kg for ICE, kWh per km for EV. price: lakh ₹ on-road-ish. residual: value fraction after 8 yrs. */
  var CARS = [
    {id:"swift", name:"Maruti Swift", fuel:"Petrol", body:"hatch", eff:18.2168, effLabel:"18.2 km/l", upkeep:1.15, price:8.6, residual:0.38},
    {id:"i20", name:"Hyundai i20", fuel:"Petrol", body:"hatch", eff:17.5, effLabel:"17.5 km/l", upkeep:1.20, price:9.2, residual:0.36},
    {id:"baleno", name:"Maruti Baleno", fuel:"Petrol", body:"hatch", eff:19.0, effLabel:"19.0 km/l", upkeep:1.10, price:9.0, residual:0.38},
    {id:"city", name:"Honda City", fuel:"Petrol", body:"sedan", eff:16.8, effLabel:"16.8 km/l", upkeep:1.35, price:15.0, residual:0.36},
    {id:"creta-turbo", name:"Hyundai Creta Turbo", fuel:"Petrol", body:"suv", eff:13.5, effLabel:"13.5 km/l · premium", upkeep:1.65, price:19.0, residual:0.34, premium:true},
    {id:"nexon-d", name:"Tata Nexon Diesel", fuel:"Diesel", body:"suv", eff:20.5, effLabel:"20.5 km/l", upkeep:1.45, price:13.0, residual:0.34},
    {id:"creta-d", name:"Hyundai Creta Diesel", fuel:"Diesel", body:"suv", eff:18.0, effLabel:"18.0 km/l", upkeep:1.70, price:19.5, residual:0.34},
    {id:"xuv700", name:"Mahindra XUV700", fuel:"Diesel", body:"suv", eff:14.5, effLabel:"14.5 km/l", upkeep:2.10, price:24.0, residual:0.33},
    {id:"wagonr", name:"Maruti WagonR CNG", fuel:"CNG", body:"tall", eff:26.5, effLabel:"26.5 km/kg", upkeep:0.95, price:7.4, residual:0.36},
    {id:"punch", name:"Tata Punch CNG", fuel:"CNG", body:"tall", eff:24.5, effLabel:"24.5 km/kg", upkeep:1.05, price:9.3, residual:0.35},
    {id:"nexon-ev", name:"Tata Nexon.ev", fuel:"EV", body:"suv", eff:0.128, effLabel:"7.8 km/kWh", upkeep:0.576, price:16.5, residual:0.30},
    {id:"mg-zs", name:"MG ZS EV", fuel:"EV", body:"suv", eff:0.160, effLabel:"6.3 km/kWh", upkeep:0.75, price:23.0, residual:0.29}
  ];
  var TARIFF = {home:7.80, dc:18.50};
  var PASS_PRICE = 3075, PASS_CROSSINGS = 200, AVG_TOLL = 170, KM_PER_CROSSING = 58.6;

  var DEFAULTS = {state:"KA", car:"swift", dist:15000, mix:{city:60,toll:25,alt:15}, fastag:true, charging:"home", filter:"All", rank:"running"};
  var S = JSON.parse(JSON.stringify(DEFAULTS));

  function $(sel, root){ return (root||document).querySelector(sel); }
  function $$(sel, root){ return Array.prototype.slice.call((root||document).querySelectorAll(sel)); }
  function inr(n){ return "₹" + Math.round(n).toLocaleString("en-IN"); }
  function num(n){ return Math.round(n).toLocaleString("en-IN"); }
  function state(){ return STATES.filter(function(s){return s.code===S.state;})[0]; }
  function carById(id){ return CARS.filter(function(c){return c.id===id;})[0]; }

  function calc(car, overrides){
    var o = overrides || {};
    var st = state();
    var charging = o.charging || S.charging;
    var fastag = (o.fastag !== undefined) ? o.fastag : S.fastag;
    var mixFactor = 1 + (S.mix.city-60)*0.0028 + (S.mix.alt-15)*0.0012;
    mixFactor = Math.max(0.88, Math.min(1.18, mixFactor));
    var fuelKm;
    if(car.fuel==="Petrol") fuelKm = (car.premium ? st.premium : st.petrol) / car.eff * mixFactor;
    else if(car.fuel==="Diesel") fuelKm = st.diesel / car.eff * mixFactor;
    else if(car.fuel==="CNG") fuelKm = st.cng / car.eff * mixFactor;
    else fuelKm = car.eff * TARIFF[charging] * mixFactor;
    var crossings = Math.round(S.dist * (S.mix.toll/100) / KM_PER_CROSSING);
    var payToll = crossings * AVG_TOLL;
    var passCost = crossings===0 ? 0 : Math.ceil(crossings/PASS_CROSSINGS) * PASS_PRICE;
    var tollAnnual = fastag ? passCost : payToll;
    var tollKm = tollAnnual / S.dist;
    var blended = fuelKm + tollKm + car.upkeep;
    return {
      fuelKm:fuelKm, tollKm:tollKm, upkeep:car.upkeep, blended:blended,
      annual:blended*S.dist, monthly:blended*S.dist/12,
      fuelAnnual:fuelKm*S.dist, tollAnnual:tollAnnual,
      crossings:crossings, payToll:payToll, passCost:passCost,
      saving:payToll-passCost,
      depreciation: car.price*100000*(1-car.residual)/8
    };
  }

  /* ---------- silhouettes ---------- */
  var BODIES = {
    hatch:"M14 62 L24 42 Q27 35 40 33 L74 29 Q96 13 126 14 Q154 15 170 31 L196 40 Q208 44 206 62 L188 62 A17 17 0 0 0 154 62 L80 62 A17 17 0 0 0 46 62 Z",
    sedan:"M10 62 L18 46 Q22 38 38 36 L78 32 Q98 17 128 18 Q154 19 172 33 L198 40 Q210 44 208 62 L188 62 A17 17 0 0 0 154 62 L80 62 A17 17 0 0 0 46 62 Z",
    suv:"M14 62 L18 34 Q20 24 32 23 L148 20 Q172 20 186 34 L202 42 Q210 46 208 62 L188 62 A17 17 0 0 0 154 62 L80 62 A17 17 0 0 0 46 62 Z",
    tall:"M22 62 L28 26 Q30 16 44 15 L138 14 Q162 14 176 30 L196 42 Q206 47 204 62 L186 62 A16 16 0 0 0 154 62 L80 62 A16 16 0 0 0 48 62 Z"
  };
  var WINDOWS = {
    hatch:"M80 29 Q98 17 122 18 L122 29 Z M130 18 Q150 20 162 30 L130 30 Z",
    sedan:"M84 31 Q100 20 124 20 L124 31 Z M132 21 Q150 22 164 32 L132 32 Z",
    suv:"M34 28 L84 26 L84 38 L32 38 Z M92 26 L140 25 Q158 26 170 38 L92 38 Z",
    tall:"M44 21 L86 20 L86 36 L40 36 Z M94 20 L134 20 Q152 21 164 36 L94 36 Z"
  };
  function silhouette(car){
    var c = FUEL_COLORS[car.fuel];
    return '<svg class="sil" viewBox="0 0 220 84" aria-hidden="true">' +
      '<path d="'+BODIES[car.body]+'" fill="'+c+'"/>' +
      '<path d="'+WINDOWS[car.body]+'" fill="rgba(255,255,255,.45)"/>' +
      '<circle cx="63" cy="62" r="13" fill="#14171c"/><circle cx="63" cy="62" r="5.5" fill="#e9eae4"/>' +
      '<circle cx="171" cy="62" r="13" fill="#14171c"/><circle cx="171" cy="62" r="5.5" fill="#e9eae4"/>' +
      '<rect x="8" y="76" width="204" height="3" rx="1.5" fill="rgba(20,23,28,.25)"/></svg>';
  }

  /* ---------- build controls ---------- */
  var platesEl = $("[data-plates]");
  STATES.forEach(function(st){
    var b = document.createElement("button");
    b.className = "plate"; b.type = "button";
    b.setAttribute("aria-pressed", st.code===S.state ? "true" : "false");
    b.dataset.state = st.code;
    b.innerHTML = '<span class="reg"><i>IND</i> '+st.code+'</span><span class="sname">'+st.name+'</span><span class="scity">'+st.city+'</span>';
    b.addEventListener("click", function(){ S.state = st.code; render(); });
    platesEl.appendChild(b);
  });

  var filtersEl = $("[data-filters]");
  ["All","Petrol","Diesel","CNG","EV"].forEach(function(f){
    var b = document.createElement("button");
    b.className = "filter"; b.type = "button"; b.dataset.filter = f;
    b.setAttribute("aria-pressed", f==="All" ? "true" : "false");
    b.innerHTML = (f==="All" ? "" : '<span class="dot" style="background:'+FUEL_COLORS[f]+'"></span>') + f;
    b.addEventListener("click", function(){ S.filter = f; render(); });
    filtersEl.appendChild(b);
  });

  var carsEl = $("[data-cars]");
  CARS.forEach(function(car){
    var b = document.createElement("button");
    b.className = "car"; b.type = "button"; b.dataset.car = car.id;
    b.setAttribute("aria-pressed", car.id===S.car ? "true" : "false");
    b.innerHTML =
      '<div class="car-media">' +
        '<span class="fuel-tag" style="background:'+FUEL_COLORS[car.fuel]+'">'+car.fuel+'</span>' +
        '<img class="car-photo" src="/cars/'+car.id+'.jpg" alt="'+car.name+'" loading="lazy" />' +
      '</div>' +
      '<div class="cname">'+car.name+'</div>' +
      '<div class="cmeta">'+car.effLabel+' · upkeep ₹'+car.upkeep.toFixed(2)+'/km · ~₹'+car.price+'L</div>' +
      '<div class="crate"><span class="v" data-car-rate>—</span><span class="u">₹ / KM<br>ALL-IN RUNNING</span></div>';
    var img = $(".car-photo", b);
    img.addEventListener("error", function(){
      img.style.display = "none";
      b.querySelector(".car-media").insertAdjacentHTML("beforeend", silhouette(car));
    }, {once:true});
    b.addEventListener("click", function(){ S.car = car.id; render(); });
    carsEl.appendChild(b);
  });

  var presetsEl = $("[data-presets]");
  [5000,10000,15000,25000,40000].forEach(function(d){
    var b = document.createElement("button");
    b.className = "preset"; b.type = "button"; b.dataset.distPreset = d;
    b.textContent = (d/1000) + "k";
    b.setAttribute("aria-pressed", d===S.dist ? "true" : "false");
    b.addEventListener("click", function(){ S.dist = d; render(); });
    presetsEl.appendChild(b);
  });

  var distInput = $("[data-dist]");
  distInput.addEventListener("input", function(){ S.dist = +distInput.value; render(); });

  $$("[data-mix]").forEach(function(input){
    input.step = 1;
    input.addEventListener("input", function(){
      var key = input.dataset.mix;
      var val = Math.max(0, Math.min(90, +input.value));
      var others = ["city","toll","alt"].filter(function(k){return k!==key;});
      var remaining = 100 - val;
      var otherSum = S.mix[others[0]] + S.mix[others[1]];
      if(otherSum <= 0){
        S.mix[others[0]] = Math.round(remaining/2);
        S.mix[others[1]] = remaining - S.mix[others[0]];
      } else {
        S.mix[others[0]] = Math.round(remaining * S.mix[others[0]] / otherSum);
        S.mix[others[1]] = remaining - S.mix[others[0]];
      }
      S.mix[key] = val;
      render();
    });
  });

  var fastagBtn = $("[data-fastag]");
  fastagBtn.addEventListener("click", function(){ S.fastag = !S.fastag; render(); });

  $$("[data-charge]").forEach(function(b){
    b.addEventListener("click", function(){ S.charging = b.dataset.charge; render(); });
  });

  /* ---------- trend chart ---------- */
  (function buildTrend(){
    var svg = $("[data-trend]");
    var series = [
      {name:"Petrol", color:"#e4572e", from:100, to:104.2, seed:1.7, endNote:"+4%"},
      {name:"Diesel", color:"#38618c", from:100, to:103.1, seed:4.1, endNote:"+3%"},
      {name:"CNG", color:"#0e9594", from:100, to:112.4, seed:2.6, endNote:"+12%"},
      {name:"Electricity", color:"#7da51f", from:100, to:101.8, seed:5.3, endNote:"+2%"}
    ];
    var x0=54, x1=622, yTop=26, yBot=282, vMin=97, vMax=116;
    function X(i){ return x0 + (x1-x0)*i/23; }
    function Y(v){ return yBot - (v-vMin)/(vMax-vMin)*(yBot-yTop); }
    var html = "";
    [100,105,110,115].forEach(function(v){
      html += '<line class="grid" x1="'+x0+'" x2="'+x1+'" y1="'+Y(v)+'" y2="'+Y(v)+'"/>' +
              '<text x="'+(x0-8)+'" y="'+(Y(v)+4)+'" text-anchor="end">'+v+'</text>';
    });
    [[0,"Jan ’25"],[6,"Jul ’25"],[12,"Jan ’26"],[18,"Jul ’26"],[23,"Dec ’26"]].forEach(function(t){
      html += '<text x="'+X(t[0])+'" y="'+(yBot+26)+'" text-anchor="middle">'+t[1]+'</text>';
    });
    series.forEach(function(s){
      var pts = [];
      for(var i=0;i<24;i++){
        var t = i/23;
        var v = s.from + (s.to-s.from)*t + Math.sin(i*0.9 + s.seed)*0.9*(1-t*0.5) + Math.sin(i*0.37+s.seed*2)*0.6;
        if(i===23) v = s.to;
        pts.push(X(i).toFixed(1)+","+Y(v).toFixed(1));
      }
      html += '<polyline class="series" data-series points="'+pts.join(" ")+'" stroke="'+s.color+'"/>' +
              '<circle cx="'+X(23)+'" cy="'+Y(s.to)+'" r="5" fill="'+s.color+'"/>' +
              '<text class="endlabel" x="'+(x1+12)+'" y="'+(Y(s.to)+4)+'" fill="'+s.color+'">'+s.endNote+'</text>';
    });
    svg.innerHTML = html;
    var paths = $$("[data-series]", svg);
    if(!REDUCED && paths.length && paths[0].animate){
      paths.forEach(function(p){
        var len = p.getTotalLength();
        p.style.strokeDasharray = len;
        p.dataset.len = len;
      });
      var io = new IntersectionObserver(function(entries){
        entries.forEach(function(e){
          if(e.isIntersecting){
            paths.forEach(function(p, idx){
              p.animate(
                [{strokeDashoffset: p.dataset.len}, {strokeDashoffset: "0"}],
                {duration:1600, delay:idx*180, easing:"cubic-bezier(.3,.6,.2,1)", fill:"backwards"}
              );
            });
            io.disconnect();
          }
        });
      }, {threshold:0.35});
      io.observe(svg);
    }
  })();

  /* ---------- rank + benchmark ---------- */
  var POWERTRAINS = [
    {fuel:"EV", run:3.41, tco:188000},
    {fuel:"CNG", run:5.42, tco:142000},
    {fuel:"Diesel", run:7.54, tco:268000},
    {fuel:"Petrol", run:8.00, tco:228000}
  ];
  var rankList = $("[data-rank-list]");
  var rankRows = {};
  POWERTRAINS.forEach(function(p){
    var row = document.createElement("div");
    row.className = "rank-row"; row.dataset.fuel = p.fuel;
    row.innerHTML =
      '<span class="rl"><span class="dot" style="background:'+FUEL_COLORS[p.fuel]+'"></span>'+p.fuel+'</span>' +
      '<div class="rank-track"><div class="rank-seg" data-seg-run style="background:'+FUEL_COLORS[p.fuel]+'"></div>' +
      '<div class="rank-seg fixed" data-seg-fixed style="background-color:'+FUEL_COLORS[p.fuel]+';width:0%"></div></div>' +
      '<span class="rv" data-rank-val>—</span>';
    rankList.appendChild(row);
    rankRows[p.fuel] = row;
  });

  function renderRank(animate){
    var mode = S.rank;
    var order = POWERTRAINS.slice().sort(function(a,b){
      return mode==="running" ? a.run-b.run : a.tco-b.tco;
    });
    var first = {};
    if(animate && !REDUCED){
      order.forEach(function(p){ first[p.fuel] = rankRows[p.fuel].getBoundingClientRect().top; });
    }
    order.forEach(function(p, idx){ rankRows[p.fuel].style.order = idx; });
    var scale = mode==="running" ? 8.8 : 18.6;
    POWERTRAINS.forEach(function(p){
      var row = rankRows[p.fuel];
      var fixedKm = (p.tco - p.run*15000)/15000;
      $("[data-seg-run]", row).style.width = (p.run/scale*100) + "%";
      $("[data-seg-fixed]", row).style.width = (mode==="tco" ? fixedKm/scale*100 : 0) + "%";
      $("[data-rank-val]", row).innerHTML = mode==="running"
        ? "₹"+p.run.toFixed(2)+"/km<small>"+inr(p.run*15000)+" / yr running</small>"
        : inr(p.tco)+"/yr<small>₹"+(p.tco/15000).toFixed(2)+"/km all-in</small>";
    });
    if(animate && !REDUCED){
      order.forEach(function(p){
        var row = rankRows[p.fuel];
        var dy = first[p.fuel] - row.getBoundingClientRect().top;
        if(dy){
          row.style.transition = "none";
          row.style.transform = "translateY("+dy+"px)";
          requestAnimationFrame(function(){
            row.style.transition = "transform .7s cubic-bezier(.2,.7,.2,1)";
            row.style.transform = "";
          });
        }
      });
    }
    $$("[data-rank]").forEach(function(b){
      b.setAttribute("aria-pressed", b.dataset.rank===mode ? "true" : "false");
    });
    $("[data-twist]").innerHTML = mode==="running"
      ? 'The EV wins every kilometre — then depreciation walks in and <span class="hl">CNG takes the year.</span> Toggle “True ownership” and watch diesel fall to last.'
      : 'There it is: <span class="hl">CNG owns the year at ~₹1.42L</span>, the EV’s cheap kilometres can’t outrun its sticker price, and diesel — frugal at the pump — finishes last.';
  }
  $$("[data-rank]").forEach(function(b){
    b.addEventListener("click", function(){ S.rank = b.dataset.rank; renderRank(true); });
  });

  (function buildBenchmark(){
    var list = $("[data-bench-list]");
    POWERTRAINS.slice().sort(function(a,b){return a.run-b.run;}).forEach(function(p){
      var row = document.createElement("div");
      row.className = "rank-row";
      row.innerHTML =
        '<span class="rl"><span class="dot" style="background:'+FUEL_COLORS[p.fuel]+'"></span>'+p.fuel+'</span>' +
        '<div class="rank-track"><div class="rank-seg" style="background:'+FUEL_COLORS[p.fuel]+';width:'+(p.run/8.8*100)+'%"></div></div>' +
        '<span class="rv">₹'+p.run.toFixed(2)+'/km<small>benchmark blend</small></span>';
      list.appendChild(row);
    });
    var dots = $("[data-dots]");
    var order = ["EV","CNG","Diesel","Petrol"];
    var frag = "";
    for(var i=0;i<180;i++){
      var fuel = order[Math.floor(i/45)];
      var shuffled = order[(i*7 + Math.floor(i/45)) % 4];
      frag += '<i style="background:'+FUEL_COLORS[shuffled]+';transition-delay:'+Math.min(i*3,540)+'ms" title="'+fuel+'"></i>';
    }
    dots.innerHTML = frag;
    var io = new IntersectionObserver(function(entries){
      entries.forEach(function(e){ if(e.isIntersecting){ dots.classList.add("in"); io.disconnect(); } });
    }, {threshold:0.3});
    io.observe(dots);
  })();

  /* ---------- odometer tween ---------- */
  var displayed = 0, tweenId = null;
  function tweenOdo(target, duration){
    var els = [$("[data-odo]"), $("[data-c-odo]"), $("[data-mb-odo]")];
    if(REDUCED || !duration){
      displayed = target;
      els.forEach(function(el){ el.textContent = target.toFixed(2); });
      return;
    }
    var from = displayed, start = null;
    if(tweenId) cancelAnimationFrame(tweenId);
    function step(ts){
      if(!start) start = ts;
      var t = Math.min(1, (ts-start)/duration);
      var eased = 1 - Math.pow(1-t, 3);
      displayed = from + (target-from)*eased;
      els.forEach(function(el){ el.textContent = displayed.toFixed(2); });
      if(t<1) tweenId = requestAnimationFrame(step);
    }
    tweenId = requestAnimationFrame(step);
  }

  function buildTicker(st){
    var items = [
      "PETROL <b>₹"+st.petrol.toFixed(2)+"/L</b> · "+st.code,
      "PREMIUM <b>₹"+st.premium.toFixed(2)+"/L</b>",
      "DIESEL <b>₹"+st.diesel.toFixed(2)+"/L</b>",
      "CNG <b>₹"+st.cng.toFixed(2)+"/kg</b>",
      "HOME CHARGING <b>₹7.80/unit</b>",
      "DC FAST <b>₹18.50/unit</b>",
      "FASTag PASS <b>₹3,075 / 200 crossings</b>",
      "BENCHMARK EV <b>₹3.41/km</b> · CNG <b>₹5.42</b> · DIESEL <b>₹7.54</b> · PETROL <b>₹8.00</b>"
    ];
    var group = items.map(function(i){ return "<span>"+i+"</span>"; }).join("");
    $("[data-ticker]").innerHTML = group + group;
  }

  /* ---------- main render ---------- */
  var firstRender = true;
  function render(){
    var st = state();
    var car = carById(S.car);
    var r = calc(car);
    var fuelWord = car.fuel==="EV" ? "Energy" : "Fuel";

    tweenOdo(r.blended, firstRender ? 1500 : 650);
    firstRender = false;

    $("[data-who-car]").textContent = car.name + " · " + car.fuel;
    $("[data-who-where]").textContent = "in " + st.name + " · " + num(S.dist) + " km/yr";
    $("[data-chip-annual]").textContent = inr(r.annual);
    $("[data-chip-monthly]").textContent = inr(r.monthly);
    $("[data-chip-fuel]").textContent = inr(r.fuelAnnual) + "/yr";
    $("[data-chip-toll]").textContent = inr(r.tollAnnual) + "/yr";
    buildTicker(st);

    $$("[data-plates] .plate").forEach(function(b){
      b.setAttribute("aria-pressed", b.dataset.state===S.state ? "true" : "false");
    });
    $("[data-price='petrol']").textContent = "₹" + st.petrol.toFixed(2);
    $("[data-price='diesel']").textContent = "₹" + st.diesel.toFixed(2);
    $("[data-price='cng']").textContent = "₹" + st.cng.toFixed(2);
    $("[data-price='ev']").textContent = "₹" + TARIFF.home.toFixed(2);
    $("[data-price-premium]").textContent = "₹" + st.premium.toFixed(2) + "/L";

    $$("[data-filters] .filter").forEach(function(b){
      b.setAttribute("aria-pressed", b.dataset.filter===S.filter ? "true" : "false");
    });
    $$("[data-cars] .car").forEach(function(el){
      var c = carById(el.dataset.car);
      el.hidden = !(S.filter==="All" || S.filter===c.fuel);
      el.setAttribute("aria-pressed", c.id===S.car ? "true" : "false");
      $("[data-car-rate]", el).textContent = "₹" + calc(c).blended.toFixed(2);
    });

    if(+distInput.value !== S.dist) distInput.value = S.dist;
    distInput.style.setProperty("--fill", ((S.dist-5000)/35000*100) + "%");
    $("[data-dist-num]").textContent = num(S.dist);
    $$("[data-presets] .preset").forEach(function(b){
      b.setAttribute("aria-pressed", +b.dataset.distPreset===S.dist ? "true" : "false");
    });
    ["city","toll","alt"].forEach(function(k){
      var input = $("[data-mix='"+k+"']");
      if(+input.value !== S.mix[k]) input.value = S.mix[k];
      input.style.setProperty("--fill", S.mix[k] + "%");
      $("[data-mix-val='"+k+"']").textContent = S.mix[k] + "%";
      var seg = $("[data-route='"+k+"']");
      seg.style.width = S.mix[k] + "%";
      seg.textContent = S.mix[k] >= 12 ? k.toUpperCase() + " " + S.mix[k] + "%" : (S.mix[k] >= 6 ? S.mix[k] + "%" : "");
    });
    $("[data-route-caption]").innerHTML =
      "That’s <b>" + num(S.dist*S.mix.city/100) + " city km</b>, <b>" + num(S.dist*S.mix.toll/100) +
      " toll-expressway km</b> (≈" + r.crossings + " plaza crossings) and <b>" + num(S.dist*S.mix.alt/100) +
      " alternate-route km</b> a year." +
      (S.mix.city > 60 ? " Heavy city share is taxing your efficiency — watch the fuel slice grow." :
       S.mix.city < 40 ? " Light city share flatters efficiency; the toll bill is where this mix pays." : "");

    /* toll */
    $("[data-flip]").classList.toggle("flipped", !S.fastag);
    fastagBtn.setAttribute("aria-checked", S.fastag ? "true" : "false");
    $("[data-switch-sub]").textContent = S.fastag
      ? "On — tolls capped at the pass price."
      : "Off — every plaza bills you ₹170 a pop.";
    $("[data-flip-front-sub]").textContent = r.crossings <= 200
      ? "Covers your " + r.crossings + " crossings with room to spare."
      : "Your " + r.crossings + " crossings need " + Math.ceil(r.crossings/200) + " passes a year.";
    $("[data-flip-back-cross]").textContent = r.crossings + " crossings";
    $("[data-flip-back-big]").textContent = inr(r.payToll);
    $("[data-flip-back-sub]").textContent = r.saving > 0
      ? "The pass would save you " + inr(r.saving) + " of that."
      : "At this few crossings, paying per trip is genuinely cheaper.";
    $("[data-cross-note]").textContent = "from " + num(S.dist*S.mix.toll/100) + " toll km";
    $("[data-stat-cross]").textContent = r.crossings;
    $("[data-stat-pay]").textContent = inr(r.payToll);
    $("[data-stat-pass]").textContent = inr(r.passCost);
    var saveEl = $("[data-stat-save]");
    saveEl.textContent = (r.saving >= 0 ? inr(r.saving) : "−" + inr(-r.saving)) + " / yr";
    saveEl.classList.toggle("good", r.saving > 0);
    $("[data-be-fill]").style.width = Math.min(100, r.crossings/200*100) + "%";
    $("[data-be-caption]").innerHTML = r.crossings >= 19
      ? "You cross <b>" + r.crossings + " plazas</b> a year — well past the <b>19-crossing break-even</b>. The pass is a no-brainer here."
      : "Only <b>" + r.crossings + " crossings</b> a year — under the <b>19-crossing break-even</b>. Skip the pass and pay per trip.";

    /* charging */
    $$("[data-charge]").forEach(function(b){
      b.setAttribute("aria-pressed", b.dataset.charge===S.charging ? "true" : "false");
    });
    var nexonEv = carById("nexon-ev");
    var evHome = calc(nexonEv, {charging:"home"});
    var evDc = calc(nexonEv, {charging:"dc"});
    $("[data-cbar='home']").style.width = Math.min(100, evHome.blended/4.2*100) + "%";
    $("[data-cbar='dc']").style.width = Math.min(100, evDc.blended/4.2*100) + "%";
    $("[data-cval='home']").textContent = "₹" + evHome.blended.toFixed(2) + "/km";
    $("[data-cval='dc']").textContent = "₹" + evDc.blended.toFixed(2) + "/km";
    $("[data-charge-note]").innerHTML =
      (car.fuel==="EV"
        ? "Your <b>" + car.name + "</b> is priced on <b>" + (S.charging==="home" ? "home" : "DC fast") + " charging</b> right now. "
        : "Previewing with the Nexon.ev — pick an EV above and this switch drives your odometer. ") +
      "At " + num(S.dist) + " km/yr, DC-only charging costs about <b>" + inr((evDc.blended-evHome.blended)*S.dist) +
      " a year more</b> than plugging in at home.";

    /* verdict */
    $("[data-verdict-title]").innerHTML =
      car.name + " in " + st.name + ": ₹" + r.blended.toFixed(2) + "/km, <span class='hl'>" + inr(r.annual) + " a year.</span>";
    $("[data-verdict-sub]").textContent =
      "That’s " + inr(r.monthly) + " a month to run — " + fuelWord.toLowerCase() + " " + inr(r.fuelAnnual) +
      ", tolls " + inr(r.tollAnnual) + ", upkeep " + inr(r.upkeep*S.dist) +
      (S.fastag && r.saving > 0 ? ". The FASTag pass is quietly saving you " + inr(r.saving) + " of that." :
       !S.fastag && r.saving > 0 ? ". Flip the FASTag pass on and " + inr(r.saving) + " of that evaporates." : ".");

    var parts = [
      {key:"fuel", km:r.fuelKm, label: fuelWord.toUpperCase()},
      {key:"toll", km:r.tollKm, label:"TOLL"},
      {key:"upkeep", km:r.upkeep, label:"UPKEEP"}
    ];
    parts.forEach(function(p){
      var seg = $("[data-bd='"+p.key+"']");
      var pct = r.blended ? p.km/r.blended*100 : 0;
      seg.style.width = pct + "%";
      seg.textContent = pct >= 14 ? p.label + " ₹" + p.km.toFixed(2) : (pct >= 7 ? "₹" + p.km.toFixed(2) : "");
    });
    $("[data-bd-fuel-label]").textContent = fuelWord;
    $("[data-bd-fuel-v]").textContent = "₹" + r.fuelKm.toFixed(2) + "/km";
    $("[data-bd-fuel-s]").textContent = inr(r.fuelAnnual) + " / year";
    $("[data-bd-toll-v]").textContent = "₹" + r.tollKm.toFixed(2) + "/km";
    $("[data-bd-toll-s]").textContent = inr(r.tollAnnual) + " / year · " + (S.fastag ? "annual pass" : "pay per trip");
    $("[data-bd-upkeep-v]").textContent = "₹" + r.upkeep.toFixed(2) + "/km";

    var scored = CARS.map(function(c){ var cc = calc(c); return {car:c, r:cc, own:cc.annual + cc.depreciation}; });
    var bestRun = scored.slice().sort(function(a,b){return a.r.blended-b.r.blended;})[0];
    var bestOwn = scored.slice().sort(function(a,b){return a.own-b.own;})[0];
    $("[data-vs-run-name]").textContent = bestRun.car.name;
    $("[data-vs-run-fig]").textContent = "₹" + bestRun.r.blended.toFixed(2) + "/km";
    $("[data-vs-run-why]").textContent = bestRun.car.id===car.id
      ? "That’s your current pick — nothing on the board runs cheaper under these settings."
      : "Runs " + inr((r.blended-bestRun.r.blended)*S.dist) + " a year cheaper than your " + car.name + " at this distance.";
    $("[data-vs-own-name]").textContent = bestOwn.car.name;
    $("[data-vs-own-fig]").textContent = inr(bestOwn.own) + "/yr";
    $("[data-vs-own-why]").textContent =
      "Running " + inr(bestOwn.r.annual) + " + depreciation ~" + inr(bestOwn.r.depreciation) +
      "/yr. " + (bestOwn.car.id===car.id ? "Your pick wins ownership too." :
      "Your " + car.name + " totals " + inr(r.annual + r.depreciation) + "/yr on the same basis.");

    /* cluster + mobile */
    $("[data-c-plate]").innerHTML = "<i>IND</i> " + st.code;
    $("[data-c-car]").textContent = car.name;
    $("[data-c-where]").textContent = "· " + st.name;
    $("[data-c-annual]").textContent = inr(r.annual);
    $("[data-c-monthly]").textContent = inr(r.monthly);
    $("[data-c-fuel]").textContent = inr(r.fuelAnnual);
    $("[data-c-toll]").textContent = inr(r.tollAnnual);
    $("[data-c-dist]").textContent = num(S.dist) + " km";
    $("[data-mb-car]").textContent = car.name + " · " + st.code;
    $("[data-mb-annual]").textContent = inr(r.annual) + " / year · verdict ↓";
  }

  $("[data-copy]").addEventListener("click", function(){
    var st = state(), car = carById(S.car), r = calc(car);
    var text = "My kilometre cost: " + car.name + " (" + car.fuel + ") in " + st.name +
      " — ₹" + r.blended.toFixed(2) + "/km, " + inr(r.annual) + "/year at " + num(S.dist) + " km/yr. " +
      "Fuel/energy " + inr(r.fuelAnnual) + ", tolls " + inr(r.tollAnnual) +
      " (" + (S.fastag ? "FASTag pass" : "pay per trip") + "), upkeep " + inr(r.upkeep*S.dist) + ".";
    var status = $("[data-copy-status]");
    function done(){ status.textContent = "Copied — paste it anywhere."; }
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(text).then(done, function(){ status.textContent = text; });
    } else {
      status.textContent = text;
    }
  });
  $("[data-reset]").addEventListener("click", function(){
    S = JSON.parse(JSON.stringify(DEFAULTS));
    renderRank(false);
    render();
    $("[data-copy-status]").textContent = "Back to the start line: Swift, Karnataka, 15,000 km.";
  });

  /* Smooth staggered reveal on scroll for every section + footer */
  var footerEl = $("footer");
  if(footerEl) footerEl.classList.add("reveal");

  // Assign crisp staggered delays to the 12 car cards
  $$("[data-cars] .car").forEach(function(card, idx){
    card.style.transitionDelay = Math.min(0.08 + idx * 0.045, 0.56) + "s";
  });

  // Top scroll progress bar
  var progressBar = document.createElement("div");
  progressBar.className = "scroll-progress";
  progressBar.setAttribute("aria-hidden", "true");
  document.body.appendChild(progressBar);

  if(!REDUCED && "IntersectionObserver" in window){
    document.body.classList.add("reveal-ready");
    var revealIO = new IntersectionObserver(function(entries){
      entries.forEach(function(e){
        if(e.isIntersecting){
          e.target.classList.add("in");
          // Clean up inline stagger delays on car cards after reveal so hover feels instant
          if(e.target.id === "car"){
            setTimeout(function(){
              $$("[data-cars] .car").forEach(function(card){ card.style.transitionDelay = ""; });
            }, 1100);
          }
          revealIO.unobserve(e.target);
        }
      });
    }, {threshold:0.06, rootMargin:"0px 0px -48px 0px"});

    $$(".reveal").forEach(function(el){
      var rect = el.getBoundingClientRect();
      if(rect.top < window.innerHeight * 0.92){
        el.classList.add("in");
      } else {
        revealIO.observe(el);
      }
    });
  } else {
    $$(".reveal").forEach(function(el){ el.classList.add("in"); });
  }

  // Track active chapter in sticky instrument cluster
  var chapterLinks = $$(".cluster nav a[href^='#']");
  var chapters = chapterLinks.map(function(a){
    return { link: a, el: $(a.getAttribute("href")) };
  }).filter(function(item){ return item.el; });

  function updateActiveChapter(){
    var marker = window.scrollY + window.innerHeight * 0.35;
    var active = null;
    for(var i = 0; i < chapters.length; i++){
      if(chapters[i].el.offsetTop <= marker) active = chapters[i];
    }
    chapterLinks.forEach(function(a){ a.classList.remove("active"); });
    if(active) active.link.classList.add("active");
  }

  function onScroll(){
    var y = window.scrollY;
    var maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    progressBar.style.transform = "scaleX(" + Math.min(1, Math.max(0, y / maxScroll)).toFixed(4) + ")";
    document.body.classList.toggle("bar-on", y > window.innerHeight * 0.72);
    updateActiveChapter();
  }
  window.addEventListener("scroll", onScroll, {passive:true});
  window.addEventListener("resize", onScroll, {passive:true});
  onScroll();

  renderRank(false);
  render();
})();
