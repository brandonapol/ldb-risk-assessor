import {
  CHANNELS,
  PRIORS,
  REFERENCE_DENSITY_PER_KM2,
  VENUE_TYPES,
  type Channel,
  type ChannelId,
  type Habits,
  type PriorId,
  type VenueTypeId,
} from "./params";
import { mulberry32, quantile, sampleLogNormal, type Rng } from "./rng";
import { adoptionRamp, type SeasonDay } from "./season";

export type ParamDraw = Record<PriorId, number>;

export type SourceId = ChannelId | "ambient";

export type ModelInput = {
  readonly habits: Habits;
  readonly countryFactor: number;
  readonly densityFactor: number;
  readonly days: readonly SeasonDay[];
};

export type DayPoint = {
  readonly date: Date;
  readonly pOut: number;
  readonly lo: number;
  readonly hi: number;
};

export type Contribution = {
  readonly id: SourceId;
  readonly label: string;
  readonly pFirst: number;
};

export type Result = {
  readonly pOut: number;
  readonly lo: number;
  readonly hi: number;
  readonly curve: readonly DayPoint[];
  readonly contributions: readonly Contribution[];
  readonly expectedHazard: number;
};

const PRIOR_IDS = Object.keys(PRIORS) as PriorId[];

export const medianParams = (): ParamDraw =>
  Object.fromEntries(PRIOR_IDS.map((id) => [id, PRIORS[id].median])) as ParamDraw;

export const drawParams = (rng: Rng): ParamDraw =>
  Object.fromEntries(
    PRIOR_IDS.map((id) => [id, sampleLogNormal(rng, PRIORS[id].median, PRIORS[id].lo, PRIORS[id].hi)]),
  ) as ParamDraw;

const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));

export const venueHourlyHazard = (holidayShare: number, p: ParamDraw): number =>
  p.songsPerHourVenue * clamp(holidayShare * p.venueHolidayScale, 0, 1) * p.ldbSharePlaylist;

const unitHazard = (c: Channel, p: ParamDraw): number => {
  switch (c.kind) {
    case "venue":
      return venueHourlyHazard(c.holidayShare, p);
    case "radio":
      return p.songsPerHourRadio * p.ldbShareRadio;
    case "playlist":
      return p.songsPerHourVenue * p.ldbSharePlaylist;
    case "holidayTv":
      return p.holidayTvPerHour;
    case "tv":
      return p.tvPerHour;
    case "service":
      return p.perService;
    case "concert":
      return p.perConcert;
  }
};

const ramped = (c: Channel): boolean => c.kind === "venue" || c.kind === "playlist";
const isEvent = (c: Channel): boolean => c.kind === "service" || c.kind === "concert";

export type DayWeights = {
  readonly ramped: number;
  readonly flat: number;
  readonly event: number;
};

export const dayWeights = (days: readonly SeasonDay[]): readonly DayWeights[] => {
  const total = days.reduce((s, d) => s + d.fraction, 0);
  return days.map((d) => ({
    ramped: (d.fraction * adoptionRamp(d.dayOfSeason)) / 7,
    flat: d.fraction / 7,
    event: total > 0 ? d.fraction / total : 0,
  }));
};

const channelWeight = (c: Channel, w: DayWeights): number =>
  isEvent(c) ? w.event : ramped(c) ? w.ramped : w.flat;

export const hazardsByDay = (input: ModelInput, p: ParamDraw): readonly (readonly number[])[] => {
  const scale = input.countryFactor * p.countryUncertainty;
  const weights = dayWeights(input.days);
  const channelRows = CHANNELS.map((c) => {
    const base = input.habits[c.id] * unitHazard(c, p) * scale;
    return weights.map((w) => base * channelWeight(c, w));
  });
  const ambient = weights.map(
    (w) => p.ambientPerDay * input.densityFactor * scale * w.ramped * 7,
  );
  return [...channelRows, ambient];
};

const SOURCE_LABELS: readonly { id: SourceId; label: string }[] = [
  ...CHANNELS.map((c) => ({ id: c.id as SourceId, label: c.label })),
  { id: "ambient", label: "Ambient: sidewalks, neighbours, hummers" },
];

const sum = (xs: readonly number[]): number => xs.reduce((s, x) => s + x, 0);

export const simulate = (input: ModelInput, draws = 1500, seed = 1958): Result => {
  const rng = mulberry32(seed);
  const nDays = input.days.length;
  const runs = Array.from({ length: draws }, () => {
    const rows = hazardsByDay(input, drawParams(rng));
    const perSource = rows.map(sum);
    const total = sum(perSource);
    const cumulative = Array.from({ length: nDays }, (_, d) => d).reduce<number[]>((acc, d) => {
      const prev = acc[d - 1] ?? 0;
      return [...acc, prev + sum(rows.map((r) => r[d] ?? 0))];
    }, []);
    return { perSource, total, cumulative };
  });

  const pOuts = runs.map((r) => 1 - Math.exp(-r.total));
  const sorted = [...pOuts].sort((a, b) => a - b);
  const mean = (xs: readonly number[]): number => (xs.length ? sum(xs) / xs.length : 0);

  const curve = input.days.map((day, d) => {
    const ps = runs.map((r) => 1 - Math.exp(-(r.cumulative[d] ?? 0)));
    const s = [...ps].sort((a, b) => a - b);
    return { date: day.date, pOut: mean(ps), lo: quantile(s, 0.1), hi: quantile(s, 0.9) };
  });

  const contributions = SOURCE_LABELS.map((src, i) => ({
    ...src,
    pFirst: mean(
      runs.map((r) => (r.total > 0 ? ((r.perSource[i] ?? 0) / r.total) * (1 - Math.exp(-r.total)) : 0)),
    ),
  }))
    .filter((c) => c.pFirst > 0)
    .sort((a, b) => b.pFirst - a.pFirst);

  return {
    pOut: mean(pOuts),
    lo: nDays ? quantile(sorted, 0.1) : 0,
    hi: nDays ? quantile(sorted, 0.9) : 0,
    curve,
    contributions,
    expectedHazard: mean(runs.map((r) => r.total)),
  };
};

export const visitRisk = (
  type: VenueTypeId,
  minutes: number,
  countryFactor: number,
  dayOfSeason: number,
  p: ParamDraw = medianParams(),
): number => {
  const hours = minutes / 60;
  const hazard =
    type === "church"
      ? p.perService * hours
      : venueHourlyHazard(VENUE_TYPES[type].holidayShare, p) * adoptionRamp(dayOfSeason) * hours;
  return 1 - Math.exp(-hazard * countryFactor);
};

export const densityFactor = (venueCount: number, radiusMeters: number): number => {
  const areaKm2 = (Math.PI * radiusMeters * radiusMeters) / 1e6;
  const density = venueCount / areaKm2;
  return clamp(Math.sqrt(density / REFERENCE_DENSITY_PER_KM2), 0.25, 3);
};
