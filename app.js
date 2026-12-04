/* 今晚吃什么 · 南昌篇 v2
   简化：首页一键/随机 → 候选 → 详情；多人规划保留
   线路 4 线 113 站，门店 10001 家，summary 来自公开页面整理 */
(() => {
  'use strict';

  const METRO = window.NC_METRO;
  const META = window.NC_DINNER_META || {};
  const USER_SHOPS_KEY = 'nc-dinner-user-shops-v1';
  const readLocal = (key, fallback) => { try { const v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; } catch { return fallback; } };
  const userShops = readLocal(USER_SHOPS_KEY, []);
  const RAW_RESTAURANTS = (window.NC_RESTAURANTS || []).concat(window.NC_RESTAURANTS_EXTRA || []).concat(Array.isArray(userShops) ? userShops : []).filter(shop => shop && typeof shop === 'object' && shop.id && shop.name);
  if (!METRO || !RAW_RESTAURANTS.length) return;

  function estimateHours(cuisine, name, meals) {
    const t = `${cuisine} ${name} ${Array.isArray(meals) ? meals.join(' ') : String(meals || '')}`;
    if (/烘焙|甜点|面包|蛋糕/.test(t)) return { openHours: '07:30-21:30', label: '07:30–21:30' };
    if (/卤味|熟食|鸭脖/.test(t)) return { openHours: '08:00-20:00', label: '08:00–20:00' };
    if (/早餐|包子|馒头|豆浆|油条|粥|粉|面|馄饨|汤/.test(t)) return { openHours: '06:30-14:00,17:00-21:30', label: '06:30–14:00 / 17:00–21:30' };
    if (/烧烤|夜宵|小龙虾|烤鱼|大排档/.test(t)) return { openHours: '17:00-02:00', label: '17:00–次日 02:00' };
    if (/火锅|焖锅|涮/.test(t)) return { openHours: '11:00-22:30', label: '11:00–22:30' };
    if (/咖啡|甜品|奶茶/.test(t)) return { openHours: '09:00-22:00', label: '09:00–22:00' };
    if (/西餐|牛排|披萨|意面/.test(t)) return { openHours: '11:00-22:00', label: '11:00–22:00' };
    if (/海鲜/.test(t)) return { openHours: '11:00-22:00', label: '11:00–22:00' };
    if (/小吃|快餐/.test(t)) return { openHours: '07:00-21:00', label: '07:00–21:00' };
    return { openHours: '10:30-21:30', label: '10:30–21:30' };
  }
  const SHOPS = RAW_RESTAURANTS.map(shop => {
    const inferred = estimateHours(shop.cuisine || '', shop.name || '', shop.meals);
    return {
      ...shop,
      meals: Array.isArray(shop.meals) && shop.meals.length ? shop.meals : ['午餐', '晚餐'],
      tags: Array.isArray(shop.tags) ? shop.tags : [],
      district: shop.district || '南昌',
      spicy: Number.isFinite(shop.spicy) ? shop.spicy : 1,
      indoor: shop.indoor !== false,
      confidence: shop.confidence || 'high',
      summary: shop.summary || '',
      vibe: Array.isArray(shop.vibe) ? shop.vibe : [],
      crowdFor: Array.isArray(shop.crowdFor) ? shop.crowdFor : [],
      businessStatus: shop.businessStatus || 'unverified',
      businessStatusText: shop.businessStatusText || '营业状态以门店当日公告为准',
      costEstimated: shop.costEstimated === true,
      openHours: shop.openHours || inferred.openHours,
      hoursEstimated: shop.sourceLabel === '用户补录' ? true : (shop.hoursEstimated === true || !shop.openHours),
      hoursSource: shop.hoursSource || (shop.openHours ? '公开页面' : '按品类估算'),
      hoursText: shop.hoursText || `${formatHours(shop.openHours || inferred.openHours)}（${shop.openHours ? '公开信息' : '参考，未核实'}）`,
      phone: shop.phone || '',
      lat: Number.isFinite(shop.lat) ? shop.lat : null,
      lng: Number.isFinite(shop.lng) ? shop.lng : null,
      dataUpdated: shop.dataUpdated || '2026-12-03',
      nextPlannedRefresh: shop.nextPlannedRefresh || '2026-12-10',
    };
  });

  const LINES = METRO.lines;
  const LINE_NAMES = LINES.map(line => line.name);
  const $ = id => document.getElementById(id);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  // ---------- 本地存储 ----------
  const FAV_KEY = 'nc-dinner-favorites-v1';
  const STATS_KEY = 'nc-dinner-stats-v1';
  const PREF_KEY = 'nc-dinner-prefs-v1';
  const VIEW_LOC_KEY = 'nc-dinner-view-loc-v1';
  const GUIDE_KEY = 'nc-dinner-onboarding-v1';
  const RECENT_KEY = 'nc-dinner-recent-v1';
  const CORRECTIONS_KEY = 'nc-dinner-corrections-v1';
  const readStore = (key, fallback) => { try { const v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; } catch { return fallback; } };
  const writeStore = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };
  const savedFav = readStore(FAV_KEY, []);
  const favorites = new Set(Array.isArray(savedFav) ? savedFav : []);
  const savedPicks = readStore(STATS_KEY, {});
  const picks = savedPicks && typeof savedPicks === 'object' && !Array.isArray(savedPicks) ? savedPicks : {};
  const savedRecent = readStore(RECENT_KEY, []);
  let recentViewed = (Array.isArray(savedRecent) ? savedRecent : []).filter(item => item && typeof item.id === 'string' && Number.isFinite(item.at)).slice(0, 20);
  const savedCorrections = readStore(CORRECTIONS_KEY, {});
  const corrections = savedCorrections && typeof savedCorrections === 'object' && !Array.isArray(savedCorrections) ? savedCorrections : {};

  const CATEGORY_PATTERNS = {
    noodle: /拌粉|瓦罐|粉面|牛杂粉|汤店|汤粉|面食|手擀面/,
    gancai: /赣菜|江西菜|南昌菜|家常菜|烧菜|土菜|私厨|家宴|大排档/,
    shuizhu: /水煮|夜宵/,
    hotpot: /火锅|烤肉|烧烤/,
    xiaoguan: /小馆|家常|老馆|老店|怀旧/,
  };
  const TASTE_LEVEL = { mild: [0, 1], medium: [2, 2], spicy: [3, 3] };

  // ---------- 地铁基础设施 ----------
  const STATIONS = new Map();
  const STATION_NAMES = [];
  for (const line of LINES) {
    for (const station of line.stations) {
      if (!STATIONS.has(station.name)) {
        STATIONS.set(station.name, { name: station.name, lng: station.lng, lat: station.lat, lines: [] });
        STATION_NAMES.push(station.name);
      }
      if (!STATIONS.get(station.name).lines.includes(line.name)) STATIONS.get(station.name).lines.push(line.name);
    }
  }
  function haversineMeters(lat1, lng1, lat2, lng2) {
    const R = 6371000, p = Math.PI / 180;
    const dLat = (lat2 - lat1) * p, dLng = (lng2 - lng1) * p;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * p) * Math.cos(lat2 * p) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
  function nearestStation(lat, lng) {
    let best = null, bestD = Infinity;
    for (const s of STATIONS.values()) {
      const d = haversineMeters(lat, lng, s.lat, s.lng);
      if (d < bestD) { bestD = d; best = s; }
    }
    return { station: best, meters: bestD };
  }
  // 南昌范围判定：离最近的南昌地铁站超过该半径即视为外地。
  // 仅用于友好提示，不阻断浏览、搜索、收藏等任何功能。
  const NANCHANG_RADIUS_KM = 30;
  function isInNanchang(lat, lng) {
    const found = nearestStation(lat, lng);
    return !!found.station && found.meters / 1000 <= NANCHANG_RADIUS_KM;
  }

  // 浏览位置（用户可选定一个南昌位置，以此距离浏览/规划；外地用户也能完整体验）
  function shopAnchor(shop) {
    if (shop && Number.isFinite(shop.lat) && Number.isFinite(shop.lng)) return { lat: shop.lat, lng: shop.lng };
    const st = shop && shop.station && STATIONS.get(shop.station);
    return st ? { lat: st.lat, lng: st.lng } : null;
  }
  function distanceMetersToShop(shop, loc) {
    const anchor = shopAnchor(shop);
    if (!anchor || !loc) return Infinity;
    return haversineMeters(anchor.lat, anchor.lng, loc.lat, loc.lng);
  }
  function walkMinutesFromMeters(m) {
    if (!Number.isFinite(m) || m < 0) return null;
    return Math.max(1, Math.round(m / 80));
  }
  function shopWalkFromView(shop) {
    return state.viewLoc ? walkMinutesFromMeters(distanceMetersToShop(shop, state.viewLoc)) : null;
  }

  const nodeKey = (line, station) => line + '|' + station;
  const graph = new Map();
  for (const line of LINES) for (const s of line.stations) graph.set(nodeKey(line.name, s.name), []);
  for (const line of LINES) {
    const stations = line.stations;
    for (let i = 1; i < stations.length; i++) {
      const a = stations[i - 1], b = stations[i];
      const km = haversineMeters(a.lat, a.lng, b.lat, b.lng) / 1000;
      const minutes = Math.max(2, Math.round((km * 1.25) / (km < 1.5 ? 30 : 42) * 60 + 0.8));
      graph.get(nodeKey(line.name, a.name)).push({ node: nodeKey(line.name, b.name), w: minutes });
      graph.get(nodeKey(line.name, b.name)).push({ node: nodeKey(line.name, a.name), w: minutes });
    }
  }
  for (const station of STATIONS.values()) {
    if (station.lines.length < 2) continue;
    for (const a of station.lines) for (const b of station.lines) {
      if (a !== b) graph.get(nodeKey(a, station.name)).push({ node: nodeKey(b, station.name), w: 5 });
    }
  }
  const shortestCache = new Map();
  function shortest(start, target) {
    const cacheKey = `${start}|${target}`;
    if (shortestCache.has(cacheKey)) return shortestCache.get(cacheKey);
    const result = shortestUncached(start, target);
    shortestCache.set(cacheKey, result);
    return result;
  }
  function shortestUncached(start, target) {
    const dist = new Map(), prev = new Map(), done = new Set(), queue = [];
    for (const line of LINE_NAMES) {
      if (!LINES.find(l => l.name === line).stations.some(s => s.name === start)) continue;
      const key = nodeKey(line, start);
      dist.set(key, 0); queue.push([0, key]);
    }
    while (queue.length) {
      let best = 0;
      for (let i = 1; i < queue.length; i++) if (queue[i][0] < queue[best][0]) best = i;
      const [cost, key] = queue.splice(best, 1)[0];
      if (done.has(key)) continue; done.add(key);
      const stationName = key.split('|')[1];
      if (stationName === target) {
        const path = []; let cursor = key;
        while (cursor) { const [line, name] = cursor.split('|'); path.unshift({ line, station: name }); cursor = prev.get(cursor); }
        return { minutes: cost, path };
      }
      for (const edge of graph.get(key) || []) {
        if (done.has(edge.node)) continue;
        const next = cost + edge.w;
        if (next < (dist.get(edge.node) ?? Infinity)) { dist.set(edge.node, next); prev.set(edge.node, key); queue.push([next, edge.node]); }
      }
    }
    return null;
  }
  function rideSteps(path) {
    if (path.length < 2) return [];
    const direction = i => {
      const from = path[i - 1], to = path[i];
      if (!from || !to || from.line !== to.line) return '';
      const line = LINES.find(l => l.name === to.line);
      const fi = line.stations.findIndex(s => s.name === from.station);
      const ti = line.stations.findIndex(s => s.name === to.station);
      if (fi < 0 || ti < 0 || fi === ti) return '';
      const terminal = line.stations[ti > fi ? line.stations.length - 1 : 0];
      return `（往${terminal.name}方向）`;
    };
    const steps = [];
    for (let i = 1; i < path.length; i++) {
      const prev = path[i - 1], cur = path[i];
      if (cur.line !== prev.line) {
        if (i < path.length - 1) steps.push(`在${cur.station}换乘${cur.line}${direction(i + 1)}`);
      } else if (i === 1) steps.push(`乘${cur.line}${direction(i)}`);
    }
    return steps;
  }

  // ---------- 时间 ----------
  const toMinutes = v => { const [h, m] = String(v).split(':').map(Number); return h * 60 + m; };
  const validClock = v => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(String(v || ''));
  const clock = mins => {
    const rest = ((mins % 1440) + 1440) % 1440;
    return `${String(Math.floor(rest / 60)).padStart(2, '0')}:${String(rest % 60).padStart(2, '0')}`;
  };
  const clockDay = mins => `${mins >= 1440 ? '次日 ' : ''}${clock(mins)}`;
  function defaultEarliest() {
    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();
    if (periodFor(nowMins) !== '夜宵' && nowMins < 18 * 60 + 10) return '18:10';
    return clock(Math.min(23 * 60 + 59, Math.ceil((nowMins + 20) / 10) * 10));
  }
  function periodFor(totalMinutes) {
    const m = ((totalMinutes % 1440) + 1440) % 1440;
    if (m >= 300 && m < 600) return '早餐';
    if (m >= 600 && m < 960) return '午餐';
    if (m >= 960 && m < 1260) return '晚餐';
    return '夜宵';
  }

  // ---------- 全局状态 ----------
  const state = {
    route: 'home',
    currentShopId: null,
    picks: [],
    pickReason: '',
    pickBatch: 0,
    picksContext: '',
    randomShop: null,
    shopReturn: 'home',
    diners: [],
    dinerBudget: 70,
    geo: null,
    viewLoc: null,
    searchSort: 'score',
    searchLimit: 40,
    searchFilters: { district: '', cuisine: '', station: '', minRating: 0, maxCost: 0, source: '', excludeReview: false },
    favoriteCandidates: new Set(),
    recentOpenId: null,
    period: periodFor(new Date().getHours() * 60 + new Date().getMinutes()),
    weather: null,
    searchQuery: '',
    planRoom: null,
    planCards: [],
    candidateIds: [],
    candidateAt: 0,
    votes: {},
    lockedShopId: null,
    lockAt: 0,
    ballotNotice: '',
    syncStatus: 'idle',
    lastRemoteAt: 0,
    pref: { taste: 'any', category: 'any', maxWalk: 0, budget: 0, onlyFav: false, indoorOnly: false },
  };

  const PALETTE = ['#ff8f4d', '#f5c45c', '#d8a3ff', '#9db8ff', '#ffb3c1', '#e2412b'];
  let seq = 0;

  // ---------- 天气 ----------
  const WMO_TEXT = {
    0:'晴',1:'大致晴朗',2:'多云',3:'阴',45:'有雾',48:'雾凇',
    51:'小毛毛雨',53:'毛毛雨',55:'强毛毛雨',56:'冻毛毛雨',57:'强冻毛毛雨',
    61:'小雨',63:'中雨',65:'大雨',66:'冻雨',67:'强冻雨',
    71:'小雪',73:'中雪',75:'大雪',77:'雪粒',
    80:'阵雨',81:'较强阵雨',82:'强阵雨',85:'阵雪',86:'强阵雪',
    95:'雷阵雨',96:'雷阵雨伴冰雹',99:'强雷阵雨伴冰雹',
  };
  const RAIN_CODES = new Set([51,53,55,56,57,61,63,65,66,67,80,81,82,95,96,99]);
  const WTTR_TEXT = {
    113:'晴',116:'多云',119:'多云',122:'阴',143:'有雾',176:'零星小雨',200:'雷阵雨',
    227:'风吹雪',230:'暴雪',248:'有雾',260:'冻雾',263:'小毛毛雨',266:'毛毛雨',
    281:'冻毛毛雨',284:'强冻毛毛雨',293:'零星小雨',296:'小雨',299:'中雨',302:'中雨',
    305:'大雨',308:'大雨',311:'冻雨',314:'强冻雨',317:'雨夹雪',320:'雨夹雪',
    323:'小雪',326:'小雪',329:'中雪',332:'中雪',335:'大雪',338:'大雪',350:'冰粒',
    353:'阵雨',356:'较强阵雨',359:'强阵雨',362:'雨夹雪',365:'强雨夹雪',
    368:'阵雪',371:'强阵雪',374:'冰粒',377:'强冰粒',386:'雷阵雨',389:'强雷阵雨',
    392:'雷阵雨伴雪',395:'强雷阵雨伴雪',
  };
  const WEATHER_URL = 'https://api.open-meteo.com/v1/forecast?latitude=28.682&longitude=115.858&current=temperature_2m,apparent_temperature,weather_code,precipitation,is_day&timezone=Asia%2FShanghai';
  const WEATHER_FALLBACK_URL = 'https://wttr.in/Nanchang?format=j1';
  const WEATHER_CACHE_KEY = 'nc-dinner-weather-v1';
  let weatherLoading = null;

  function validWeather(value) {
    return value && Number.isFinite(value.temp) && Number.isFinite(value.feels) && Number.isFinite(value.code);
  }
  function renderWeather() {
    const text = weatherText();
    const w = state.weather;
    const kind = !w || w.error ? 'error' : w.rain ? 'rain' : w.temp <= 10 ? 'cold' : w.temp >= 30 ? 'hot' : 'mild';
    [['homeWeather', 'weatherRefresh'], ['picksWeather', 'picksWeatherRefresh']].forEach(([textId, buttonId]) => {
      if ($(textId)) $(textId).textContent = text;
      const button = $(buttonId);
      if (button) {
        button.dataset.weather = kind;
        button.setAttribute('aria-busy', weatherLoading ? 'true' : 'false');
      }
    });
  }
  async function fetchWeatherJson(url, timeout = 12000) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    try {
      const res = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
      if (!res.ok) throw new Error(`Weather HTTP ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }
  function weatherFromWttr(data) {
    const cur = data.current_condition?.[0];
    if (!cur) throw new Error('Fallback weather data missing');
    const code = Number(cur.weatherCode);
    const precipitation = Number(cur.precipMM) || 0;
    return {
      temp: Math.round(Number(cur.temp_C)),
      feels: Math.round(Number(cur.FeelsLikeC)),
      code,
      text: WTTR_TEXT[code] || '多云',
      rain: precipitation > 0 || [176,200,263,266,281,284,293,296,299,302,305,308,311,314,353,356,359,386,389].includes(code),
      precipitation,
      provider: 'wttr.in',
      updated: Date.now(),
      stale: false,
      error: false,
    };
  }
  async function fetchWeather(force = false) {
    const now = Date.now();
    if (!force && validWeather(state.weather) && now - state.weather.updated < 10 * 60 * 1000) {
      renderWeather();
      return state.weather;
    }
    if (weatherLoading) return weatherLoading;

    if (!validWeather(state.weather)) {
      const cached = readStore(WEATHER_CACHE_KEY, null);
      if (validWeather(cached) && now - cached.updated < 24 * 60 * 60 * 1000) {
        state.weather = { ...cached, stale: true, error: false };
        renderWeather();
      }
    }

    weatherLoading = (async () => {
      renderWeather();
      // 同源快照先保证有天气可显示，外部实况成功后会自动覆盖。
      if (!validWeather(state.weather) || state.weather.stale) {
        try {
          const snapshot = await fetchWeatherJson('./weather.json', 3000);
          if (validWeather(snapshot) && (!validWeather(state.weather) || snapshot.updated > state.weather.updated)) {
            state.weather = { ...snapshot, snapshot: true, stale: true, error: false };
            writeStore(WEATHER_CACHE_KEY, state.weather);
            renderWeather();
          }
        } catch {}
      }
      try {
        let next;
        const primary = fetchWeatherJson(WEATHER_URL).then(data => {
          const cur = data.current;
          if (!cur) throw new Error('Weather data missing');
          const result = {
            temp: Math.round(cur.temperature_2m),
            feels: Math.round(cur.apparent_temperature),
            code: cur.weather_code,
            text: WMO_TEXT[cur.weather_code] || '未知',
            rain: RAIN_CODES.has(cur.weather_code),
            precipitation: Number(cur.precipitation) || 0,
            provider: 'Open-Meteo',
            updated: Date.now(),
            stale: false,
            error: false,
          };
          if (!validWeather(result)) throw new Error('Invalid weather values');
          return result;
        });
        const fallback = fetchWeatherJson(WEATHER_FALLBACK_URL).then(weatherFromWttr).then(result => {
          if (!validWeather(result)) throw new Error('Invalid fallback weather values');
          return result;
        });
        next = await Promise.any([primary, fallback]);
        if (!validWeather(next)) throw new Error('Invalid weather values');
        state.weather = next;
        writeStore(WEATHER_CACHE_KEY, state.weather);
      } catch {
        if (validWeather(state.weather)) state.weather = { ...state.weather, stale: true, error: false };
        else state.weather = { error: true, updated: Date.now() };
      }
      return state.weather;
    })();

    try {
      return await weatherLoading;
    } finally {
      weatherLoading = null;
      renderWeather();
    }
  }
  function weatherText() {
    const w = state.weather;
    if (!validWeather(w) || w.error) return weatherLoading ? '南昌天气读取中…' : '南昌天气未获取 · 点击重试';
    const rain = w.rain ? ' · 有雨' : '';
    const stale = w.snapshot ? ' · 站点快照' : w.stale ? ' · 缓存' : '';
    return `南昌 · ${w.text} ${w.temp}° · 体感 ${w.feels}°${rain}${stale}`;
  }

  // ---------- 筛选/排序 ----------
  function filterPool() {
    let pool = SHOPS.slice();
    const p = state.pref;
    if (p.budget > 0) pool = pool.filter(s => s.cost == null || s.cost <= p.budget);
    if (p.maxWalk > 0) pool = pool.filter(s => s.walk <= p.maxWalk);
    if (p.indoorOnly) pool = pool.filter(s => s.indoor);
    if (p.onlyFav) pool = pool.filter(s => favorites.has(s.id));
    if (p.onlyFav && !favorites.size) return [];
    return pool;
  }
  // 空结果兜底：逐个放宽单个条件，保留其余条件，避免“放宽预算”时把步行限制也悄悄丢掉。
  function relaxedPool() {
    const p = state.pref;
    // 收藏是用户明确指定的范围，不能在空结果时自动替换成全部门店。
    if (p.onlyFav) {
      return {
        pool: filterPool(),
        relaxed: false,
        hint: favorites.size ? '仅显示符合其他条件的收藏门店' : '还没有收藏门店，请先点门店卡片上的 ♥ 收藏',
      };
    }
    const base = filterPool();
    if (base.length >= 3) return { pool: base, relaxed: false };

    const build = (budget, maxWalk, indoorOnly) => {
      let pool = SHOPS.slice();
      if (budget > 0) pool = pool.filter(s => s.cost == null || s.cost <= budget);
      if (maxWalk > 0) pool = pool.filter(s => s.walk <= maxWalk);
      if (indoorOnly) pool = pool.filter(s => s.indoor);
      return pool;
    };
    const attempts = [];
    if (p.maxWalk > 0 && p.maxWalk < 15) attempts.push({ budget: p.budget, maxWalk: 15, indoorOnly: p.indoorOnly, hint: '步行距离已放宽到 15 分钟' });
    if (p.budget > 0 && p.budget < 100) attempts.push({ budget: 100, maxWalk: p.maxWalk, indoorOnly: p.indoorOnly, hint: '预算已放宽到 ¥100' });
    if (p.indoorOnly) attempts.push({ budget: p.budget, maxWalk: p.maxWalk, indoorOnly: false, hint: '已不再限制室内' });
    for (const attempt of attempts) {
      const pool = build(attempt.budget, attempt.maxWalk, attempt.indoorOnly);
      if (pool.length >= 3) return { pool, relaxed: true, hint: attempt.hint };
    }
    return { pool: SHOPS.slice(), relaxed: true, hint: '已自动放宽所有筛选条件' };
  }
  function scoreShop(shop) {
    let score = 50;
    const p = state.pref;
    const text = `${shop.cuisine} ${shop.tags.join(' ')} ${shop.signature || ''}`;

    // 时段匹配
    if (shop.meals.includes(state.period)) score += 20;

    // 口味
    const taste = TASTE_LEVEL[p.taste];
    if (taste) {
      if (shop.spicy >= taste[0] && shop.spicy <= taste[1]) score += 25;
      else if (Math.abs(shop.spicy - taste[0]) === 1) score += 5;
      else score -= 8;
    }
    // 品类
    if (p.category !== 'any') score += CATEGORY_PATTERNS[p.category]?.test(text) ? 28 : -10;

    // 步行距离（惩罚太远的）；选定浏览位置时按到该位置的真实距离估算
    const viewWalk = shopWalkFromView(shop);
    const walk = viewWalk == null ? shop.walk : viewWalk;
    if (walk <= 5) score += 15;
    else if (walk <= 10) score += 8;
    else if (walk >= 15) score -= 8;

    // 天气
    if (state.weather && !state.weather.error) {
      if (state.weather.rain) {
        score += shop.indoor ? 6 : -20;
        if (shop.walk <= 5) score += 10;
      }
      if (state.weather.temp >= 30) {
        if (/凉|清爽|小吃|拌粉|水煮/.test(text)) score += 8;
        if (shop.walk >= 10) score -= 6;
      } else if (state.weather.temp <= 10) {
        if (/汤|火锅|瓦罐|炖|烤肉/.test(text)) score += 14;
      }
    }

    // 口碑/热度：有评分的门店按评分加权，让口碑好、热门的店更靠前（无评分的老店不受影响）
    if (Number.isFinite(shop.rating)) score += (shop.rating - 3.6) * 10;

    // 收藏/选择次数
    if (favorites.has(shop.id)) score += 30;
    score += Math.min(15, (picks[shop.id]?.count || 0) * 3);

    // 预算友好：人均未知时不加分也不扣分，避免对未收录价格的店产生偏见。
    if (p.budget > 0) score += shop.cost == null ? 5 : Math.max(0, 10 - (shop.cost / p.budget) * 8);

    // 营业时段：只按时间判断，不因来源、置信度或人均是否已知降权。
    const now = new Date();
    const open = shopOpenAt(shop, now.getHours() * 60 + now.getMinutes());
    if (open === true) score += 4;
    if (open === false && !shop.hoursEstimated) score -= 12;

    return score;
  }
  function makeReasons(shop) {
    const reasons = [];
    if (shop.meals.includes(state.period)) reasons.push(`${state.period}营业`);
    if (favorites.has(shop.id)) reasons.push('本机收藏');
    const p = state.pref;
    if (p.taste === 'spicy' && shop.spicy >= 3) reasons.push('够辣');
    if (p.taste === 'mild' && shop.spicy <= 1) reasons.push('清淡');
    if (p.maxWalk && shop.walk <= 5) reasons.push('步行 5 分内');
    if (state.weather && state.weather.rain && shop.indoor) reasons.push('雨天室内');
    const open = shopOpenAt(shop, new Date().getHours() * 60 + new Date().getMinutes());
    if (open === true) reasons.push('当前营业时段');
    if (!reasons.length) reasons.push('综合均衡');
    return reasons.slice(0, 3);
  }

  // ---------- 核心操作 ----------
  function picksContextKey() {
    return `${state.period}|${JSON.stringify(state.pref)}|${state.viewLoc ? state.viewLoc.name : ''}`;
  }
  function doQuickPick(advance = false) {
    const { pool, relaxed, hint } = relaxedPool();
    if (!pool.length) {
      state.picks = [];
      state.pickReason = hint || '没有符合条件的门店。建议放宽偏好条件后重试。';
      state.pickBatch = 0;
    } else {
      const scored = pool.map(shop => ({ shop, score: scoreShop(shop), reasons: makeReasons(shop) }));
      scored.sort((a, b) => b.score - a.score || a.shop.walk - b.shop.walk);

      const pageSize = 6;
      const pages = Math.max(1, Math.ceil(scored.length / pageSize));
      if (advance) {
        state.pickBatch = (state.pickBatch + 1) % (pages > 1 ? pages : Math.max(1, scored.length));
      } else {
        state.pickBatch = 0;
      }

      // 轮换候选批次，保证「换一批」每次都有可见变化
      const offset = (pages > 1 ? state.pickBatch * pageSize : state.pickBatch) % scored.length;
      const rotated = scored.slice(offset).concat(scored.slice(0, offset));
      state.picks = rotated.slice(0, pageSize);

      if (relaxed && hint) state.pickReason = hint;
      else if (advance && pages > 1) state.pickReason = `换一批 · 第 ${state.pickBatch + 1}/${pages} 组 · ${state.period}时段`;
      else if (advance) state.pickReason = `换一批 · 已轮换排序 · ${state.period}时段`;
      else state.pickReason = `当前 ${state.period} 时段 · 根据天气和偏好推荐 ${state.picks.length} 家`;
    }
    state.picksContext = picksContextKey();
    state.route = 'picks';
    hash();
    if (advance && state.picks.length) toast('换了一批，看看新店');
  }
  function doRandom(keepInRoute) {
    const pool = filterPool();
    if (!pool.length) {
      state.randomShop = null;
      state.picks = [];
      state.pickReason = state.pref.onlyFav
        ? (favorites.size ? '收藏门店不符合当前预算或步行条件，请放宽筛选' : '还没有可随机推荐的收藏门店，请先收藏或关闭“只看收藏”。')
        : '没有符合条件的门店，请放宽偏好。';
      state.route = 'picks';
      state.currentShopId = null;
      hash();
      return;
    }
    // 带权重随机：favorites 加权 3x，picks 加权 2x，偏好内加权
    const weights = pool.map(s => {
      let w = 1;
      if (favorites.has(s.id)) w *= 3;
      const cnt = picks[s.id]?.count || 0;
      if (cnt >= 2) w *= 2; else if (cnt >= 1) w *= 1.3;
      return w;
    });
    const total = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * total;
    let idx = 0;
    for (let i = 0; i < pool.length; i++) { r -= weights[i]; if (r <= 0) { idx = i; break; } }
    const shop = pool[idx];
    state.randomShop = { shop, isRandom: true, keepInRoute: !!keepInRoute };
    state.shopReturn = 'home';
    state.currentShopId = shop.id;
    // 记录为被选过
    picks[shop.id] = { count: (picks[shop.id]?.count || 0) + 1, at: Date.now() };
    writeStore(STATS_KEY, picks);
    state.route = 'shop';
    hash();
  }
  function doRandomAgain() {
    // 再抽一家，但排除当前的
    const pool = filterPool();
    const filtered = pool.filter(s => s.id !== state.currentShopId);
    if (!filtered.length) return toast(state.pref.onlyFav ? '没有符合当前条件的收藏门店了' : '就这一家了……');
    state.randomShop.keepPool = filtered;
    // 重新权重抽样
    const weights = filtered.map(s => (favorites.has(s.id) ? 3 : 1) + (picks[s.id]?.count || 0));
    const total = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * total;
    let idx = 0;
    for (let i = 0; i < filtered.length; i++) { r -= weights[i]; if (r <= 0) { idx = i; break; } }
    const shop = filtered[idx];
    state.randomShop = { shop, isRandom: true, keepInRoute: true };
    state.shopReturn = 'home';
    state.currentShopId = shop.id;
    picks[shop.id] = { count: (picks[shop.id]?.count || 0) + 1, at: Date.now() };
    writeStore(STATS_KEY, picks);
    hash();
  }
  function toggleFavorite(id) {
    if (favorites.has(id)) { favorites.delete(id); toast('已取消收藏'); }
    else { favorites.add(id); toast('已加入收藏 ♥'); }
    writeStore(FAV_KEY, [...favorites]);
    if (state.pref.onlyFav && !favorites.has(id)) {
      state.picks = state.picks.filter(entry => entry.shop.id !== id);
      state.pickReason = '已取消收藏，候选列表已更新';
    }
    renderRoute();
  }

  // ---------- 邀请链接 + 实时同步 ----------
  const SYNC_BASE = 'https://ntfy.sh';
  const SYNC_PREFIX = 'nc-dinner-plan-';
  const SYNC_CLIENT_ID = `c-${Math.random().toString(36).slice(2, 10)}`;
  const VOTER_KEY = 'nc-dinner-voter-id-v1';
  let VOTER_ID = readStore(VOTER_KEY, '');
  if (typeof VOTER_ID !== 'string' || !/^v-[a-z0-9-]{6,70}$/.test(VOTER_ID)) {
    const random = typeof crypto !== 'undefined' && crypto.getRandomValues
      ? [...crypto.getRandomValues(new Uint32Array(2))].map(value => value.toString(36)).join('')
      : `${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
    VOTER_ID = `v-${random}`;
    writeStore(VOTER_KEY, VOTER_ID);
  }
  let syncChannel = null;
  let syncPollTimer = null;
  let syncPublishTimer = null;
  let syncPolling = false;
  let syncAbort = null;
  let syncGen = 0;

  function invitePayload() {
    return {
      v: 2,
      clientId: SYNC_CLIENT_ID,
      at: Date.now(),
      diners: state.diners.map(d => ({
        name: d.name,
        start: d.start,
        earliest: d.earliest,
        budget: d.budget,
        diet: d.diet || '',
      })),
      candidateIds: state.candidateIds.slice(),
      candidateAt: state.candidateAt,
      votes: Object.fromEntries(Object.entries(state.votes).map(([voterId, vote]) => [voterId, { shopId: vote.shopId, at: vote.at }])),
      lockedShopId: state.lockedShopId,
      lockAt: state.lockAt,
    };
  }
  function encodePayload(payload) {
    const binary = unescape(encodeURIComponent(JSON.stringify(payload)));
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function ensureRoom() {
    if (!state.planRoom) state.planRoom = `p${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
    return state.planRoom;
  }
  function buildInviteLink() {
    const room = ensureRoom();
    const seed = encodePayload(invitePayload());
    return `${location.origin}${location.pathname}${location.search}#plan?room=${encodeURIComponent(room)}&seed=${seed}`;
  }
  function setSyncStatus(status) {
    state.syncStatus = status;
    const el = $('syncStatus');
    if (!el) return;
    if (status === 'idle') { el.hidden = true; return; }
    el.hidden = false;
    el.dataset.status = status;
    el.textContent = status === 'live' ? '● 实时同步中' : status === 'offline' ? '● 同步受限' : '● 连接中…';
  }
  function normalizeDiners(raw) {
    if (!Array.isArray(raw)) return null;
    return raw
      .filter(d => d && STATION_NAMES.includes(d.start))
      .slice(0, 8)
      .map((d, i) => ({
        id: ++seq,
        name: String(d.name || '').trim().slice(0, 12) || `朋友${i + 1}`,
        start: d.start,
        earliest: validClock(d.earliest) ? d.earliest : defaultEarliest(),
        budget: Math.min(9999, Math.max(1, Number(d.budget) || 70)),
        diet: String(d.diet || '').slice(0, 30),
        color: PALETTE[i % PALETTE.length],
        self: false,
      }));
  }
  function resetBallot() {
    state.candidateIds = [];
    state.candidateAt = 0;
    state.votes = {};
    state.lockedShopId = null;
    state.lockAt = 0;
    state.ballotNotice = '';
  }
  function normalizeCandidates(raw) {
    const ids = [];
    let skipped = 0;
    if (!Array.isArray(raw)) return { ids, skipped };
    for (const value of raw) {
      const id = String(value || '');
      if (ids.includes(id)) continue;
      if (!id || !SHOPS.some(shop => shop.id === id) || ids.length >= 12) { skipped++; continue; }
      ids.push(id);
    }
    return { ids, skipped };
  }
  function setPlanCandidates(rawIds) {
    const normalized = normalizeCandidates(rawIds);
    const previousRoom = state.planRoom;
    ensureRoom();
    if (!previousRoom) state.lastRemoteAt = 0;
    state.candidateIds = normalized.ids;
    state.candidateAt = Math.max(Date.now(), state.candidateAt + 1);
    if (state.lockedShopId && !state.candidateIds.includes(state.lockedShopId)) {
      state.lockedShopId = null;
      state.lockAt = Math.max(Date.now(), state.lockAt + 1);
    }
    state.ballotNotice = normalized.skipped ? `已跳过 ${normalized.skipped} 家无效、重复或超出上限的门店` : '';
    if (state.route === 'plan' && !previousRoom) {
      history.replaceState(null, '', `#plan?room=${encodeURIComponent(state.planRoom)}`);
      startSync(state.planRoom);
    }
    renderVotePanel();
    schedulePublish();
    if (normalized.skipped) toast(`已跳过 ${normalized.skipped} 家无效或超出上限的门店`);
    return state.candidateIds;
  }
  function addPlanCandidates(ids) {
    const requested = Array.isArray(ids) ? ids : [];
    const before = new Set(state.candidateIds);
    setPlanCandidates(state.candidateIds.concat(requested));
    const added = state.candidateIds.filter(id => !before.has(id)).length;
    toast(added ? `已加入 ${added} 家约饭候选` : requested.length ? '未新增候选，可能已存在或候选已满 12 家' : '没有可加入的门店');
  }
  function castPlanVote(shopId) {
    if (!state.candidateIds.includes(shopId)) return toast('这家店不在当前候选中');
    const previous = state.votes[VOTER_ID];
    const shopIdToSave = previous && previous.shopId === shopId ? null : shopId;
    state.votes[VOTER_ID] = { shopId: shopIdToSave, at: Math.max(Date.now(), previous ? previous.at + 1 : 0) };
    renderVotePanel();
    schedulePublish();
    toast(shopIdToSave ? '已投这家，可再次点击撤票或改投其他店' : '已撤回你的票');
  }
  function togglePlanLock(shopId) {
    const unlocking = state.lockedShopId === shopId;
    if (!unlocking && !state.candidateIds.includes(shopId)) return;
    state.lockedShopId = unlocking ? null : shopId;
    state.lockAt = Math.max(Date.now(), state.lockAt + 1);
    clearPlanResults();
    renderVotePanel();
    schedulePublish();
    toast(unlocking ? '已解锁，恢复按候选门店规划' : '已锁定餐厅，再点“规划路线”就只计算这家');
  }
  function renderVotePanel() {
    const panel = $('votePanel');
    if (!panel) return;
    const candidates = state.candidateIds.map(id => SHOPS.find(shop => shop.id === id)).filter(Boolean);
    if (!candidates.length) {
      panel.hidden = true;
      panel.innerHTML = '';
      return;
    }
    panel.hidden = false;
    const myVote = state.votes[VOTER_ID];
    const validVotes = Object.entries(state.votes).filter(([, vote]) => vote && candidates.some(shop => shop.id === vote.shopId));
    const locked = candidates.find(shop => shop.id === state.lockedShopId);
    panel.innerHTML = `
      <div class="vote-head">
        <div><p class="eyebrow">共同定店</p><h3>${locked ? '今晚就吃这家' : '一人一票，选出今晚这家'}</h3></div>
        <span class="vote-total">${validVotes.length} 票</span>
      </div>
      ${state.ballotNotice ? `<p class="vote-notice">${esc(state.ballotNotice)}</p>` : ''}
      ${locked ? `<div class="locked-banner"><span>🔒 已锁定 <b>${esc(locked.name)}</b>，规划路线只计算这家。</span><button class="btn ghost small" type="button" data-lock="${esc(locked.id)}">解锁</button></div>` : ''}
      <div class="vote-list">${candidates.map(shop => {
        const count = validVotes.filter(([, vote]) => vote.shopId === shop.id).length;
        const mine = myVote && myVote.shopId === shop.id;
        return `<article class="vote-item${mine ? ' is-mine' : ''}${state.lockedShopId === shop.id ? ' is-locked' : ''}">
          <div class="vote-shop"><strong>${esc(shop.name)}</strong><span>${esc(shop.district)} · ${esc(shop.station)}站 · ${esc(costText(shop))}</span></div>
          <span class="vote-count" aria-label="${count} 票">${count} 票</span>
          <div class="vote-actions">
            <button class="btn ${mine ? 'ghost' : 'primary'} small" type="button" data-vote="${esc(shop.id)}" aria-pressed="${mine}">${mine ? '撤票' : '投这家'}</button>
            ${state.lockedShopId === shop.id ? '' : `<button class="btn ghost small" type="button" data-lock="${esc(shop.id)}">锁定</button>`}
          </div>
        </article>`;
      }).join('')}</div>
      <p class="vote-privacy">同一浏览器一票，适合朋友协作，不防恶意刷票。可改票、撤票；所有成员都能锁定或解锁。</p>`;
  }
  function mergeBallot(payload) {
    const result = { changed: false, routesChanged: false, shouldPublish: false };
    if (!payload || typeof payload !== 'object') return result;
    const hasBallot = Number(payload.v) >= 2 || ['candidateIds', 'votes', 'lockedShopId', 'lockAt'].some(key => Object.prototype.hasOwnProperty.call(payload, key));
    if (!hasBallot) return result;
    const at = Number(payload.at) || 0;
    const notices = [];
    if (Array.isArray(payload.candidateIds)) {
      const normalized = normalizeCandidates(payload.candidateIds);
      const candidateAt = Number(payload.candidateAt) || at;
      const incomingJson = JSON.stringify(normalized.ids);
      const currentJson = JSON.stringify(state.candidateIds);
      if (candidateAt > state.candidateAt || (candidateAt === state.candidateAt && incomingJson !== currentJson && incomingJson > currentJson)) {
        state.candidateIds = normalized.ids;
        state.candidateAt = candidateAt;
        result.changed = result.routesChanged = result.shouldPublish = true;
      }
      if (normalized.skipped) notices.push(`已跳过 ${normalized.skipped} 个无效或他机补录的候选 ID`);
    }
    if (payload.votes && typeof payload.votes === 'object' && !Array.isArray(payload.votes)) {
      let invalidVotes = 0;
      for (const [voterId, vote] of Object.entries(payload.votes)) {
        if (!/^v-[a-zA-Z0-9_-]{4,77}$/.test(voterId) || !vote || typeof vote !== 'object') { invalidVotes++; continue; }
        const voteAt = Number(vote.at);
        const shopId = vote.shopId == null ? null : String(vote.shopId);
        if (!Number.isFinite(voteAt) || voteAt <= 0 || (shopId && !SHOPS.some(shop => shop.id === shopId))) { invalidVotes++; continue; }
        const incoming = { shopId, at: voteAt };
        const current = state.votes[voterId];
        if (!current || voteAt > current.at || (voteAt === current.at && JSON.stringify(incoming) > JSON.stringify(current))) {
          state.votes[voterId] = incoming;
          result.changed = result.shouldPublish = true;
        }
      }
      if (invalidVotes) notices.push(`已跳过 ${invalidVotes} 张无效选票`);
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'lockedShopId') || Object.prototype.hasOwnProperty.call(payload, 'lockAt')) {
      const rawLock = payload.lockedShopId == null ? null : String(payload.lockedShopId);
      const lockAt = Number(payload.lockAt) || 0;
      if (rawLock && !SHOPS.some(shop => shop.id === rawLock)) {
        notices.push('已跳过无效门店的锁定状态');
      } else if (lockAt > state.lockAt || (lockAt === state.lockAt && String(rawLock || '') > String(state.lockedShopId || ''))) {
        state.lockedShopId = rawLock;
        state.lockAt = lockAt;
        result.changed = result.routesChanged = result.shouldPublish = true;
      }
    }
    if (state.lockedShopId && !state.candidateIds.includes(state.lockedShopId)) {
      state.lockedShopId = null;
      state.lockAt = Math.max(Date.now(), state.lockAt + 1);
      result.changed = result.routesChanged = result.shouldPublish = true;
    }
    if (notices.length) {
      const notice = notices.join('；');
      if (notice !== state.ballotNotice) {
        state.ballotNotice = notice;
        result.changed = true;
      }
    }
    return result;
  }
  function applyRemotePayload(payload) {
    if (!payload || payload.clientId === SYNC_CLIENT_ID) return;
    // 投票合并必须先于全局时间戳与名单相等判断；v1 消息没有投票字段，不会清票。
    const ballot = mergeBallot(payload);
    const at = Number(payload.at) || 0;
    let dinersChanged = false;
    let diners = null;
    if (Array.isArray(payload.diners) && at > state.lastRemoteAt) {
      const currentSelf = state.diners.find(d => d.self);
      diners = normalizeDiners(payload.diners);
      if (diners && (!payload.diners.length || diners.length)) {
        if (currentSelf) {
          const self = diners.find(d => d.name === currentSelf.name && d.start === currentSelf.start);
          if (self) { self.self = true; self.color = currentSelf.color; if (currentSelf.geo) self.geo = currentSelf.geo; }
        }
        dinersChanged = JSON.stringify(diners.map(d => [d.name, d.start, d.earliest, d.budget, d.diet])) !==
          JSON.stringify(state.diners.map(d => [d.name, d.start, d.earliest, d.budget, d.diet]));
        if (dinersChanged) state.diners = diners;
      }
    }
    if (at > state.lastRemoteAt) state.lastRemoteAt = at;
    if (!ballot.changed && !dinersChanged) return;
    if (ballot.routesChanged || dinersChanged) clearPlanResults();
    if (dinersChanged) renderDiners();
    if (ballot.changed) renderVotePanel();
    const notice = $('inviteNotice');
    if (notice) {
      notice.hidden = false;
      const parts = [];
      if (dinersChanged) parts.push(`名单：${state.diners.map(d => d.name).join('、') || '暂无成员'}`);
      if (ballot.changed) parts.push('候选、投票或锁定状态');
      notice.textContent = `✓ 已实时同步${parts.join('；')}`;
    }
    if (ballot.shouldPublish) schedulePublish();
  }
  async function publishPlan(room = state.planRoom, payload = invitePayload()) {
    if (!room) return;
    const gen = syncGen;
    if (syncChannel && room === state.planRoom) { try { syncChannel.postMessage(payload); } catch {} }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4000);
    try {
      const res = await fetch(`${SYNC_BASE}/${SYNC_PREFIX}${room}`, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify(payload),
        signal: ctrl.signal,
      });
      if (gen === syncGen) setSyncStatus(res.ok ? 'live' : 'offline');
    } catch {
      if (gen === syncGen) setSyncStatus('offline');
    } finally {
      clearTimeout(timer);
    }
  }
  function schedulePublish() {
    if (!state.planRoom) return;
    const room = state.planRoom;
    const payload = invitePayload();
    clearTimeout(syncPublishTimer);
    syncPublishTimer = setTimeout(() => { publishPlan(room, payload); }, 350);
  }
  async function pollRoom(gen = syncGen) {
    if (gen !== syncGen || !state.planRoom || syncPolling) return;
    syncPolling = true;
    const room = state.planRoom;
    const ctrl = new AbortController();
    syncAbort = ctrl;
    const timer = setTimeout(() => ctrl.abort(), 6000);
    try {
      const res = await fetch(`${SYNC_BASE}/${SYNC_PREFIX}${room}/json?poll=1&since=all`, { cache: 'no-store', signal: ctrl.signal });
      if (!res.ok) throw new Error(`sync ${res.status}`);
      const text = await res.text();
      if (gen !== syncGen || room !== state.planRoom) return;
      const items = [];
      try {
        const parsed = JSON.parse(text);
        if (Array.isArray(parsed)) items.push(...parsed); else items.push(parsed);
      } catch {
        for (const line of text.split('\n')) {
          if (!line.trim()) continue;
          try { items.push(JSON.parse(line)); } catch {}
        }
      }
      for (const item of items) {
        if (item.event !== 'message' || !item.message) continue;
        try { applyRemotePayload(JSON.parse(item.message)); } catch {}
      }
      if (gen === syncGen) setSyncStatus('live');
    } catch {
      if (gen === syncGen) setSyncStatus('offline');
    } finally {
      clearTimeout(timer);
      if (syncAbort === ctrl) syncAbort = null;
      if (gen === syncGen) syncPolling = false;
    }
  }
  function stopSync() {
    syncGen++;
    syncPolling = false;
    if (syncAbort) { try { syncAbort.abort(); } catch {} syncAbort = null; }
    if (syncChannel) { try { syncChannel.close(); } catch {} syncChannel = null; }
    clearInterval(syncPollTimer); syncPollTimer = null;
    setSyncStatus('idle');
  }
  function startSync(room) {
    const changedRoom = state.planRoom !== room;
    stopSync();
    state.planRoom = room;
    if (changedRoom) state.lastRemoteAt = 0;
    const gen = syncGen;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        syncChannel = new BroadcastChannel(`nc-dinner-plan-${room}`);
        syncChannel.onmessage = e => applyRemotePayload(e.data);
      } catch {}
    }
    setSyncStatus('connecting');
    pollRoom(gen);
    syncPollTimer = setInterval(() => pollRoom(gen), 3000);
  }
  function loadRoom(room, seed) {
    const changedRoom = state.planRoom !== room;
    state.planRoom = room;
    const seeded = seed ? decodeInvite(seed) : null;
    if (changedRoom) {
      resetBallot();
      state.diners = seeded || [];
      if (seeded && seeded.ballot) mergeBallot(seeded.ballot);
      state.lastRemoteAt = seeded ? (seeded.at || 0) : 0;
      clearPlanResults();
    } else if (seeded && !state.diners.length) {
      state.diners = seeded;
      if (!state.candidateIds.length && seeded.ballot) mergeBallot(seeded.ballot);
      state.lastRemoteAt = seeded.at || 0;
      clearPlanResults();
    }
    startSync(room);
    const notice = $('inviteNotice');
    if (notice) {
      notice.hidden = false;
      notice.textContent = state.diners.length
        ? `✓ 已加入实时名单：${state.diners.map(d => d.name).join('、')}。朋友修改后会同步。`
        : '✓ 已加入实时名单，正在等待朋友同步信息…';
    }
  }
  async function copyInvite() {
    if (!state.diners.length) renderPlan();
    const previousRoom = state.planRoom;
    ensureRoom();
    if (previousRoom !== state.planRoom) state.lastRemoteAt = 0;
    const link = buildInviteLink();
    history.replaceState(null, '', `#plan?room=${encodeURIComponent(state.planRoom)}`);
    startSync(state.planRoom);
    void publishPlan();
    const copied = await copyText(link);
    const tip = $('inviteTip');
    if (tip) tip.textContent = '✓ 链接已复制，已开启实时同步；名单、投票和锁定结果会自动更新。';
    if (copied) toast('邀请链接已复制，名单会实时同步');
    else {
      window.prompt('复制下面的邀请链接发给朋友：', link);
      if (tip) tip.textContent = '已弹出链接，手动复制即可；打开后名单会实时同步。';
    }
  }

  // ---------- 工具 ----------
  function formatHours(value) {
    if (!value) return '营业时间待确认';
    return String(value).split(/[,，]/).map(part => {
      const [a, b] = part.trim().split('-');
      if (!a || !b) return part.trim();
      const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + (m || 0); };
      return toMin(b) < toMin(a) ? `${a}–次日 ${b}` : `${a}–${b}`;
    }).join(' / ');
  }
  function parseOpenRanges(value) {
    if (!value) return [];
    return String(value).split(/[,，]/).map(part => {
      const m = part.trim().match(/^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/);
      if (!m) return null;
      const startH = Number(m[1]), startM = Number(m[2]), endH = Number(m[3]), endM = Number(m[4]);
      if (startH > 23 || startM > 59 || endH > 24 || endM > 59 || (endH === 24 && endM !== 0)) return null;
      return [startH * 60 + startM, endH * 60 + endM];
    }).filter(Boolean);
  }
  function shopOpenAt(shop, minutes) {
    const ranges = parseOpenRanges(shop.openHours);
    if (!ranges.length) return null;
    const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
    return ranges.some(([start, end]) => end >= start ? m >= start && m <= end : m >= start || m <= end);
  }
  function hoursLabel(shop) {
    return `${formatHours(shop.openHours)}${shop.hoursEstimated ? '（参考）' : ''}`;
  }
  function mapLinks(shop) {
    const q = encodeURIComponent(`${shop.name} ${shop.address || ''}`);
    const links = [
      `<a href="https://uri.amap.com/search?keyword=${q}" target="_blank" rel="noopener noreferrer">高德地图</a>`,
      `<a href="https://map.baidu.com/search/${q}" target="_blank" rel="noopener noreferrer">百度地图</a>`,
    ];
    if (shop.lat != null && shop.lng != null) {
      links.push(`<a href="https://www.openstreetmap.org/?mlat=${shop.lat}&mlon=${shop.lng}#map=17/${shop.lat}/${shop.lng}" target="_blank" rel="noopener noreferrer">OSM 坐标</a>`);
    }
    return links.join(' · ');
  }
  const costText = shop => (shop.cost == null ? '人均待核实' : `${shop.costEstimated ? '约 ' : ''}¥${shop.cost}`);
  function normalizePhone(value) {
    const parts = String(value || '').split(/[;；,，\s]+/).filter(Boolean);
    for (const part of parts) {
      if (part.includes('*')) continue;
      const t = part.replace(/[^\d-]/g, '');
      if (/^1[3-9]\d{9}$/.test(t)) return t;
      if (/^0\d{2,3}-\d{7,8}$/.test(t)) return t.replace(/^0(\d{2,3})-?/, '0$1-');
      if (/^0\d{2,3}\d{7,8}$/.test(t)) return t.replace(/^(0\d{2,3})(\d+)$/, '$1-$2');
      if (/^\d{8}$/.test(t)) return '0791-' + t;
    }
    return '';
  }
  const statusText = (shop, short = false) => shop.businessStatus === 'unverified'
    ? (short ? '营业待确认' : (shop.businessStatusText || '营业状态待确认'))
    : (short ? '营业以公告为准' : shop.businessStatusText);
  const toast = (msg, dur = 1800) => {
    const t = $('toast'); if (!t) return;
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), dur);
  };

  // ---------- 路由 ----------
  function parseHash() {
    const raw = (location.hash || '#home').replace(/^#/, '');
    if (raw.startsWith('shop/')) return { route: 'shop', id: raw.slice(5) };
    if (raw === 'picks') return { route: 'picks' };
    if (raw === 'favorites') return { route: 'favorites' };
    if (raw === 'add-shop') return { route: 'addShop' };
    if (raw.startsWith('search')) {
      const query = raw.includes('?') ? raw.slice(raw.indexOf('?') + 1) : '';
      return { route: 'search', q: new URLSearchParams(query).get('q') || '' };
    }
    if (raw.startsWith('plan')) {
      const query = raw.includes('?') ? raw.slice(raw.indexOf('?') + 1) : '';
      const params = new URLSearchParams(query);
      return { route: 'plan', invite: params.get('invite') || '', room: params.get('room') || '', seed: params.get('seed') || '' };
    }
    return { route: 'home' };
  }
  function decodeInvite(token) {
    if (!token) return null;
    try {
      const normalized = token.replace(/-/g, '+').replace(/_/g, '/');
      const binary = atob(normalized + '='.repeat((4 - normalized.length % 4) % 4));
      const text = decodeURIComponent(escape(binary));
      const data = JSON.parse(text);
      if (!data || !Array.isArray(data.diners)) return null;
      const valid = normalizeDiners(data.diners);
      if (valid) {
        valid.at = Number(data.at) || 0;
        if (Number(data.v) >= 2) valid.ballot = {
          v: 2,
          at: valid.at,
          candidateIds: data.candidateIds,
          candidateAt: data.candidateAt,
          votes: data.votes,
          lockedShopId: data.lockedShopId,
          lockAt: data.lockAt,
        };
      }
      return valid && valid.length ? valid : null;
    } catch {
      return null;
    }
  }
  function loadInvite(token) {
    const diners = decodeInvite(token);
    if (!diners) {
      toast('邀请链接已失效，请让对方重新生成');
      return false;
    }
    state.diners = diners;
    state.planRoom = null;
    resetBallot();
    if (diners.ballot) mergeBallot(diners.ballot);
    state.lastRemoteAt = 0;
    clearTimeout(syncPublishTimer); syncPublishTimer = null;
    stopSync();
    clearPlanResults();
    history.replaceState(null, '', '#plan');
    const notice = $('inviteNotice');
    if (notice) {
      notice.hidden = false;
      notice.textContent = `✓ 已载入邀请名单：${diners.map(d => d.name).join('、')}，可直接规划路线。`;
    }
    return true;
  }
  function hash() {
    let h = '#home';
    if (state.route === 'picks') h = '#picks';
    else if (state.route === 'shop') h = state.currentShopId ? `#shop/${state.currentShopId}` : '#home';
    else if (state.route === 'plan') h = state.planRoom ? `#plan?room=${encodeURIComponent(state.planRoom)}` : '#plan';
    else if (state.route === 'search') h = state.searchQuery ? `#search?q=${encodeURIComponent(state.searchQuery)}` : '#search';
    else if (state.route === 'favorites') h = '#favorites';
    else if (state.route === 'addShop') h = '#add-shop';
    if (location.hash !== h) history.replaceState(null, '', h);
    renderRoute();
  }
  function handleRoute() {
    const parsed = parseHash();
    const wasShop = state.route === 'shop';
    const previousRoute = state.route;
    if (parsed.route !== 'plan') stopSync();
    if (parsed.route === 'shop' && parsed.id) {
      state.currentShopId = parsed.id;
      if (!wasShop) state.shopReturn = previousRoute === 'picks' && state.picks.length ? 'picks' : previousRoute === 'search' ? 'search' : previousRoute === 'favorites' ? 'favorites' : previousRoute === 'plan' ? 'plan' : 'home';
      state.route = 'shop';
      // 只有从非 shop 路由进入时才清 randomShop（随机模式的再来一家依赖它）
      if (!wasShop) state.randomShop = null;
    } else {
      state.currentShopId = null;
      state.randomShop = null;
      state.recentOpenId = null;
      state.route = parsed.route;
      if (parsed.route === 'search') {
        const query = parsed.q || '';
        if (query !== state.searchQuery) state.searchLimit = 40;
        state.searchQuery = query;
      }
      if (parsed.route === 'picks') {
        const context = picksContextKey();
        if (!state.picks.length || state.picksContext !== context) { doQuickPick(false); return; }
      }
      if (parsed.route === 'plan') {
        if (parsed.room) loadRoom(parsed.room, parsed.seed);
        else if (parsed.invite) loadInvite(parsed.invite);
        else if (state.planRoom) {
          startSync(state.planRoom);
          if (location.hash === '#plan') history.replaceState(null, '', `#plan?room=${encodeURIComponent(state.planRoom)}`);
        }
      }
    }
    renderRoute();
  }
  function renderRoute() {
    const previousRoute = document.body.dataset.route;
    const previousShopId = document.body.dataset.shopId;
    const previousSearchQuery = document.body.dataset.searchQuery;
    document.body.dataset.route = state.route;
    document.body.dataset.shopId = state.route === 'shop' ? (state.currentShopId || '') : '';
    document.body.dataset.searchQuery = state.route === 'search' ? state.searchQuery : '';
    const views = document.querySelectorAll('.route');
    views.forEach(v => v.hidden = v.dataset.routeView !== state.route);
    if ((previousRoute && previousRoute !== state.route) ||
        (state.route === 'shop' && previousShopId && previousShopId !== state.currentShopId) ||
        (state.route === 'search' && previousRoute === 'search' && previousSearchQuery !== state.searchQuery)) {
      const root = document.documentElement;
      const previousBehavior = root.style.scrollBehavior;
      root.style.scrollBehavior = 'auto';
      try { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); }
      catch { window.scrollTo(0, 0); }
      root.style.scrollBehavior = previousBehavior;
    }

    $('navPeriod').textContent = state.period;

    // 隐藏/显示导航返回链接
    const homeNav = document.querySelector('.brand');
    // 各路由渲染
    if (state.route === 'home') {
      renderHome();
    } else if (state.route === 'picks') {
      renderPicks();
    } else if (state.route === 'shop') {
      renderShop();
    } else if (state.route === 'plan') {
      renderPlan();
    } else if (state.route === 'search') {
      renderSearch();
    } else if (state.route === 'favorites') {
      renderFavorites();
    } else if (state.route === 'addShop') {
      renderAddShop();
    }
  }

  // ---------- 各路由渲染 ----------
  function renderHome() {
    renderWeather();
    renderRecent();
    $('homePeriod').textContent = `${state.period}时段`;
    $('prefSummary').textContent = prefSummary();
  }
  function prefSummary() {
    const p = state.pref;
    const parts = [];
    if (p.taste !== 'any') parts.push(p.taste === 'spicy' ? '重辣' : p.taste === 'mild' ? '清淡' : '微辣');
    if (p.category !== 'any') {
      const map = { noodle: '拌粉汤', gancai: '赣菜', shuizhu: '水煮', hotpot: '火锅烤肉', xiaoguan: '家常小馆' };
      parts.push(map[p.category] || p.category);
    }
    if (p.budget > 0) parts.push(`¥${p.budget}内`);
    if (p.maxWalk > 0) parts.push(`${p.maxWalk}分步行内`);
    if (p.onlyFav) parts.push('只看收藏');
    if (p.indoorOnly) parts.push('只要室内');
    return parts.length ? parts.join(' · ') : '默认';
  }

  let searchIndex = null;
  function getSearchIndex() {
    if (searchIndex) return searchIndex;
    searchIndex = new Map();
    for (const shop of SHOPS) {
      const name = String(shop.name || '').toLowerCase();
      const cuisine = String(shop.cuisine || '').toLowerCase();
      const district = String(shop.district || '').toLowerCase();
      const station = String(shop.station || '').toLowerCase();
      const address = String(shop.address || '').toLowerCase();
      const tags = (shop.tags || []).join(' ').toLowerCase();
      const signature = String(shop.signature || '').toLowerCase();
      searchIndex.set(shop.id, { name, cuisine, district, station, address, tags, signature, all: `${name} ${cuisine} ${district} ${station} ${address} ${tags} ${signature}` });
    }
    return searchIndex;
  }
  function fillSearchFilterOptions() {
    const form = $('searchFilters');
    if (!form || form.dataset.ready === '1') return;
    const options = values => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh'))
      .map(value => `<option value="${esc(value)}">${esc(value)}</option>`).join('');
    $('searchDistrict').innerHTML = '<option value="">全部区县</option>' + options(SHOPS.map(shop => shop.district));
    $('searchCuisine').innerHTML = '<option value="">全部菜系</option>' + options(SHOPS.map(shop => shop.cuisine));
    $('searchStation').innerHTML = '<option value="">全部站点</option>' + options(SHOPS.map(shop => shop.station));
    $('searchSource').innerHTML = '<option value="">全部来源</option>' + options(SHOPS.map(shop => shop.sourceLabel || '公开页面'));
    form.dataset.ready = '1';
  }
  function searchShops(query) {
    const words = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
    const filters = state.searchFilters;
    const index = getSearchIndex();
    const scored = [];
    for (const shop of SHOPS) {
      if (filters.district && shop.district !== filters.district) continue;
      if (filters.cuisine && shop.cuisine !== filters.cuisine) continue;
      if (filters.station && shop.station !== filters.station) continue;
      if (filters.source && (shop.sourceLabel || '公开页面') !== filters.source) continue;
      if (filters.minRating > 0 && (!Number.isFinite(shop.rating) || shop.rating < filters.minRating)) continue;
      if (filters.maxCost > 0 && (!Number.isFinite(shop.cost) || shop.cost > filters.maxCost)) continue;
      if (filters.excludeReview && (shop.confidence === 'medium' || shop.confidence === 'low')) continue;
      const entry = index.get(shop.id);
      if (!entry || !words.every(word => entry.all.includes(word))) continue;
      let score = 0;
      for (const word of words) {
        if (entry.name === word) score += 120;
        else if (entry.name.startsWith(word)) score += 80;
        else if (entry.name.includes(word)) score += 55;
        if (entry.cuisine.includes(word)) score += 30;
        if (entry.district.includes(word) || entry.station.includes(word)) score += 22;
        if (entry.address.includes(word)) score += 15;
        if (entry.tags.includes(word) || entry.signature.includes(word)) score += 10;
      }
      if (favorites.has(shop.id)) score += 5;
      scored.push({ shop, score });
    }
    const byName = (a, b) => a.shop.name.localeCompare(b.shop.name, 'zh') || a.shop.id.localeCompare(b.shop.id);
    if (state.searchSort === 'rating') {
      scored.sort((a, b) => {
        const ar = Number.isFinite(a.shop.rating), br = Number.isFinite(b.shop.rating);
        return Number(br) - Number(ar) || (br ? b.shop.rating : 0) - (ar ? a.shop.rating : 0) || b.score - a.score || byName(a, b);
      });
    } else if (state.searchSort === 'cost') {
      scored.sort((a, b) => {
        const ac = Number.isFinite(a.shop.cost), bc = Number.isFinite(b.shop.cost);
        return Number(bc) - Number(ac) || (ac ? a.shop.cost : Infinity) - (bc ? b.shop.cost : Infinity) || b.score - a.score || byName(a, b);
      });
    } else if (state.searchSort === 'distance') {
      scored.sort((a, b) => distanceMetersToShop(a.shop, state.viewLoc) - distanceMetersToShop(b.shop, state.viewLoc) || b.score - a.score || byName(a, b));
    } else {
      scored.sort((a, b) => b.score - a.score || a.shop.walk - b.shop.walk || byName(a, b));
    }
    return { list: scored.map(item => item.shop), total: scored.length };
  }
  function searchCard(shop, index, options = {}) {
    const isFav = favorites.has(shop.id);
    const selectable = options.selectable === true;
    const selected = selectable && state.favoriteCandidates.has(shop.id);
    const viewWalk = shopWalkFromView(shop);
    return `
      <article class="pick-card search-card" data-search-id="${esc(shop.id)}">
        <div class="pick-top">
          <span class="pick-rank" aria-hidden="true">${String(index + 1).padStart(2, '0')}</span>
          <div class="pick-tags">
            <span class="tag">${esc(shop.cuisine)}</span>
            <span class="tag tag-district">${esc(shop.district)}</span>
            ${shop.sourceLabel === '用户补录' ? '<span class="tag tag-user">用户补录</span>' : ''}
          </div>
        </div>
        <h3 class="pick-title">${esc(shop.name)}</h3>
        <p class="pick-summary">${esc(shop.summary || shop.note || '')}</p>
        <div class="pick-meta">
          <span>${state.viewLoc ? (viewWalk == null ? '📍 距离待确认' : `📍 距你约 ${viewWalk} 分`) : `📍 ${esc(shop.station)} · 步行 ${shop.walk} 分`}</span>
          ${Number.isFinite(shop.rating) ? `<span class="pick-rating">⭐ ${shop.rating.toFixed(1)}</span>` : ''}
          <span>💰 ${esc(costText(shop))}</span>
          <span>🕒 ${esc(hoursLabel(shop))}</span>
          <span class="shop-status${shop.businessStatus === 'unverified' ? ' is-unknown' : ''}">${esc(statusText(shop, true))}</span>
        </div>
        <div class="pick-vibe">${(shop.vibe || []).slice(0, 3).map(v => `<span>${esc(v)}</span>`).join('')}</div>
        <div class="pick-bottom">
          <p class="search-address">${esc(shop.address || '')}</p>
          <div class="pick-btns">
            ${selectable ? `<label class="candidate-check"><input type="checkbox" data-candidate="${esc(shop.id)}"${selected ? ' checked' : ''}> 约饭候选</label>` : ''}
            <button class="pick-fav${isFav ? ' is-fav' : ''}" data-fav="${esc(shop.id)}" type="button" aria-pressed="${isFav}" aria-label="收藏 ${esc(shop.name)}">♥</button>
            <a class="pick-detail" href="#shop/${esc(shop.id)}">看详情 →</a>
          </div>
        </div>
      </article>`;
  }
  function renderSearchSortBar(total) {
    const bar = $('searchSortBar');
    if (!bar) return;
    if (!state.viewLoc) { bar.hidden = true; bar.innerHTML = ''; return; }
    bar.hidden = false;
    const dist = state.searchSort === 'distance';
    bar.innerHTML =
      `<span class="loc-chip">📍 浏览位置：${esc(state.viewLoc.name)}${total ? ` · ${total} 家` : ''}</span>`
      + `<span class="sort-seg">`
      + `<button type="button" class="seg-btn${!dist ? ' active' : ''}" data-sort="score">综合</button>`
      + `<button type="button" class="seg-btn${dist ? ' active' : ''}" data-sort="distance">离我最近</button>`
      + `</span>`
      + `<button type="button" class="loc-banner-btn" data-loc-act="switch">切换位置</button>`;
  }
  function renderSearch() {
    fillSearchFilterOptions();
    const input = $('searchInput');
    if (input && input.value !== state.searchQuery) input.value = state.searchQuery;
    const form = $('searchFilters');
    if (form) {
      for (const [key, value] of Object.entries(state.searchFilters)) {
        const control = form.elements[key];
        if (!control) continue;
        if (control.type === 'checkbox') control.checked = value;
        else control.value = String(value);
      }
      form.elements.sort.value = state.searchSort;
    }
    const { list, total } = searchShops(state.searchQuery);
    const shown = Math.min(total, state.searchLimit);
    const count = $('searchCount');
    if (count) count.textContent = total ? `共 ${total} 家 / 已显示 ${shown} 家` : '没有找到符合当前条件的门店';
    renderSearchSortBar(total);
    const grid = $('searchGrid');
    if (!grid) return;
    grid.innerHTML = list.length
      ? list.slice(0, shown).map((shop, index) => searchCard(shop, index)).join('')
      : `<div class="empty-state"><p>换个关键词或重置筛选再试试，也可以把知道的店补录进来。</p><button class="btn ghost small" type="button" data-search-reset>重置筛选</button> <a class="btn primary small" href="#add-shop">+ 补录门店</a></div>`;
    const more = $('searchMore');
    more.hidden = shown >= total;
    more.textContent = `再加载 ${Math.min(40, total - shown)} 家`;
  }
  function resetSearchFilters() {
    state.searchFilters = { district: '', cuisine: '', station: '', minRating: 0, maxCost: 0, source: '', excludeReview: false };
    state.searchSort = 'score';
    state.searchLimit = 40;
    renderSearch();
  }
  function favoriteShops() {
    return SHOPS.filter(shop => favorites.has(shop.id));
  }
  function renderFavorites() {
    const list = favoriteShops();
    for (const id of state.favoriteCandidates) if (!favorites.has(id)) state.favoriteCandidates.delete(id);
    $('favoriteCount').textContent = `${list.length} 家`;
    $('favoriteSelectedCount').textContent = String(state.favoriteCandidates.size);
    $('favoriteToPlan').disabled = !state.favoriteCandidates.size;
    $('favoriteToolbar').hidden = !list.length;
    $('favoritesGrid').innerHTML = list.length
      ? list.map((shop, index) => searchCard(shop, index, { selectable: true })).join('')
      : `<div class="empty-state"><p>还没有收藏门店。去搜索或推荐列表点一下 ♥，常去的店就会出现在这里。</p><a class="btn primary small" href="#search">浏览全部门店</a></div>`;
  }
  function shopShareLink(id) {
    return `${location.origin}${location.pathname}${location.search}#shop/${id}`;
  }
  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {}
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    let copied = false;
    try { copied = document.execCommand('copy'); } catch {}
    document.body.removeChild(area);
    return copied;
  }
  async function shareOrCopy(title, text, successMessage = '已复制') {
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text });
        toast('分享完成');
        return true;
      } catch (error) {
        if (error && error.name === 'AbortError') return false;
      }
    }
    if (await copyText(text)) {
      toast(successMessage);
      return true;
    }
    window.prompt(`复制下面的${title}：`, text);
    return false;
  }
  async function shareFavoriteList() {
    const list = favoriteShops();
    if (!list.length) return toast('还没有可分享的收藏门店');
    const text = `我的南昌收藏清单（${list.length} 家）\n\n${list.map((shop, index) => `${index + 1}. ${shop.name}\n${shop.address || '地址待确认'}\n${shopShareLink(shop.id)}`).join('\n\n')}`;
    await shareOrCopy('收藏清单', text, '收藏清单已复制，内含每店详情链接');
  }
  function recordRecent(id) {
    if (!SHOPS.some(shop => shop.id === id)) return;
    recentViewed = [{ id, at: Date.now() }].concat(recentViewed.filter(item => item.id !== id)).slice(0, 20);
    writeStore(RECENT_KEY, recentViewed);
  }
  function renderRecent() {
    const section = $('recentSection');
    if (!section) return;
    const list = recentViewed.map(item => ({ item, shop: SHOPS.find(shop => shop.id === item.id) })).filter(entry => entry.shop).slice(0, 8);
    section.hidden = !list.length;
    $('recentList').innerHTML = list.map(({ item, shop }) => `
      <a class="recent-card" href="#shop/${esc(shop.id)}">
        <span class="recent-card-top"><span class="tag">${esc(shop.cuisine)}</span><time>${new Date(item.at).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' })}</time></span>
        <strong>${esc(shop.name)}</strong>
        <span>${esc(shop.station)}站 · ${esc(costText(shop))}</span>
      </a>`).join('');
  }
  function closeCorrection() {
    const modal = $('correctionModal');
    if (modal) modal.hidden = true;
  }
  function shopCorrections(id) {
    return Array.isArray(corrections[id]) ? corrections[id] : [];
  }
  function renderCorrectionList() {
    const form = $('correctionForm');
    const box = $('correctionList');
    if (!form || !box) return;
    const shop = SHOPS.find(item => item.id === form.dataset.shopId);
    const list = shopCorrections(form.dataset.shopId);
    box.innerHTML = list.length ? `<h4>本机已保存 ${list.length} 条</h4>${list.map(item => `
      <article class="correction-item">
        <div><span class="tag">${esc(item.type)}</span><time>${new Date(item.at).toLocaleString('zh-CN')}</time></div>
        <p>${esc(item.detail)}</p>
        <div class="correction-actions">
          <button class="btn ghost small" type="button" data-copy-correction="${esc(item.id)}">复制</button>
          <button class="btn ghost small danger" type="button" data-delete-correction="${esc(item.id)}">删除</button>
        </div>
      </article>`).join('')}` : '<p class="correction-empty">这家门店还没有本机纠错记录。</p>';
    box.dataset.shopName = shop ? shop.name : '';
  }
  function openCorrection(id) {
    const shop = SHOPS.find(item => item.id === id);
    const modal = $('correctionModal');
    const form = $('correctionForm');
    if (!shop || !modal || !form) return;
    form.reset();
    form.dataset.shopId = id;
    $('correctionTitle').textContent = `纠错 · ${shop.name}`;
    renderCorrectionList();
    modal.hidden = false;
    setTimeout(() => form.elements.detail.focus(), 50);
  }
  function saveCorrection(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const shop = SHOPS.find(item => item.id === form.dataset.shopId);
    const type = String(form.elements.type.value || '');
    const detail = String(form.elements.detail.value || '').trim().slice(0, 500);
    if (!shop) return toast('门店不存在，无法保存纠错');
    if (!['停业', '地址', '电话', '营业时间', '人均', '其他'].includes(type)) return toast('请选择有效的纠错类型');
    if (!detail) return toast('请填写正确信息或说明');
    const item = { id: `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, type, detail, at: Date.now() };
    corrections[shop.id] = [item].concat(shopCorrections(shop.id)).slice(0, 50);
    writeStore(CORRECTIONS_KEY, corrections);
    form.elements.detail.value = '';
    renderCorrectionList();
    toast('已保存到当前浏览器，未上传');
  }
  async function copyCorrection(correctionId) {
    const form = $('correctionForm');
    const shop = SHOPS.find(item => item.id === form.dataset.shopId);
    const item = shopCorrections(form.dataset.shopId).find(entry => entry.id === correctionId);
    if (!shop || !item) return;
    const text = `门店纠错（仅本机记录）\n门店：${shop.name}\n类型：${item.type}\n说明：${item.detail}\n${shopShareLink(shop.id)}`;
    if (await copyText(text)) toast('已复制，请自行发送给维护者，未自动提交', 3200);
    else window.prompt('请手动复制纠错内容；未自动提交', text);
  }
  function deleteCorrection(correctionId) {
    const form = $('correctionForm');
    const id = form.dataset.shopId;
    corrections[id] = shopCorrections(id).filter(item => item.id !== correctionId);
    if (!corrections[id].length) delete corrections[id];
    writeStore(CORRECTIONS_KEY, corrections);
    renderCorrectionList();
    toast('本机纠错记录已删除');
  }

  function renderAddShop() {
    const list = $('addShopStations');
    if (list && !list.children.length) {
      list.innerHTML = STATION_NAMES.map(name => `<option value="${esc(name)}"></option>`).join('');
    }
  }
  function addUserShop(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const name = String(form.elements.name.value || '').trim().slice(0, 40);
    const area = String(form.elements.area.value || '').trim().slice(0, 20);
    const address = String(form.elements.address.value || '').trim().slice(0, 80);
    const station = String(form.elements.station.value || '').trim();
    const cuisine = String(form.elements.cuisine.value || '').trim().slice(0, 20) || '中餐 · 家常';
    const signature = String(form.elements.signature.value || '').trim().slice(0, 40);
    const note = String(form.elements.note.value || '').trim().slice(0, 120);
    const phone = normalizePhone(form.elements.phone.value);
    const rawPhone = String(form.elements.phone.value || '').trim();
    const rawHours = String(form.elements.hours.value || '').trim().slice(0, 30);
    const hourParts = rawHours.split(/[,，]/).map(part => part.trim()).filter(Boolean);
    const parsedHours = parseOpenRanges(rawHours);
    const hours = parsedHours.length ? hourParts.join(',') : '10:30-21:30';
    const cost = Number(form.elements.cost.value);
    const walk = Number(form.elements.walk.value);
    if (!name || !area || !address) return toast('请先填写店名、商圈和地址');
    if (rawPhone && !phone) return toast('电话格式不对，请填 11 位手机号或 0791 开头座机');
    if (rawHours && parsedHours.length !== hourParts.length) return toast('营业时间格式应为 10:30-21:30，可逗号分隔多时段');
    if (!STATION_NAMES.includes(station)) return toast('最近地铁站没选对，请从下拉列表选择');
    const now = new Date();
    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const shop = {
      id: `user-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      cuisine,
      district: area,
      station,
      walk: Number.isFinite(walk) && walk > 0 ? Math.min(60, Math.round(walk)) : 5,
      cost: Number.isFinite(cost) && cost > 0 ? Math.min(9999, Math.round(cost)) : null,
      costEstimated: false,
      businessStatus: 'unverified',
      businessStatusText: '用户补录 · 营业状态待确认',
      hoursText: `${formatHours(hours)}（用户补录，未核实）`,
      openHours: hours,
      hoursEstimated: true,
      hoursSource: '用户补录，未核实',
      phone,
      meals: ['午餐', '晚餐'],
      spicy: 1,
      tags: ['用户补录', area, cuisine.split(' · ')[0]],
      indoor: true,
      signature: signature || '以门店当日菜单为准',
      address: address.startsWith('南昌') ? address : `南昌市${address}`,
      note,
      source: '#add-shop',
      sourceLabel: '用户补录',
      confidence: 'low',
      summary: `${area}的${cuisine}店，由用户补录。地址为${address.startsWith('南昌') ? address : '南昌市' + address}，离${station}站约${Number.isFinite(walk) && walk > 0 ? Math.round(walk) : 5}分钟，参考营业时间 ${formatHours(hours)}。信息未经平台核实，人均和营业状态以现场为准。`,
      vibe: [area, cuisine.split(' · ')[0], '用户补录'],
      crowdFor: ['朋友聚餐', '随便吃吃'],
      dataUpdated: date,
      nextPlannedRefresh: date,
    };
    SHOPS.push(shop);
    searchIndex = null;
    if ($('searchFilters')) $('searchFilters').dataset.ready = '0';
    state.picks = [];
    state.picksContext = '';
    const saved = readLocal(USER_SHOPS_KEY, []);
    writeStore(USER_SHOPS_KEY, (Array.isArray(saved) ? saved : []).concat(shop));
    updateShopCounts();
    form.reset();
    toast('门店已补录，正在打开详情');
    state.shopReturn = 'home';
    location.hash = `#shop/${shop.id}`;
  }

  function renderPicksLocChip() {
    const chip = $('picksLocChip');
    if (!chip) return;
    if (!state.viewLoc) { chip.hidden = true; chip.innerHTML = ''; return; }
    chip.hidden = false;
    chip.innerHTML = `<span class="loc-chip">📍 浏览位置：${esc(state.viewLoc.name)}</span><button type="button" class="loc-banner-btn" data-loc-act="switch">切换</button>`;
  }
  function renderPicks() {
    renderWeather();
    renderPicksLocChip();
    $('pickCount').textContent = state.picks.length;
    $('pickReason').textContent = state.pickReason || '';
    $('picksGrid').innerHTML = state.picks.length
      ? state.picks.map((entry, index) => {
          const shop = entry.shop;
          const isFav = favorites.has(shop.id);
          return `
            <article class="pick-card" data-pick="${index}" tabindex="0">
              <div class="pick-top">
                <span class="pick-rank" aria-hidden="true">0${index + 1}</span>
                <div class="pick-tags">
                  <span class="tag">${esc(shop.cuisine)}</span>
                  <span class="tag tag-district">${esc(shop.district)}</span>
                  ${shop.confidence === 'medium' || shop.confidence === 'low' ? '<span class="tag tag-review">位置待复核</span>' : ''}
                  ${shop.sourceLabel === '用户补录' ? '<span class="tag tag-user">用户补录</span>' : ''}
                </div>
              </div>
              <h3 class="pick-title">${esc(shop.name)}</h3>
              <p class="pick-summary">${esc(shop.summary || shop.note || '')}</p>
              <div class="pick-meta">
                <span>🍜 ${esc(shop.signature || '')}</span>
                <span>${state.viewLoc ? `📍 距你约 ${shopWalkFromView(shop)} 分` : `🚶 ${shop.walk} 分`}</span>
                ${Number.isFinite(shop.rating) ? `<span class="pick-rating">⭐ ${shop.rating.toFixed(1)}</span>` : ''}
                <span>💰 ${esc(costText(shop))}</span>
                <span>🕒 ${esc(hoursLabel(shop))}</span>
                <span class="shop-status${shop.businessStatus === 'unverified' ? ' is-unknown' : ''}">${esc(statusText(shop, true))}</span>
              </div>
              <div class="pick-vibe">${shop.vibe.map(v => `<span>${esc(v)}</span>`).join('')}</div>
              <div class="pick-bottom">
                <div class="pick-reasons">${entry.reasons.map(r => `<span>${esc(r)}</span>`).join('')}</div>
                <div class="pick-btns">
                  <button class="pick-fav${isFav ? ' is-fav' : ''}" data-fav="${shop.id}" type="button" aria-pressed="${isFav}" aria-label="收藏 ${esc(shop.name)}">
                    ♥${isFav ? '' : ''}
                  </button>
                  <a class="pick-detail" href="#shop/${shop.id}">看详情 →</a>
                </div>
              </div>
            </article>`;
        }).join('')
      : `<div class="empty-state"><p>没有找到符合条件的门店。试试放宽更多选项。</p></div>`;
  }

  function renderShop() {
    const shop = SHOPS.find(s => s.id === state.currentShopId);
    if (!shop) {
      $('shopTitle').textContent = '门店详情';
      $('shopBackLink').href = '#home';
      $('shopBackLink').textContent = '← 回首页';
      $('shopDetail').innerHTML = `<div class="empty-state"><p>这家店找不到了。<a href="#home">回首页</a></p></div>`;
      return;
    }
    if (state.recentOpenId !== shop.id) {
      recordRecent(shop.id);
      state.recentOpenId = shop.id;
    }
    const isFav = favorites.has(shop.id);
    const picked = picks[shop.id]?.count || 0;
    const isRandomShop = state.randomShop && state.randomShop.shop.id === shop.id;
    $('shopTitle').textContent = shop.name;
    const backToPicks = !isRandomShop && state.shopReturn === 'picks' && state.picks.length;
    const backToSearch = !isRandomShop && state.shopReturn === 'search';
    const backToFavorites = !isRandomShop && state.shopReturn === 'favorites';
    const backToPlan = !isRandomShop && state.shopReturn === 'plan';
    $('shopBackLink').href = backToPlan ? '#plan' : backToSearch ? `#search?q=${encodeURIComponent(state.searchQuery)}` : backToFavorites ? '#favorites' : backToPicks ? '#picks' : '#home';
    $('shopBackLink').textContent = isRandomShop ? '← 回首页' : backToPlan ? '← 返回规划' : backToSearch ? '← 返回搜索' : backToFavorites ? '← 返回收藏' : backToPicks ? '← 返回候选' : '← 回首页';

    $('shopDetail').innerHTML = `
      <div class="shop-header">
        <div class="shop-tags">
          <span class="tag shop-cuisine">${esc(shop.cuisine)}</span>
          <span class="tag tag-district">${esc(shop.district)}</span>
          ${shop.confidence === 'medium' || shop.confidence === 'low' ? '<span class="tag tag-review">位置待复核</span>' : ''}
          ${shop.sourceLabel === '用户补录' ? '<span class="tag tag-user">用户补录</span>' : ''}
        </div>
        <button class="shop-fav${isFav ? ' is-fav' : ''}" data-fav="${shop.id}" type="button" aria-pressed="${isFav}">
          ♥ ${isFav ? '已收藏' : '收藏这家'}
        </button>
      </div>

      <h3 class="shop-name">${esc(shop.name)}</h3>

      ${shop.summary ? `<p class="shop-summary">${esc(shop.summary)}</p>` : shop.note ? `<p class="shop-summary">${esc(shop.note)}</p>` : ''}
      ${shop.sourceLabel === '用户补录' && shop.note && shop.note !== shop.summary ? `<p class="shop-summary">📝 ${esc(shop.note)}</p>` : ''}

      <div class="shop-info-grid">
        <div class="info-item info-wide">
          <span class="info-label">具体位置</span>
          <span class="info-value">${esc(shop.address || '-')}</span>
          <span class="info-note">${esc(shop.station)}站 · 步行约 ${shop.walk} 分钟 · ${mapLinks(shop)}</span>
          ${shop.lat != null && shop.lng != null ? `<span class="info-note">坐标 ${shop.lat.toFixed(5)}, ${shop.lng.toFixed(5)}</span>` : '<span class="info-note">暂无精确坐标，请用地图按店名和地址核实</span>'}
        </div>
        <div class="info-item">
          <span class="info-label">营业时间</span>
          <span class="info-value${shop.hoursEstimated ? ' status-unverified' : ''}">${esc(hoursLabel(shop))}</span>
          <span class="info-note">${shop.hoursEstimated
            ? (shop.sourceLabel === '用户补录' ? '用户补录的时段，未核实，出发前请电话或地图确认' : '参考时段，未获取门店实时公告，出发前请电话或地图确认')
            : `来源：${esc(shop.hoursSource || '公开信息')}`}</span>
        </div>
        <div class="info-item">
          <span class="info-label">营业状态</span>
          <span class="info-value${shop.businessStatus === 'unverified' ? ' status-unverified' : ''}">${esc(statusText(shop))}</span>
        </div>
        <div class="info-item">
          <span class="info-label">联系电话</span>
          <span class="info-value">${shop.phone ? `<a href="tel:${esc(shop.phone)}">${esc(shop.phone)}</a>` : '暂未收录，可在地图页查看'}</span>
        </div>
        <div class="info-item">
          <span class="info-label">招牌菜</span>
          <span class="info-value">${esc(shop.signature || '-')}</span>
        </div>
        <div class="info-item">
          <span class="info-label">参考人均</span>
          <span class="info-value">${esc(costText(shop))}</span>
          ${shop.costEstimated ? '<span class="info-note">按公开分类估算，非实时报价</span>' : ''}
        </div>
        <div class="info-item">
          <span class="info-label">最近地铁</span>
          <span class="info-value">${esc(shop.station)} · 步行 ${shop.walk} 分</span>
        </div>
        <div class="info-item">
          <span class="info-label">推荐餐段</span>
          <span class="info-value">${shop.meals.map(esc).join(' · ')}</span>
        </div>
        <div class="info-item">
          <span class="info-label">适合</span>
          <span class="info-value">${shop.crowdFor.length ? shop.crowdFor.map(esc).join(' · ') : '—'}</span>
        </div>
      </div>

      ${shop.vibe.length ? `<div class="shop-vibe">${shop.vibe.map(v => `<span>${esc(v)}</span>`).join('')}</div>` : ''}

      <div class="shop-actions shop-tools">
        <button class="btn primary" id="shopShare" type="button">分享门店</button>
        <button class="btn ghost" id="shopCandidate" type="button">加入约饭候选</button>
        <button class="btn ghost" id="shopCorrection" type="button">信息纠错${shopCorrections(shop.id).length ? ` (${shopCorrections(shop.id).length})` : ''}</button>
      </div>

      ${isRandomShop
        ? `<div class="shop-actions">
            <button class="btn primary" id="shopRandomAgain">🎲 再来一家</button>
            ${state.picks.length ? '<a class="btn ghost" href="#picks">看完整候选列表</a>' : ''}
          </div>`
        : `<div class="shop-actions">
            ${state.shopReturn === 'picks' && state.picks.length ? `<a class="btn ghost" href="#picks">← 回到候选列表</a>` : ''}
            <a class="btn ghost" href="#home">回首页</a>
          </div>`}

      <div class="shop-sources">
        <p class="shop-source-head">${shop.sourceLabel === '用户补录' ? '📌 信息来源' : '📌 信息来源（可点击查看多平台评价）'}</p>
        <div class="source-links">
          ${shop.sourceLabel === '用户补录'
            ? '<span class="source-local">用户本机补录，无外部来源；位置、营业时间请以现场为准</span>'
            : `<a href="${esc(shop.source)}" target="_blank" rel="noopener noreferrer">价格与门店 · ${esc(shop.sourceLabel || '公开页面')}</a>`}
          ${shop.mapSource ? `<a href="${esc(shop.mapSource)}" target="_blank" rel="noopener noreferrer">地图核实 · 门店位置</a>` : ''}
        </div>
        <p class="shop-update">门店数据更新于 ${shop.dataUpdated} · 下次计划刷新 ${shop.nextPlannedRefresh}</p>
      </div>

      ${picked > 0 ? `<p class="shop-picked">你已选过这家 <b>${picked}</b> 次</p>` : ''}
    `;
  }

  // 浏览位置条：选了位置 → 显示当前位置 + 切换/清除；外地未选 → 提示选南昌位置
  const OUT_OF_NC_DISMISS_KEY = 'nc-out-of-nc-dismissed';
  function renderLocBanner() {
    const banner = $('locBanner');
    if (!banner) return;
    if (state.viewLoc) {
      banner.hidden = false;
      banner.classList.add('is-ready');
      banner.innerHTML =
        `<span class="loc-banner-text">📍 正在以「${esc(state.viewLoc.name)}」的位置浏览 · 步行到站约 ${state.viewLoc.walk} 分钟</span>`
        + `<span class="loc-banner-actions">`
        + `<button type="button" class="loc-banner-btn" data-loc-act="switch">切换位置</button>`
        + `<button type="button" class="loc-banner-btn" data-loc-act="clear">清除</button>`
        + `</span>`;
      return;
    }
    banner.classList.remove('is-ready');
    const dismissed = sessionStorage.getItem(OUT_OF_NC_DISMISS_KEY) === '1';
    const showHint = !!(state.geo && state.geo.outOfNanchang && !dismissed);
    banner.hidden = !showHint;
    if (showHint) {
      banner.innerHTML =
        `<span class="loc-banner-text">你当前在南昌以外，定位与路线仅供参考。选一个南昌位置，即可按距离浏览并完整规划路线。</span>`
        + `<span class="loc-banner-actions">`
        + `<button type="button" class="loc-banner-btn primary" data-loc-act="pick">选南昌位置浏览</button>`
        + `<button type="button" class="loc-banner-btn" data-loc-act="dismiss">知道了</button>`
        + `</span>`;
    }
  }
  // 兼容既有调用点
  const renderOutOfNcBanner = renderLocBanner;

  function openLocModal() {
    const modal = $('locModal'); if (!modal) return;
    modal.hidden = false;
    renderLocList($('locSearchInput') ? $('locSearchInput').value : '');
    setTimeout(() => { const i = $('locSearchInput'); if (i) i.focus(); }, 50);
  }
  function closeLocModal() { const modal = $('locModal'); if (modal) modal.hidden = true; }
  function renderLocList(filter) {
    const box = $('locStationList'); if (!box) return;
    const q = String(filter || '').trim().toLowerCase();
    const html = LINES.map(line => {
      const matched = line.stations.filter(s => !q || s.name.toLowerCase().includes(q) || line.name.toLowerCase().includes(q));
      if (!matched.length) return '';
      return `<div class="loc-line-group"><p class="loc-line-name">${esc(line.name)}</p>`
        + `<div class="loc-station-grid">${matched.map(s => `<button type="button" class="loc-station-btn" data-station="${esc(s.name)}">${esc(s.name)}</button>`).join('')}</div></div>`;
    }).join('');
    box.innerHTML = html || `<p class="loc-empty">没有匹配的地铁站，换个词试试。</p>`;
  }
  function setViewLoc(stationName) {
    const st = STATIONS.get(stationName);
    if (!st) { toast('找不到这个站'); return; }
    state.viewLoc = { name: st.name, lat: st.lat, lng: st.lng, station: st.name, walk: 5 };
    writeStore(VIEW_LOC_KEY, state.viewLoc);
    if (state.geo && state.geo.outOfNanchang) state.geo = null;
    closeLocModal();
    toast(`已设为浏览位置：${st.name}`);
    refreshAfterLocChange();
  }
  function clearViewLoc() {
    state.viewLoc = null;
    try { localStorage.removeItem(VIEW_LOC_KEY); } catch {}
    toast('已清除浏览位置');
    refreshAfterLocChange();
  }
  function refreshAfterLocChange() {
    renderLocBanner();
    if (state.route === 'search') renderSearch();
    else if (state.route === 'picks') { state.picksContext = ''; doQuickPick(false); }
    else if (state.route === 'plan') { clearPlanResults(); renderPlan(); }
    else renderRoute();
  }

  // ---------- 新手引导 ----------
  const guideState = { step: 0, total: 4 };
  let guideReturnFocus = null;
  function renderGuideStep() {
    const modal = $('guideModal'); if (!modal) return;
    const { step, total } = guideState;
    modal.querySelectorAll('.guide-step').forEach(el => { el.hidden = Number(el.dataset.step) !== step; });
    modal.querySelectorAll('.guide-dot').forEach(el => { el.classList.toggle('is-active', Number(el.dataset.dot) === step); });
    if ($('guideCounter')) $('guideCounter').textContent = `${step + 1} / ${total}`;
    if ($('guidePrev')) $('guidePrev').disabled = step === 0;
    const last = step === total - 1;
    if ($('guideNext')) $('guideNext').hidden = last;
    if ($('guideDone')) $('guideDone').hidden = !last;
  }
  function openGuide() {
    const modal = $('guideModal'); if (!modal) return;
    guideReturnFocus = document.activeElement;
    guideState.step = 0;
    renderGuideStep();
    modal.hidden = false;
    setTimeout(() => { const n = $('guideNext'); if (n) n.focus(); }, 60);
  }
  function closeGuide(markSeen = true) {
    const modal = $('guideModal'); if (!modal) return;
    modal.hidden = true;
    if (markSeen) writeStore(GUIDE_KEY, { seen: true });
    if (guideReturnFocus && guideReturnFocus.focus) { try { guideReturnFocus.focus(); } catch {} }
  }
  function goStep(delta) {
    guideState.step = Math.min(guideState.total - 1, Math.max(0, guideState.step + delta));
    renderGuideStep();
  }
  function finishGuide() {
    closeGuide(true);
    toast('已开始，随便点一个试试 🍜');
  }

  // 把默认“我”的出发站同步到当前生效位置：真实定位（南昌内）优先，其次浏览位置
  function syncSelfDinerFromLoc() {
    const self = state.diners.find(d => d.self);
    if (!self) return;
    if (state.geo && !state.geo.outOfNanchang) return; // 真实定位优先，不动
    if (state.viewLoc) {
      self.start = state.viewLoc.station;
      self.geo = { walkMinutes: state.viewLoc.walk, source: 'view' };
    } else if (self.geo && self.geo.source === 'view') {
      self.geo = null;
      if (!STATION_NAMES.includes(self.start)) self.start = '八一馆';
    }
  }
  function renderPlan() {
    if (!$('diners')) return;
    // 没填名单时，预填一个默认的方便快速体验
    if (!state.diners.length) {
      state.diners.push({ id: ++seq, name: '我', start: '八一馆', earliest: defaultEarliest(), budget: state.dinerBudget, diet: '', color: PALETTE[0], self: true });
    }
    syncSelfDinerFromLoc();
    renderDiners();
    fillStationOptions();
    renderLocBanner();
    renderVotePanel();
    if (state.planCards.length) {
      planRenderResults(state.planCards);
      const head = $('planResultsHead');
      if (head) head.hidden = false;
    }
  }
  function renderDiners() {
    const el = $('diners'); if (!el) return;
    el.innerHTML = state.diners.map(d => `
      <article class="diner${d.self ? ' is-self' : ''}" style="--c:${d.color}">
        <div class="diner-top">
          <span class="avatar" aria-hidden="true">${esc(d.name.slice(0, 1))}</span>
          <span class="diner-name">${esc(d.name)}</span>
          ${d.self && d.geo ? `<span class="self-badge">${d.geo.source === 'view' ? '浏览位置' : '实时定位'}</span>` : ''}
          <button class="diner-remove" type="button" data-remove="${d.id}">移除</button>
        </div>
        <dl class="diner-facts">
          <div><dt>🚇 出发站</dt><dd>${esc(d.start)}</dd></div>
          <div><dt>🕕 最早</dt><dd>${esc(d.earliest)}</dd></div>
          <div><dt>💰 预算</dt><dd class="cost">¥${d.budget}</dd></div>
        </dl>
      </article>
    `).join('');
  }
  function fillStationOptions() {
    const dl = $('stationOptions'); if (!dl) return;
    dl.innerHTML = STATION_NAMES.map(n => `<option value="${esc(n)}">`).join('');
  }

  // ---------- 多人规划（#plan）核心逻辑 ----------
  function planBuildCards() {
    if (!state.diners.length) return [];
    const budget = Math.min(...state.diners.map(d => d.budget));
    const lockedShop = state.lockedShopId ? SHOPS.find(shop => shop.id === state.lockedShopId) : null;
    const candidatePool = state.candidateIds.map(id => SHOPS.find(shop => shop.id === id)).filter(Boolean);
    // 锁定后只算最终门店；未锁定但有候选时只在候选中规划，避免万店重复计算。
    const pool = lockedShop ? [lockedShop] : candidatePool.length
      ? candidatePool.filter(shop => shop.cost == null || shop.cost <= budget)
      : SHOPS.filter(shop => shop.cost == null || shop.cost <= budget);
    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();

    const cards = [];
    for (const shop of pool) {
      const routes = state.diners.map(m => {
        const result = shortest(m.start, shop.station);
        if (!result) return null;
        let startAt = toMinutes(m.earliest);
        // 深夜填 00:30 这类时间应理解为次日；刚刚过去的出发时间则按现在出发。
        if (startAt < nowMins - 120) startAt += 1440;
        else if (startAt < nowMins) startAt = nowMins;
        const access = m.geo && Number.isFinite(m.geo.walkMinutes) ? Math.max(0, m.geo.walkMinutes) : 0;
        const total = result.minutes + shop.walk + access;
        const arrive = startAt + total;
        return { member: m, path: result.path, minutes: result.minutes, access, startAt, total, arrive, steps: (access ? [`步行到${m.start}站约 ${access} 分钟`] : []).concat(rideSteps(result.path), `步行约 ${shop.walk} 分钟到店`) };
      }).filter(Boolean);
      if (!routes.length) continue;
      const latest = Math.max(...routes.map(r => r.arrive));
      const open = shopOpenAt(shop, latest);
      // 只有公开登记的营业时间才作为硬约束；按品类估算的时间只提示，不直接排除门店。
      const hoursState = open === true ? 'open'
        : open === false ? (shop.hoursEstimated ? 'estimatedClosed' : 'closed')
        : 'unknown';
      cards.push({ shop, routes, latest, open, hoursState, hoursKnown: parseOpenRanges(shop.openHours).length > 0 });
    }
    // 先按是否处于营业时段，再按全部到齐时间；营业时间未知的门店保持中性，不因来源降权。
    const rank = c => c.hoursState === 'closed' ? 3 : c.hoursState === 'estimatedClosed' ? 2 : c.hoursState === 'unknown' ? 1 : 0;
    cards.sort((a, b) => rank(a) - rank(b) || a.latest - b.latest);
    return cards;
  }
  function clearPlanResults() {
    state.planCards = [];
    const grid = $('resultGrid');
    if (grid) grid.innerHTML = '';
    const head = $('planResultsHead');
    if (head) head.hidden = true;
  }
  function planRenderResults(cards) {
    const grid = $('resultGrid'); if (!grid) return;
    if (!cards.length) {
      grid.innerHTML = `<div class="empty-state"><p>没有符合预算、路线和营业时段的餐厅。试试放宽预算或换个出发站。</p></div>`;
      return;
    }
    const startVote = $('startVoteTop');
    if (startVote) startVote.textContent = `用 Top ${Math.min(6, cards.length)} 发起投票`;
    grid.innerHTML = cards.slice(0, 6).map((card, idx) => {
      const shop = card.shop;
      const isFav = favorites.has(shop.id);
      return `
        <article class="pick-card">
          <div class="pick-top">
            <span class="pick-rank" aria-hidden="true">0${idx + 1}</span>
            <div class="pick-tags">
              <span class="tag">${esc(shop.cuisine)}</span>
              <span class="tag tag-district">${esc(shop.district)}</span>
            </div>
          </div>
          <h3 class="pick-title">${esc(shop.name)}</h3>
          <p class="plan-arrive">预计 <b>${clockDay(card.latest)}</b> 全部到齐</p>
          <p class="plan-hours${card.hoursState === 'closed' ? ' is-closed' : card.hoursState === 'open' ? '' : ' is-unknown'}">🕒 ${esc(hoursLabel(shop))} · ${
            card.hoursState === 'closed' ? '按公开时段已打烊'
            : card.hoursState === 'estimatedClosed' ? '按参考时段可能打烊'
            : card.hoursState === 'unknown' ? '营业时间待确认'
            : '到达时在营业时段'
          }</p>
          <ul class="plan-routes">${card.routes.map(r => `
            <li>
              <b>${esc(r.member.name)}${r.member.geo ? '(定位)' : ''}</b>
              ${esc(r.member.start)} → ${esc(shop.station)} · ${esc(clockDay(r.startAt))} 出发
              <span>${r.steps.map(esc).join(' → ')}</span>
            </li>`).join('')}
          </ul>
          <div class="pick-meta">
            <span>🍜 ${esc(shop.signature || '')}</span>
            <span>🚶 ${shop.walk} 分</span>
            <span>💰 ${esc(costText(shop))}</span>
            <span>🕒 ${esc(hoursLabel(shop))}</span>
            <span class="shop-status${shop.businessStatus === 'unverified' ? ' is-unknown' : ''}">${esc(statusText(shop, true))}</span>
          </div>
          <div class="pick-bottom">
            <div class="pick-btns">
              <button class="pick-fav${isFav ? ' is-fav' : ''}" data-fav="${shop.id}" type="button" aria-pressed="${isFav}" aria-label="收藏 ${esc(shop.name)}">♥</button>
              <a class="pick-detail" href="#shop/${shop.id}">看详情 →</a>
            </div>
          </div>
        </article>`;
    }).join('');
  }

  // ---------- 事件绑定 ----------
  function bindEvents() {
    window.addEventListener('hashchange', handleRoute);

    ['weatherRefresh', 'picksWeatherRefresh'].forEach(id => {
      const button = $(id);
      if (button) button.addEventListener('click', async () => {
        const weather = await fetchWeather(true);
        toast(weather && !weather.error
          ? (weather.stale ? '天气暂时只能用站点快照，请稍后重试' : '南昌天气已更新')
          : '天气获取失败，请稍后重试');
      });
    });

    $('quickBtn').addEventListener('click', () => { refreshPeriod(); fetchWeather(); doQuickPick(false); });
    $('randomBtn').addEventListener('click', () => { refreshPeriod(); fetchWeather(); doRandom(); });

    const runSearch = query => {
      state.searchQuery = String(query || '').trim();
      state.searchLimit = 40;
      state.route = 'search';
      hash();
    };
    $('homeSearchForm')?.addEventListener('submit', e => {
      e.preventDefault();
      runSearch($('homeSearchInput').value);
    });
    $('searchForm')?.addEventListener('submit', e => {
      e.preventDefault();
      runSearch($('searchInput').value);
    });
    $('searchFilters')?.addEventListener('change', e => {
      const control = e.target;
      if (!control.name) return;
      if (control.name === 'sort') state.searchSort = control.value;
      else if (control.name === 'excludeReview') state.searchFilters.excludeReview = control.checked;
      else if (control.name === 'minRating' || control.name === 'maxCost') state.searchFilters[control.name] = Number(control.value) || 0;
      else state.searchFilters[control.name] = control.value;
      state.searchLimit = 40;
      renderSearch();
      if (control.name === 'sort' && control.value === 'distance' && !state.viewLoc) openLocModal();
    });
    $('searchReset')?.addEventListener('click', resetSearchFilters);
    $('searchMore')?.addEventListener('click', () => {
      state.searchLimit += 40;
      renderSearch();
    });
    $('searchGrid')?.addEventListener('click', e => {
      if (e.target.closest('[data-search-reset]')) { resetSearchFilters(); return; }
      const fav = e.target.closest('[data-fav]');
      if (fav) { toggleFavorite(fav.dataset.fav); return; }
      if (e.target.closest('a')) return;
      const card = e.target.closest('[data-search-id]');
      if (card) location.hash = `#shop/${card.dataset.searchId}`;
    });
    $('favoritesGrid')?.addEventListener('click', e => {
      const fav = e.target.closest('[data-fav]');
      if (fav) { toggleFavorite(fav.dataset.fav); return; }
      if (e.target.closest('a') || e.target.closest('.candidate-check')) return;
      const card = e.target.closest('[data-search-id]');
      if (card) location.hash = `#shop/${card.dataset.searchId}`;
    });
    $('favoritesGrid')?.addEventListener('change', e => {
      const checkbox = e.target.closest('[data-candidate]');
      if (!checkbox) return;
      const id = checkbox.dataset.candidate;
      if (checkbox.checked && !state.favoriteCandidates.has(id) && state.favoriteCandidates.size >= 12) {
        checkbox.checked = false;
        toast('约饭候选最多 12 家');
        return;
      }
      if (checkbox.checked) state.favoriteCandidates.add(id);
      else state.favoriteCandidates.delete(id);
      $('favoriteSelectedCount').textContent = String(state.favoriteCandidates.size);
      $('favoriteToPlan').disabled = !state.favoriteCandidates.size;
    });
    $('favoriteToPlan')?.addEventListener('click', () => {
      if (!state.favoriteCandidates.size) return toast('先勾选至少一家收藏门店');
      addPlanCandidates([...state.favoriteCandidates]);
      state.favoriteCandidates.clear();
      state.route = 'plan';
      hash();
      startSync(state.planRoom);
    });
    $('shareFavorites')?.addEventListener('click', shareFavoriteList);
    $('clearRecentBtn')?.addEventListener('click', () => {
      recentViewed = [];
      writeStore(RECENT_KEY, recentViewed);
      renderRecent();
      toast('最近浏览已清空');
    });
    $('addShopForm')?.addEventListener('submit', addUserShop);
    $('picksRefresh').addEventListener('click', () => { refreshPeriod(); doQuickPick(true); });
    $('prefsToggle').addEventListener('click', () => {
      state.route = 'home';
      state.currentShopId = null;
      hash();
      const folding = $('prefsFolding');
      if (folding) {
        folding.open = true;
        setTimeout(() => folding.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
      }
      toast('已打开偏好设置，改完再点「今天吃啥」');
    });

    // 偏好设置（首页展开面板）
    document.querySelectorAll('#prefsFolding .pref-options').forEach(group => {
      const pref = group.dataset.pref;
      if (!pref) return;
      group.addEventListener('click', e => {
        const btn = e.target.closest('.opt');
        if (!btn) return;
        const val = pref === 'budget' || pref === 'maxWalk' ? Number(btn.dataset.value) : btn.dataset.value;
        state.pref[pref] = val;
        group.querySelectorAll('.opt').forEach(b => b.classList.toggle('on', b.dataset.value === String(btn.dataset.value)));
        writeStore(PREF_KEY, state.pref);
        renderHome();
      });
      // 初始化 active 状态
      const current = state.pref[pref];
      group.querySelectorAll('.opt').forEach(b => {
        const match = pref === 'budget' || pref === 'maxWalk' ? Number(b.dataset.value) === current : b.dataset.value === current;
        if (match) b.classList.add('on');
      });
    });
    $('onlyFavOpt').classList.toggle('on', state.pref.onlyFav);
    $('indoorOpt').classList.toggle('on', state.pref.indoorOnly);
    $('onlyFavOpt').setAttribute('aria-pressed', String(state.pref.onlyFav));
    $('indoorOpt').setAttribute('aria-pressed', String(state.pref.indoorOnly));
    $('onlyFavOpt').addEventListener('click', () => {
      state.pref.onlyFav = !state.pref.onlyFav;
      $('onlyFavOpt').classList.toggle('on', state.pref.onlyFav);
      $('onlyFavOpt').setAttribute('aria-pressed', String(state.pref.onlyFav));
      writeStore(PREF_KEY, state.pref); renderHome();
    });
    $('indoorOpt').addEventListener('click', () => {
      state.pref.indoorOnly = !state.pref.indoorOnly;
      $('indoorOpt').classList.toggle('on', state.pref.indoorOnly);
      $('indoorOpt').setAttribute('aria-pressed', String(state.pref.indoorOnly));
      writeStore(PREF_KEY, state.pref); renderHome();
    });

    // 候选列表内的收藏按钮 + 卡片跳转
    $('picksGrid').addEventListener('click', e => {
      const fav = e.target.closest('[data-fav]');
      if (fav) { toggleFavorite(fav.dataset.fav); return; }
      if (e.target.closest('a')) return;
      const card = e.target.closest('.pick-card');
      if (card) {
        const idx = Number(card.dataset.pick);
        if (!isNaN(idx) && state.picks[idx]) {
          state.shopReturn = 'picks';
          location.hash = `#shop/${state.picks[idx].shop.id}`;
        }
      }
    });

    $('picksGrid').addEventListener('keydown', e => {
      if ((e.key !== 'Enter' && e.key !== ' ') || !e.target.classList.contains('pick-card')) return;
      e.preventDefault();
      const idx = Number(e.target.dataset.pick);
      if (state.picks[idx]) {
        state.shopReturn = 'picks';
        location.hash = `#shop/${state.picks[idx].shop.id}`;
      }
    });

    // 详情页收藏、分享、候选、纠错与随机
    $('shopDetail').addEventListener('click', e => {
      const fav = e.target.closest('[data-fav]');
      const shop = SHOPS.find(item => item.id === state.currentShopId);
      if (fav) toggleFavorite(fav.dataset.fav);
      else if (e.target.id === 'shopRandomAgain') doRandomAgain();
      else if (e.target.id === 'shopShare' && shop) {
        shareOrCopy('门店信息', `${shop.name}\n${shop.address || '地址待确认'}\n${shopShareLink(shop.id)}`, '门店信息和详情链接已复制');
      } else if (e.target.id === 'shopCandidate' && shop) {
        addPlanCandidates([shop.id]);
      } else if (e.target.id === 'shopCorrection' && shop) {
        openCorrection(shop.id);
      }
    });
    $('correctionForm')?.addEventListener('submit', saveCorrection);
    $('correctionClose')?.addEventListener('click', closeCorrection);
    $('correctionModal')?.addEventListener('click', e => { if (e.target.id === 'correctionModal') closeCorrection(); });
    $('correctionList')?.addEventListener('click', e => {
      const copy = e.target.closest('[data-copy-correction]');
      const remove = e.target.closest('[data-delete-correction]');
      if (copy) copyCorrection(copy.dataset.copyCorrection);
      else if (remove) deleteCorrection(remove.dataset.deleteCorrection);
    });

    // 多人规划
    $('resultGrid')?.addEventListener('click', e => {
      const fav = e.target.closest('[data-fav]');
      if (!fav) return;
      toggleFavorite(fav.dataset.fav);
      const active = favorites.has(fav.dataset.fav);
      fav.classList.toggle('is-fav', active);
      fav.setAttribute('aria-pressed', String(active));
    });
    const planBtn = $('planBtn'); if (planBtn) planBtn.addEventListener('click', () => {
      if (!state.diners.length) { toast('先添加至少一位成员，再规划路线'); return; }
      const cards = planBuildCards();
      state.planCards = cards;
      planRenderResults(cards);
      const head = $('planResultsHead');
      if (head) head.hidden = false;
      if (cards.length) toast(`已算出 ${Math.min(cards.length, 6)} 家推荐，往下看`);
      setTimeout(() => {
        const target = $('planResultsHead') || $('resultGrid');
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    });
    $('startVoteTop')?.addEventListener('click', () => {
      if (!state.planCards.length) return toast('先规划路线，再用推荐结果发起投票');
      setPlanCandidates(state.planCards.slice(0, 6).map(card => card.shop.id));
      toast(`已把 Top ${Math.min(6, state.planCards.length)} 带入投票，复制邀请链接给朋友一起选`);
      $('votePanel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    $('votePanel')?.addEventListener('click', e => {
      const vote = e.target.closest('[data-vote]');
      const lock = e.target.closest('[data-lock]');
      if (vote) castPlanVote(vote.dataset.vote);
      else if (lock) togglePlanLock(lock.dataset.lock);
    });
    const inviteBtn = $('inviteBtn'); if (inviteBtn) inviteBtn.addEventListener('click', copyInvite);
    const addForm = $('addForm'); if (addForm) addForm.earliest.value = defaultEarliest();
    if (addForm) addForm.addEventListener('submit', e => {
      e.preventDefault(); const fd = new FormData(addForm);
      if (state.diners.length >= 8) { toast('最多 8 位，先移除一位再添加'); return; }
      const start = String(fd.get('start') || '').trim();
      if (!STATION_NAMES.includes(start)) { toast('出发站名不对'); return; }
      const rawEarliest = String(fd.get('earliest') || '');
      const rawBudget = Number(fd.get('budget'));
      state.diners.push({
        id: ++seq,
        name: String(fd.get('name') || '').trim().slice(0, 12) || `朋友${state.diners.length + 1}`,
        start,
        earliest: validClock(rawEarliest) ? rawEarliest : defaultEarliest(),
        budget: Number.isFinite(rawBudget) && rawBudget > 0 ? Math.min(9999, Math.max(1, Math.round(rawBudget))) : 70,
        diet: String(fd.get('diet') || '').trim().slice(0, 30),
        color: PALETTE[seq % PALETTE.length],
      });
      addForm.reset(); addForm.earliest.value = defaultEarliest();
      clearPlanResults();
      renderDiners();
      schedulePublish();
    });
    $('diners')?.addEventListener('click', e => {
      const btn = e.target.closest('[data-remove]');
      if (!btn) return; state.diners = state.diners.filter(d => d.id !== Number(btn.dataset.remove)); clearPlanResults(); renderDiners(); schedulePublish();
    });
    const locateBtn = $('locateBtn'); if (locateBtn) locateBtn.addEventListener('click', () => {
      if (!navigator.geolocation) { toast('浏览器不支持定位'); return; }
      locateBtn.disabled = true; $('locateStatus').textContent = '正在获取你的位置…';
      navigator.geolocation.getCurrentPosition(
        pos => {
          const conv = wgs84ToGcj02(pos.coords.latitude, pos.coords.longitude);
          const found = nearestStation(conv.lat, conv.lng);
          const outOfNc = !isInNanchang(conv.lat, conv.lng);
          // 外地用户：仍保留定位结果供体验，但不计入离谱的步行时间，避免路线显示失真。
          const walkMin = outOfNc ? null : Math.max(2, Math.round(found.meters / 80));
          const self = state.diners.find(d => d.self);
          if (!self && state.diners.length >= 8) {
            locateBtn.disabled = false;
            $('locateStatus').textContent = '名单已满 8 位，先移除一位再定位。';
            toast('名单已满 8 位，先移除一位再定位');
            return;
          }
          state.geo = { lat: conv.lat, lng: conv.lng, walkMinutes: walkMin, outOfNanchang: outOfNc };
          if (self) { self.start = found.station.name; self.geo = state.geo; }
          else state.diners.push({ id: ++seq, name: '我', start: found.station.name, earliest: defaultEarliest(), budget: state.dinerBudget, diet: '', color: PALETTE[0], self: true, geo: state.geo });
          state.diners = state.diners.slice(-8);
          clearPlanResults();
          if (outOfNc) {
            sessionStorage.removeItem(OUT_OF_NC_DISMISS_KEY);
            $('locateStatus').textContent = `已定位到 ${found.station.name}（你在南昌以外，路线仅供参考）`;
            toast('你当前在南昌以外，定位与路线仅供参考，仍可正常浏览全部门店');
          } else {
            $('locateStatus').textContent = `已定位到 ${found.station.name} · 步行约 ${walkMin} 分钟`;
          }
          locateBtn.disabled = false; renderDiners(); schedulePublish(); renderLocBanner();
        },
        err => { toast('定位失败：' + err.message); locateBtn.disabled = false; $('locateStatus').textContent = '定位失败，请手动选出发站。'; },
        { timeout: 8000, enableHighAccuracy: true }
      );
    });
    // 浏览位置条 / 排序栏 / 候选位置 chip 的事件委托
    const locAct = act => {
      if (act === 'pick' || act === 'switch') openLocModal();
      else if (act === 'clear') clearViewLoc();
      else if (act === 'dismiss') { sessionStorage.setItem(OUT_OF_NC_DISMISS_KEY, '1'); renderLocBanner(); }
    };
    $('locBanner')?.addEventListener('click', e => {
      const act = e.target.closest('[data-loc-act]')?.dataset.locAct;
      if (act) locAct(act);
    });
    $('searchSortBar')?.addEventListener('click', e => {
      const sort = e.target.closest('[data-sort]')?.dataset.sort;
      if (sort) { state.searchSort = sort; state.searchLimit = 40; renderSearch(); return; }
      const act = e.target.closest('[data-loc-act]')?.dataset.locAct;
      if (act) locAct(act);
    });
    $('picksLocChip')?.addEventListener('click', e => {
      const act = e.target.closest('[data-loc-act]')?.dataset.locAct;
      if (act) locAct(act);
    });
    // 位置选择面板
    $('locatePickLink')?.addEventListener('click', openLocModal);
    $('locModalClose')?.addEventListener('click', closeLocModal);
    $('locModal')?.addEventListener('click', e => { if (e.target.id === 'locModal') closeLocModal(); });
    $('locSearchInput')?.addEventListener('input', e => renderLocList(e.target.value));
    $('locStationList')?.addEventListener('click', e => {
      const btn = e.target.closest('[data-station]');
      if (btn) setViewLoc(btn.dataset.station);
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeLocModal(); closeCorrection(); } });
    // 新手引导
    $('guideHelpBtn')?.addEventListener('click', openGuide);
    $('guideClose')?.addEventListener('click', () => closeGuide(true));
    $('guidePrev')?.addEventListener('click', () => goStep(-1));
    $('guideNext')?.addEventListener('click', () => goStep(1));
    $('guideDone')?.addEventListener('click', finishGuide);
    $('guideModal')?.addEventListener('click', e => { if (e.target.id === 'guideModal') closeGuide(true); });
    document.addEventListener('keydown', e => {
      const gm = $('guideModal');
      if (!gm || gm.hidden) return;
      if (e.key === 'Escape') closeGuide(true);
      else if (e.key === 'ArrowRight') goStep(1);
      else if (e.key === 'ArrowLeft') goStep(-1);
    });
  }

  // WGS→GCJ 转换（多人规划定位用）
  function wgs84ToGcj02(lat, lng) {
    const a = 6378245, ee = 0.00669342162296594323;
    const tLat = (x, y) => {
      let v = -100 + 2 * x + 3 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
      v += (20 * Math.sin(6 * x * Math.PI) + 20 * Math.sin(2 * x * Math.PI)) * 2 / 3;
      v += (20 * Math.sin(y * Math.PI) + 40 * Math.sin(y / 3 * Math.PI)) * 2 / 3;
      return v + (160 * Math.sin(y / 12 * Math.PI) + 320 * Math.sin(y * Math.PI / 30)) * 2 / 3;
    };
    const tLng = (x, y) => {
      let v = 300 + x + 2 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
      v += (20 * Math.sin(6 * x * Math.PI) + 20 * Math.sin(2 * x * Math.PI)) * 2 / 3;
      v += (20 * Math.sin(x * Math.PI) + 40 * Math.sin(x / 3 * Math.PI)) * 2 / 3;
      return v + (150 * Math.sin(x / 12 * Math.PI) + 300 * Math.sin(x / 30 * Math.PI)) * 2 / 3;
    };
    let dLat = tLat(lng - 105, lat - 35);
    let dLng = tLng(lng - 105, lat - 35);
    const radLat = lat / 180 * Math.PI;
    let magic = 1 - ee * Math.sin(radLat) ** 2;
    const sqrtMagic = Math.sqrt(magic);
    dLat = dLat * 180 / ((a * (1 - ee)) / (magic * sqrtMagic) * Math.PI);
    dLng = dLng * 180 / (a / sqrtMagic * Math.cos(radLat) * Math.PI);
    return { lat: lat + dLat, lng: lng + dLng };
  }

  // ---------- 启动 ----------
  function updateShopCounts() {
    if ($('heroShopCount')) $('heroShopCount').textContent = String(SHOPS.length);
    if ($('homeShopCount')) $('homeShopCount').textContent = `${SHOPS.length} 家门店`;
    if ($('footerShopCount')) $('footerShopCount').textContent = String(SHOPS.length);
    if ($('searchShopCount')) $('searchShopCount').textContent = `${SHOPS.length} 家`;
  }
  function init() {
    // 恢复偏好
    try {
      const saved = JSON.parse(localStorage.getItem(PREF_KEY));
      if (saved && typeof saved === 'object') Object.assign(state.pref, saved);
    } catch {}
    // 恢复浏览位置（站名校验，防止数据变动后出现无效站）
    try {
      const savedLoc = JSON.parse(localStorage.getItem(VIEW_LOC_KEY));
      if (savedLoc && savedLoc.name && STATIONS.has(savedLoc.name)) {
        state.viewLoc = { name: savedLoc.name, lat: savedLoc.lat, lng: savedLoc.lng, station: savedLoc.name, walk: Number.isFinite(savedLoc.walk) ? savedLoc.walk : 5 };
      }
    } catch {}

    $('dataUpdated').textContent = META.dataUpdated ? `更新于 ${META.dataUpdated}` : '';
    $('nextRefresh').textContent = META.nextPlannedRefresh ? `下次计划 ${META.nextPlannedRefresh}` : '';
    updateShopCounts();

    bindEvents();
    fillStationOptions();
    refreshPeriodForStartup();
    handleRoute();
    if (!readStore(GUIDE_KEY, null)) requestAnimationFrame(openGuide);
    const loadInitialWeather = () => { fetchWeather(); };
    if ('requestIdleCallback' in window) requestIdleCallback(loadInitialWeather, { timeout: 2000 });
    else setTimeout(loadInitialWeather, 800);
    setInterval(() => fetchWeather(), 30 * 60 * 1000);
    setInterval(() => {
      const np = periodFor(new Date().getHours() * 60 + new Date().getMinutes());
      if (np !== state.period) {
        state.period = np;
        if (state.route === 'picks') doQuickPick(false);
        else renderRoute();
      }
    }, 60000);
  }
  function refreshPeriodForStartup() {
    const now = new Date();
    state.period = periodFor(now.getHours() * 60 + now.getMinutes());
  }
  function refreshPeriod() {
    const now = new Date();
    state.period = periodFor(now.getHours() * 60 + now.getMinutes());
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
