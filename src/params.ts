export type Grade = "measured" | "derived" | "assumed";

export type Source = { readonly label: string; readonly url: string };

export type Prior = {
  readonly label: string;
  readonly unit: string;
  readonly median: number;
  readonly lo: number;
  readonly hi: number;
  readonly grade: Grade;
  readonly basis: string;
  readonly sources: readonly Source[];
};

const SRC = {
  wltw: {
    label: "I Analyzed 122 Hours of Holiday Radio (Towards Data Science)",
    url: "https://towardsdatascience.com/i-analyzed-122-hours-of-holiday-radio-874b5c2cd3ae",
  },
  flowing: {
    label: "Old Christmas songs get all the play time (FlowingData)",
    url: "https://flowingdata.com/2018/12/21/old-christmas-songs-get-all-the-play-time/",
  },
  fte: {
    label: "Which Christmas Songs You’re Most Likely To Hear On The Radio (FiveThirtyEight)",
    url: "https://fivethirtyeight.com/features/which-christmas-songs-youre-most-likely-to-hear-on-the-radio",
  },
  wash: {
    label: "The Little Drummer Boy (Wikipedia), WASH-FM rotation of the Bowie/Crosby duet",
    url: "https://en.wikipedia.org/wiki/The_Little_Drummer_Boy",
  },
  retail: {
    label: "When should stores start playing Christmas music? (Fox / Macy’s, Soundtrack Your Brand)",
    url: "https://www.fox5atlanta.com/news/when-should-stores-start-playing-christmas-music-how-retailers-decide",
  },
  playnetwork: {
    label: "Is Bing Crosby on the way out? (RetailWire, PlayNetwork holiday-mix shares)",
    url: "https://retailwire.com/discussion/is-bing-crosby-on-the-way-out/",
  },
  atus: {
    label: "American Time Use Survey 2024, Table A-1 (BLS)",
    url: "https://www.bls.gov/tus/tables/a1-2024.pdf",
  },
  ldbc: {
    label: "Little Drummer Boy Challenge, official site and post-game results",
    url: "https://littledrummerboychallenge.com/",
  },
  radioinsight: {
    label: "How Christmas radio handles religious songs (RadioInsight)",
    url: "https://radioinsight.com/blogs/289132/how-christmas-radio-handles-religious-songs-in-2024/",
  },
  warm: {
    label: "Which country plays the most Christmas songs on the radio? (WARM)",
    url: "https://warmmusic.net/post/which-country-plays-the-most-christmas-songs-on-the-radio/",
  },
} as const satisfies Record<string, Source>;

export const SOURCES = SRC;

