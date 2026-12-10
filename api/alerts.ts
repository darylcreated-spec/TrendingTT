import {
  createStableId,
  decodeXmlEntities,
  GOOGLE_NEWS_TT_URL,
  parseGoogleNewsTtItems,
  stripHtml,
} from './feed.js';

export interface TrafficIncidentBulletin {
  id: string;
  title: string;
  sourceName: string;
  url: string;
  publishedAt: string;
  highwayMatch?: string;
  dataOrigin: 'live';
}

const TRAFFIC_INCIDENT_KEYWORDS = [
  'traffic', 'highway', 'accident', 'crash', 'collision', 'overturned', 'gridlock',
  'uriah butler', 'churchill roosevelt', 'solomon hochoy', 'priority bus route',
  'lady young', 'south trunk', 'mosquito creek', 'landslip', 'landslide', 'paving',
  'road closure', 'roadworks', 'mowt', 'ministry of works', 'water taxi', 'seabridge',
  'sea bridge', 'galleons passage', 'buccoo reef', 'apt james', 'flash flood', 'flooding',
];

export function filterTrafficIncidents(
  posts: Array<{ id: string; title: string; sourceName: string; originalUrl: string; publishedAt: string }>
): TrafficIncidentBulletin[] {
  if (!Array.isArray(posts)) return [];
  const results: TrafficIncidentBulletin[] = [];
  const seen = new Set<string>();

  for (const post of posts) {
    if (!post?.title || !post?.originalUrl) continue;
    const lower = post.title.toLowerCase();
    const matchedKw = TRAFFIC_INCIDENT_KEYWORDS.find((kw) => lower.includes(kw));
    if (!matchedKw) continue;

    const norm = lower.trim();
    if (seen.has(norm)) continue;
    seen.add(norm);

    results.push({
      id: post.id,
      title: post.title,
      sourceName: post.sourceName,
      url: post.originalUrl,
      publishedAt: post.publishedAt,
      highwayMatch: matchedKw,
      dataOrigin: 'live',
    });
  }

  return results.slice(0, 6);
}

export type TTMSLevel = 'green' | 'yellow' | 'orange' | 'red';

export interface TtmsAlertItem {
  id: string;
  level: TTMSLevel;
  title: string;
  description: string;
  link: string;
  issuedAt: string;
  validUntil: string;
  affectedAreas: string[];
  dataOrigin: 'live';
}

export interface LiveTtmsAdvisory {
  level: TTMSLevel;
  type: string;
  headline: string;
  description: string;
  issuedAt: string;
  validUntil: string;
  authority: string;
  affectedAreas: string[];
  dataOrigin: 'live';
}

export interface SeismicEventItem {
  id: string;
  source: 'USGS' | 'UWI Seismic';
  title: string;
  magnitude?: number;
  depthKm?: number;
  place: string;
  time: string;
  url: string;
  dataOrigin: 'live';
}

const TTMS_RSS_URL = 'https://metproducts.gov.tt/ttms/public/api/feed?type=rss';
const UWI_SEISMIC_RSS_URL = 'https://uwiseismic.com/feed/';
const USGS_GEOJSON_URL =
  'https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&minlatitude=9.5&maxlatitude=12.0&minlongitude=-62.5&maxlongitude=-59.5&limit=5';

export function parseTtmsLevel(title: string): TTMSLevel {
  const upper = (title || '').toUpperCase();
  if (upper.includes('RED LEVEL')) return 'red';
  if (upper.includes('ORANGE LEVEL')) return 'orange';
  if (upper.includes('YELLOW LEVEL')) return 'yellow';
  return 'green';
}

function extractTag(block: string, tagName: string): string {
  const regex = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const match = block.match(regex);
  return match ? match[1].trim() : '';
}

function inferAffectedAreas(text: string): string[] {
  const candidates = [
    'Trinidad',
    'Tobago',
    'North Trinidad',
    'Central Trinidad',
    'South Trinidad',
    'East Coast',
    'West Coast',
    'Gulf of Paria',
    'Northern Range',
    'Caroni Basin',
  ];
  const lower = text.toLowerCase();
  const matched = candidates.filter((area) => lower.includes(area.toLowerCase()));
  return matched.length > 0 ? matched : ['Trinidad and Tobago'];
}

