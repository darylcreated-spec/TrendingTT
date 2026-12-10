import React, { useState, useEffect, useMemo, useCallback } from 'react';
import type {
  Post,
  SocialActivityItem,
  SocialPulseResponse,
  SocialTopic,
} from '../types';
import { CarouselTabs, type CarouselTabItem } from './CarouselTabs';
import { DataOriginBadge } from './DataOriginBadge';
import { FeedSkeletonLoader } from './FeedSkeletonLoader';
import { formatPostTimeOnly, formatRelativeTime } from '../utils/dateUtils';
import {
  Flame,
  RefreshCw,
  Play,
  Eye,
  Heart,
  Repeat2,
  MessageCircle,
  ExternalLink,
  Share2,
  Hash,
  ShieldCheck,
  Tv,
  Music,
  Utensils,
  Trophy,
  Globe,
  AlertCircle,
} from 'lucide-react';

interface SocialPulseDashboardProps {
  onShowToast: (msg: string) => void;
  onSharePost?: (post: Post) => void;
}

type TopicTab = 'all' | SocialTopic;

const TOPIC_TABS: CarouselTabItem<TopicTab>[] = [
  { id: 'all', label: 'All Activity', icon: <Flame className="w-3.5 h-3.5 text-pink-400" /> },
  { id: 'soca-music', label: 'Soca & Music', icon: <Music className="w-3.5 h-3.5 text-purple-400" /> },
  { id: 'food-culture', label: 'Food & Culture', icon: <Utensils className="w-3.5 h-3.5 text-amber-400" /> },
  { id: 'broadcast', label: 'TV Broadcast Clips', icon: <Tv className="w-3.5 h-3.5 text-blue-400" /> },
  { id: 'sports', label: 'Sports Highlights', icon: <Trophy className="w-3.5 h-3.5 text-emerald-400" /> },
  { id: 'community', label: 'Community Posts', icon: <Globe className="w-3.5 h-3.5 text-violet-400" /> },
];

const DIRECT_SOCIAL_PORTALS = [
  {
    name: 'TikTok #TriniTikTok',
    platform: 'TikTok',
    url: 'https://www.tiktok.com/tag/trinitiktok',
    badgeClass: 'bg-neutral-900 border-cyan-500/40 text-cyan-300 hover:border-cyan-400',
  },
  {
    name: 'TikTok #TrinidadAndTobago',
    platform: 'TikTok',
    url: 'https://www.tiktok.com/tag/trinidadandtobago',
    badgeClass: 'bg-neutral-900 border-cyan-500/40 text-cyan-300 hover:border-cyan-400',
  },
  {
    name: 'Instagram #Trinidad',
    platform: 'Instagram',
    url: 'https://www.instagram.com/explore/tags/trinidad/',
    badgeClass: 'bg-fuchsia-950/50 border-fuchsia-500/40 text-fuchsia-300 hover:border-fuchsia-400',
  },
  {
    name: 'CNC3 News Instagram',
    platform: 'Instagram',
    url: 'https://www.instagram.com/cnc3news/',
    badgeClass: 'bg-fuchsia-950/50 border-fuchsia-500/40 text-fuchsia-300 hover:border-fuchsia-400',
  },
  {
    name: 'CCN TV6 Facebook',
    platform: 'Facebook',
    url: 'https://www.facebook.com/CCNTV6',
    badgeClass: 'bg-indigo-950/60 border-indigo-500/40 text-indigo-300 hover:border-indigo-400',
  },
  {
    name: 'TTT Live YouTube',
    platform: 'YouTube',
    url: 'https://www.youtube.com/@TTTLiveOnline',
    badgeClass: 'bg-red-950/60 border-red-500/40 text-red-300 hover:border-red-400',
  },
];

function formatCompactCount(num?: number): string {
  if (num === undefined || num === null || !Number.isFinite(num)) return '0';
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return String(num);
}

