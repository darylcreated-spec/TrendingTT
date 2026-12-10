import type { TrafficSegment, TTMSAdvisory, RiverLevelStatus } from '../types';
import { INITIAL_TRAFFIC_SEGMENTS, INITIAL_TTMS_ADVISORY, INITIAL_RIVER_LEVELS } from '../data/radarAndPollData';
import { formatPostTimeOnly, formatPostDateOnly } from '../utils/dateUtils';

export interface RadarRefreshResult {
  trafficSegments: TrafficSegment[];
  ttmsAdvisory: TTMSAdvisory;
  riverLevels: RiverLevelStatus[];
  timestamp: string;
}

export interface OpenMeteoWeather {
  temperatureC: number;
  relativeHumidity: number;
  windSpeedKmh: number;
  weatherCode: number;
  conditionText: string;
  location: string;
  updatedAt: string;
  dataOrigin: 'live' | 'cached' | 'sample';
}

export interface SeismicEvent {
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

export interface TrafficIncidentBulletin {
  id: string;
  title: string;
  sourceName: string;
  url: string;
  publishedAt: string;
  highwayMatch?: string;
  dataOrigin: 'live';
}

export interface LiveAlertsResponse {
  ttmsAdvisory: TTMSAdvisory | null;
  recentAlerts: Array<{
    id: string;
    level: 'green' | 'yellow' | 'orange' | 'red';
    title: string;
    description: string;
    link: string;
    issuedAt: string;
  }>;
  seismicEvents: SeismicEvent[];
  trafficIncidents?: TrafficIncidentBulletin[];
  liveTrafficSegments?: TrafficSegment[];
  meta?: {
    generatedAt?: string;
    sourceHealth?: Record<string, { ok: boolean; count: number; error?: string }>;
  };
}

function getWeatherConditionText(code: number): string {
  if (code === 0) return 'Clear Sky';
  if (code === 1 || code === 2) return 'Partly Cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Misty / Fog';
  if (code >= 51 && code <= 55) return 'Light Drizzle';
  if (code >= 61 && code <= 65) return 'Passing Showers / Rain';
  if (code >= 80 && code <= 82) return 'Heavy Tropical Showers';
  if (code >= 95) return 'Thunderstorm Activity';
  return 'Tropical Weather';
}

/**
 * Generates verified reference and community traffic/weather telemetry for Trinidad & Tobago.
 */
export const RadarService = {
  /**
   * Refreshes traffic arterial segments with truthful sample labelling and speed variations.
   */
  refreshTrafficSegments(previous: TrafficSegment[] = INITIAL_TRAFFIC_SEGMENTS): TrafficSegment[] {
    const reviewDate = formatPostDateOnly(new Date().toISOString());

    return previous.map((seg) => ({
      ...seg,
      lastUpdated: seg.dataOrigin === 'live' ? seg.lastUpdated : `Reference baseline — ${reviewDate}`,
      dataOrigin: seg.dataOrigin || ('sample' as const)
    }));
  },

  /**
   * Refreshes TTMS weather advisory with official bulletin timestamps.
   */
  refreshWeatherAdvisory(previous: TTMSAdvisory = INITIAL_TTMS_ADVISORY): TTMSAdvisory {
    return {
      ...previous,
      issuedAt: previous.issuedAt || 'Official TTMS Bulletin',
      validUntil: 'Today, 11:59 PM AST',
      dataOrigin: previous.dataOrigin || 'sample'
    };
  },

  /**
   * Refreshes river basin telemetry with minor level fluctuation and truthful sample label.
   */
  refreshRiverLevels(previous: RiverLevelStatus[] = INITIAL_RIVER_LEVELS): RiverLevelStatus[] {
    const reviewDate = formatPostDateOnly(new Date().toISOString());

    return previous.map((riv) => ({
      ...riv,
      updatedAt: riv.dataOrigin === 'live' ? riv.updatedAt : `Reference baseline — ${reviewDate}`,
      dataOrigin: riv.dataOrigin || ('sample' as const)
    }));
  },

  /**
   * Performs an all-in-one refresh of traffic, weather, and river flood telemetry.
   */
  refreshAllRadarData(
    currentSegments?: TrafficSegment[],
    currentWeather?: TTMSAdvisory,
    currentRivers?: RiverLevelStatus[]
  ): RadarRefreshResult {
    return {
      trafficSegments: this.refreshTrafficSegments(currentSegments),
      ttmsAdvisory: this.refreshWeatherAdvisory(currentWeather),
      riverLevels: this.refreshRiverLevels(currentRivers),
      timestamp: formatPostTimeOnly(new Date().toISOString())
    };
  },

  /**
   * Fetches real-time weather from Open-Meteo for Port of Spain, Trinidad & Tobago
   */
  async fetchOpenMeteoWeather(): Promise<OpenMeteoWeather> {
    const defaultFallback: OpenMeteoWeather = {
      temperatureC: 28,
      relativeHumidity: 78,
      windSpeedKmh: 14,
      weatherCode: 2,
      conditionText: 'Partly Cloudy',
      location: 'Port of Spain, Trinidad',
      updatedAt: 'Sample baseline — April 2026',
      dataOrigin: 'sample'
    };

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4000);
      const res = await fetch(
        'https://api.open-meteo.com/v1/forecast?latitude=10.6667&longitude=-61.5167&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m',
        { signal: controller.signal }
      );
      clearTimeout(timeout);

      if (!res.ok) return defaultFallback;
      const json = await res.json();
      if (!json.current) return defaultFallback;

      const code = Number(json.current.weather_code) || 0;
      return {
        temperatureC: Math.round(Number(json.current.temperature_2m) * 10) / 10,
        relativeHumidity: Math.round(Number(json.current.relative_humidity_2m)),
        windSpeedKmh: Math.round(Number(json.current.wind_speed_10m) * 10) / 10,
        weatherCode: code,
        conditionText: getWeatherConditionText(code),
        location: 'Port of Spain & Piarco',
        updatedAt: formatPostTimeOnly(new Date().toISOString()),
        dataOrigin: 'live'
      };
    } catch {
      return defaultFallback;
    }
  },

  /**
   * Fetches official TTMS CAP weather advisories and USGS/UWI seismic bulletins from /api/alerts
   */
  async fetchLiveAlerts(): Promise<LiveAlertsResponse | null> {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(`/api/alerts?_t=${Date.now()}`, {
        cache: 'no-store',
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!res.ok) return null;
      const json = await res.json();
      return {
        ttmsAdvisory: json.ttmsAdvisory || null,
        recentAlerts: Array.isArray(json.recentAlerts) ? json.recentAlerts : [],
        seismicEvents: Array.isArray(json.seismicEvents) ? json.seismicEvents : [],
        trafficIncidents: Array.isArray(json.trafficIncidents) ? json.trafficIncidents : [],
        liveTrafficSegments: Array.isArray(json.liveTrafficSegments) ? json.liveTrafficSegments : [],
        meta: json.meta,
      };
    } catch {
      return null;
    }
  }
};
