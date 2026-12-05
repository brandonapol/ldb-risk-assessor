import "leaflet/dist/leaflet.css";
import "./style.css";
import L from "leaflet";
import { barChart, curveChart, type CurveGeometry } from "./charts";
import { esc, num, pct, pct1, shortDate } from "./format";
import { densityFactor, simulate, visitRisk, type Result } from "./model";
import { fetchVenues, reversePlace, searchPlace, type Place, type Venue } from "./osm";
import {
  BENCHMARK,
  CHANNELS,
  COUNTRIES,
  DEFAULT_HABITS,
  PRESETS,
  PRIORS,
  SOURCES,
  VENUE_TYPES,
  countryFor,
  type ChannelId,
  type Habits,
  type VenueTypeId,
} from "./params";
import { seasonStatus, type EndRule, type SeasonStatus } from "./season";

type State = {
  readonly habits: Habits;
  readonly place: Place | null;
  readonly venues: readonly Venue[] | null;
  readonly radius: number;
  readonly endRule: EndRule;
  readonly name: string;
};

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

const VENUE_IDS = Object.keys(VENUE_TYPES) as VenueTypeId[];
const CHANNEL_IDS = CHANNELS.map((c) => c.id);

const parseHash = (hash: string): Partial<State> & { lat?: number; lon?: number } => {
  const q = new URLSearchParams(hash.replace(/^#/, ""));
  const values = (q.get("h") ?? "").split(",").map(Number);
  const habits =
    values.length === CHANNEL_IDS.length && values.every((v) => Number.isFinite(v) && v >= 0)
      ? (Object.fromEntries(
          CHANNELS.map((c, i) => [c.id, Math.min(c.max, values[i] ?? 0)]),
        ) as Habits)
      : undefined;
  const lat = Number(q.get("lat"));
  const lon = Number(q.get("lon"));
  const radius = Number(q.get("r"));
  const hasLoc = q.has("lat") && q.has("lon") && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
  return {
    ...(habits ? { habits } : {}),
    ...(hasLoc ? { lat, lon } : {}),
    ...([500, 1000, 2000].includes(radius) ? { radius } : {}),
    ...(q.get("end") === "christmasEve" ? { endRule: "christmasEve" as const } : {}),
    ...(q.get("n") ? { name: (q.get("n") ?? "").slice(0, 30) } : {}),
  };
};

const toHash = (s: State): string => {
  const q = new URLSearchParams({ h: CHANNEL_IDS.map((id) => num(s.habits[id])).join(",") });
  if (s.place) {
    q.set("lat", s.place.lat.toFixed(4));
    q.set("lon", s.place.lon.toFixed(4));
    q.set("r", String(s.radius));
  }
  if (s.endRule !== "official") q.set("end", s.endRule);
  if (s.name) q.set("n", s.name);
  return `#${q.toString()}`;
};

const initial = parseHash(location.hash);

let state: State = {
  habits: initial.habits ?? DEFAULT_HABITS,
  place: null,
  venues: null,
  radius: initial.radius ?? 1000,
  endRule: initial.endRule ?? "official",
  name: initial.name ?? "",
};

const musicVenues = (venues: readonly Venue[]): readonly Venue[] => venues.filter((v) => v.type !== "church");

const derive = (s: State, now: Date) => {
  const status = seasonStatus(now, s.endRule);
  const country = countryFor(s.place ? (s.place.countryCode ?? "??") : null);
  const density = s.venues ? densityFactor(musicVenues(s.venues).length, s.radius) : 1;
  const result = simulate({ habits: s.habits, countryFactor: country.factor, densityFactor: density, days: status.days });
  const dayOfSeason = status.phase === "during" ? (status.days[0]?.dayOfSeason ?? 0) : 14;
  return { status, country, density, result, dayOfSeason };
};

type Derived = ReturnType<typeof derive>;

const deadlineText = (rule: EndRule): string =>
  rule === "official" ? "11:59 pm on December 23" : "midnight after Christmas Eve";

const heroLabel = (status: SeasonStatus, rule: EndRule, name: string): string => {
  const who = name ? `${name}’s chance` : "Your chance";
  const start = shortDate(status.season.start);
  if (status.phase === "before") return `The game starts ${start}. ${who} of being knocked out over the full season`;
  if (status.phase === "after") return `This season is over. ${who} of being knocked out next season (starts ${start})`;
  return `${who} of being knocked out between now and ${deadlineText(rule)}`;
};

const verdict = (p: number): string => {
  if (p < 0.1) return "Practically untouchable. Stay inside.";
  if (p < 0.3) return "Good odds. Keep your guard up at the checkout.";
  if (p < 0.55) return "A coin flip, give or take a drum.";
  if (p < 0.8) return "The drum is coming for you.";
  if (p < 0.95) return "You are living on borrowed rum-pum-pum-pums.";
  return "Doomed. Make peace with the drummer.";
};

const timeLeft = (status: SeasonStatus): string => {
  const days = status.days.reduce((s, d) => s + d.fraction, 0);
  if (status.phase !== "during") return `${Math.round(days)} days in the season`;
  return days < 1 ? `${Math.max(1, Math.round(days * 24))} hours` : `${days.toFixed(1)} days`;
};

const tooltip = $<HTMLDivElement>("tooltip");

const showTip = (text: string, x: number, y: number): void => {
  tooltip.textContent = text;
  tooltip.hidden = false;
  const w = tooltip.offsetWidth;
  tooltip.style.left = `${Math.min(window.innerWidth - w - 8, Math.max(8, x + 12))}px`;
  tooltip.style.top = `${Math.max(8, y - tooltip.offsetHeight - 10)}px`;
};

const hideTip = (): void => {
  tooltip.hidden = true;
};

const wireCurve = (host: HTMLElement, geo: CurveGeometry): void => {
  const svg = host.querySelector("svg");
  const hit = host.querySelector<SVGRectElement>(".hit");
  const cross = host.querySelector<SVGLineElement>(".cross");
  const dot = host.querySelector<SVGCircleElement>(".dot");
  if (!svg || !hit || !cross || !dot || geo.xs.length < 2) return;
  const move = (ev: PointerEvent): void => {
    const rect = svg.getBoundingClientRect();
    const px = ((ev.clientX - rect.left) / rect.width) * geo.width;
    const i = geo.xs.reduce((best, x, j) => (Math.abs(x - px) < Math.abs((geo.xs[best] ?? 0) - px) ? j : best), 0);
    const x = geo.xs[i] ?? 0;
    const y = geo.ys[i] ?? 0;
    cross.setAttribute("x1", String(x));
    cross.setAttribute("x2", String(x));
    cross.setAttribute("visibility", "visible");
    dot.setAttribute("cx", String(x));
    dot.setAttribute("cy", String(y));
    dot.setAttribute("visibility", "visible");
    showTip(geo.labels[i] ?? "", ev.clientX, ev.clientY);
  };
  const leave = (): void => {
    cross.setAttribute("visibility", "hidden");
    dot.setAttribute("visibility", "hidden");
    hideTip();
  };
  hit.addEventListener("pointermove", move);
  hit.addEventListener("pointerdown", move);
  hit.addEventListener("pointerleave", leave);
};

const wireBars = (host: HTMLElement): void => {
  host.querySelectorAll<SVGGElement>("g[data-tip]").forEach((g) => {
    const tip = g.dataset["tip"] ?? "";
    g.addEventListener("pointermove", (ev) => showTip(tip, ev.clientX, ev.clientY));
    g.addEventListener("pointerleave", hideTip);
  });
};

const dataTable = (result: Result): string => {
  const sources = result.contributions
    .map((c) => `<tr><td>${esc(c.label)}</td><td class="num">${pct1(c.pFirst)}</td></tr>`)
    .join("");
  const days = result.curve
    .map(
      (p) =>
        `<tr><td>${esc(shortDate(p.date))}</td><td class="num">${pct1(1 - p.pOut)}</td><td class="num">${pct1(1 - p.hi)} to ${pct1(1 - p.lo)}</td></tr>`,
    )
    .join("");
  return (
    `<table><thead><tr><th>Source</th><th class="num">Knocks you out first</th></tr></thead><tbody>${sources}</tbody></table>` +
    `<table><thead><tr><th>End of day</th><th class="num">Still in</th><th class="num">80% range</th></tr></thead><tbody>${days}</tbody></table>`
  );
};

const riskBin = (p: number): 1 | 2 | 3 | 4 => (p < 0.01 ? 1 : p < 0.03 ? 2 : p < 0.06 ? 3 : 4);

const cssVar = (name: string): string => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

let map: L.Map | null = null;
let layer: L.LayerGroup | null = null;

const venueRisk = (v: Venue, d: Derived): number =>
  visitRisk(v.type, VENUE_TYPES[v.type].dwellMinutes, d.country.factor, d.dayOfSeason);

const renderMap = (s: State, d: Derived): void => {
  const el = $<HTMLDivElement>("map");
  if (!s.place) return;
  el.hidden = false;
  $("map-legend").hidden = false;
  if (!map) {
    map = L.map(el, { scrollWheelZoom: false });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    layer = L.layerGroup().addTo(map);
  }
  const zoom = s.radius <= 500 ? 16 : s.radius <= 1000 ? 15 : 14;
  map.setView([s.place.lat, s.place.lon], zoom);
  map.invalidateSize();
  if (!layer) return;
  layer.clearLayers();
  const ring = cssVar("--marker-outline");
  L.circle([s.place.lat, s.place.lon], {
    radius: s.radius,
    color: ring,
    weight: 1,
    dashArray: "4 4",
    fill: false,
    interactive: false,
  }).addTo(layer);
  (s.venues ?? []).slice(0, 2500).forEach((v) => {
    const risk = venueRisk(v, d);
    const type = VENUE_TYPES[v.type];
    const fill = v.type === "church" ? cssVar("--church") : cssVar(`--risk-${riskBin(risk)}`);
    const popup =
      `<strong>${esc(v.name || type.label)}</strong><br>${esc(type.label)}<br>` +
      (v.type === "church"
        ? `About ${pct1(risk)} per ordinary service; pageants and concerts are far riskier.`
        : `${type.dwellMinutes} min here: about ${pct1(risk)} chance of a knockout.`);
    L.circleMarker([v.lat, v.lon], { radius: 6, color: ring, weight: 1, fillColor: fill, fillOpacity: 1 })
      .bindPopup(popup)
      .addTo(layer as L.LayerGroup);
  });
  L.circleMarker([s.place.lat, s.place.lon], {
    radius: 8,
    color: ring,
    weight: 2,
    fillColor: cssVar("--accent"),
    fillOpacity: 1,
    interactive: false,
  }).addTo(layer);
};

const renderLegend = (): void => {
  const bins: readonly [string, string][] = [
    ["--risk-1", "under 1% per visit"],
    ["--risk-2", "1 to 3%"],
    ["--risk-3", "3 to 6%"],
    ["--risk-4", "over 6%"],
    ["--church", "church"],
    ["--accent", "you"],
  ];
  $("map-legend").innerHTML = bins
    .map(([v, label]) => `<span><i class="swatch" style="background:var(${v})"></i>${esc(label)}</span>`)
    .join("");
};

const renderLocation = (s: State, d: Derived): void => {
  const results = $("loc-results");
  if (!s.place || !s.venues) {
    results.hidden = true;
    return;
  }
  results.hidden = false;
  const music = musicVenues(s.venues);
  const churches = s.venues.length - music.length;
  const xmas = s.venues.filter((v) => v.type === "xmas").length;
  const tiles: readonly [string, string, string][] = [
    ["Music-playing venues", String(music.length), `within ${s.radius >= 1000 ? `${s.radius / 1000} km` : `${s.radius} m`}`],
    ["Ambient exposure", `${num(d.density, 1)}×`, "versus a typical neighbourhood"],
    ["Country multiplier", `${num(d.country.factor)}×`, d.country.name],
    ["Churches / Christmas features", `${churches} / ${xmas}`, "mapped nearby"],
  ];
  $("loc-tiles").innerHTML = tiles
    .map(([k, v, sub]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}<small>${esc(sub)}</small></dd></div>`)
    .join("");

  const ranked = music
    .filter((v) => v.name)
    .filter((v, i, all) => all.findIndex((o) => o.name === v.name && o.type === v.type) === i)
    .map((v) => ({ v, risk: venueRisk(v, d) }))
    .sort((a, b) => b.risk - a.risk)
    .slice(0, 8);
  $("risk-list").innerHTML = ranked.length
    ? ranked
        .map(
          ({ v, risk }) =>
            `<li><span class="pct">${pct1(risk)}</span> ${esc(v.name)} <span class="kind">${esc(VENUE_TYPES[v.type].label.toLowerCase())}, ${VENUE_TYPES[v.type].dwellMinutes} min</span></li>`,
        )
        .join("")
    : `<li>No named venues mapped here. Either you are safe or OpenStreetMap is thin in this area.</li>`;

  const rows = VENUE_IDS.map((id) => ({ id, n: s.venues?.filter((v) => v.type === id).length ?? 0 }))
    .filter((r) => r.n > 0)
    .sort((a, b) => b.n - a.n);
  $("mix-table").innerHTML =
    `<thead><tr><th>Type</th><th class="num">Count</th><th class="num">Per visit</th></tr></thead><tbody>` +
    rows
      .map(
        (r) =>
          `<tr><td>${esc(VENUE_TYPES[r.id].label)}</td><td class="num">${r.n}</td><td class="num">${pct1(
            visitRisk(r.id, VENUE_TYPES[r.id].dwellMinutes, d.country.factor, d.dayOfSeason),
          )}</td></tr>`,
      )
      .join("") +
    `</tbody>`;
};

const renderQuick = (d: Derived): void => {
  const type = $<HTMLSelectElement>("quick-type").value as VenueTypeId;
  const minutes = Math.min(600, Math.max(1, Number($<HTMLInputElement>("quick-min").value) || 0));
  const p = visitRisk(type, minutes, d.country.factor, d.dayOfSeason);
  $("quick-out").textContent = `About ${pct1(p)} chance you hear it before you leave.`;
};

const renderSliders = (s: State): void => {
  CHANNELS.forEach((c) => {
    const input = $<HTMLInputElement>(`in-${c.id}`);
    const value = s.habits[c.id];
    if (Number(input.value) !== value) input.value = String(value);
    $(`out-${c.id}`).innerHTML = `${num(value)} <small>${c.unit === "h/week" ? "h/wk" : "left"}</small>`;
  });
  const active = PRESETS.find((p) => CHANNEL_IDS.every((id) => p.habits[id] === s.habits[id]));
  PRESETS.forEach((p) => $(`preset-${p.id}`).setAttribute("aria-pressed", String(p.id === active?.id)));
  $("preset-blurb").textContent = active ? active.blurb : "Custom profile.";
};

const render = (): void => {
  const d = derive(state, new Date());
  $("season-year").textContent = String(d.status.season.year);
  $("hero-label").textContent = heroLabel(d.status, state.endRule, state.name);
  $("hero-pct").textContent = pct(d.result.pOut);
  $("hero-range").textContent = `80% range ${pct(d.result.lo)} to ${pct(d.result.hi)}, from uncertainty in the inputs`;
  $("hero-verdict").textContent = verdict(d.result.pOut);
  $("stat-left").textContent = timeLeft(d.status);
  $("stat-threat").textContent = d.result.contributions[0]?.label ?? "Nothing";
  $("stat-place").textContent = state.place
    ? `${state.place.label} (${d.country.name}, ${num(d.country.factor)}×)`
    : "Not set, assuming US average";

  const curveHost = $("curve");
  const geo = curveChart(d.result.curve, d.status.phase === "during" ? "Now" : "Start");
  curveHost.innerHTML = geo.svg;
  wireCurve(curveHost, geo);
  const barsHost = $("bars");
  barsHost.innerHTML = barChart(d.result.contributions);
  wireBars(barsHost);
  $("data-table").innerHTML = dataTable(d.result);

  renderSliders(state);
  renderLocation(state, d);
  renderMap(state, d);
  renderQuick(d);
  history.replaceState(null, "", toHash(state));
  announce(`${pct(d.result.pOut)} chance of being knocked out. ${verdict(d.result.pOut)}`);
};

let announceTimer: number | undefined;

const announce = (text: string): void => {
  window.clearTimeout(announceTimer);
  announceTimer = window.setTimeout(() => {
    $("live").textContent = text;
  }, 900);
};

const update = (patch: Partial<State>): void => {
  state = { ...state, ...patch };
  render();
};

const setStatus = (text: string, error = false): void => {
  const el = $("loc-status");
  el.textContent = text;
  el.classList.toggle("error", error);
};

const loadPlace = async (place: Place, radius: number): Promise<void> => {
  update({ place, venues: null, radius });
  setStatus(`Counting speakers around ${place.label}…`);
  try {
    const venues = await fetchVenues(place.lat, place.lon, radius);
    update({ venues });
    setStatus(
      venues.length
        ? `Found ${venues.length} mapped places around ${place.label}.`
        : `Nothing mapped around ${place.label}. Try a bigger radius.`,
    );
  } catch {
    setStatus(
      "Could not load nearby places from OpenStreetMap. Your estimate still uses your country and habits. Try again in a minute.",
      true,
    );
  }
};

const locate = (): void => {
  if (!navigator.geolocation) {
    setStatus("This browser cannot share a location. Search for a place instead.", true);
    return;
  }
  setStatus("Asking your browser where you are…");
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const place = await reversePlace(pos.coords.latitude, pos.coords.longitude);
      await loadPlace(place, state.radius);
    },
    () => setStatus("Location was not shared. Search for a place instead.", true),
    { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 },
  );
};

const search = async (query: string): Promise<void> => {
  if (!query.trim()) return;
  setStatus(`Looking up ${query}…`);
  try {
    const place = await searchPlace(query);
    if (!place) {
      setStatus(`Could not find “${query}”. Try adding a city or country.`, true);
      return;
    }
    await loadPlace(place, state.radius);
  } catch {
    setStatus("The place search is unavailable right now. Try again in a minute.", true);
  }
};

const buildSliders = (): void => {
  const groups = [...new Set(CHANNELS.map((c) => c.group))];
  $("sliders").innerHTML = groups
    .map(
      (g) =>
        `<div class="slider-group"><h3>${esc(g)}</h3>` +
        CHANNELS.filter((c) => c.group === g)
          .map(
            (c) =>
              `<div class="slider-row"><label for="in-${c.id}"><strong>${esc(c.label)}</strong><span>${esc(c.hint)}</span></label>` +
              `<input type="range" id="in-${c.id}" min="0" max="${c.max}" step="${c.step}" value="0" />` +
              `<output id="out-${c.id}" for="in-${c.id}"></output></div>`,
          )
          .join("") +
        `</div>`,
    )
    .join("");
  CHANNELS.forEach((c) => {
    $<HTMLInputElement>(`in-${c.id}`).addEventListener("input", (ev) => {
      const value = Number((ev.target as HTMLInputElement).value);
      update({ habits: { ...state.habits, [c.id as ChannelId]: value } });
    });
  });
  $("presets").innerHTML = PRESETS.map(
    (p) => `<button type="button" id="preset-${p.id}" aria-pressed="false">${esc(p.label)}</button>`,
  ).join("");
  PRESETS.forEach((p) => $(`preset-${p.id}`).addEventListener("click", () => update({ habits: p.habits })));
};

const sourceLink = (s: { label: string; url: string }): string =>
  `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a>`;

const buildMethods = (): void => {
  const reference = simulate(
    {
      habits: DEFAULT_HABITS,
      countryFactor: 1,
      densityFactor: 1,
      days: seasonStatus(new Date(new Date().getFullYear(), 9, 1), "official").days,
    },
    4000,
  );
  const priorRows = Object.values(PRIORS)
    .map(
      (p) =>
        `<tr><td>${esc(p.label)}<br><span class="grade ${p.grade}">${p.grade}</span></td>` +
        `<td class="num">${num(p.median, 4)}<br><small>${num(p.lo, 4)} to ${num(p.hi, 4)}</small></td>` +
        `<td>${esc(p.basis)}${p.sources.length ? `<br><small>${p.sources.map(sourceLink).join("; ")}</small>` : ""}</td></tr>`,
    )
    .join("");
  const venueRows = VENUE_IDS.filter((id) => id !== "church")
    .map(
      (id) =>
        `<tr><td>${esc(VENUE_TYPES[id].label)}</td><td class="num">${Math.round(VENUE_TYPES[id].holidayShare * 100)}%</td><td class="num">${VENUE_TYPES[id].dwellMinutes} min</td></tr>`,
    )
    .join("");
  const countryRows = Object.values(COUNTRIES)
    .sort((a, b) => b.factor - a.factor)
    .map((c) => `<tr><td>${esc(c.name)}</td><td class="num">${num(c.factor)}×</td><td>${esc(c.note)}</td></tr>`)
    .join("");
  const benchLo = pct(1 - BENCHMARK.winnerShareHigh);
  const benchHi = pct(1 - BENCHMARK.winnerShareLow);
  $("methods-body").innerHTML = `
    <p>Hearing the song is treated as a rare event that can strike at any moment you are near a speaker, so the
    model is a <strong>survival model</strong>. Every source of music contributes a hazard, the hazards add up over
    the days you have left, and your chance of still being in is the exponential of minus the total.</p>
    <div class="eq">P(out) = 1 − exp(−Σ hazardᵢ)
hazard(venue)  = hours × songs/hour × share of songs that are holiday × share of holiday songs that are LDB
hazard(radio)  = hours × songs/hour × share of spins that are LDB
hazard(event)  = count × chance per event
hazard(ambient)= days × base rate × √(venue density near you ÷ ${40}/km²)
every term × country multiplier × seasonal ramp</div>
    <p>None of the inputs is known exactly, so the page does not run the formula once. It draws 1,500 plausible
    sets of parameters from the ranges below, runs each, and reports the average as your probability and the
    10th to 90th percentile as the range. A wide range means the answer depends on things nobody has measured.</p>

    <h3>Does it match reality?</h3>
    <p>The only field data on this game is the results wall on the
    ${sourceLink(SOURCES.ldbc)}, where the organiser reported 24% of players surviving in 2015 and 28% in 2016,
    so ${benchLo} to ${benchHi} knocked out. Run over a full season for the Typical US profile, this model gives
    <strong>${pct(reference.pOut)}</strong> (80% range ${pct(reference.lo)} to ${pct(reference.hi)}), so the
    benchmark sits inside the model’s range but the central estimate may run a little hot. The measured and
    derived parameters were fixed first; the assumed ones were then chosen inside their plausible ranges with this
    benchmark in view, so the agreement is a sanity check, not an independent test. The benchmark is soft too:
    players who report are volunteers, and losers may be keener to tell the story.</p>

    <h3>Parameters</h3>
    <p><span class="grade measured">measured</span> comes from logged data.
    <span class="grade derived">derived</span> is calculated from published figures.
    <span class="grade assumed">assumed</span> is informed judgment with a deliberately wide range.</p>
    <details><summary>All ${Object.keys(PRIORS).length} parameters, with ranges and sources</summary>
    <div class="table-wrap"><table class="wide"><thead><tr><th>Parameter</th><th class="num">Median, 90% range</th><th>Basis</th></tr></thead><tbody>${priorRows}</tbody></table></div></details>

    <h3>Holiday-music share by venue</h3>
    <p>Share of songs that are holiday music once the season is in full swing, and the visit length used for the
    per-visit figures on the map. Anchors: ${sourceLink(SOURCES.playnetwork)} and ${sourceLink(SOURCES.retail)}.
    Venues ramp from 80% of these values on Black Friday to 100% two weeks in, since most but not all businesses
    switch over at Thanksgiving.</p>
    <details><summary>Venue table</summary>
    <div class="table-wrap"><table><thead><tr><th>Venue</th><th class="num">Holiday share</th><th class="num">Typical visit</th></tr></thead><tbody>${venueRows}</tbody></table></div></details>

    <h3>What location changes</h3>
    <ul>
      <li><strong>Venues near you</strong> come live from OpenStreetMap through the Overpass API: every mapped shop,
      restaurant, café, bar, gym, Christian church and <code>xmas:feature</code> (Christmas markets, trees, displays)
      inside the radius. Their density scales your ambient exposure, on a square-root curve capped between 0.25× and 3×.</li>
      <li><strong>Country</strong> scales everything. Only the US figures are measured; the rest are judgment calls,
      listed below, and carry an extra uncertainty factor.</li>
      <li><strong>Time you actually spend in venues</strong> comes from you, not the map. The Typical profile starts from
      the ${sourceLink(SOURCES.atus)}: 0.31 hours a day buying consumer goods, raised about 30% for December.</li>
    </ul>
    <details><summary>Country multipliers</summary>
    <div class="table-wrap"><table class="wide"><thead><tr><th>Country</th><th class="num">Multiplier</th><th>Why</th></tr></thead><tbody>${countryRows}</tbody></table></div>
    <p>Anywhere not listed uses 0.3×.</p></details>

    <h3>Rules assumed</h3>
    <p>The game starts at 12:01 am on Black Friday. The official site ends it at 11:59 pm on December 23; many
    families play through Christmas Eve, so there is a switch for that. Any version counts, covers and the
    Bowie/Crosby duet included. Being deliberately ambushed does not count under the official rules, so sabotage
    by siblings is not modelled.</p>

    <h3>Known weaknesses</h3>
    <ul>
      <li>No public dataset says which businesses play music, let alone which songs. Venue type is a proxy.</li>
      <li>The radio share comes from a ranking plus a fitted curve, not from a spin count for this song.</li>
      <li>Hazards are treated as independent and constant within a day. Real playlists repeat on a loop, which makes
      long stays slightly safer per hour than short ones.</li>
      <li>OpenStreetMap coverage is uneven. A thinly mapped town looks safer than it is.</li>
      <li>TV, event and ambient rates are educated guesses, which is why their ranges are wide.</li>
    </ul>

    <h3>Sources</h3>
    <ul>${Object.values(SOURCES).map((s) => `<li>${sourceLink(s)}</li>`).join("")}</ul>`;
};

const init = (): void => {
  buildSliders();
  buildMethods();
  renderLegend();
  $<HTMLSelectElement>("quick-type").innerHTML = VENUE_IDS.filter((id) => id !== "church")
    .map((id) => `<option value="${id}">${esc(VENUE_TYPES[id].label)}</option>`)
    .join("");
  $<HTMLSelectElement>("radius").value = String(state.radius);
  $<HTMLSelectElement>("end-rule").value = state.endRule;
  $<HTMLInputElement>("name").value = state.name;

  $("btn-locate").addEventListener("click", locate);
  $<HTMLFormElement>("search-form").addEventListener("submit", (ev) => {
    ev.preventDefault();
    void search($<HTMLInputElement>("search-input").value);
  });
  $<HTMLSelectElement>("radius").addEventListener("change", (ev) => {
    const radius = Number((ev.target as HTMLSelectElement).value);
    if (state.place) void loadPlace(state.place, radius);
    else update({ radius });
  });
  $<HTMLSelectElement>("end-rule").addEventListener("change", (ev) =>
    update({ endRule: (ev.target as HTMLSelectElement).value as EndRule }),
  );
  $<HTMLInputElement>("name").addEventListener("input", (ev) =>
    update({ name: (ev.target as HTMLInputElement).value.slice(0, 30) }),
  );
  $("quick-type").addEventListener("change", render);
  $("quick-min").addEventListener("input", render);
  $("btn-share").addEventListener("click", async () => {
    const url = `${location.origin}${location.pathname}${toHash(state)}`;
    try {
      await navigator.clipboard.writeText(url);
      $("share-status").textContent = "Link copied.";
    } catch {
      $("share-status").textContent = url;
    }
  });
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", render);

  render();
  if (initial.lat !== undefined && initial.lon !== undefined) {
    const { lat, lon } = initial;
    void reversePlace(lat, lon).then((place) => loadPlace(place, state.radius));
  }
};

init();
