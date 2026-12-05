import type { VenueTypeId } from "./params";

export type Tags = Readonly<Record<string, string>>;

export type Venue = {
  readonly id: string;
  readonly name: string;
  readonly type: VenueTypeId;
  readonly lat: number;
  readonly lon: number;
};

export type Place = {
  readonly lat: number;
  readonly lon: number;
  readonly label: string;
  readonly countryCode: string | null;
};

const DEPARTMENT = new Set(["mall", "department_store"]);
const SEASONAL = new Set(["gift", "toys", "craft", "garden_centre", "party", "candles", "interior_decoration", "houseware"]);
const BIGBOX = new Set(["variety_store", "general", "wholesale", "doityourself", "hardware", "electronics", "furniture"]);
const GROCERY = new Set(["supermarket", "convenience", "chemist", "greengrocer", "bakery", "butcher", "deli", "alcohol", "beverages"]);
const SILENT_SHOPS = new Set(["vacant", "no", "car_repair", "car", "car_parts", "storage_rental", "funeral_directors", "gas", "fuel", "laundry", "dry_cleaning", "tyres", "motorcycle", "trade"]);
const RESTAURANT = new Set(["restaurant", "fast_food", "food_court", "ice_cream"]);
const BAR = new Set(["bar", "pub", "biergarten", "nightclub"]);

export const classify = (tags: Tags): VenueTypeId | null => {
  if (tags["xmas:feature"]) return "xmas";
  const shop = tags["shop"];
  if (shop) {
    if (SILENT_SHOPS.has(shop)) return null;
    if (DEPARTMENT.has(shop)) return "department";
    if (SEASONAL.has(shop)) return "seasonal";
    if (BIGBOX.has(shop)) return "bigbox";
    if (GROCERY.has(shop)) return "grocery";
    return "shop";
  }
  const amenity = tags["amenity"];
  if (amenity) {
    if (amenity === "cafe") return "cafe";
    if (RESTAURANT.has(amenity)) return "restaurant";
    if (BAR.has(amenity)) return "bar";
    if (amenity === "marketplace") return "seasonal";
    if (amenity === "place_of_worship") return tags["religion"] === "christian" ? "church" : null;
  }
  if (tags["leisure"] === "fitness_centre") return "gym";
  return null;
};

export const overpassQuery = (lat: number, lon: number, radius: number): string => {
  const around = `(around:${radius},${lat.toFixed(5)},${lon.toFixed(5)})`;
  return [
    "[out:json][timeout:25];",
    "(",
    `  nwr${around}[shop];`,
    `  nwr${around}[amenity~"^(restaurant|cafe|fast_food|food_court|ice_cream|bar|pub|biergarten|nightclub|marketplace|place_of_worship)$"];`,
    `  nwr${around}[leisure=fitness_centre];`,
    `  nwr${around}["xmas:feature"];`,
    ");",
    "out tags center 4000;",
  ].join("\n");
};

type OverpassElement = {
  readonly type: string;
  readonly id: number;
  readonly lat?: number;
  readonly lon?: number;
  readonly center?: { readonly lat: number; readonly lon: number };
  readonly tags?: Tags;
};

export const parseOverpass = (json: unknown): readonly Venue[] => {
  const elements = (json as { elements?: readonly OverpassElement[] }).elements ?? [];
  return elements.flatMap((el) => {
    const tags = el.tags ?? {};
    const type = classify(tags);
    const lat = el.lat ?? el.center?.lat;
    const lon = el.lon ?? el.center?.lon;
    if (!type || lat === undefined || lon === undefined) return [];
    return [{ id: `${el.type}/${el.id}`, name: tags["name"] ?? tags["brand"] ?? "", type, lat, lon }];
  });
};

const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
] as const;

const fetchJson = async (url: string, init?: RequestInit): Promise<unknown> => {
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return res.json();
};

export const fetchVenues = async (lat: number, lon: number, radius: number): Promise<readonly Venue[]> => {
  const body = new URLSearchParams({ data: overpassQuery(lat, lon, radius) });
  const attempt = async (i: number, lastError: unknown): Promise<readonly Venue[]> => {
    const endpoint = OVERPASS_ENDPOINTS[i];
    if (!endpoint) throw lastError instanceof Error ? lastError : new Error("OpenStreetMap lookup failed");
    try {
      return parseOverpass(await fetchJson(endpoint, { method: "POST", body }));
    } catch (e) {
      return attempt(i + 1, e);
    }
  };
  return attempt(0, null);
};

const NOMINATIM = "https://nominatim.openstreetmap.org";

type NominatimHit = {
  readonly lat: string;
  readonly lon: string;
  readonly display_name: string;
  readonly address?: Readonly<Record<string, string>>;
};

const shortLabel = (hit: NominatimHit): string => {
  const a = hit.address ?? {};
  const locality = a["city"] ?? a["town"] ?? a["village"] ?? a["suburb"] ?? a["county"];
  const region = a["state"] ?? a["country"];
  return locality ? [locality, region].filter(Boolean).join(", ") : hit.display_name.split(",").slice(0, 2).join(",");
};

const toPlace = (hit: NominatimHit): Place => ({
  lat: Number(hit.lat),
  lon: Number(hit.lon),
  label: shortLabel(hit),
  countryCode: hit.address?.["country_code"] ?? null,
});

export const searchPlace = async (query: string): Promise<Place | null> => {
  const url = `${NOMINATIM}/search?format=jsonv2&addressdetails=1&limit=1&q=${encodeURIComponent(query)}`;
  const hits = (await fetchJson(url)) as readonly NominatimHit[];
  const first = hits[0];
  return first ? toPlace(first) : null;
};

export const reversePlace = async (lat: number, lon: number): Promise<Place> => {
  const url = `${NOMINATIM}/reverse?format=jsonv2&addressdetails=1&zoom=14&lat=${lat}&lon=${lon}`;
  try {
    const hit = (await fetchJson(url)) as NominatimHit;
    return { ...toPlace(hit), lat, lon };
  } catch {
    return { lat, lon, label: `${lat.toFixed(3)}, ${lon.toFixed(3)}`, countryCode: null };
  }
};
