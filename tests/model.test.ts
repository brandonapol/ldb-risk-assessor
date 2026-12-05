import { describe, expect, it } from "vitest";
import { densityFactor, hazardsByDay, medianParams, simulate, visitRisk } from "../src/model";
import { classify, overpassQuery, parseOverpass } from "../src/osm";
import { BENCHMARK, DEFAULT_HABITS, PRESETS, type Habits } from "../src/params";
import { adoptionRamp, seasonFor, seasonStatus, thanksgiving } from "../src/season";

const fullSeason = seasonStatus(new Date(2026, 10, 1), "official").days;
const zero: Habits = Object.fromEntries(Object.keys(DEFAULT_HABITS).map((k) => [k, 0])) as Habits;
const input = (habits: Habits, countryFactor = 1) => ({ habits, countryFactor, densityFactor: 1, days: fullSeason });

describe("season", () => {
  it("finds Thanksgiving", () => {
    expect(thanksgiving(2026).getDate()).toBe(26);
    expect(thanksgiving(2025).getDate()).toBe(27);
    expect(thanksgiving(2023).getDate()).toBe(23);
  });

  it("runs Black Friday through Dec 23 under the official rule", () => {
    const s = seasonFor(2026, "official");
    expect([s.start.getMonth(), s.start.getDate()]).toEqual([10, 27]);
    expect(fullSeason.length).toBe(27);
    expect(seasonStatus(new Date(2026, 10, 1), "christmasEve").days.length).toBe(28);
  });

  it("counts the rest of today as a partial day", () => {
    const st = seasonStatus(new Date(2026, 11, 5, 18, 0), "official");
    expect(st.phase).toBe("during");
    expect(st.days.length).toBe(19);
    expect(st.days[0]?.fraction).toBeCloseTo(0.25);
    expect(st.days[0]?.dayOfSeason).toBe(8);
  });

  it("rolls to next year after the deadline", () => {
    const st = seasonStatus(new Date(2026, 11, 26), "official");
    expect(st.phase).toBe("after");
    expect(st.season.year).toBe(2027);
  });

  it("ramps adoption from 0.8 to 1", () => {
    expect(adoptionRamp(0)).toBeCloseTo(0.8);
    expect(adoptionRamp(13)).toBe(1);
    expect(adoptionRamp(30)).toBe(1);
  });
});

describe("model", () => {
  it("only leaves ambient risk when habits are zero", () => {
    const r = simulate(input(zero));
    expect(r.contributions.map((c) => c.id)).toEqual(["ambient"]);
    expect(r.pOut).toBeGreaterThan(0.02);
    expect(r.pOut).toBeLessThan(0.3);
  });

  it("is deterministic for a fixed seed", () => {
    expect(simulate(input(DEFAULT_HABITS)).pOut).toBe(simulate(input(DEFAULT_HABITS)).pOut);
  });

  it("is monotone in exposure, country factor and time", () => {
    const base = simulate(input(DEFAULT_HABITS));
    const more = simulate(input({ ...DEFAULT_HABITS, radio: DEFAULT_HABITS.radio + 5 }));
    const abroad = simulate(input(DEFAULT_HABITS, 0.3));
    expect(more.pOut).toBeGreaterThan(base.pOut);
    expect(abroad.pOut).toBeLessThan(base.pOut);
    base.curve.reduce((prev, pt) => {
      expect(pt.pOut).toBeGreaterThanOrEqual(prev);
      expect(pt.lo).toBeLessThanOrEqual(pt.hi);
      return pt.pOut;
    }, 0);
    expect(base.curve.at(-1)?.pOut).toBeCloseTo(base.pOut, 10);
  });

  it("attributes the whole knockout probability across sources", () => {
    const r = simulate(input(DEFAULT_HABITS));
    expect(r.contributions.reduce((s, c) => s + c.pFirst, 0)).toBeCloseTo(r.pOut, 10);
  });

  it("matches the closed form at median parameters", () => {
    const p = medianParams();
    const rows = hazardsByDay(input({ ...zero, radio: 7 }), p);
    const total = rows.flat().reduce((s, x) => s + x, 0);
    const ambient = (rows.at(-1) ?? []).reduce((s, x) => s + x, 0);
    expect(total - ambient).toBeCloseTo(27 * p.songsPerHourRadio * p.ldbShareRadio, 10);
  });

  it("lands near the official site's self-reported knockout rate for the typical profile", () => {
    const r = simulate(input(DEFAULT_HABITS), 4000);
    expect(r.pOut).toBeGreaterThan(1 - BENCHMARK.winnerShareHigh - 0.08);
    expect(r.pOut).toBeLessThan(1 - BENCHMARK.winnerShareLow + 0.08);
  });

  it("orders the presets sensibly", () => {
    const p = (id: string) => simulate(input(PRESETS.find((x) => x.id === id)!.habits)).pOut;
    expect(p("hermit")).toBeLessThan(p("typical"));
    expect(p("typical")).toBeLessThan(p("shopper"));
    expect(p("retail")).toBeGreaterThan(0.9);
  });

  it("scores a mall visit above a bar visit", () => {
    expect(visitRisk("department", 60, 1, 20)).toBeGreaterThan(visitRisk("bar", 60, 1, 20));
    expect(visitRisk("department", 60, 1, 20)).toBeCloseTo(1 - Math.exp(-15 * 0.85 * 0.005), 10);
  });

  it("clamps the density factor", () => {
    expect(densityFactor(0, 1000)).toBe(0.25);
    expect(densityFactor(126, 1000)).toBeCloseTo(1, 1);
    expect(densityFactor(100000, 1000)).toBe(3);
  });
});

describe("osm", () => {
  it("classifies tags", () => {
    expect(classify({ shop: "mall" })).toBe("department");
    expect(classify({ shop: "supermarket" })).toBe("grocery");
    expect(classify({ shop: "car_repair" })).toBeNull();
    expect(classify({ shop: "books" })).toBe("shop");
    expect(classify({ amenity: "cafe" })).toBe("cafe");
    expect(classify({ amenity: "place_of_worship", religion: "christian" })).toBe("church");
    expect(classify({ amenity: "place_of_worship", religion: "buddhist" })).toBeNull();
    expect(classify({ "xmas:feature": "market", amenity: "marketplace" })).toBe("xmas");
    expect(classify({ leisure: "fitness_centre" })).toBe("gym");
    expect(classify({ highway: "bus_stop" })).toBeNull();
  });

  it("builds a bounded query and parses nodes and ways", () => {
    expect(overpassQuery(30.2672, -97.7431, 1000)).toContain("(around:1000,30.26720,-97.74310)");
    const venues = parseOverpass({
      elements: [
        { type: "node", id: 1, lat: 1, lon: 2, tags: { shop: "gift", name: "Tinsel" } },
        { type: "way", id: 2, center: { lat: 3, lon: 4 }, tags: { shop: "mall" } },
        { type: "way", id: 3, tags: { shop: "mall" } },
        { type: "node", id: 4, lat: 1, lon: 2, tags: { amenity: "bench" } },
      ],
    });
    expect(venues).toEqual([
      { id: "node/1", name: "Tinsel", type: "seasonal", lat: 1, lon: 2 },
      { id: "way/2", name: "", type: "department", lat: 3, lon: 4 },
    ]);
  });
});
