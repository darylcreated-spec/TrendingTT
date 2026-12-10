import React, { useState, useMemo, useEffect } from 'react';
import { 
  AlertTriangle, 
  CloudRain, 
  Car, 
  Droplet, 
  Waves, 
  Clock, 
  Gauge, 
  Plus, 
  ShieldAlert, 
  ThumbsUp, 
  Compass, 
  CheckCircle,
  TrendingUp,
  TrendingDown,
  Minus,
  RefreshCw,
  Ship,
  Anchor,
  PhoneCall,
  ExternalLink,
  Wind,
  Thermometer,
  Activity,
  MapPin
} from 'lucide-react';
import type { 
  HighwayId, 
  TrafficSeverity, 
  TrafficSegment,
  CommunityReport 
} from '../types';
import { 
  INITIAL_TRAFFIC_SEGMENTS, 
  INITIAL_TTMS_ADVISORY, 
  INITIAL_RIVER_LEVELS, 
  INITIAL_TIDES, 
  INITIAL_WASA_NOTICES,
  INITIAL_MARITIME_SAILINGS 
} from '../data/radarAndPollData';
import { Storage } from '../services/storage';
import {
  RadarService,
  type OpenMeteoWeather,
  type SeismicEvent,
  type TrafficIncidentBulletin,
} from '../services/radarService';
import { formatPostTimeOnly } from '../utils/dateUtils';
import { CarouselTabs, type CarouselTabItem } from './CarouselTabs';
import { DataOriginBadge } from './DataOriginBadge';

interface TrafficWeatherRadarProps {
  onShowToast: (msg: string) => void;
  onOpenNotifications: () => void;
  initialRegion?: 'all' | 'North' | 'Central' | 'South' | 'East' | 'Tobago';
}

type RadarTab = 'all' | 'traffic' | 'maritime' | 'weather' | 'wasa' | 'community';

const RADAR_TAB_ITEMS: CarouselTabItem<RadarTab>[] = [
  { id: 'all', label: 'All Radar Feeds' },
  { id: 'traffic', label: 'Highways & Live Traffic', icon: <Car className="w-3.5 h-3.5" /> },
  { id: 'maritime', label: `Sea Bridge & Water Taxi (${INITIAL_MARITIME_SAILINGS.length})`, icon: <Ship className="w-3.5 h-3.5 text-cyan-400" /> },
  { id: 'weather', label: 'TTMS & River Flooding', icon: <CloudRain className="w-3.5 h-3.5" /> },
  { id: 'wasa', label: `WASA Water Notices (${INITIAL_WASA_NOTICES.length})`, icon: <Droplet className="w-3.5 h-3.5" /> },
  { id: 'community', label: 'Driver Reports', icon: <ThumbsUp className="w-3.5 h-3.5" /> },
];

const HIGHWAY_FILTER_ITEMS: CarouselTabItem<'all' | HighwayId>[] = [
  { id: 'all', label: 'All Corridors' },
  { id: 'crh', label: 'Churchill Roosevelt (CRH)' },
  { id: 'ubh', label: 'Uriah Butler (UBH)' },
  { id: 'pbr', label: 'Priority Bus Route (PBR)' },
  { id: 'shh', label: 'Solomon Hochoy (SHH)' },
  { id: 'lady-young', label: 'Lady Young' },
  { id: 'south-trunk', label: 'South Trunk / Mosquito Creek' }
];

interface WazeCorridorPreset {
  id: string;
  label: string;
  highwayId?: HighwayId;
  lat: number;
  lon: number;
  zoom: number;
}

const WAZE_CORRIDORS: WazeCorridorPreset[] = [
  { id: 'all-trinidad', label: 'All Trinidad', lat: 10.48, lon: -61.32, zoom: 10 },
  { id: 'pos-lady-young', label: 'Port of Spain / Lady Young', highwayId: 'lady-young', lat: 10.6603, lon: -61.5086, zoom: 13 },
  { id: 'crh', label: 'Churchill Roosevelt (CRH)', highwayId: 'crh', lat: 10.6350, lon: -61.4020, zoom: 13 },
  { id: 'ubh', label: 'Uriah Butler / Grand Bazaar', highwayId: 'ubh', lat: 10.6180, lon: -61.4300, zoom: 13 },
  { id: 'pbr', label: 'Priority Bus Route (PBR)', highwayId: 'pbr', lat: 10.6460, lon: -61.4250, zoom: 13 },
  { id: 'shh', label: 'Solomon Hochoy / San Fernando', highwayId: 'shh', lat: 10.2800, lon: -61.4550, zoom: 13 },
  { id: 'south-trunk', label: 'South Trunk / Mosquito Creek', highwayId: 'south-trunk', lat: 10.2380, lon: -61.5050, zoom: 13 },
  { id: 'tobago', label: 'Tobago / Scarborough', lat: 11.1823, lon: -60.7353, zoom: 13 },
];