export const PRIORS = {
  songsPerHourRadio: {
    label: "Songs per hour, all-Christmas radio",
    unit: "songs/h",
    median: 12.4,
    lo: 11,
    hi: 14,
    grade: "measured",
    basis: "1,510 songs logged over 122 hours of New York’s WLTW holiday format.",
    sources: [SRC.wltw],
  },
  ldbShareRadio: {
    label: "Share of Christmas-radio spins that are Little Drummer Boy (any version)",
    unit: "fraction",
    median: 0.009,
    lo: 0.005,
    hi: 0.016,
    grade: "derived",
    basis:
      "FiveThirtyEight ranks it #23 and finds the top 53 songs take 90% of spins. A Zipf curve over an ~80-song rotation reproduces that concentration (top 53 = 92%) and puts rank 23 at 0.9% of spins, about 2.6 plays a day. Cross-check: one station reports the Bowie/Crosby version alone airs once or twice a day.",
    sources: [SRC.fte, SRC.flowing, SRC.wash],
  },
  songsPerHourVenue: {
    label: "Songs per hour, in-store and playlist music",
    unit: "songs/h",
    median: 15,
    lo: 12,
    hi: 18,
    grade: "assumed",
    basis: "No ad breaks, 3 to 4 minute tracks, occasional announcements.",
    sources: [],
  },
  ldbSharePlaylist: {
    label: "Share of holiday tracks that are Little Drummer Boy on commercial and personal playlists",
    unit: "fraction",
    median: 0.005,
    lo: 0.002,
    hi: 0.012,
    grade: "assumed",
    basis:
      "Background-music libraries run hundreds of tracks deep and lean secular and upbeat, so the song is diluted relative to radio’s ~80-song rotation.",
    sources: [SRC.playnetwork],
  },
  venueHolidayScale: {
    label: "Scale on venue holiday-music shares",
    unit: "multiplier",
    median: 1,
    lo: 0.6,
    hi: 1.5,
    grade: "assumed",
    basis:
      "Per-venue shares are anchored on PlayNetwork clients running 25 to 50% holiday music and Macy’s running 100% from Black Friday. This multiplier carries the uncertainty in those anchors.",
    sources: [SRC.playnetwork, SRC.retail],
  },
  holidayTvPerHour: {
    label: "Knockout hazard per hour of holiday movies and specials",
    unit: "per hour",
    median: 0.012,
    lo: 0.004,
    hi: 0.04,
    grade: "assumed",
    basis: "Soundtracks and ad breaks; the 1968 Rankin/Bass special alone is an instant loss.",
    sources: [],
  },
  tvPerHour: {
    label: "Knockout hazard per hour of ordinary ad-supported TV and scrolling",
    unit: "per hour",
    median: 0.003,
    lo: 0.001,
    hi: 0.01,
    grade: "assumed",
    basis: "Seasonal ads and short-video soundtracks.",
    sources: [],
  },
  perService: {
    label: "Knockout chance per church service",
    unit: "per event",
    median: 0.01,
    lo: 0.003,
    hi: 0.04,
    grade: "assumed",
    basis: "It is a pop carol, not a hymnal standard, so ordinary Advent services rarely program it.",
    sources: [],
  },
  perConcert: {
    label: "Knockout chance per concert, pageant, recital or caroling outing",
    unit: "per event",
    median: 0.15,
    lo: 0.05,
    hi: 0.4,
    grade: "assumed",
    basis: "A staple of school and community holiday programs.",
    sources: [],
  },
  ambientPerDay: {
    label: "Ambient hazard per day from incidental exposure",
    unit: "per day",
    median: 0.004,
    lo: 0.001,
    hi: 0.015,
    grade: "assumed",
    basis:
      "Sidewalk speakers, a neighbour’s lights show, a coworker humming. Scaled by the density of music-playing venues around you from OpenStreetMap.",
    sources: [],
  },
  countryUncertainty: {
    label: "Uncertainty on the country multiplier",
    unit: "multiplier",
    median: 1,
    lo: 0.6,
    hi: 1.65,
    grade: "assumed",
    basis: "Country multipliers are informed judgment, not measurement, outside the US.",
    sources: [SRC.warm],
  },
} as const satisfies Record<string, Prior>;

export type PriorId = keyof typeof PRIORS;

export type VenueTypeId =
  | "department"
  | "seasonal"
  | "bigbox"
  | "grocery"
  | "shop"
  | "cafe"
  | "restaurant"
  | "bar"
  | "gym"
  | "xmas"
  | "church";

export type VenueType = {
  readonly label: string;
  readonly holidayShare: number;
  readonly dwellMinutes: number;
};

export const VENUE_TYPES: Record<VenueTypeId, VenueType> = {
  department: { label: "Department store or mall", holidayShare: 0.85, dwellMinutes: 50 },
  seasonal: { label: "Gift, toy, craft or garden shop", holidayShare: 0.8, dwellMinutes: 20 },
  bigbox: { label: "Big-box or variety store", holidayShare: 0.6, dwellMinutes: 40 },
  grocery: { label: "Grocery or convenience store", holidayShare: 0.5, dwellMinutes: 30 },
  shop: { label: "Other shop", holidayShare: 0.45, dwellMinutes: 15 },
  cafe: { label: "Café", holidayShare: 0.35, dwellMinutes: 30 },
  restaurant: { label: "Restaurant or fast food", holidayShare: 0.25, dwellMinutes: 50 },
  bar: { label: "Bar or pub", holidayShare: 0.12, dwellMinutes: 90 },
  gym: { label: "Gym", holidayShare: 0.08, dwellMinutes: 60 },
  xmas: { label: "Christmas market or display", holidayShare: 0.9, dwellMinutes: 45 },
  church: { label: "Church", holidayShare: 0, dwellMinutes: 60 },
};

export type ChannelKind = "venue" | "radio" | "playlist" | "holidayTv" | "tv" | "service" | "concert";

export type ChannelId =
  | "mall"
  | "errands"
  | "shops"
  | "dining"
  | "bars"
  | "gym"
  | "work"
  | "radio"
  | "playlists"
  | "holidayTv"
  | "tv"
  | "services"
  | "concerts";