function socialItemToSharePost(item: SocialActivityItem): Post {
  return {
    id: item.id,
    title: item.title,
    summary: item.text,
    content: item.text,
    sourceId: item.platform,
    sourceName: `${item.channelOrAuthor} (${item.platform === 'youtube' ? 'YouTube' : 'Mastodon'})`,
    sourceType: 'social',
    author: item.handle,
    originalUrl: item.url,
    publishedAt: item.publishedAt,
    category: item.topic === 'sports' ? 'sports' : item.topic === 'broadcast' ? 'broadcast' : 'social',
    tags: item.hashtags,
    trendingScore: Math.min(99, Math.max(40, item.engagementVelocity)),
    upvotes: item.engagement.likes,
    commentsCount: item.engagement.replies || 0,
    dataOrigin: 'live',
    ...(item.thumbnailUrl
      ? {
          media: {
            type: 'image' as const,
            url: item.thumbnailUrl,
            aspectRatio: 'landscape' as const,
          },
        }
      : {}),
  };
}

export const SocialPulseDashboard: React.FC<SocialPulseDashboardProps> = ({
  onShowToast,
  onSharePost,
}) => {
  const [data, setData] = useState<SocialPulseResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeTopic, setActiveTopic] = useState<TopicTab>('all');
  const [selectedHashtag, setSelectedHashtag] = useState<string | null>(null);

  const loadInitialSocialPulse = useCallback(async (signal: AbortSignal): Promise<SocialPulseResponse> => {
    const res = await fetch(`/api/social?_t=${Date.now()}`, {
      cache: 'no-store',
      signal,
    });
    if (!res.ok) {
      throw new Error(`Social pipeline returned HTTP ${res.status}`);
    }
    return (await res.json()) as SocialPulseResponse;
  }, []);

  const fetchSocialPulse = useCallback(
    async (manual = false) => {
      if (manual) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }
      setErrorMsg(null);

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      try {
        const json = await loadInitialSocialPulse(controller.signal);
        clearTimeout(timeout);
        setData(json);

        if (manual) {
          onShowToast(
            `Social Pulse updated (${json.items?.length || 0} verified items at ${formatPostTimeOnly(
              json.meta?.generatedAt || new Date().toISOString()
            )})`
          );
        }
      } catch (err: any) {
        clearTimeout(timeout);
        const message =
          err?.name === 'AbortError'
            ? 'Social feed request timed out.'
            : err?.message || 'Unable to reach /api/social pipeline.';
        setErrorMsg(message);
        if (manual) {
          onShowToast('Unable to refresh Social Pulse right now.');
        }
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [loadInitialSocialPulse, onShowToast]
  );

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    loadInitialSocialPulse(controller.signal)
      .then((json) => {
        if (!active) return;
        setData(json);
        setErrorMsg(null);
      })
      .catch((err: any) => {
        if (!active) return;
        const message =
          err?.name === 'AbortError'
            ? 'Social feed request timed out.'
            : err?.message || 'Unable to reach /api/social pipeline.';
        setErrorMsg(message);
      })
      .finally(() => {
        clearTimeout(timeout);
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [loadInitialSocialPulse]);

  const filteredItems = useMemo(() => {
    const items = data?.items || [];
    return items.filter((item) => {
      if (activeTopic !== 'all' && item.topic !== activeTopic) {
        return false;
      }
      if (selectedHashtag) {
        const tagLower = selectedHashtag.toLowerCase();
        const cleanKw = tagLower.replace(/^#/, '');
        const matchesHash = item.hashtags.some((h) => h.toLowerCase() === tagLower);
        const matchesText = `${item.title} ${item.text}`.toLowerCase().includes(cleanKw);
        if (!matchesHash && !matchesText) {
          return false;
        }
      }
      return true;
    });
  }, [data, activeTopic, selectedHashtag]);

  const healthySourcesCount = useMemo(() => {
    if (!data?.meta?.sourceHealth) return { ok: 0, total: 0 };
    const entries = Object.values(data.meta.sourceHealth);
    return {
      ok: entries.filter((e) => e.ok).length,
      total: entries.length,
    };
  }, [data]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-pink-950/30 border border-slate-800 rounded-2xl p-5 shadow-lg">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-pink-600/20 text-pink-400 border border-pink-500/30 shrink-0">
              <Flame className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-950/80 text-emerald-300 border border-emerald-700/50">
                  <ShieldCheck className="w-3 h-3" />
                  Verified Zero-Hallucination Pipeline
                </span>
                {data?.meta?.generatedAt && (
                  <span className="text-[11px] text-slate-400 font-mono">
                    Synced {formatPostTimeOnly(data.meta.generatedAt)}
                  </span>
                )}
              </div>
              <h2 className="text-lg sm:text-xl font-black text-white mt-1">
                Trinbago Social Pulse
              </h2>
              <p className="text-xs text-slate-300 mt-0.5 max-w-2xl">
                Real-time social video uploads and public community discussions from verified Trinidad &amp; Tobago YouTube channels and Mastodon feeds with exact view &amp; engagement counts.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {healthySourcesCount.total > 0 && (
              <div className="px-3 py-1.5 rounded-xl bg-slate-950/80 border border-slate-800 text-xs font-mono text-slate-300">
                Sources: <span className="text-emerald-400 font-bold">{healthySourcesCount.ok}/{healthySourcesCount.total}</span>
              </div>
            )}
            <button
              type="button"
              onClick={() => fetchSocialPulse(true)}
              disabled={isRefreshing}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-pink-600 hover:bg-pink-500 disabled:opacity-60 text-white text-xs font-bold transition-all active:scale-95 shadow-md"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>{isRefreshing ? 'Syncing...' : 'Refresh Social Pulse'}</span>
            </button>
          </div>
        </div>

        {/* Dynamic Live Emerging Topics Chips */}
        {data?.trendingTopics && data.trendingTopics.length > 0 && (
          <div className="mt-4 pt-3 border-t border-slate-800/80">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Hash className="w-3.5 h-3.5 text-pink-400" />
                <span>Live Emerging Topics (Derived from Active Posts)</span>
              </span>
              {selectedHashtag && (
                <button
                  type="button"
                  onClick={() => setSelectedHashtag(null)}
                  className="text-[11px] text-pink-400 hover:text-pink-300 underline font-semibold"
                >
                  Clear Topic Filter
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {data.trendingTopics.map((topic) => {
                const isSelected = selectedHashtag === topic.tag;
                return (
                  <button
                    key={topic.tag}
                    type="button"
                    onClick={() => setSelectedHashtag(isSelected ? null : topic.tag)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold transition-all border ${
                      isSelected
                        ? 'bg-pink-600 text-white border-pink-400 shadow-sm'
                        : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <span>{topic.tag}</span>
                    <span className="text-[10px] font-mono opacity-75">({topic.count})</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Topic Carousel Filter */}
      <CarouselTabs<TopicTab>
        items={TOPIC_TABS}
        activeId={activeTopic}
        onSelect={setActiveTopic}
        ariaLabel="Social Pulse Topics"
        showArrows
      />

      {/* Loading / Error / Items Grid */}
      {isLoading ? (
        <FeedSkeletonLoader count={6} />
      ) : errorMsg ? (
        <div className="bg-slate-900 border border-amber-800/60 rounded-2xl p-6 text-center space-y-3">
          <AlertCircle className="w-8 h-8 text-amber-400 mx-auto" />
          <h3 className="text-sm font-bold text-slate-100">Social Pipeline Unavailable</h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            {errorMsg} When running locally without Vercel serverless routes, open /api/social via Vercel dev or inspect the direct Trinidad &amp; Tobago social portals below.
          </p>
          <button
            type="button"
            onClick={() => fetchSocialPulse(true)}
            className="px-4 py-2 bg-pink-600 hover:bg-pink-500 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry Live Fetch</span>
          </button>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-8 text-center space-y-2">
          <p className="text-sm font-bold text-slate-200">No verified social posts match this filter</p>
          <button
            type="button"
            onClick={() => {
              setActiveTopic('all');
              setSelectedHashtag(null);
            }}
            className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold border border-slate-700"
          >
            Reset Social Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredItems.map((item) => (
            <article
              key={item.id}
              className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden flex flex-col justify-between hover:border-slate-700 transition-colors shadow-md"
            >
              <div>
                {item.thumbnailUrl && (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="relative block aspect-video bg-slate-950 overflow-hidden group"
                  >
                    <img
                      src={item.thumbnailUrl}
                      alt={item.title}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    {item.platform === 'youtube' && (
                      <div className="absolute inset-0 bg-slate-950/30 group-hover:bg-slate-950/10 flex items-center justify-center transition-colors">
                        <span className="w-11 h-11 rounded-full bg-red-600/90 text-white flex items-center justify-center shadow-lg">
                          <Play className="w-5 h-5 fill-current ml-0.5" />
                        </span>
                      </div>
                    )}
                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border backdrop-blur-sm ${
                          item.platform === 'youtube'
                            ? 'bg-red-950/85 border-red-500/50 text-red-200'
                            : 'bg-violet-950/85 border-violet-500/50 text-violet-200'
                        }`}
                      >
                        {item.platform === 'youtube' ? 'YouTube TT' : 'Mastodon T&T'}
                      </span>
                      <DataOriginBadge origin={item.dataOrigin} />
                    </div>
                  </a>
                )}

                <div className="p-4 space-y-2.5">
                  {!item.thumbnailUrl && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-violet-950/80 border border-violet-500/40 text-violet-200">
                        Mastodon T&amp;T
                      </span>
                      <DataOriginBadge origin={item.dataOrigin} />
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                    <div className="truncate font-semibold text-slate-300">
                      {item.channelOrAuthor}{' '}
                      <span className="text-slate-500 font-mono text-[11px]">{item.handle}</span>
                    </div>
                    <span className="text-[11px] font-mono shrink-0 text-slate-500">
                      {formatRelativeTime(item.publishedAt)}
                    </span>
                  </div>

                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block group"
                  >
                    <h3 className="text-sm font-bold text-slate-100 group-hover:text-pink-400 transition-colors line-clamp-2">
                      {item.title}
                    </h3>
                  </a>

                  {item.text && item.text !== item.title && (
                    <p className="text-xs text-slate-400 line-clamp-3 leading-relaxed">
                      {item.text}
                    </p>
                  )}

                  {item.hashtags.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {item.hashtags.slice(0, 3).map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setSelectedHashtag(tag)}
                          className="text-[10px] px-2 py-0.5 rounded bg-slate-950 text-pink-300 border border-slate-800 hover:border-pink-700/60"
                        >
                          {tag}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="px-4 py-3 bg-slate-950/60 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
                <div className="flex items-center gap-3 font-mono">
                  {item.engagement.views !== undefined && (
                    <span className="flex items-center gap-1" title="Verified YouTube views">
                      <Eye className="w-3.5 h-3.5 text-slate-400" />
                      <span>{formatCompactCount(item.engagement.views)}</span>
                    </span>
                  )}
                  <span className="flex items-center gap-1" title="Likes / Favourites">
                    <Heart className="w-3.5 h-3.5 text-pink-400" />
                    <span>{formatCompactCount(item.engagement.likes)}</span>
                  </span>
                  {item.engagement.shares !== undefined && (
                    <span className="flex items-center gap-1" title="Boosts / Shares">
                      <Repeat2 className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{formatCompactCount(item.engagement.shares)}</span>
                    </span>
                  )}
                  {item.engagement.replies !== undefined && (
                    <span className="flex items-center gap-1" title="Replies">
                      <MessageCircle className="w-3.5 h-3.5 text-blue-400" />
                      <span>{formatCompactCount(item.engagement.replies)}</span>
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {onSharePost && (
                    <button
                      type="button"
                      onClick={() => onSharePost(socialItemToSharePost(item))}
                      className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800"
                      title="Share or Cross-Post"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800 text-[11px] font-semibold"
                  >
                    <span>Open</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Direct Platform Portals Card (Transparency: No Scraping / No Fake Posts for Closed Platforms) */}
      <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-100">
              Direct Platform Portals (TikTok, Instagram &amp; Facebook)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              These platforms restrict automated scraping and do not offer open APIs without login. Open their verified Trinidad &amp; Tobago hubs directly below — we never simulate or fabricate posts on your behalf.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {DIRECT_SOCIAL_PORTALS.map((portal) => (
            <a
              key={portal.name}
              href={portal.url}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${portal.badgeClass}`}
            >
              <span>{portal.name}</span>
              <ExternalLink className="w-3 h-3 opacity-80" />
            </a>
          ))}
        </div>
      </div>
    </div>
  );
};
