(() => {
  "use strict";

  const SPOTS_API = "https://www.spottedham.com/api/v1/spots?source=cluster,pota,sota&limit=200";
  const NOAA_KP_API = "https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json";
  const NOAA_FLUX_API = "https://services.swpc.noaa.gov/products/summary/10cm-flux.json";
  const NOAA_SCALES_API = "https://services.swpc.noaa.gov/products/noaa-scales.json";

  const state = {
    spots: [],
    activeTab: "dx",
    band: "all",
    mode: "all",
    search: "",
    favoritesOnly: false,
    favorites: readFavorites(),
    lastSpotUpdate: null,
    solar: null,
    installPrompt: null,
    toastTimer: null,
    station: null,
    dataStarted: false
  };

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));

  function readFavorites() {
    try {
      const parsed = JSON.parse(localStorage.getItem("s21hl-favorites") || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function saveFavorites() {
    try { localStorage.setItem("s21hl-favorites", JSON.stringify(state.favorites)); }
    catch (_) { showToast("Could not save favorites in this browser."); }
  }

  function showToast(message) {
    const toast = $("#toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => toast.classList.remove("show"), 2300);
  }

  function formatClock(date, timeZone) {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hour: "2-digit", minute: "2-digit", second: "2-digit",
      hourCycle: "h23"
    }).format(date);
  }

  function updateClocks() {
    const now = new Date();
    $("#utc-clock").textContent = formatClock(now, "UTC");
    $("#utc-date").textContent = new Intl.DateTimeFormat("en-GB", {
      timeZone: "UTC", weekday: "short", day: "2-digit", month: "short", year: "numeric"
    }).format(now) + " UTC";
    $("#china-clock").textContent = formatClock(now, "Asia/Shanghai");
    $("#bd-clock").textContent = formatClock(now, "Asia/Dhaka");
    $("#year").textContent = String(now.getUTCFullYear());
  }

  function setConnection(status, label) {
    const pill = $("#connection-pill");
    pill.classList.remove("online", "offline");
    if (status === "online") pill.classList.add("online");
    if (status === "offline") pill.classList.add("offline");
    $("#connection-label").textContent = label;
  }

  function safeText(value, fallback = "—") {
    if (value === null || value === undefined || String(value).trim() === "") return fallback;
    return String(value);
  }

  function normalizeSpot(spot) {
    return {
      id: String(spot.id ?? `${spot.callsign}-${spot.spotted_utc}-${spot.frequency_mhz}`),
      callsign: safeText(spot.callsign, "UNKNOWN"),
      frequency: Number(spot.frequency_mhz || 0),
      band: safeText(spot.band, "—").toLowerCase(),
      mode: safeText(spot.mode, "—").toUpperCase(),
      ref: safeText(spot.ref, ""),
      spotter: safeText(spot.spotter, "—"),
      comment: safeText(spot.comment, ""),
      source: safeText(spot.source, "cluster").toLowerCase(),
      time: spot.spotted_utc || "",
      url: spot.url || ""
    };
  }

  function spotTime(iso) {
    if (!iso) return "—";
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "—";
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: "UTC", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
    }).format(date);
  }

  function isValidExternalUrl(url) {
    try {
      const parsed = new URL(url);
      return parsed.protocol === "https:" || parsed.protocol === "http:";
    } catch (_) { return false; }
  }

  async function loadSpots(manual = false) {
    const refresh = $("#refresh-spots");
    if (manual) {
      refresh.disabled = true;
      refresh.innerHTML = "<span>↻</span> Updating…";
    }
    try {
      const response = await fetch(SPOTS_API, { cache: "no-store" });
      if (!response.ok) throw new Error(`Spot feed returned ${response.status}`);
      const data = await response.json();
      if (!data || data.ok !== true || !Array.isArray(data.spots)) {
        throw new Error("Unexpected response from spot feed");
      }
      state.spots = data.spots.map(normalizeSpot);
      state.lastSpotUpdate = data.generated_utc ? new Date(data.generated_utc) : new Date();
      renderSpotCounts();
      renderSpots();
      $("#last-updated").textContent = `Spots updated ${formatClock(state.lastSpotUpdate, "UTC")} UTC`;
      setConnection("online", "Live feed connected");
    } catch (error) {
      console.warn("Unable to load spots:", error);
      setConnection("offline", "Spot feed unavailable");
      if (!state.spots.length) {
        $("#spots-table-body").innerHTML = '<tr><td colspan="9" class="empty-cell">Live spots could not be loaded. Check your internet connection or try again shortly.</td></tr>';
        $("#result-count").textContent = "Live feed unavailable";
        $("#last-updated").textContent = "Waiting for a successful connection";
      } else {
        $("#last-updated").textContent = "Showing previously loaded spots · refresh failed";
      }
      if (manual) showToast("Could not refresh the live spot feed.");
    } finally {
      if (manual) {
        refresh.disabled = false;
        refresh.innerHTML = "<span>↻</span> Refresh";
      }
    }
  }

  function renderSpotCounts() {
    const count = (source) => state.spots.filter((spot) => spot.source === source).length;
    $("#dx-count").textContent = String(count("cluster"));
    $("#pota-count").textContent = String(count("pota"));
    $("#sota-count").textContent = String(count("sota"));
  }

  function activeSource() {
    return ({ dx: "cluster", pota: "pota", sota: "sota" })[state.activeTab] || "cluster";
  }

  function getFilteredSpots() {
    const query = state.search.trim().toLowerCase();
    return state.spots.filter((spot) => {
      if (spot.source !== activeSource()) return false;
      if (state.band !== "all" && spot.band !== state.band) return false;
      if (state.mode !== "all" && spot.mode !== state.mode) return false;
      if (state.favoritesOnly && !state.favorites.includes(spot.callsign.toUpperCase())) return false;
      if (query) {
        const searchable = [spot.callsign, spot.spotter, spot.ref, spot.comment, spot.band, spot.mode, spot.frequency].join(" ").toLowerCase();
        if (!searchable.includes(query)) return false;
      }
      return true;
    });
  }

  function renderSpots() {
    const rows = getFilteredSpots();
    const body = $("#spots-table-body");
    body.replaceChildren();
    $("#result-count").textContent = `${rows.length} spot${rows.length === 1 ? "" : "s"} shown`;

    if (!rows.length) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 9;
      td.className = "empty-cell";
      td.textContent = state.spots.length
        ? "No spots match the selected filters."
        : "No live spots are available at the moment.";
      tr.append(td);
      body.append(tr);
      return;
    }

    rows.slice(0, 200).forEach((spot) => {
      const tr = document.createElement("tr");
      const addCell = (text, className = "") => {
        const td = document.createElement("td");
        if (className) td.className = className;
        td.textContent = text;
        tr.append(td);
        return td;
      };

      addCell(spotTime(spot.time), "mono");
      const callCell = document.createElement("td");
      const callLink = document.createElement("a");
      callLink.className = "callsign-link";
      callLink.textContent = spot.callsign;
      callLink.href = isValidExternalUrl(spot.url) ? spot.url : `https://www.qrz.com/db/${encodeURIComponent(spot.callsign)}`;
      callLink.target = "_blank";
      callLink.rel = "noopener noreferrer";
      callCell.append(callLink);
      tr.append(callCell);

      addCell(spot.frequency ? spot.frequency.toFixed(3) : "—", "mono");
      const bandCell = addCell("");
      const bandChip = document.createElement("span");
      bandChip.className = "band-chip";
      bandChip.textContent = spot.band.toUpperCase();
      bandCell.append(bandChip);

      const modeCell = addCell("");
      const modeChip = document.createElement("span");
      modeChip.className = "mode-chip";
      modeChip.textContent = spot.mode;
      modeCell.append(modeChip);

      addCell(spot.ref || "—", "mono");
      addCell(spot.spotter);
      const commentCell = addCell(spot.comment || "—", "comment-cell");
      commentCell.title = spot.comment || "";
      const favoriteCell = addCell("");
      const star = document.createElement("button");
      const saved = state.favorites.includes(spot.callsign.toUpperCase());
      star.className = `star-button${saved ? " saved" : ""}`;
      star.type = "button";
      star.textContent = saved ? "★" : "☆";
      star.title = saved ? "Remove from favorites" : "Add to favorites";
      star.setAttribute("aria-label", star.title);
      star.addEventListener("click", () => toggleFavorite(spot.callsign));
      favoriteCell.append(star);
      body.append(tr);
    });
  }

  function toggleFavorite(callsign) {
    const key = callsign.toUpperCase();
    if (state.favorites.includes(key)) {
      state.favorites = state.favorites.filter((item) => item !== key);
      showToast(`${key} removed from favorites`);
    } else {
      state.favorites.push(key);
      showToast(`${key} added to favorites`);
    }
    saveFavorites();
    renderSpots();
  }

  function resetFilters() {
    state.band = "all";
    state.mode = "all";
    state.search = "";
    state.favoritesOnly = false;
    $("#band-filter").value = "all";
    $("#mode-filter").value = "all";
    $("#spot-search").value = "";
    $("#favorites-filter").setAttribute("aria-pressed", "false");
    $("#favorites-filter").textContent = "☆ Favorites";
    renderSpots();
  }

  function setTab(tab) {
    state.activeTab = tab;
    $$(".tab").forEach((button) => button.classList.toggle("active", button.dataset.tab === tab));
    const isSpots = ["dx", "pota", "sota"].includes(tab);
    $("#spots-view").classList.toggle("hidden", !isSpots);
    $("#solar-view").classList.toggle("hidden", tab !== "solar");
    $("#resources-view").classList.toggle("hidden", !["contests", "dxpeditions"].includes(tab));

    if (isSpots) {
      const details = {
        dx: ["Live DX Cluster", "Latest amateur radio spots from the global DX cluster feed."],
        pota: ["POTA Activations", "Live Parks on the Air activations and park references."],
        sota: ["SOTA Activations", "Live Summits on the Air activations and summit references."]
      }[tab];
      $("#spots-title").textContent = details[0];
      $("#spots-subtitle").textContent = details[1];
      renderSpots();
    } else if (tab === "solar") {
      if (!state.solar) loadSolar();
    } else {
      renderResources(tab);
    }
  }

  async function fetchJson(url) {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) throw new Error(`Request failed: ${response.status}`);
    return response.json();
  }

  function kpDescription(value) {
    if (!Number.isFinite(value)) return "Geomagnetic activity";
    if (value < 2) return "Quiet conditions";
    if (value < 4) return "Unsettled conditions";
    if (value < 5) return "Active conditions";
    if (value < 6) return "Minor storm level";
    if (value < 7) return "Moderate storm level";
    if (value < 8) return "Strong storm level";
    return "Severe storm level";
  }

  async function loadSolar(manual = false) {
    const button = $("#refresh-solar");
    if (manual && button) {
      button.disabled = true;
      button.innerHTML = "<span>↻</span> Updating…";
    }
    try {
      const results = await Promise.allSettled([
        fetchJson(NOAA_KP_API),
        fetchJson(NOAA_FLUX_API),
        fetchJson(NOAA_SCALES_API)
      ]);
      const kpRows = results[0].status === "fulfilled" && Array.isArray(results[0].value) ? results[0].value : [];
      const fluxRows = results[1].status === "fulfilled" && Array.isArray(results[1].value) ? results[1].value : [];
      const scales = results[2].status === "fulfilled" ? results[2].value : {};

      const validKp = kpRows.filter((row) => Number.isFinite(Number(row.Kp)) && row.time_tag);
      const latestKp = validKp[validKp.length - 1] || null;
      const latestFlux = fluxRows[fluxRows.length - 1] || null;
      const currentScale = scales && (scales["0"] || scales["-1"]) ? (scales["0"] || scales["-1"]) : null;
      const kp = latestKp ? Number(latestKp.Kp) : null;
      const aIndex = latestKp && Number.isFinite(Number(latestKp.a_running)) ? Number(latestKp.a_running) : null;
      const sfi = latestFlux && Number.isFinite(Number(latestFlux.flux)) ? Number(latestFlux.flux) : null;
      const gScale = currentScale && currentScale.G ? currentScale.G.Scale : null;

      state.solar = { kp, aIndex, sfi, gScale, kpRows: validKp.slice(-12), updated: new Date() };
      $("#sfi-value").textContent = sfi === null ? "—" : String(Math.round(sfi));
      $("#kp-value").textContent = kp === null ? "—" : kp.toFixed(2);
      $("#a-value").textContent = aIndex === null ? "—" : String(aIndex);
      $("#g-value").textContent = gScale === null || gScale === undefined ? "—" : `G${gScale}`;
      $("#kp-description").textContent = kpDescription(kp);
      $("#g-description").textContent = gScale === null || gScale === undefined ? "NOAA geomagnetic scale" : (Number(gScale) === 0 ? "No geomagnetic storm" : `NOAA geomagnetic storm scale G${gScale}`);
      $("#kp-summary").textContent = kp === null ? "—" : kp.toFixed(2);
      $("#kp-summary-label").textContent = kpDescription(kp);
      renderKpChart(state.solar.kpRows);
      const fluxTime = latestFlux && latestFlux.time_tag ? `${latestFlux.time_tag.replace("T", " ")} UTC` : "time not supplied";
      const kpTime = latestKp && latestKp.time_tag ? `${latestKp.time_tag.replace("T", " ")} UTC` : "time not supplied";
      $("#solar-updated").textContent = `Latest SFI reading: ${fluxTime} · Latest Kp reading: ${kpTime}`;
    } catch (error) {
      console.warn("Unable to load NOAA data:", error);
      $("#solar-updated").textContent = "NOAA data is temporarily unavailable. Use the official NOAA link below to check current conditions.";
      if (manual) showToast("Could not load NOAA space-weather data.");
    } finally {
      if (manual && button) {
        button.disabled = false;
        button.innerHTML = "<span>↻</span> Refresh";
      }
    }
  }

  function renderKpChart(rows) {
    const chart = $("#kp-chart");
    chart.replaceChildren();
    if (!rows || !rows.length) {
      const empty = document.createElement("div");
      empty.className = "chart-empty";
      empty.textContent = "No recent Kp readings available.";
      chart.append(empty);
      return;
    }
    rows.forEach((row) => {
      const value = Number(row.Kp);
      const wrap = document.createElement("div");
      wrap.className = "kp-bar-wrap";
      const bar = document.createElement("div");
      bar.className = "kp-bar";
      bar.style.height = `${Math.max(4, Math.min(100, (value / 9) * 100))}%`;
      const label = document.createElement("span");
      label.textContent = value.toFixed(1);
      bar.append(label);
      const time = document.createElement("div");
      time.className = "kp-time";
      const date = new Date(`${row.time_tag}Z`);
      time.textContent = Number.isNaN(date.getTime()) ? "—" : `${String(date.getUTCHours()).padStart(2,"0")}h`;
      wrap.append(bar, time);
      chart.append(wrap);
    });
  }

  const resourceSets = {
    contests: {
      title: "Amateur Radio Contest Calendar",
      subtitle: "Contest schedules and rules from established amateur radio organizations.",
      disclaimer: "Contest listings open at their original publishers. WA7BNM's contest calendar is linked directly; this dashboard does not copy or republish its full calendar data.",
      cards: [
        { icon: "▦", title: "WA7BNM Contest Calendar", text: "Worldwide contest dates, rules summaries, log deadlines and calendar subscriptions.", url: "https://www.contestcalendar.com/" },
        { icon: "◎", title: "ARRL Contest Calendar", text: "ARRL-sponsored contests, operating events and contest information.", url: "https://www.arrl.org/contest-calendar" },
        { icon: "◉", title: "CQ Amateur Radio Contests", text: "CQ contest information, rules and operating resources.", url: "https://www.cqww.com/" },
        { icon: "⌖", title: "IARU HF Championship", text: "IARU contest information and official event resources.", url: "https://www.iaru.org/" },
        { icon: "⌁", title: "Contest Calendar RSS", text: "Open the WA7BNM RSS feed in a compatible feed reader.", url: "https://www.contestcalendar.com/calendar.rss" },
        { icon: "▤", title: "Contest Calendar Terms", text: "Review the publisher's conditions for using its contest calendar data.", url: "https://www.contestcalendar.com/terms.php" }
      ]
    },
    dxpeditions: {
      title: "DXpedition Calendar & DX News",
      subtitle: "Announced operations, IOTA activity and DX news from specialist sources.",
      disclaimer: "DXpedition announcements can change. Always confirm dates, bands, modes and operating status with the original expedition team or source before planning a contact.",
      cards: [
        { icon: "◉", title: "NG3K Announced DX Operations", text: "Announced DX operations, planned dates, callsigns and expedition details.", url: "https://www.ng3k.com/misc/adxo.html" },
        { icon: "◎", title: "DX-World", text: "DXpedition announcements, DX news and operating updates.", url: "https://www.dx-world.net/" },
        { icon: "⌖", title: "AFU.tools DX Calendar", text: "Search announced DX activities by callsign, continent, DXCC and IOTA.", url: "https://afu.tools/en/dx" },
        { icon: "⌁", title: "DX News", text: "DXpedition and special callsign news from around the world.", url: "https://dxnews.com/dxpeditions/" },
        { icon: "▦", title: "LA0FA DXpeditions", text: "Monthly DXpedition list with active, planned and archived operations.", url: "https://www.la0fa.com/site_v2/public/dxpeditions/default.asp" },
        { icon: "◌", title: "425 DX News", text: "DX bulletins and expedition announcements for DXers.", url: "https://www.425dxn.org/" }
      ]
    }
  };

  function renderResources(type) {
    const config = resourceSets[type];
    if (!config) return;
    $("#resources-title").textContent = config.title;
    $("#resources-subtitle").textContent = config.subtitle;
    $("#resource-disclaimer").textContent = config.disclaimer;
    const grid = $("#resource-grid");
    grid.replaceChildren();
    config.cards.forEach((item) => {
      const link = document.createElement("a");
      link.className = "resource-card";
      link.href = item.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      const icon = document.createElement("span");
      icon.className = "resource-icon";
      icon.textContent = item.icon;
      const title = document.createElement("b");
      title.textContent = item.title;
      const text = document.createElement("p");
      text.textContent = item.text;
      const open = document.createElement("span");
      open.textContent = "Open resource ↗";
      link.append(icon, title, text, open);
      grid.append(link);
    });
  }

  function handleLookup(event) {
    event.preventDefault();
    const callsign = $("#callsign-input").value.trim().toUpperCase();
    if (!callsign) {
      showToast("Enter a callsign first.");
      return;
    }
    window.open(`https://www.qrz.com/db/${encodeURIComponent(callsign)}`, "_blank", "noopener,noreferrer");
  }

  function setupInstallPrompt() {
    const installButton = $("#install-button");
    window.addEventListener("beforeinstallprompt", (event) => {
      event.preventDefault();
      state.installPrompt = event;
      installButton.hidden = false;
    });
    installButton.addEventListener("click", async () => {
      if (!state.installPrompt) {
        showToast("Use your browser menu and choose Install App or Add to Home Screen.");
        return;
      }
      state.installPrompt.prompt();
      await state.installPrompt.userChoice;
      state.installPrompt = null;
      installButton.hidden = true;
    });
    window.addEventListener("appinstalled", () => {
      installButton.hidden = true;
      showToast("S21 HamRadio Live installed.");
    });
  }

  function setupTheme() {
    const button = $("#theme-toggle");
    let saved = "dark";
    try { saved = localStorage.getItem("s21hl-theme") || "dark"; } catch (_) {}
    document.documentElement.dataset.theme = saved;
    button.textContent = saved === "dark" ? "☼" : "☾";
    button.addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      button.textContent = next === "dark" ? "☼" : "☾";
      try { localStorage.setItem("s21hl-theme", next); } catch (_) {}
    });
  }

  function setupEvents() {
    $$(".tab").forEach((button) => button.addEventListener("click", () => setTab(button.dataset.tab)));
    $("#spot-search").addEventListener("input", (event) => { state.search = event.target.value; renderSpots(); });
    $("#band-filter").addEventListener("change", (event) => { state.band = event.target.value; renderSpots(); });
    $("#mode-filter").addEventListener("change", (event) => { state.mode = event.target.value; renderSpots(); });
    $("#favorites-filter").addEventListener("click", () => {
      state.favoritesOnly = !state.favoritesOnly;
      $("#favorites-filter").setAttribute("aria-pressed", String(state.favoritesOnly));
      $("#favorites-filter").textContent = state.favoritesOnly ? "★ Favorites on" : "☆ Favorites";
      renderSpots();
    });
    $("#clear-filters").addEventListener("click", resetFilters);
    $("#refresh-spots").addEventListener("click", () => loadSpots(true));
    $("#refresh-solar").addEventListener("click", () => loadSolar(true));
    $("#callsign-form").addEventListener("submit", handleLookup);
  }

  /* ---------- Station session (kept in memory only, never stored) ---------- */

  function normalizeCallsign(value) {
    return String(value || "").trim().toUpperCase().replace(/\s+/g, "");
  }

  function isValidCallsign(call) {
    return call.length >= 3 && call.length <= 24 &&
      /^[A-Z0-9]+(\/[A-Z0-9]+)*$/.test(call) && /[A-Z]/.test(call) && /[0-9]/.test(call);
  }

  function gridToLatLon(grid) {
    const g = String(grid || "").trim().toUpperCase();
    if (!/^[A-R]{2}[0-9]{2}([A-X]{2}([0-9]{2})?)?$/.test(g)) return null;
    const A = "A".charCodeAt(0);
    let lon = (g.charCodeAt(0) - A) * 20 - 180 + Number(g[2]) * 2;
    let lat = (g.charCodeAt(1) - A) * 10 - 90 + Number(g[3]);
    let lonSize = 2;
    let latSize = 1;
    if (g.length >= 6) {
      lonSize = 5 / 60;
      latSize = 2.5 / 60;
      lon += (g.charCodeAt(4) - A) * lonSize;
      lat += (g.charCodeAt(5) - A) * latSize;
    }
    if (g.length === 8) {
      lonSize = 0.5 / 60;
      latSize = 0.25 / 60;
      lon += Number(g[6]) * lonSize;
      lat += Number(g[7]) * latSize;
    }
    return { grid: g, lat: lat + latSize / 2, lon: lon + lonSize / 2 };
  }

  function latLonToGrid(lat, lon) {
    const A = "A".charCodeAt(0);
    let x = Math.min(Math.max(lon + 180, 0), 359.999999);
    let y = Math.min(Math.max(lat + 90, 0), 179.999999);
    const f1 = Math.floor(x / 20);
    const f2 = Math.floor(y / 10);
    x -= f1 * 20;
    y -= f2 * 10;
    const d1 = Math.floor(x / 2);
    const d2 = Math.floor(y);
    x -= d1 * 2;
    y -= d2;
    const s1 = Math.min(23, Math.floor(x / (5 / 60)));
    const s2 = Math.min(23, Math.floor(y / (2.5 / 60)));
    return String.fromCharCode(A + f1, A + f2) + d1 + d2 + String.fromCharCode(A + s1, A + s2);
  }

  function formatCoords(lat, lon) {
    const ns = lat >= 0 ? "N" : "S";
    const ew = lon >= 0 ? "E" : "W";
    return `${Math.abs(lat).toFixed(2)}°${ns}, ${Math.abs(lon).toFixed(2)}°${ew}`;
  }

  function showStationError(message) {
    const error = $("#station-error");
    error.textContent = message;
    error.hidden = !message;
  }

  function updateLocationMethod() {
    const useCoords = $("#method-coords").checked;
    $("#grid-fields").classList.toggle("hidden", useCoords);
    $("#coord-fields").classList.toggle("hidden", !useCoords);
    showStationError("");
  }

  function readStationForm() {
    const call = normalizeCallsign($("#station-call").value);
    if (!call) return { error: "Enter your callsign.", focus: "#station-call" };
    if (!isValidCallsign(call)) {
      return { error: "Enter a valid callsign using letters, numbers and an optional “/” (e.g. S21ACP or S21ACP/P).", focus: "#station-call" };
    }

    if ($("#method-coords").checked) {
      const latRaw = $("#station-lat").value.trim();
      const lonRaw = $("#station-lon").value.trim();
      const lat = Number(latRaw);
      const lon = Number(lonRaw);
      if (latRaw === "" || !Number.isFinite(lat) || lat < -90 || lat > 90) {
        return { error: "Latitude must be a number between -90 and 90.", focus: "#station-lat" };
      }
      if (lonRaw === "" || !Number.isFinite(lon) || lon < -180 || lon > 180) {
        return { error: "Longitude must be a number between -180 and 180.", focus: "#station-lon" };
      }
      return { station: { call, lat, lon, grid: latLonToGrid(lat, lon), method: "coords" } };
    }

    const gridRaw = $("#station-grid").value.trim();
    if (!gridRaw) return { error: "Enter your Maidenhead grid locator.", focus: "#station-grid" };
    const located = gridToLatLon(gridRaw);
    if (!located) {
      return { error: "Grid locator must be 4, 6 or 8 characters, e.g. OL72, OL72AB or OL72AB12.", focus: "#station-grid" };
    }
    return { station: { call, lat: located.lat, lon: located.lon, grid: located.grid, method: "grid" } };
  }

  function renderStation() {
    const station = state.station;
    const coordsTag = $("#operator-coords");
    $("#operator-call").textContent = station ? station.call : "—";
    $("#operator-grid").textContent = station ? `GRID ${station.grid}` : "GRID —";
    coordsTag.textContent = station
      ? `${station.method === "grid" ? "≈ " : ""}${formatCoords(station.lat, station.lon)}`
      : "LOCATION —";
    coordsTag.title = station && station.method === "grid" ? "Estimated at the centre of the grid square" : "";
  }

  function handleStationSubmit(event) {
    event.preventDefault();
    const result = readStationForm();
    if (result.error) {
      showStationError(result.error);
      const field = $(result.focus);
      if (field) field.focus();
      return;
    }
    showStationError("");
    state.station = result.station;
    renderStation();
    $("#station-gate").classList.add("hidden");
    $("#dashboard-shell").classList.remove("hidden");
    window.scrollTo(0, 0);
    startDataFeeds();
    showToast(`Welcome, ${state.station.call}`);
  }

  function endSession() {
    state.station = null;
    renderStation();
    $("#station-form").reset();
    updateLocationMethod();
    $("#dashboard-shell").classList.add("hidden");
    $("#station-gate").classList.remove("hidden");
    window.scrollTo(0, 0);
    $("#station-call").focus();
    showToast("Session ended. Station details cleared.");
  }

  function setupStation() {
    $("#station-form").addEventListener("submit", handleStationSubmit);
    $$('input[name="location-method"]').forEach((input) => input.addEventListener("change", updateLocationMethod));
    ["#station-call", "#station-grid", "#station-lat", "#station-lon"].forEach((selector) => {
      $(selector).addEventListener("input", () => showStationError(""));
    });
    $("#end-session").addEventListener("click", endSession);
    updateLocationMethod();
    $("#station-call").focus();
  }

  function startDataFeeds() {
    if (state.dataStarted) return;
    state.dataStarted = true;
    loadSpots();
    loadSolar();
    setInterval(() => loadSpots(false), 60000);
    setInterval(() => loadSolar(false), 5 * 60 * 1000);
  }

  function registerServiceWorker() {
    if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
      window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js").catch((error) => console.warn("Service worker registration failed:", error));
      });
    }
  }

  function init() {
    setupTheme();
    setupEvents();
    setupInstallPrompt();
    setupStation();
    updateClocks();
    setInterval(updateClocks, 1000);
    registerServiceWorker();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
