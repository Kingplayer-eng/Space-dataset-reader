import {
  createClient,
  type SupabaseClient,
} from "npm:@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

interface Observation {
  source: string;
  source_title: string | null;
  observed_at: string;
  value: number | null;
  unit: string | null;
  details: Record<string, unknown>;
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function fetchJson(url: string, timeoutMs = 15000, ok404 = false): Promise<unknown> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { "User-Agent": "DataLens-SpaceExplorer/1.0" },
    });
    if (res.status === 429) throw new Error(`Rate limited by upstream (429): ${url}`);
    if (res.status === 404 && ok404) return [];
    if (!res.ok) throw new Error(`Upstream ${res.status} from ${url}`);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

// ---------- NASA APOD ----------
async function fetchApod(apiKey: string): Promise<Observation[]> {
  const data = (await fetchJson(
    `https://api.nasa.gov/planetary/apod?api_key=${apiKey}`
  )) as Record<string, unknown>;

  if (typeof data.date !== "string" || typeof data.title !== "string") {
    throw new Error("APOD response shape unexpected");
  }

  return [
    {
      source: "nasa_apod",
      source_title: data.title,
      observed_at: new Date(`${data.date}T00:00:00Z`).toISOString(),
      value: null,
      unit: null,
      details: data,
    },
  ];
}

// ---------- NASA DONKI (flares + CMEs, last 7 days) ----------
async function fetchDonki(apiKey: string): Promise<Observation[]> {
  const out: Observation[] = [];
  const end = new Date();
  const start = new Date(end.getTime() - 7 * 86400000);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);

  try {
    // ok404: DONKI returns 404 when no flares occurred in the window — that is
    // "no data", not a failure.
    const flares = (await fetchJson(
      `https://api.nasa.gov/DONKI/FLR?startDate=${fmt(start)}&endDate=${fmt(end)}&api_key=${apiKey}`,
      15000,
      true
    )) as Record<string, unknown>[];

    for (const f of Array.isArray(flares) ? flares : []) {
      if (typeof f.peakTime !== "string") continue;
      const cls = typeof f.classType === "string" ? f.classType : "unknown";
      out.push({
        source: "nasa_donki_flares",
        source_title: `Solar flare ${cls}`,
        observed_at: new Date(f.peakTime).toISOString(),
        value: null,
        unit: null,
        details: f,
      });
    }
  } catch (e) {
    console.error("DONKI FLR failed:", e);
  }

  try {
    const cmes = (await fetchJson(
      `https://api.nasa.gov/DONKI/CME?startDate=${fmt(start)}&endDate=${fmt(end)}&api_key=${apiKey}`
    )) as Record<string, unknown>[];

    for (const c of Array.isArray(cmes) ? cmes : []) {
      if (typeof c.startTime !== "string") continue;
      const speed =
        c.cmeAnalyses && Array.isArray(c.cmeAnalyses)
          ? ((c.cmeAnalyses[0] as Record<string, unknown> | undefined)?.speed as number | undefined) ?? null
          : null;
      out.push({
        source: "nasa_donki_cmes",
        source_title: `Coronal mass ejection`,
        observed_at: new Date(c.startTime).toISOString(),
        value: speed,
        unit: speed !== null ? "km/s" : null,
        details: c,
      });
    }
  } catch (e) {
    console.error("DONKI CME failed:", e);
  }

  return out;
}