function formatAstDateString(isoOrRaw: string): string {
  const ts = Date.parse(isoOrRaw);
  if (!Number.isFinite(ts)) return isoOrRaw || 'Official TTMS Bulletin';
  return (
    new Date(ts).toLocaleString('en-US', {
      timeZone: 'America/Port_of_Spain',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }) + ' AST'
  );
}

export function parseTtmsRss(xml: string): TtmsAlertItem[] {
  if (!xml) return [];
  const items = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
  const parsed: TtmsAlertItem[] = [];

  for (let i = 0; i < Math.min(items.length, 5); i += 1) {
    const block = items[i];
    const title = stripHtml(extractTag(block, 'title'));
    const link = decodeXmlEntities(extractTag(block, 'link')) || TTMS_RSS_URL;
    const rawDesc = stripHtml(extractTag(block, 'description'));
    const rawDate = decodeXmlEntities(extractTag(block, 'pubDate'));

    if (!title) continue;

    const level = parseTtmsLevel(title);
    const ts = rawDate ? Date.parse(rawDate) : NaN;
    const issuedIso = Number.isFinite(ts) ? new Date(ts).toISOString() : new Date().toISOString();

    parsed.push({
      id: `${createStableId('ttms', title)}-${i}`,
      level,
      title,
      description: rawDesc || title,
      link,
      issuedAt: formatAstDateString(issuedIso),
      validUntil: 'Official CAP Feed Active',
      affectedAreas: inferAffectedAreas(`${title} ${rawDesc}`),
      dataOrigin: 'live',
    });
  }

  return parsed;
}

export function parseUwiSeismicRss(xml: string): SeismicEventItem[] {
  if (!xml) return [];
  const items = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
  const events: SeismicEventItem[] = [];

  for (let i = 0; i < Math.min(items.length, 4); i += 1) {
    const block = items[i];
    const title = stripHtml(extractTag(block, 'title'));
    const link = decodeXmlEntities(extractTag(block, 'link')) || 'https://uwiseismic.com/';
    const rawDate = decodeXmlEntities(extractTag(block, 'pubDate'));
    const ts = rawDate ? Date.parse(rawDate) : NaN;
    const timeIso = Number.isFinite(ts) ? new Date(ts).toISOString() : new Date().toISOString();

    if (!title) continue;
    const magMatch = title.match(/\bM(?:ag)?\s*([0-9]+(?:\.[0-9]+)?)/i);
    events.push({
      id: `uwi-${i}-${timeIso}`,
      source: 'UWI Seismic',
      title,
      magnitude: magMatch ? Number(magMatch[1]) : undefined,
      place: title,
      time: timeIso,
      url: link,
      dataOrigin: 'live',
    });
  }

  return events;
}

async function fetchWithTimeout(url: string, accept: string): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8500);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: accept,
      },
    });
  } finally {
    clearTimeout(timeout);
  }
}

const TOMTOM_CHECKPOINTS = [
  { id: 'crh-valsayn', highwayId: 'crh', highwayName: 'Churchill Roosevelt Highway', segmentName: 'Valsayn to Curepe Interchange', direction: 'Eastbound', lat: 10.6355, lon: -61.4045 },
  { id: 'crh-barataria', highwayId: 'crh', highwayName: 'Churchill Roosevelt Highway', segmentName: 'Barataria to Don Miguel Flyover', direction: 'Westbound', lat: 10.6422, lon: -61.4648 },
  { id: 'ubh-caroni', highwayId: 'ubh', highwayName: 'Uriah Butler Highway', segmentName: 'Grand Bazaar to Caroni Flyover', direction: 'Southbound', lat: 10.6185, lon: -61.4295 },
  { id: 'ubh-chaguanas', highwayId: 'ubh', highwayName: 'Uriah Butler Highway', segmentName: 'Munroe Road to Chaguanas Flyover', direction: 'Northbound', lat: 10.5280, lon: -61.4070 },
  { id: 'shh-claxton', highwayId: 'shh', highwayName: 'Solomon Hochoy Highway', segmentName: 'Chase Village to Claxton Bay Overpass', direction: 'Southbound', lat: 10.3712, lon: -61.4480 },
  { id: 'south-trunk', highwayId: 'south-trunk', highwayName: 'South Trunk Road', segmentName: 'Mosquito Creek / La Romaine Corridor', direction: 'Both Directions', lat: 10.2375, lon: -61.5050 },
] as const;