export const TrafficWeatherRadar: React.FC<TrafficWeatherRadarProps> = ({
  onShowToast,
  onOpenNotifications,
  initialRegion
}) => {
  const [activeTab, setActiveTab] = useState<RadarTab>(() => initialRegion === 'Tobago' ? 'maritime' : 'all');
  const [selectedHighway, setSelectedHighway] = useState<'all' | HighwayId>(() => {
    if (initialRegion === 'East') return 'crh';
    if (initialRegion === 'Central') return 'ubh';
    if (initialRegion === 'South') return 'shh';
    if (initialRegion === 'North') return 'lady-young';
    return 'all';
  });

  const [prevInitialRegion, setPrevInitialRegion] = useState(initialRegion);
  if (initialRegion !== prevInitialRegion) {
    setPrevInitialRegion(initialRegion);
    if (initialRegion === 'Tobago') {
      setActiveTab('maritime');
    } else if (initialRegion === 'East') {
      setSelectedHighway('crh');
    } else if (initialRegion === 'Central') {
      setSelectedHighway('ubh');
    } else if (initialRegion === 'South') {
      setSelectedHighway('shh');
    } else if (initialRegion === 'North') {
      setSelectedHighway('lady-young');
    }
  }

  // Dynamic live traffic, weather, and river levels state
  const [trafficSegments, setTrafficSegments] = useState(() => RadarService.refreshTrafficSegments(INITIAL_TRAFFIC_SEGMENTS));
  const [liveTrafficSegments, setLiveTrafficSegments] = useState<TrafficSegment[]>([]);
  const [trafficIncidents, setTrafficIncidents] = useState<TrafficIncidentBulletin[]>([]);
  const [ttmsAdvisory, setTtmsAdvisory] = useState(() => RadarService.refreshWeatherAdvisory(INITIAL_TTMS_ADVISORY));
  const [riverLevels, setRiverLevels] = useState(() => RadarService.refreshRiverLevels(INITIAL_RIVER_LEVELS));
  const [liveWeather, setLiveWeather] = useState<OpenMeteoWeather | null>(null);
  const [seismicEvents, setSeismicEvents] = useState<SeismicEvent[]>([]);
  const [lastRadarSync, setLastRadarSync] = useState(() => formatPostTimeOnly(new Date().toISOString()));
  const [isRefreshingRadar, setIsRefreshingRadar] = useState(false);
  const [wazePresetId, setWazePresetId] = useState<string>(() => {
    if (initialRegion === 'Tobago') return 'tobago';
    if (initialRegion === 'East') return 'crh';
    if (initialRegion === 'Central') return 'ubh';
    if (initialRegion === 'South') return 'shh';
    if (initialRegion === 'North') return 'pos-lady-young';
    return 'all-trinidad';
  });

  // Manual & automatic Radar refresh
  const handleRefreshRadar = () => {
    setIsRefreshingRadar(true);
    RadarService.fetchOpenMeteoWeather().then(setLiveWeather).catch(() => {});
    RadarService.fetchLiveAlerts().then((alerts) => {
      if (alerts?.ttmsAdvisory) {
        setTtmsAdvisory(alerts.ttmsAdvisory);
      }
      if (alerts?.seismicEvents) {
        setSeismicEvents(alerts.seismicEvents);
      }
      if (alerts?.trafficIncidents) {
        setTrafficIncidents(alerts.trafficIncidents);
      }
      if (alerts?.liveTrafficSegments && alerts.liveTrafficSegments.length > 0) {
        setLiveTrafficSegments(alerts.liveTrafficSegments);
      }
    }).catch(() => {});
    setTimeout(() => {
      const refreshed = RadarService.refreshAllRadarData(trafficSegments, ttmsAdvisory, riverLevels);
      setTrafficSegments(refreshed.trafficSegments);
      setTtmsAdvisory((curr) => (curr.dataOrigin === 'live' ? curr : refreshed.ttmsAdvisory));
      setRiverLevels(refreshed.riverLevels);
      setLastRadarSync(refreshed.timestamp);
      setIsRefreshingRadar(false);
      onShowToast(`Radar feeds updated with live AST telemetry (${refreshed.timestamp})`);
    }, 400);
  };

  // Auto-refresh telemetry on mount and periodically every 60s
  useEffect(() => {
    let isMounted = true;

    RadarService.fetchOpenMeteoWeather().then((w) => {
      if (isMounted) setLiveWeather(w);
    }).catch(() => {});

    RadarService.fetchLiveAlerts().then((alerts) => {
      if (!isMounted || !alerts) return;
      if (alerts.ttmsAdvisory) setTtmsAdvisory(alerts.ttmsAdvisory);
      if (alerts.seismicEvents) setSeismicEvents(alerts.seismicEvents);
      if (alerts.trafficIncidents) setTrafficIncidents(alerts.trafficIncidents);
      if (alerts.liveTrafficSegments && alerts.liveTrafficSegments.length > 0) {
        setLiveTrafficSegments(alerts.liveTrafficSegments);
      }
    }).catch(() => {});

    const intervalId = setInterval(() => {
      setTrafficSegments(prev => RadarService.refreshTrafficSegments(prev));
      setRiverLevels(prev => RadarService.refreshRiverLevels(prev));
      setLastRadarSync(formatPostTimeOnly(new Date().toISOString()));
    }, 60000);

    return () => {
      isMounted = false;
      clearInterval(intervalId);
    };
  }, []);

  // Community reports state & persistence
  const [communityReports, setCommunityReports] = useState<CommunityReport[]>(() => Storage.getCommunityReports());
  const [confirmedIds, setConfirmedIds] = useState<string[]>(() => Storage.getConfirmedReportIds());
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);

  // New report form state
  const [newLocation, setNewLocation] = useState('');
  const [newHighway, setNewHighway] = useState<HighwayId>('crh');
  const [newCategory, setNewCategory] = useState<'traffic' | 'flood' | 'hazard' | 'police' | 'water'>('traffic');
  const [newSummary, setNewSummary] = useState('');

  // Live TomTom highway segments filtering (only renders genuine live telemetry)
  const filteredLiveTraffic = useMemo(() => {
    if (selectedHighway === 'all') return liveTrafficSegments;
    return liveTrafficSegments.filter((t) => t.highwayId === selectedHighway);
  }, [selectedHighway, liveTrafficSegments]);

  const activeWazeCorridor = useMemo(() => {
    const exact = WAZE_CORRIDORS.find((c) => c.id === wazePresetId);
    if (exact) return exact;
    if (selectedHighway !== 'all') {
      return WAZE_CORRIDORS.find((c) => c.highwayId === selectedHighway) || WAZE_CORRIDORS[0];
    }
    return WAZE_CORRIDORS[0];
  }, [wazePresetId, selectedHighway]);

  const handleSelectHighwayCorridor = (hw: 'all' | HighwayId) => {
    setSelectedHighway(hw);
    if (hw === 'all') {
      setWazePresetId('all-trinidad');
    } else {
      const matched = WAZE_CORRIDORS.find((c) => c.highwayId === hw);
      if (matched) setWazePresetId(matched.id);
    }
  };

  // Aggregate live stats
  const trafficIssuesCount = useMemo(() => {
    return liveTrafficSegments.filter((s) => ['heavy', 'gridlock', 'flood'].includes(s.severity)).length;
  }, [liveTrafficSegments]);

  const handleToggleConfirmReport = (reportId: string) => {
    const { confirmed, allConfirmed } = Storage.toggleConfirmReport(reportId);
    setConfirmedIds([...allConfirmed]);
    setCommunityReports(prev => prev.map(r => {
      if (r.id === reportId) {
        return {
          ...r,
          confirmations: r.confirmations + (confirmed ? 1 : -1)
        };
      }
      return r;
    }));
    onShowToast(confirmed ? 'Confirmation recorded' : 'Confirmation withdrawn');
  };

  const handleAddCommunityReport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLocation.trim() || !newSummary.trim()) {
      onShowToast('Please provide a location and brief description');
      return;
    }

    const created = Storage.addCommunityReport({
      highwayId: newHighway,
      location: newLocation.trim(),
      category: newCategory,
      summary: newSummary.trim()
    });

    setCommunityReports(prev => [created, ...prev]);
    setIsReportModalOpen(false);
    setNewLocation('');
    setNewSummary('');
    onShowToast('Road/Flood report published to community radar');
  };

  const getSeverityBadge = (severity: TrafficSeverity) => {
    switch (severity) {
      case 'gridlock':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-red-950 text-red-400 border border-red-800">Gridlock</span>;
      case 'heavy':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-amber-950 text-amber-400 border border-amber-800">Heavy Delay</span>;
      case 'moderate':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-yellow-950 text-yellow-300 border border-yellow-800">Slow Crawl</span>;
      case 'flood':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-blue-950 text-blue-300 border border-blue-800">Water Across Road</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-950 text-emerald-300 border border-emerald-800">Smooth Velocity</span>;
    }
  };

  return (
    <div className="space-y-6 w-full max-w-full overflow-hidden">
      {/* Top Radar Mission Control Card */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6 shadow-xl relative overflow-hidden w-full max-w-full">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-red-600 flex items-center justify-center text-white shadow-lg border border-red-500">
              <Compass className="w-6 h-6 animate-spin-slow" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-red-400 bg-red-950/80 px-2 py-0.5 rounded border border-red-800">
                  Real-Time Radar
                </span>
                <span className="text-xs text-slate-400 font-medium">
                  Trinidad & Tobago Critical Infrastructure
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-white mt-1 tracking-tight">
                Live Traffic, Flood & TTMS Weather Radar
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              onClick={handleRefreshRadar}
              disabled={isRefreshingRadar}
              className="flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-xl border border-slate-700 transition-colors"
              title="Refresh live telemetry for all highways and river basins"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-emerald-400 ${isRefreshingRadar ? 'animate-spin' : ''}`} />
              <span>{isRefreshingRadar ? 'Refreshing...' : `Refresh Radar (${lastRadarSync})`}</span>
            </button>
            <button
              onClick={() => setIsReportModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-red-600 hover:bg-red-500 text-white text-xs font-bold rounded-xl shadow-md transition-all active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span>Report Condition</span>
            </button>
            <button
              onClick={onOpenNotifications}
              className="flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-xl border border-slate-700 transition-colors"
            >
              <ShieldAlert className="w-4 h-4 text-amber-400" />
              <span>Alert Settings</span>
            </button>
          </div>
        </div>

        {/* Quick KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-4">
          <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800/80">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
              <span>TTMS Alert Level</span>
              <CloudRain className="w-3.5 h-3.5 text-amber-400" />
            </div>
            <div className="text-base font-black text-amber-400 mt-1 uppercase">
              {ttmsAdvisory.level} Level
            </div>
            <div className="text-[11px] text-slate-400 truncate mt-0.5">
              {ttmsAdvisory.headline || ttmsAdvisory.type}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800/80">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
              <span>Live Traffic Flow</span>
              <Car className="w-3.5 h-3.5 text-red-400" />
            </div>
            <div className="text-base font-black text-white mt-1">
              {liveTrafficSegments.length > 0 ? `${trafficIssuesCount} Bottlenecks` : 'Waze Live Map'}
            </div>
            <div className="text-[11px] text-slate-400 truncate mt-0.5">
              {liveTrafficSegments.length > 0
                ? 'Live corridor speed sensors'
                : `${trafficIncidents.length} Verified Road Bulletins`}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800/80">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
              <span>Caroni Basin Gauge</span>
              <Waves className="w-3.5 h-3.5 text-blue-400" />
            </div>
            <div className="text-base font-black text-blue-400 mt-1">
              68% (Alert)
            </div>
            <div className="text-[11px] text-slate-400 truncate mt-0.5">
              El Carmen station rising
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800/80">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
              <span>WASA Advisories</span>
              <Droplet className="w-3.5 h-3.5 text-cyan-400" />
            </div>
            <div className="text-base font-black text-white mt-1">
              {INITIAL_WASA_NOTICES.length} Active Notices
            </div>
            <div className="text-[11px] text-slate-400 truncate mt-0.5">
              Caroni main repairs ongoing
            </div>
          </div>
        </div>
      </div>

      {/* Radar Category Navigation Bar with CarouselTabs */}
      <div className="border-b border-slate-800 pb-2">
        <CarouselTabs<RadarTab>
          items={RADAR_TAB_ITEMS}
          activeId={activeTab}
          onSelect={setActiveTab}
          ariaLabel="Radar Categories"
          showArrows
        />
      </div>

      {/* SECTION 1: LIVE LOCAL WEATHER TELEMETRY & TTMS ADVISORY */}
      {(activeTab === 'all' || activeTab === 'weather') && (
        <div className="space-y-4">
          {/* Live Open-Meteo Weather Bar */}
          {liveWeather && (
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 shadow-md flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-blue-500/10 border border-blue-500/30 text-blue-400">
                  <CloudRain className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-white">
                      {liveWeather.location}
                    </span>
                    <DataOriginBadge origin={liveWeather.dataOrigin} />
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    {liveWeather.conditionText} • Updated {liveWeather.updatedAt}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 text-xs font-mono">
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-950/70 border border-slate-800">
                  <Thermometer className="w-3.5 h-3.5 text-amber-400" />
                  <span className="text-slate-200 font-bold">{liveWeather.temperatureC}°C</span>
                </div>
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-950/70 border border-slate-800">
                  <Droplet className="w-3.5 h-3.5 text-cyan-400" />
                  <span className="text-slate-200">{liveWeather.relativeHumidity}% Humidity</span>
                </div>
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-950/70 border border-slate-800">
                  <Wind className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-slate-200">{liveWeather.windSpeedKmh} km/h Wind</span>
                </div>
              </div>
            </div>
          )}

          {/* TTMS OFFICIAL WEATHER ADVISORY */}
          <div className="bg-amber-950/20 border border-amber-800/60 rounded-2xl p-5 shadow-lg relative">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-amber-800/40">
            <div className="flex items-center gap-2.5">
              <span className="p-2 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-400">
                <AlertTriangle className="w-5 h-5" />
              </span>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-black uppercase tracking-widest text-amber-400">
                    Official Advisory • {ttmsAdvisory.authority}
                  </span>
                  <DataOriginBadge origin={ttmsAdvisory.dataOrigin} />
                  <span className="text-[10px] text-emerald-400 font-mono">
                    {ttmsAdvisory.issuedAt}
                  </span>
                </div>
                <h3 className="text-base font-bold text-white mt-0.5">
                  {ttmsAdvisory.type}
                </h3>
              </div>
            </div>
            <div className="text-xs text-amber-200/80 font-mono flex items-center gap-2">
              <span>Valid: {ttmsAdvisory.validUntil}</span>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-slate-200 mt-3 leading-relaxed">
            {ttmsAdvisory.description}
          </p>

          <div className="mt-4 pt-3 border-t border-amber-800/30">
            <div className="text-[11px] font-bold text-amber-400 uppercase tracking-wider mb-1.5">
              Key Areas on Alert
            </div>
            <div className="flex flex-wrap gap-1.5">
              {ttmsAdvisory.affectedAreas.map((area, i) => (
                <span
                  key={i}
                  className="px-2 py-0.5 rounded-md text-[11px] bg-slate-900/80 text-slate-200 border border-amber-900/50"
                >
                  {area}
                </span>
              ))}
            </div>
          </div>

          {/* River Basin Flood Gauges */}
          <div className="mt-5 pt-4 border-t border-amber-850">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-3 flex items-center gap-1.5">
              <Waves className="w-4 h-4 text-blue-400" />
              <span>National Riverine Basin Water Levels</span>
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {riverLevels.map((basin) => (
                <div key={basin.id} className="p-3 rounded-xl bg-slate-950/80 border border-slate-800">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
                    <span className="truncate">{basin.basin}</span>
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                      basin.percentage > 65 
                        ? 'bg-red-950 text-red-400 border border-red-800' 
                        : 'bg-slate-900 text-slate-300'
                    }`}>
                      {basin.status}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5 truncate">
                    {basin.station}
                  </div>
                  
                  {/* Gauge Bar */}
                  <div className="mt-2.5">
                    <div className="flex items-center justify-between text-[11px] font-mono mb-1">
                      <span className="text-white font-bold">{basin.percentage}% Capacity</span>
                      <span className="text-slate-400 flex items-center gap-0.5 text-[10px]">
                        {basin.trend === 'rising' ? (
                          <span className="text-red-400 flex items-center gap-0.5">
                            <TrendingUp className="w-3 h-3" /> Rising
                          </span>
                        ) : basin.trend === 'falling' ? (
                          <span className="text-emerald-400 flex items-center gap-0.5">
                            <TrendingDown className="w-3 h-3" /> Falling
                          </span>
                        ) : (
                          <span className="text-slate-400 flex items-center gap-0.5">
                            <Minus className="w-3 h-3" /> Steady
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-500 ${
                          basin.percentage > 70 
                            ? 'bg-red-500' 
                            : basin.percentage > 50 
                            ? 'bg-amber-500' 
                            : 'bg-blue-500'
                        }`}
                        style={{ width: `${basin.percentage}%` }}
                      />
                    </div>
                  </div>
                  <div className="mt-2 text-[10px] text-slate-500">
                    Updated {basin.updatedAt}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Coastal High / Low Tides Table */}
          <div className="mt-4 pt-4 border-t border-amber-850">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2 flex items-center gap-1.5">
              <Waves className="w-4 h-4 text-cyan-400" />
              <span>Coastal Tides & Overwash Vulnerability (Port of Spain & South Trunk)</span>
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {INITIAL_TIDES.map((tide, i) => (
                <div key={i} className="p-3 rounded-xl bg-slate-950/80 border border-slate-800">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-bold text-slate-200">{tide.location}</span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                      tide.coastalRisk.includes('Moderate') 
                        ? 'bg-amber-950 text-amber-300 border border-amber-800' 
                        : 'bg-slate-900 text-slate-400'
                    }`}>
                      Risk: {tide.coastalRisk}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center font-mono">
                    {tide.tides.map((t, idx) => (
                      <div key={idx} className="p-1.5 rounded-lg bg-slate-900 border border-slate-850">
                        <div className="text-[10px] text-slate-400">{t.type}</div>
                        <div className="text-xs font-bold text-slate-200 mt-0.5">{t.time}</div>
                        <div className="text-[10px] text-cyan-400">{t.heightMeters}</div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Live Seismic Activity (USGS / UWI Seismic Research Centre) */}
        {seismicEvents.length > 0 && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-sm">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-400" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                  Seismic Activity (USGS / UWI)
                </h4>
                <DataOriginBadge origin="live" />
              </div>
              <span className="text-[11px] text-slate-400 font-mono">
                T&amp;T &amp; Eastern Caribbean
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {seismicEvents.slice(0, 3).map((ev) => (
                <a
                  key={ev.id}
                  href={ev.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 hover:border-emerald-700/60 transition-colors flex flex-col justify-between gap-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                      {ev.source}
                    </span>
                    {ev.magnitude !== undefined && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-800/70 text-[10px] font-mono font-bold">
                        M{ev.magnitude}
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-semibold text-slate-200 line-clamp-2">
                    {ev.title}
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono flex items-center justify-between">
                    <span>{formatPostTimeOnly(ev.time)}</span>
                    {ev.depthKm !== undefined && <span>Depth: {ev.depthKm} km</span>}
                  </div>
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
      )}

      {/* SECTION 2: HIGHWAYS & LIVE WAZE TRAFFIC RADAR */}
      {(activeTab === 'all' || activeTab === 'traffic') && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Car className="w-4 h-4 text-red-500" />
                <span>Live Trinidad &amp; Tobago Highway Traffic</span>
                <DataOriginBadge origin="live" />
              </h3>
              <p className="text-xs text-slate-400">
                Real-time Waze congestion map &amp; driver incidents across CRH, UBH, PBR, SHH, and Port of Spain
              </p>
            </div>

            {/* Highway Filter Selector with CarouselTabs */}
            <div className="flex-1 sm:max-w-lg min-w-0">
              <CarouselTabs<'all' | HighwayId>
                items={HIGHWAY_FILTER_ITEMS}
                activeId={selectedHighway}
                onSelect={handleSelectHighwayCorridor}
                ariaLabel="Highway Corridors"
              />
            </div>
          </div>

          {/* Interactive Waze Live Map + Quick Corridor Presets */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-lg">
            <div className="px-4 py-3 bg-slate-950/90 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 flex-wrap">
                <MapPin className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="text-xs font-bold text-slate-100">
                  Interactive Waze Live Map — {activeWazeCorridor.label}
                </span>
                <DataOriginBadge origin="live" />
              </div>
              <a
                href={`https://www.waze.com/live-map/directions?to=ll.${activeWazeCorridor.lat}%2C${activeWazeCorridor.lon}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-400 hover:text-cyan-300 transition-colors"
              >
                <span>Open in Waze</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            {/* 1-Tap Corridor Jump Presets */}
            <div className="px-4 py-2.5 bg-slate-950/50 border-b border-slate-800/80 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {WAZE_CORRIDORS.map((preset) => {
                const isSelected = activeWazeCorridor.id === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setWazePresetId(preset.id);
                      if (preset.highwayId) {
                        setSelectedHighway(preset.highwayId);
                      } else if (preset.id === 'all-trinidad') {
                        setSelectedHighway('all');
                      }
                    }}
                    className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-all border ${
                      isSelected
                        ? 'bg-red-600 text-white border-red-400 shadow-sm'
                        : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {/* Live Waze Embedded Map */}
            <div className="relative w-full h-[360px] sm:h-[420px] bg-slate-950">
              <iframe
                title={`Waze Live Traffic Map - ${activeWazeCorridor.label}`}
                src={`https://embed.waze.com/iframe?zoom=${activeWazeCorridor.zoom}&lat=${activeWazeCorridor.lat}&lon=${activeWazeCorridor.lon}&ct=livemap`}
                className="w-full h-full border-0"
                allowFullScreen
                loading="lazy"
              />
            </div>
          </div>

          {/* Live Corridor Speed Sensors (Rendered ONLY when real-time TomTom flow telemetry is present) */}
          {filteredLiveTraffic.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredLiveTraffic.map((item) => (
                <div 
                  key={item.id} 
                  className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col justify-between hover:border-slate-700 transition-colors shadow-sm"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          {item.highwayName}
                        </span>
                        <h4 className="text-sm font-bold text-white mt-0.5">
                          {item.segmentName}
                        </h4>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap justify-end">
                        <DataOriginBadge origin={item.dataOrigin} />
                        {getSeverityBadge(item.severity)}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-xs text-slate-400 mt-2 font-mono">
                      <span className="bg-slate-950 px-2 py-0.5 rounded border border-slate-850">
                        {item.direction}
                      </span>
                      <span>•</span>
                      <span className="text-slate-300 font-semibold">{item.statusText}</span>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1 font-mono">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        <span className={item.delayMinutes > 15 ? 'text-red-400 font-bold' : 'text-slate-300'}>
                          {item.delayMinutes > 0 ? `+${item.delayMinutes}m delay` : 'No delay'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 font-mono text-slate-400">
                        <Gauge className="w-3.5 h-3.5" />
                        <span>{item.averageSpeedKmh} km/h</span>
                      </div>
                    </div>
                    <span className="text-[11px] text-slate-500 font-mono">
                      {item.lastUpdated}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Live Verified Road & Traffic Incident Bulletins from T&T Newsrooms */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                  Live Verified Road, Traffic &amp; Transit Bulletins
                </h4>
                <DataOriginBadge origin="live" />
              </div>
              <span className="text-[11px] text-slate-400 font-mono">
                {trafficIncidents.length > 0 ? `${trafficIncidents.length} active reports` : 'No major newsroom road alerts'}
              </span>
            </div>

            {trafficIncidents.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {trafficIncidents.map((inc) => (
                  <a
                    key={inc.id}
                    href={inc.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 hover:border-amber-700/60 transition-colors flex flex-col justify-between gap-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider">
                      <span className="text-amber-400">{inc.sourceName}</span>
                      {inc.highwayMatch && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-900 text-slate-300 border border-slate-800">
                          {inc.highwayMatch}
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-semibold text-slate-100 line-clamp-2">
                      {inc.title}
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono">
                      <span>{formatPostTimeOnly(inc.publishedAt)}</span>
                      <span className="inline-flex items-center gap-1 text-cyan-400">
                        Read <ExternalLink className="w-3 h-3" />
                      </span>
                    </div>
                  </a>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">
                Inspect live driver congestion, accidents, and police alerts directly on the Waze Live Map above, or tap &quot;Report Condition&quot; to share an on-the-ground corridor update with commuters.
              </p>
            )}
          </div>
        </div>
      )}

      {/* SECTION 3: WASA WATER ADVISORIES */}
      {(activeTab === 'all' || activeTab === 'wasa') && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Droplet className="w-4 h-4 text-cyan-400" />
              <h3 className="text-base font-bold text-white">
                WASA (Water & Sewerage Authority) Advisories
              </h3>
            </div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-400 bg-cyan-950 px-2 py-0.5 rounded border border-cyan-800">
              National Supply Network
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {INITIAL_WASA_NOTICES.map(notice => (
              <div 
                key={notice.id} 
                className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs font-bold text-slate-300">
                    <span className="truncate">{notice.facility}</span>
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                      notice.status.includes('Outage') 
                        ? 'bg-red-950 text-red-400 border border-red-800' 
                        : notice.status.includes('Progress')
                        ? 'bg-amber-950 text-amber-400 border border-amber-800'
                        : 'bg-slate-900 text-slate-300'
                    }`}>
                      {notice.status}
                    </span>
                  </div>
                  <h4 className="text-xs font-bold text-slate-100 mt-2">
                    {notice.title}
                  </h4>
                  <p className="text-xs text-slate-400 mt-1">
                    {notice.reason}
                  </p>

                  <div className="mt-3">
                    <span className="text-[10px] font-bold uppercase text-slate-400">
                      Affected Areas:
                    </span>
                    <ul className="text-[11px] text-slate-300 mt-1 space-y-0.5 list-disc list-inside">
                      {notice.affectedAreas.map((area, idx) => (
                        <li key={idx} className="truncate">{area}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-800 text-[11px] text-slate-400">
                  <div className="font-semibold text-cyan-300">{notice.schedule}</div>
                  <div className="text-[10px] text-slate-500 mt-0.5">Updated {notice.updatedAt}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 3B: MARITIME TRANSIT (TOBAGO SEA BRIDGE & WATER TAXI) */}
      {(activeTab === 'all' || activeTab === 'maritime') && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Ship className="w-5 h-5 text-cyan-400" />
              <div>
                <h3 className="text-base font-bold text-white">
                  Tobago Sea Bridge & San Fernando Water Taxi
                </h3>
                <p className="text-xs text-slate-400">
                  Live departure schedules, vessel passenger load, and terminal sailing advisories
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-300 bg-cyan-950/80 px-2.5 py-1 rounded-full border border-cyan-800">
                Port Authority & NIDCO
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {INITIAL_MARITIME_SAILINGS.map((sailing) => (
              <div 
                key={sailing.id} 
                className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 flex flex-col justify-between hover:border-slate-700 transition-colors shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <Anchor className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                        <span className="text-[11px] font-bold uppercase text-slate-400 tracking-wider">
                          {sailing.serviceType === 'tobago-ferry' ? 'Tobago Sea Bridge' : 'Water Taxi Service'}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-slate-100 mt-1">
                        {sailing.vesselName}
                      </h4>
                    </div>

                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                      sailing.status === 'On Schedule'
                        ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                        : sailing.status === 'Boarding'
                        ? 'bg-amber-950 text-amber-400 border border-amber-800 animate-pulse'
                        : sailing.status.includes('Cancelled')
                        ? 'bg-red-950 text-red-400 border border-red-800'
                        : 'bg-slate-800 text-slate-300'
                    }`}>
                      {sailing.status}
                    </span>
                  </div>

                  {/* Route & Times */}
                  <div className="mt-3 p-2.5 rounded-lg bg-slate-900 border border-slate-850 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between font-semibold text-slate-200">
                      <span>Route:</span>
                      <span className="text-cyan-300 font-bold">{sailing.route}</span>
                    </div>
                    <div className="flex items-center justify-between text-slate-400 text-[11px]">
                      <span>Departure:</span>
                      <span className="text-white font-mono font-bold">{sailing.departureTime}</span>
                    </div>
                    <div className="flex items-center justify-between text-slate-400 text-[11px]">
                      <span>ETA:</span>
                      <span className="text-slate-300">{sailing.estimatedArrival}</span>
                    </div>
                  </div>

                  {/* Passenger / Vehicle Capacity Load Bar */}
                  <div className="mt-3 space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>Passenger Load:</span>
                      <span className="font-mono font-bold text-slate-200">{sailing.passengerCapacityPercent}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-900 rounded-full overflow-hidden border border-slate-800">
                      <div 
                        className={`h-full ${
                          sailing.passengerCapacityPercent > 90 ? 'bg-red-500' : 'bg-cyan-500'
                        }`}
                        style={{ width: `${sailing.passengerCapacityPercent}%` }}
                      />
                    </div>
                  </div>

                  {/* Terminal Notice */}
                  {sailing.terminalNotice && (
                    <p className="text-[11px] text-slate-400 mt-2.5 leading-relaxed bg-slate-900/50 p-2 rounded border border-slate-850/60">
                      📌 {sailing.terminalNotice}
                    </p>
                  )}
                </div>

                {/* Footer Hotlines & Official Online Booking Link */}
                <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
                  <div className="flex items-center gap-1 font-mono text-slate-400">
                    <PhoneCall className="w-3 h-3 text-emerald-400" />
                    <span>{sailing.hotline}</span>
                  </div>

                  <a 
                    href={sailing.ticketBookingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 text-cyan-400 hover:text-cyan-300 font-bold hover:underline"
                  >
                    <span>Bookings / Info</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 4: COMMUNITY DRIVER REPORTS */}
      {(activeTab === 'all' || activeTab === 'community') && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ThumbsUp className="w-4 h-4 text-emerald-400" />
              <h3 className="text-base font-bold text-white">
                Driver & Community Crowd-Sourced Radar
              </h3>
            </div>
            <button
              onClick={() => setIsReportModalOpen(true)}
              className="px-3 py-1 bg-red-600 hover:bg-red-500 text-white text-xs font-bold rounded-lg transition-colors flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Submit Report</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {communityReports.map(rep => {
              const isConfirmed = confirmedIds.includes(rep.id);
              return (
                <div 
                  key={rep.id} 
                  className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[10px] font-bold uppercase text-red-400 bg-red-950/60 px-2 py-0.5 rounded border border-red-900/60">
                        {rep.category.toUpperCase()}
                      </span>
                      <span className="text-[11px] text-slate-400 font-mono">
                        {rep.reportedTime}
                      </span>
                    </div>
                    <div className="text-xs font-bold text-white mt-2">
                      {rep.location}
                    </div>
                    <p className="text-xs text-slate-300 mt-1">
                      {rep.summary}
                    </p>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-slate-850 flex items-center justify-between">
                    <span className="text-[11px] text-slate-400 flex items-center gap-1">
                      {rep.isVerified && <CheckCircle className="w-3 h-3 text-emerald-400" />}
                      <span>{rep.confirmations} confirmations</span>
                    </span>
                    <button
                      onClick={() => handleToggleConfirmReport(rep.id)}
                      className={`px-2.5 py-1 rounded text-xs font-semibold flex items-center gap-1 transition-colors ${
                        isConfirmed 
                          ? 'bg-emerald-600 text-white' 
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                      }`}
                    >
                      <ThumbsUp className="w-3 h-3" />
                      <span>{isConfirmed ? 'Confirmed' : 'Confirm'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Report Modal */}
      {isReportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-5 shadow-2xl">
            <h3 className="text-base font-bold text-white mb-1">
              Submit Community Road/Flood Report
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Help fellow Trinbagonian drivers avoid gridlock and rising waters.
            </p>

            <form onSubmit={handleAddCommunityReport} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 font-bold mb-1">Highway / Artery</label>
                <select
                  value={newHighway}
                  onChange={(e) => setNewHighway(e.target.value as HighwayId)}
                  className="w-full p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-200"
                >
                  <option value="crh">Churchill Roosevelt Highway (CRH)</option>
                  <option value="ubh">Uriah Butler Highway (UBH)</option>
                  <option value="pbr">Priority Bus Route (PBR)</option>
                  <option value="shh">Solomon Hochoy Highway (SHH)</option>
                  <option value="lady-young">Lady Young Road</option>
                  <option value="south-trunk">South Trunk Road / Mosquito Creek</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">Category</label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as any)}
                  className="w-full p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-200"
                >
                  <option value="traffic">Traffic Bottleneck / Gridlock</option>
                  <option value="flood">Street / Riverine Flooding</option>
                  <option value="hazard">Road Hazard / Pothole / Debris</option>
                  <option value="police">Police Speed Trap / Roadblock</option>
                  <option value="water">WASA Main Leak / Line Rupture</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">Exact Location / Landmark</label>
                <input
                  type="text"
                  placeholder="e.g. Near Grand Bazaar flyover heading South"
                  value={newLocation}
                  onChange={(e) => setNewLocation(e.target.value)}
                  className="w-full p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 placeholder-slate-500"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">Observation Details</label>
                <textarea
                  rows={3}
                  placeholder="e.g. Left lane blocked by stalled flatbed, traffic backed up 2km."
                  value={newSummary}
                  onChange={(e) => setNewSummary(e.target.value)}
                  className="w-full p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 placeholder-slate-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsReportModalOpen(false)}
                  className="px-3 py-2 rounded-lg bg-slate-800 text-slate-300 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold"
                >
                  Broadcast Report
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