async function fetchNoaa(): Promise<Observation[]> {
  const out: Observation[] = [];

  try {
    // SWPC moved solar-wind files under /products/geospace/; this feed carries
    // speed + density columns with the same header/rows layout.
    const wind = (await fetchJson(
      "https://services.swpc.noaa.gov/products/geospace/propagated-solar-wind-1-hour.json"
    )) as unknown[][];

    // Product format: [header, ...rows]; last row is most recent.
    if (Array.isArray(wind) && wind.length > 1) {
      const header = wind[0] as string[];
      const last = wind[wind.length - 1] as string[];
      const timeIdx = header.indexOf("time_tag");
      const densIdx = header.indexOf("density");
      const speedIdx = header.indexOf("speed");
      const observedAt = new Date(String(last[timeIdx])).toISOString();
      const ts = String(last[timeIdx]);
      if (densIdx >= 0 && last[densIdx] && last[densIdx] !== "null") {
        out.push({
          source: "noaa_swpc_solar_wind",
          source_title: "Solar wind density",
          observed_at: observedAt,
          value: Number(last[densIdx]),
          unit: "p/cm³",
          details: { time_tag: ts, density: Number(last[densIdx]), raw: last },
        });
      }
      if (speedIdx >= 0 && last[speedIdx] && last[speedIdx] !== "null") {
        out.push({
          source: "noaa_swpc_solar_wind",
          source_title: "Solar wind speed",
          observed_at: observedAt,
          value: Number(last[speedIdx]),
          unit: "km/s",
          details: { time_tag: ts, speed: Number(last[speedIdx]), raw: last },
        });
      }
    }
  } catch (e) {
    console.error("NOAA solar wind failed:", e);
  }

  try {
    const kp = (await fetchJson(
      "https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json"
    )) as Record<string, unknown>[];

    // Feed is an array of objects: { time_tag, Kp, a_running, station_count }
    if (Array.isArray(kp) && kp.length > 0) {
      const last = kp[kp.length - 1];
      const ts = typeof last.time_tag === "string" ? last.time_tag : null;
      const kpVal = typeof last.Kp === "number" ? last.Kp : Number(last.Kp);
      if (ts && !isNaN(kpVal)) {
        out.push({
          source: "noaa_swpc_kp",
          source_title: "Geomagnetic activity (Kp index)",
          observed_at: new Date(ts).toISOString(),
          value: kpVal,
          unit: "Kp",
          details: { time_tag: ts, kp: kpVal, station_count: last.station_count ?? null },
        });
      }
    }
  } catch (e) {
    console.error("NOAA Kp failed:", e);
  }

  try {
    // Single JSON object: { "Observation Time", "Forecast Time", coordinates: [lon, lat, intensity] }
    const aurora = (await fetchJson(
      "https://services.swpc.noaa.gov/json/ovation_aurora_latest.json"
    )) as Record<string, unknown>;

    const obsTime = typeof aurora["Observation Time"] === "string" ? aurora["Observation Time"] : null;
    const forecastTime =
      typeof aurora["Forecast Time"] === "string" ? aurora["Forecast Time"] : null;
    const coords = Array.isArray(aurora.coordinates) ? (aurora.coordinates as unknown[]) : [];

    // Highest aurora intensity (0–10) across the coordinate grid.
    let peakIntensity = 0;
    for (const c of coords) {
      if (Array.isArray(c) && typeof c[2] === "number" && c[2] > peakIntensity) {
        peakIntensity = c[2];
      }
    }

    if (forecastTime || obsTime) {
      out.push({
        source: "noaa_swpc_aurora",
        source_title: "Aurora forecast (OVATION, peak intensity)",
        observed_at: new Date(forecastTime ?? obsTime ?? Date.now()).toISOString(),
        value: peakIntensity,
        unit: "intensity 0-10",
        details: {
          observation_time: obsTime,
          forecast_time: forecastTime,
          grid_points: coords.length,
          peak_intensity: peakIntensity,
        },
      });
    }
  } catch (e) {
    console.error("NOAA aurora failed:", e);
  }

  return out;
}

// ---------- JPL Horizons ----------
const MONTHS: Record<string, string> = {
  Jan: "01", Feb: "02", Mar: "03", Apr: "04", May: "05", Jun: "06",
  Jul: "07", Aug: "08", Sep: "09", Oct: "10", Nov: "11", Dec: "12",
};

async function fetchHorizons(): Promise<Observation[]> {
  const out: Observation[] = [];
  const bodies = [
    { id: "199", name: "Mercury" },
    { id: "299", name: "Venus" },
    { id: "399", name: "Earth" },
    { id: "499", name: "Mars" },
    { id: "599", name: "Jupiter" },
  ];

  for (const b of bodies) {
    try {
      // TLIST must be an absolute Julian date (a small number is treated as a
      // JD far in the future). JD = unix_ms / 86400000 + 2440587.5.
      const jd = (Date.now() / 86400000 + 2440587.5).toFixed(2);
      // Vector API, geocentric ecliptic, cartesian, instantaneous
      const data = (await fetchJson(
        `https://ssd.jpl.nasa.gov/api/horizons.api?format=json&COMMAND='${b.id}'&EPHEM_TYPE=VECTOR&CENTER='500@399'&TLIST='${jd}'&OUT_UNITS='KM-S'&VEC_TABLE='1'&REF_PLANE='ECLIPTIC'&REF_SYSTEM='J2000'&CSV_FORMAT='YES'`,
        10000
      )) as { result?: string };

      if (typeof data.result !== "string") continue;

      // Find the $$SOE ... $$EOE block containing CSV rows
      const match = data.result.match(/\$\$SOE([\s\S]*?)\$\$EOE/);
      if (!match) continue;

      const lines = match[1].trim().split("\n").filter((l) => l.trim());
      if (lines.length === 0) continue;
      const lastLine = lines[lines.length - 1].trim();
      const parts = lastLine.split(",").map((p) => p.trim());
      // CSV format: JD, calendar date, X, Y, Z columns
      const jdOut = parts[0];
      const calDate = parts[1]?.replace(/^"/, "").replace(/"$/, "") ?? "";
      const x = Number(parts[2]);
      const y = Number(parts[3]);
      const z = Number(parts[4]);
      if (isNaN(x) || isNaN(y) || isNaN(z)) continue;

      const dist = Math.sqrt(x * x + y * y + z * z) / 1_495_978.707; // km → AU
      const epochMatch = calDate.match(/\d{4}-[A-Za-z]{3}-\d{2}/) ?? calDate.match(/\d{4}-\d{2}-\d{2}/);
      const observedAt =
        epochMatch && epochMatch[0].includes("-")
          ? new Date(
              epochMatch[0]
                .split("-")
                .map((p) => (p.length === 3 ? (MONTHS[p] ?? "01") : p))
                .join("-") + "T00:00:00Z"
            ).toISOString()
          : new Date().toISOString();

      out.push({
        source: "jpl_horizons_positions",
        source_title: `${b.name} position (geocentric ecliptic)`,
        observed_at: observedAt,
        value: Number(dist.toFixed(4)),
        unit: "AU",
        details: { body: b.name, julian_date: jdOut, x_km: x, y_km: y, z_km: z, distance_au: dist },
      });
    } catch (e) {
      console.error(`Horizons ${b.name} failed:`, e);
    }
  }

  return out;
}