export type Channel = {
  readonly id: ChannelId;
  readonly label: string;
  readonly hint: string;
  readonly kind: ChannelKind;
  readonly holidayShare: number;
  readonly unit: "h/week" | "left this season";
  readonly max: number;
  readonly step: number;
  readonly group: "Out and about" | "Listening and watching" | "Events";
};

export const CHANNELS: readonly Channel[] = [
  { id: "mall", label: "Malls and department stores", hint: "Near-wall-to-wall holiday music after Black Friday", kind: "venue", holidayShare: 0.85, unit: "h/week", max: 20, step: 0.25, group: "Out and about" },
  { id: "errands", label: "Grocery and big-box runs", hint: "Supermarkets, pharmacies, warehouse clubs", kind: "venue", holidayShare: 0.5, unit: "h/week", max: 20, step: 0.25, group: "Out and about" },
  { id: "shops", label: "Small shops and boutiques", hint: "Gift shops, bookstores, hardware stores", kind: "venue", holidayShare: 0.5, unit: "h/week", max: 20, step: 0.25, group: "Out and about" },
  { id: "dining", label: "Restaurants and cafés", hint: "Anywhere with a house playlist", kind: "venue", holidayShare: 0.28, unit: "h/week", max: 25, step: 0.5, group: "Out and about" },
  { id: "bars", label: "Bars and pubs", hint: "Mostly safe, mostly", kind: "venue", holidayShare: 0.12, unit: "h/week", max: 20, step: 0.5, group: "Out and about" },
  { id: "gym", label: "Gym", hint: "Rarely festive, never zero", kind: "venue", holidayShare: 0.08, unit: "h/week", max: 15, step: 0.5, group: "Out and about" },
  { id: "work", label: "Working where holiday music plays", hint: "Retail, restaurant or office with the speakers on", kind: "venue", holidayShare: 0.6, unit: "h/week", max: 50, step: 1, group: "Out and about" },
  { id: "radio", label: "All-Christmas radio", hint: "In the car, at the dentist, at grandma’s", kind: "radio", holidayShare: 1, unit: "h/week", max: 30, step: 0.25, group: "Listening and watching" },
  { id: "playlists", label: "Someone’s holiday playlist", hint: "Home, carpool, office speaker, parties", kind: "playlist", holidayShare: 1, unit: "h/week", max: 40, step: 0.5, group: "Listening and watching" },
  { id: "holidayTv", label: "Holiday movies and specials", hint: "Soundtracks are a minefield", kind: "holidayTv", holidayShare: 1, unit: "h/week", max: 30, step: 0.5, group: "Listening and watching" },
  { id: "tv", label: "Other TV with ads, and scrolling", hint: "Seasonal ads and short-video audio", kind: "tv", holidayShare: 1, unit: "h/week", max: 50, step: 1, group: "Listening and watching" },
  { id: "services", label: "Church services", hint: "Including the ones before the deadline only", kind: "service", holidayShare: 1, unit: "left this season", max: 12, step: 1, group: "Events" },
  { id: "concerts", label: "Concerts, pageants, recitals, caroling", hint: "School programs are the classic ambush", kind: "concert", holidayShare: 1, unit: "left this season", max: 10, step: 1, group: "Events" },
];

export type Habits = Record<ChannelId, number>;

export type Preset = { readonly id: string; readonly label: string; readonly blurb: string; readonly habits: Habits };

const habits = (h: Partial<Habits>): Habits => ({
  mall: 0, errands: 0, shops: 0, dining: 0, bars: 0, gym: 0, work: 0,
  radio: 0, playlists: 0, holidayTv: 0, tv: 0, services: 0, concerts: 0,
  ...h,
});

export const PRESETS: readonly Preset[] = [
  {
    id: "typical",
    label: "Typical",
    blurb: "Built from the American Time Use Survey: about 2.2 h/week buying consumer goods, bumped for December.",
    habits: habits({ mall: 0.5, errands: 1.5, shops: 0.75, dining: 2.5, bars: 0.5, gym: 1, radio: 0.5, playlists: 1, holidayTv: 1.5, tv: 8, services: 1, concerts: 1 }),
  },
  {
    id: "hermit",
    label: "Hermit",
    blurb: "Curbside pickup, headphones in, curtains drawn.",
    habits: habits({ errands: 0.5, tv: 3 }),
  },
  {
    id: "shopper",
    label: "Power shopper",
    blurb: "Every weekend at the mall until the list is done.",
    habits: habits({ mall: 4, errands: 2.5, shops: 3, dining: 4, bars: 1, gym: 1, radio: 1.5, playlists: 3, holidayTv: 3, tv: 8, services: 1, concerts: 1 }),
  },
  {
    id: "retail",
    label: "Retail worker",
    blurb: "Thirty hours a week under the store speakers.",
    habits: habits({ work: 30, errands: 1, dining: 2, bars: 1, radio: 0.5, playlists: 1, holidayTv: 1, tv: 6, concerts: 0 }),
  },
  {
    id: "choir",
    label: "Choir family",
    blurb: "Three pageants, weekly services, carols in the minivan.",
    habits: habits({ mall: 1, errands: 2, shops: 1, dining: 2, gym: 1, radio: 3, playlists: 6, holidayTv: 4, tv: 5, services: 4, concerts: 3 }),
  },
];