async function fetchTomTomCorridors(apiKey: string) {
  const results = await Promise.allSettled(
    TOMTOM_CHECKPOINTS.map(async (cp) => {
      const url = `https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/10/json?point=${cp.lat},${cp.lon}&unit=KMPH&key=${encodeURIComponent(apiKey)}`;
      const res = await fetchWithTimeout(url, 'application/json');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const flow = json?.flowSegmentData;
      if (!flow || typeof flow.currentSpeed !== 'number') {
        throw new Error('Invalid TomTom payload');
      }
      const currentSpeed = Math.round(flow.currentSpeed);
      const freeFlow = Math.max(1, Math.round(flow.freeFlowSpeed || currentSpeed));
      const ratio = currentSpeed / freeFlow;
      const currentTravel = Number(flow.currentTravelTime) || 0;
      const freeTravel = Number(flow.freeFlowTravelTime) || 0;
      const delayMinutes = Math.max(0, Math.round((currentTravel - freeTravel) / 60));

      const severity =
        flow.roadClosure
          ? 'roadwork'
          : ratio < 0.35
          ? 'gridlock'
          : ratio < 0.6
          ? 'heavy'
          : ratio < 0.85
          ? 'moderate'
          : 'smooth';

      const statusText = flow.roadClosure
        ? 'Road closure reported along corridor'
        : `${currentSpeed} km/h live flow (typical ${freeFlow} km/h)`;

      return {
        id: cp.id,
        highwayId: cp.highwayId,
        highwayName: cp.highwayName,
        segmentName: cp.segmentName,
        direction: cp.direction,
        severity,
        statusText,
        delayMinutes,
        averageSpeedKmh: currentSpeed,
        lastUpdated: formatAstDateString(new Date().toISOString()),
        dataOrigin: 'live' as const,
      };
    })
  );

  return results
    .filter((r): r is PromiseFulfilledResult<any> => r.status === 'fulfilled')
    .map((r) => r.value);
}