// ---------- NASA GIBS ----------
async function fetchGibs(): Promise<Observation[]> {
  // GIBS serves imagery tiles; we record the latest available layer timestamp
  // rather than downloading binary images.
  const layer = "MODIS_Terra_CorrectedReflectance_TrueColor";
  try {
    const data = (await fetchJson(
      `https://gibs.earthdata.nasa.gov/twms/epsg4326/best/twms.cgi?SERVICE=WMTS&REQUEST=GetCapabilities`
    )) as unknown;

    // Fallback: use known-good layer + today's date as the observation.
    const today = new Date().toISOString().slice(0, 10);
    return [
      {
        source: "nasa_gibs",
        source_title: "MODIS Terra true-color Earth imagery",
        observed_at: new Date(`${today}T00:00:00Z`).toISOString(),
        value: null,
        unit: null,
        details: {
          layer,
          date: today,
          tile_url: `https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/${layer}/default/${today}/250m/{z}/{y}/{x}.jpg`,
          capabilities: typeof data === "string" ? "fetched" : "unavailable",
        },
      },
    ];
  } catch (e) {
    console.error("GIBS failed:", e);
    const today = new Date().toISOString().slice(0, 10);
    return [
      {
        source: "nasa_gibs",
        source_title: "MODIS Terra true-color Earth imagery",
        observed_at: new Date(`${today}T00:00:00Z`).toISOString(),
        value: null,
        unit: null,
        details: { layer, date: today, note: "metadata fetch failed; tile URL still valid" },
      },
    ];
  }
}

function isValidObservation(o: unknown): o is Observation {
  if (typeof o !== "object" || o === null) return false;
  const obs = o as Record<string, unknown>;
  return (
    typeof obs.source === "string" &&
    obs.source.length > 0 &&
    typeof obs.observed_at === "string" &&
    !isNaN(new Date(obs.observed_at).getTime())
  );
}

async function upsertObservations(supabase: SupabaseClient, obs: Observation[]) {
  const valid = obs.filter(isValidObservation);
  if (valid.length === 0) return { inserted: 0 };

  const rows = valid.map((o) => ({
    source: o.source,
    source_title: o.source_title ?? "",
    observed_at: new Date(o.observed_at).toISOString(),
    value: o.value,
    unit: o.unit,
    details: o.details,
    fetched_at: new Date().toISOString(),
  }));

  // Upsert on (source, observed_at, source_title) unique index:
  // re-running refresh updates existing rows, never duplicates or fabricates.
  const { error, count } = await supabase
    .from("space_observations")
    .upsert(rows, {
      onConflict: "source,observed_at,source_title",
      ignoreDuplicates: false,
    })
    .select("id", { count: "exact" });

  if (error) throw error;
  return { upserted: count ?? rows.length };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    // NASA APIs need a key; DEMO_KEY is the official public fallback.
    const nasaApiKey = Deno.env.get("NASA_API_KEY") ?? "DEMO_KEY";

    const results = await Promise.allSettled([
      fetchApod(nasaApiKey),
      fetchDonki(nasaApiKey),
      fetchNoaa(),
      fetchHorizons(),
      fetchGibs(),
    ]);
    console.log("fetch results:", results.map((r) =>
      r.status === "fulfilled" ? `ok(${r.value.length})` : `fail(${r.reason})`
    ).join(", "));

    const all: Observation[] = [];
    const errors: string[] = [];
    for (const r of results) {
      if (r.status === "fulfilled") all.push(...r.value);
      else errors.push(String(r.reason));
    }

    let upserted = 0;
    if (all.length > 0) {
      const res = await upsertObservations(supabase, all);
      upserted = res.upserted;
    }

    return json({
      ok: errors.length === 0,
      upserted,
      sources_fetched: all.length,
      errors: errors.length > 0 ? errors : undefined,
      at: new Date().toISOString(),
    });
  } catch (err) {
    console.error("space-fetch failed:", err);
    const message =
      err instanceof Error
        ? `${err.message}${err.stack ? ` | stack: ${err.stack.split("\n")[0]}` : ""}`
        : String(err);
    return json({ ok: false, error: message }, 500);
  }
});
