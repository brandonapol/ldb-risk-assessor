export type EndRule = "official" | "christmasEve";

export type Season = {
  readonly year: number;
  readonly start: Date;
  readonly end: Date;
};

export type SeasonDay = {
  readonly date: Date;
  readonly fraction: number;
  readonly dayOfSeason: number;
};

export type SeasonStatus =
  | { readonly phase: "before"; readonly season: Season; readonly days: readonly SeasonDay[] }
  | { readonly phase: "during"; readonly season: Season; readonly days: readonly SeasonDay[] }
  | { readonly phase: "after"; readonly season: Season; readonly days: readonly SeasonDay[] };

const DAY_MS = 86_400_000;

export const thanksgiving = (year: number): Date => {
  const nov1 = new Date(year, 10, 1);
  const firstThursday = 1 + ((4 - nov1.getDay() + 7) % 7);
  return new Date(year, 10, firstThursday + 21);
};

export const seasonFor = (year: number, endRule: EndRule): Season => {
  const tg = thanksgiving(year);
  const start = new Date(year, 10, tg.getDate() + 1, 0, 1, 0);
  const end = new Date(year, 11, endRule === "official" ? 24 : 25, 0, 0, 0);
  return { year, start, end };
};

const startOfDay = (d: Date): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate());

const daysBetween = (a: Date, b: Date): number =>
  Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / DAY_MS);

const fullSeasonDays = (season: Season): readonly SeasonDay[] => {
  const n = daysBetween(season.start, season.end);
  return Array.from({ length: n }, (_, i) => ({
    date: new Date(season.start.getFullYear(), season.start.getMonth(), season.start.getDate() + i),
    fraction: 1,
    dayOfSeason: i,
  }));
};

export const seasonStatus = (now: Date, endRule: EndRule): SeasonStatus => {
  const season = seasonFor(now.getFullYear(), endRule);
  if (now.getTime() < season.start.getTime()) {
    return { phase: "before", season, days: fullSeasonDays(season) };
  }
  if (now.getTime() >= season.end.getTime()) {
    const upcoming = seasonFor(now.getFullYear() + 1, endRule);
    return { phase: "after", season: upcoming, days: fullSeasonDays(upcoming) };
  }
  const elapsed = daysBetween(season.start, now);
  const msIntoDay = now.getTime() - startOfDay(now).getTime();
  const days = fullSeasonDays(season)
    .slice(elapsed)
    .map((d, i) => (i === 0 ? { ...d, fraction: Math.max(0, 1 - msIntoDay / DAY_MS) } : d));
  return { phase: "during", season, days };
};

export const adoptionRamp = (dayOfSeason: number): number => {
  const rampDays = 13;
  return dayOfSeason >= rampDays ? 1 : 0.8 + (0.2 * dayOfSeason) / rampDays;
};