export default async function handler(req: any, res?: any) {
  const method = req.method || (req instanceof Request ? req.method : 'GET');
  if (method !== 'GET') {
    const errorBody = { error: 'Method not allowed. Use GET.' };
    if (res && typeof res.status === 'function') {
      return res.status(405).json(errorBody);
    }
    return new Response(JSON.stringify(errorBody), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const [ttmsSettled, usgsSettled, uwiSettled, gnTrafficSettled] = await Promise.allSettled([
    fetchWithTimeout(TTMS_RSS_URL, 'application/rss+xml, application/xml, text/xml'),
    fetchWithTimeout(USGS_GEOJSON_URL, 'application/json'),
    fetchWithTimeout(UWI_SEISMIC_RSS_URL, 'application/rss+xml, application/xml, text/xml'),
    fetchWithTimeout(GOOGLE_NEWS_TT_URL, 'application/rss+xml, application/xml, text/xml'),
  ]);

  const sourceHealth: Record<string, { ok: boolean; count: number; error?: string }> = {};
  let recentAlerts: TtmsAlertItem[] = [];
  let ttmsAdvisory: LiveTtmsAdvisory | null = null;
  const seismicEvents: SeismicEventItem[] = [];

  if (ttmsSettled.status === 'fulfilled' && ttmsSettled.value.ok) {
    try {
      const xml = await ttmsSettled.value.text();
      recentAlerts = parseTtmsRss(xml);
      if (recentAlerts.length > 0) {
        const latest = recentAlerts[0];
        ttmsAdvisory = {
          level: latest.level,
          type: latest.title,
          headline: latest.title,
          description: latest.description,
          issuedAt: latest.issuedAt,
          validUntil: latest.validUntil,
          authority: 'Trinidad and Tobago Meteorological Service (TTMS)',
          affectedAreas: latest.affectedAreas,
          dataOrigin: 'live',
        };
      }
      sourceHealth.ttms = { ok: true, count: recentAlerts.length };
    } catch (err: any) {
      sourceHealth.ttms = { ok: false, count: 0, error: err?.message || 'Parse error' };
    }
  } else {
    sourceHealth.ttms = {
      ok: false,
      count: 0,
      error: ttmsSettled.status === 'fulfilled' ? `HTTP ${ttmsSettled.value.status}` : 'Fetch failed',
    };
  }

  if (usgsSettled.status === 'fulfilled' && usgsSettled.value.ok) {
    try {
      const geo = await usgsSettled.value.json();
      const features = Array.isArray(geo?.features) ? geo.features : [];
      for (const f of features) {
        const props = f?.properties || {};
        const coords = Array.isArray(f?.geometry?.coordinates) ? f.geometry.coordinates : [];
        const timeIso = props.time ? new Date(Number(props.time)).toISOString() : new Date().toISOString();
        seismicEvents.push({
          id: `usgs-${f.id || timeIso}`,
          source: 'USGS',
          title: props.title || `M${props.mag ?? '?'} Earthquake - ${props.place || 'Trinidad & Tobago Region'}`,
          magnitude: typeof props.mag === 'number' ? Math.round(props.mag * 10) / 10 : undefined,
          depthKm: typeof coords[2] === 'number' ? Math.round(coords[2] * 10) / 10 : undefined,
          place: props.place || 'Trinidad & Tobago Region',
          time: timeIso,
          url: props.url || 'https://earthquake.usgs.gov/',
          dataOrigin: 'live',
        });
      }
      sourceHealth.usgs = { ok: true, count: features.length };
    } catch (err: any) {
      sourceHealth.usgs = { ok: false, count: 0, error: err?.message || 'Parse error' };
    }
  } else {
    sourceHealth.usgs = {
      ok: false,
      count: 0,
      error: usgsSettled.status === 'fulfilled' ? `HTTP ${usgsSettled.value.status}` : 'Fetch failed',
    };
  }

  if (uwiSettled.status === 'fulfilled' && uwiSettled.value.ok) {
    try {
      const xml = await uwiSettled.value.text();
      const uwiEvents = parseUwiSeismicRss(xml);
      seismicEvents.push(...uwiEvents);
      sourceHealth.uwi = { ok: true, count: uwiEvents.length };
    } catch (err: any) {
      sourceHealth.uwi = { ok: false, count: 0, error: err?.message || 'Parse error' };
    }
  } else {
    sourceHealth.uwi = {
      ok: false,
      count: 0,
      error: uwiSettled.status === 'fulfilled' ? `HTTP ${uwiSettled.value.status}` : 'Fetch failed',
    };
  }

  seismicEvents.sort((a, b) => Date.parse(b.time) - Date.parse(a.time));

  let trafficIncidents: TrafficIncidentBulletin[] = [];
  if (gnTrafficSettled.status === 'fulfilled' && gnTrafficSettled.value.ok) {
    try {
      const gnXml = await gnTrafficSettled.value.text();
      const gnPosts = parseGoogleNewsTtItems(gnXml);
      trafficIncidents = filterTrafficIncidents(gnPosts);
      sourceHealth.trafficNews = { ok: true, count: trafficIncidents.length };
    } catch (err: any) {
      sourceHealth.trafficNews = { ok: false, count: 0, error: err?.message || 'Parse error' };
    }
  } else {
    sourceHealth.trafficNews = {
      ok: false,
      count: 0,
      error: gnTrafficSettled.status === 'fulfilled' ? `HTTP ${gnTrafficSettled.value.status}` : 'Fetch failed',
    };
  }

  let liveTrafficSegments: any[] = [];
  const tomtomKey = process.env.TOMTOM_API_KEY;
  if (tomtomKey) {
    try {
      liveTrafficSegments = await fetchTomTomCorridors(tomtomKey);
      sourceHealth.tomtom = { ok: liveTrafficSegments.length > 0, count: liveTrafficSegments.length };
    } catch (err: any) {
      sourceHealth.tomtom = { ok: false, count: 0, error: err?.message || 'TomTom error' };
    }
  }

  const payload = {
    meta: {
      generator: 'Trending TT Official Hazard & Seismic Aggregator',
      generatedAt: new Date().toISOString(),
      sourceHealth,
    },
    ttmsAdvisory,
    recentAlerts,
    seismicEvents: seismicEvents.slice(0, 6),
    trafficIncidents,
    liveTrafficSegments,
  };

  const cacheHeader = 'public, s-maxage=300, stale-while-revalidate=900';
  if (res && typeof res.status === 'function') {
    if (typeof res.setHeader === 'function') {
      res.setHeader('Cache-Control', cacheHeader);
    }
    return res.status(200).json(payload);
  }

  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': cacheHeader,
    },
  });
}