export const DEFAULT_HABITS: Habits = (PRESETS[0] as Preset).habits;

export type Country = { readonly name: string; readonly factor: number; readonly note: string };

export const DEFAULT_COUNTRY: Country = {
  name: "Elsewhere",
  factor: 0.3,
  note: "No specific information; assumed far less exposure than the US.",
};

export const COUNTRIES: Record<string, Country> = {
  us: { name: "United States", factor: 1, note: "Home turf. Every other number here is measured or anchored in the US." },
  ca: { name: "Canada", factor: 0.95, note: "Same radio formats and retail chains as the US." },
  ph: { name: "Philippines", factor: 1, note: "Christmas music runs from September, so the season is saturated." },
  es: { name: "Spain", factor: 0.9, note: "Raphael’s El Tamborilero is a national standard." },
  mx: { name: "Mexico", factor: 0.7, note: "El Niño del Tambor is a seasonal staple across Latin America." },
  gb: { name: "United Kingdom", factor: 0.55, note: "UK rotations favour Wham!, Slade and Mariah; the Bowie/Crosby duet is the main threat." },
  ie: { name: "Ireland", factor: 0.55, note: "Rotation similar to the UK." },
  au: { name: "Australia", factor: 0.5, note: "Shorter, lighter in-store holiday rotation." },
  nz: { name: "New Zealand", factor: 0.5, note: "Shorter, lighter in-store holiday rotation." },
  de: { name: "Germany", factor: 0.5, note: "Europe’s heaviest Christmas radio airplay, but the song is a small part of it." },
  at: { name: "Austria", factor: 0.5, note: "Rotation similar to Germany." },
  ch: { name: "Switzerland", factor: 0.45, note: "Rotation similar to Germany." },
  nl: { name: "Netherlands", factor: 0.45, note: "English-language pop Christmas rotation." },
  be: { name: "Belgium", factor: 0.4, note: "English-language pop Christmas rotation." },
  fr: { name: "France", factor: 0.3, note: "L'Enfant au tambour exists, but stores play little Christmas music." },
  it: { name: "Italy", factor: 0.3, note: "Limited English-language carol rotation." },
  pt: { name: "Portugal", factor: 0.35, note: "Limited carol rotation." },
  se: { name: "Sweden", factor: 0.35, note: "Local repertoire dominates." },
  no: { name: "Norway", factor: 0.35, note: "Local repertoire dominates." },
  dk: { name: "Denmark", factor: 0.35, note: "Local repertoire dominates." },
  fi: { name: "Finland", factor: 0.3, note: "Local repertoire dominates." },
  br: { name: "Brazil", factor: 0.4, note: "Christmas retail music is common; the song less so." },
  ar: { name: "Argentina", factor: 0.5, note: "El Tamborilero is familiar." },
  co: { name: "Colombia", factor: 0.6, note: "El Tamborilero is a villancico standard." },
  jp: { name: "Japan", factor: 0.15, note: "Christmas pop is everywhere in stores, but this song is rare." },
  kr: { name: "South Korea", factor: 0.15, note: "Pop carols dominate." },
  cn: { name: "China", factor: 0.05, note: "Very little exposure." },
  in: { name: "India", factor: 0.08, note: "Very little exposure outside a few cities." },
};

export const countryFor = (code: string | null): Country =>
  (code ? COUNTRIES[code.toLowerCase()] : undefined) ?? (code ? DEFAULT_COUNTRY : (COUNTRIES["us"] as Country));

export const BENCHMARK = {
  winnerShareLow: 0.24,
  winnerShareHigh: 0.28,
  note: "Share of players on the official site’s results wall who survived, 2015 and 2016.",
  source: SRC.ldbc,
} as const;

export const REFERENCE_DENSITY_PER_KM2 = 40;
