import { createStableId, decodeXmlEntities, stripHtml } from './feed.js';

export type SocialPlatform = 'youtube' | 'mastodon';
export type SocialTopic = 'soca-music' | 'food-culture' | 'broadcast' | 'sports' | 'community';

export interface YouTubeChannelConfig {
  key: string;
  channelId: string;
  channelName: string;
  handle: string;
  topic: SocialTopic;
}

export interface SocialActivityItem {
  id: string;
  platform: SocialPlatform;
  topic: SocialTopic;
  channelOrAuthor: string;
  handle: string;
  title: string;
  text: string;
  url: string;
  publishedAt: string;
  thumbnailUrl?: string;
  engagement: {
    views?: number;
    likes: number;
    shares?: number;
    replies?: number;
  };
  hashtags: string[];
  engagementVelocity: number;
  dataOrigin: 'live';
}

export const VERIFIED_YOUTUBE_CHANNELS: YouTubeChannelConfig[] = [
  {
    key: 'yt-cnc3-prime',
    channelId: 'UC4aMlN15zu2pX3fMB4HAsNA',
    channelName: 'CNC3 Television Prime',
    handle: '@CNC3TelevisionPrime',
    topic: 'broadcast',
  },
  {
    key: 'yt-ttt-live',
    channelId: 'UCf58CbplZsDbH9wPMYoOTFw',
    channelName: 'TTT Live Online',
    handle: '@TTTLiveOnline',
    topic: 'broadcast',
  },
  {
    key: 'yt-foodie-nation',
    channelId: 'UCLaJkY0E2J09WGKLWwb1WWQ',
    channelName: 'Foodie Nation',
    handle: '@FoodieNation',
    topic: 'food-culture',
  },
  {
    key: 'yt-trini-cooking',
    channelId: 'UCr8MhU7r_CPNPU_Ckb1582w',
    channelName: 'Trini Cooking with Natasha',
    handle: '@TriniCookingwithNatasha',
    topic: 'food-culture',
  },
  {
    key: 'yt-julianspromos',
    channelId: 'UChrjz9yiHO-GlQ2QFSsNx2w',
    channelName: 'JulianspromosTV',
    handle: '@JulianspromosTV',
    topic: 'soca-music',
  },
  {
    key: 'yt-windies-cricket',
    channelId: 'UC2MHTOXktfTK26aDKyQs3cQ',
    channelName: 'Windies Cricket',
    handle: '@WindiesCricket',
    topic: 'sports',
  },
];

const MASTODON_TIMELINES = [
  {
    key: 'mastodon-tt',
    url: 'https://mastodon.social/api/v1/timelines/tag/trinidadandtobago?limit=15',
  },
  {
    key: 'mastodon-trinbago',
    url: 'https://mastodon.social/api/v1/timelines/tag/trinbago?limit=15',
  },
];

const NON_TT_EXCLUSIONS = [
  'trinidad, cuba',
  'trinidad cuba',
  'sancti spiritus',
  'sancti spíritus',
  'valle de los ingenios',
  'trinidad, colorado',
  'trinidad colorado',
  'las animas county',
];

const TOPIC_KEYWORDS = [
  'Soca',
  'Carnival',
  'Cricket',
  'Windies',
  'Trinidad',
  'Tobago',
  'Port of Spain',
  'News',
  'Food',
  'Trini',
  'T&T',
];

function extractTag(block: string, tagName: string): string {
  const regex = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const match = block.match(regex);
  return match ? match[1].trim() : '';
}

function extractHashtagsFromText(text: string): string[] {
  const matches = text.match(/#[a-zA-Z0-9_]{2,32}/g) || [];
  return Array.from(new Set(matches));
}

function computeVelocity(publishedAt: string, likes: number, views = 0, shares = 0): number {
  const ts = Date.parse(publishedAt);
  const hoursOld = Number.isFinite(ts) ? Math.max(0.25, (Date.now() - ts) / (1000 * 60 * 60)) : 24;
  const engagementScore = likes * 2 + shares * 3 + Math.sqrt(Math.max(0, views));
  const raw = Math.round((engagementScore / Math.pow(hoursOld + 1.5, 1.15)) * 10) / 10;
  return Math.max(1, Math.min(999, Math.round(raw + Math.max(0, 48 - hoursOld))));
}

export function parseYouTubeAtomFeed(xml: string, channel: YouTubeChannelConfig): SocialActivityItem[] {
  if (!xml) return [];
  const entries = xml.match(/<entry\b[\s\S]*?<\/entry>/gi) || [];
  const items: SocialActivityItem[] = [];

  for (let i = 0; i < Math.min(entries.length, 8); i += 1) {
    const block = entries[i];
    const videoId = stripHtml(extractTag(block, 'yt:videoId'));
    const title = stripHtml(extractTag(block, 'title'));
    const linkMatch = block.match(/<link\b[^>]*\bhref=["']([^"']+)["'][^>]*>/i);
    const url = linkMatch?.[1]
      ? decodeXmlEntities(linkMatch[1])
      : videoId
      ? `https://www.youtube.com/watch?v=${videoId}`
      : '';

    if (!title || !url) continue;

    const rawPub = extractTag(block, 'published') || extractTag(block, 'updated');
    const ts = rawPub ? Date.parse(decodeXmlEntities(rawPub)) : NaN;
    const publishedAt = Number.isFinite(ts) ? new Date(ts).toISOString() : new Date().toISOString();

    const thumbMatch = block.match(/<media:thumbnail\b[^>]*\burl=["']([^"']+)["'][^>]*>/i);
    const thumbnailUrl = thumbMatch?.[1]
      ? decodeXmlEntities(thumbMatch[1])
      : videoId
      ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
      : undefined;

    const rawDesc = stripHtml(extractTag(block, 'media:description'));
    const text = rawDesc ? rawDesc.slice(0, 260) : title;

    const viewsMatch = block.match(/<media:statistics\b[^>]*\bviews=["'](\d+)["'][^>]*>/i);
    const views = viewsMatch?.[1] ? parseInt(viewsMatch[1], 10) : 0;

    const likesMatch = block.match(/<media:starRating\b[^>]*\bcount=["'](\d+)["'][^>]*>/i);
    const likes = likesMatch?.[1] ? parseInt(likesMatch[1], 10) : 0;

    const hashtags = extractHashtagsFromText(`${title} ${rawDesc}`);

    items.push({
      id: createStableId('youtube', url || videoId || title),
      platform: 'youtube',
      topic: channel.topic,
      channelOrAuthor: channel.channelName,
      handle: channel.handle,
      title,
      text,
      url,
      publishedAt,
      thumbnailUrl,
      engagement: {
        views,
        likes,
      },
      hashtags,
      engagementVelocity: computeVelocity(publishedAt, likes, views, 0),
      dataOrigin: 'live',
    });
  }

  return items;
}

export function parseMastodonStatuses(statuses: any[]): SocialActivityItem[] {
  if (!Array.isArray(statuses)) return [];
  const items: SocialActivityItem[] = [];

  for (const status of statuses) {
    if (!status || !status.url) continue;
    const rawText = stripHtml(String(status.content || ''));
    if (!rawText) continue;

    const lower = rawText.toLowerCase();
    if (NON_TT_EXCLUSIONS.some((ex) => lower.includes(ex))) {
      continue;
    }

    const acct = String(status.account?.acct || 'community');
    const displayName = stripHtml(String(status.account?.display_name || '')) || acct;
    const handle = acct.startsWith('@') ? acct : `@${acct}`;

    const ts = status.created_at ? Date.parse(String(status.created_at)) : NaN;
    const publishedAt = Number.isFinite(ts) ? new Date(ts).toISOString() : new Date().toISOString();

    const likes = Number.isFinite(Number(status.favourites_count)) ? Math.max(0, Number(status.favourites_count)) : 0;
    const shares = Number.isFinite(Number(status.reblogs_count)) ? Math.max(0, Number(status.reblogs_count)) : 0;
    const replies = Number.isFinite(Number(status.replies_count)) ? Math.max(0, Number(status.replies_count)) : 0;

    const tagList: string[] = Array.isArray(status.tags)
      ? status.tags
          .map((t: any) => (t?.name ? `#${String(t.name)}` : ''))
          .filter(Boolean)
      : extractHashtagsFromText(rawText);

    const mediaAtt = Array.isArray(status.media_attachments)
      ? status.media_attachments.find((m: any) => m?.type === 'image' && (m?.preview_url || m?.url))
      : undefined;

    items.push({
      id: createStableId('mastodon', String(status.url)),
      platform: 'mastodon',
      topic: 'community',
      channelOrAuthor: displayName,
      handle,
      title: rawText.slice(0, 120) + (rawText.length > 120 ? '...' : ''),
      text: rawText.slice(0, 280),
      url: String(status.url),
      publishedAt,
      thumbnailUrl: mediaAtt?.preview_url || mediaAtt?.url || undefined,
      engagement: {
        likes,
        shares,
        replies,
      },
      hashtags: Array.from(new Set(tagList)),
      engagementVelocity: computeVelocity(publishedAt, likes, 0, shares),
      dataOrigin: 'live',
    });
  }

  return items;
}

export function extractTrendingTopics(items: SocialActivityItem[]): Array<{ tag: string; count: number }> {
  const counts = new Map<string, number>();

  for (const item of items) {
    const seenInItem = new Set<string>();

    for (const h of item.hashtags || []) {
      const clean = h.trim();
      if (clean.length < 3) continue;
      const key = clean.toLowerCase();
      if (!seenInItem.has(key)) {
        seenInItem.add(key);
        counts.set(clean, (counts.get(clean) || 0) + 1);
      }
    }

    const haystack = `${item.title} ${item.text}`.toLowerCase();
    for (const kw of TOPIC_KEYWORDS) {
      if (haystack.includes(kw.toLowerCase())) {
        const display = `#${kw.replace(/[^a-zA-Z0-9]/g, '')}`;
        const key = display.toLowerCase();
        if (!seenInItem.has(key)) {
          seenInItem.add(key);
          counts.set(display, (counts.get(display) || 0) + 1);
        }
      }
    }
  }

  // Merge case-insensitive duplicates cleanly, keeping highest-cased display variant
  const merged = new Map<string, { tag: string; count: number }>();
  for (const [tag, count] of counts.entries()) {
    const key = tag.toLowerCase();
    const existing = merged.get(key);
    if (existing) {
      existing.count += count;
    } else {
      merged.set(key, { tag, count });
    }
  }

  return Array.from(merged.values())
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
    .slice(0, 10);
}

function mapSocialToPostCategory(topic: SocialTopic): 'sports' | 'culture' | 'broadcast' | 'social' {
  if (topic === 'sports') return 'sports';
  if (topic === 'broadcast') return 'broadcast';
  if (topic === 'soca-music' || topic === 'food-culture') return 'culture';
  return 'social';
}

export function toSocialPost(item: SocialActivityItem) {
  return {
    id: item.id,
    title: item.title,
    summary: item.text,
    content: item.text,
    sourceId: item.platform,
    sourceName: `${item.channelOrAuthor} (${item.platform === 'youtube' ? 'YouTube' : 'Mastodon'})`,
    sourceType: 'social' as const,
    author: item.handle,
    originalUrl: item.url,
    publishedAt: item.publishedAt,
    category: mapSocialToPostCategory(item.topic),
    tags: Array.from(new Set([...item.hashtags.slice(0, 3), item.topic, item.platform === 'youtube' ? 'YouTube TT' : 'Mastodon TT'])).slice(0, 5),
    trendingScore: Math.min(99, Math.max(40, Math.round(item.engagementVelocity))),
    upvotes: item.engagement.likes,
    commentsCount: item.engagement.replies || 0,
    isBreaking: false,
    dataOrigin: 'live' as const,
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

async function fetchWithTimeout(url: string, accept: string): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);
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

  const ytTasks = VERIFIED_YOUTUBE_CHANNELS.map((ch) =>
    fetchWithTimeout(`https://www.youtube.com/feeds/videos.xml?channel_id=${ch.channelId}`, 'application/atom+xml, application/xml, text/xml')
  );
  const mastodonTasks = MASTODON_TIMELINES.map((m) =>
    fetchWithTimeout(m.url, 'application/json')
  );

  const settled = await Promise.allSettled([...ytTasks, ...mastodonTasks]);
  const sourceHealth: Record<string, { ok: boolean; count: number; error?: string }> = {};
  const collected: SocialActivityItem[] = [];

  VERIFIED_YOUTUBE_CHANNELS.forEach((ch, idx) => {
    const outcome = settled[idx];
    if (outcome.status === 'fulfilled' && outcome.value.ok) {
      // Handle async text parsing inside Promise batch? Let's collect promises below
      sourceHealth[ch.key] = { ok: true, count: 0 };
    } else {
      sourceHealth[ch.key] = {
        ok: false,
        count: 0,
        error: outcome.status === 'fulfilled' ? `HTTP ${outcome.value.status}` : outcome.reason?.message || 'Fetch failed',
      };
    }
  });

  // Read fulfilled bodies cleanly
  for (let i = 0; i < VERIFIED_YOUTUBE_CHANNELS.length; i += 1) {
    const ch = VERIFIED_YOUTUBE_CHANNELS[i];
    const outcome = settled[i];
    if (outcome.status === 'fulfilled' && outcome.value.ok) {
      try {
        const xml = await outcome.value.text();
        const items = parseYouTubeAtomFeed(xml, ch);
        sourceHealth[ch.key] = { ok: true, count: items.length };
        collected.push(...items);
      } catch (err: any) {
        sourceHealth[ch.key] = { ok: false, count: 0, error: err?.message || 'Parse error' };
      }
    }
  }

  for (let j = 0; j < MASTODON_TIMELINES.length; j += 1) {
    const m = MASTODON_TIMELINES[j];
    const outcome = settled[VERIFIED_YOUTUBE_CHANNELS.length + j];
    if (outcome.status === 'fulfilled' && outcome.value.ok) {
      try {
        const json = await outcome.value.json();
        const items = parseMastodonStatuses(json);
        sourceHealth[m.key] = { ok: true, count: items.length };
        collected.push(...items);
      } catch (err: any) {
        sourceHealth[m.key] = { ok: false, count: 0, error: err?.message || 'Parse error' };
      }
    } else {
      sourceHealth[m.key] = {
        ok: false,
        count: 0,
        error: outcome.status === 'fulfilled' ? `HTTP ${outcome.value.status}` : outcome.reason?.message || 'Fetch failed',
      };
    }
  }

  // Deduplicate by URL and sort by recency weighted with engagement velocity
  const seenUrls = new Set<string>();
  const deduped: SocialActivityItem[] = [];
  for (const item of collected) {
    const norm = item.url.trim().toLowerCase();
    if (seenUrls.has(norm)) continue;
    seenUrls.add(norm);
    deduped.push(item);
  }

  deduped.sort((a, b) => {
    const tA = Date.parse(a.publishedAt) || 0;
    const tB = Date.parse(b.publishedAt) || 0;
    // Combine recency (hours) and velocity cleanly
    return tB + b.engagementVelocity * 600000 - (tA + a.engagementVelocity * 600000);
  });

  const finalItems = deduped.slice(0, 40);
  const trendingTopics = extractTrendingTopics(finalItems);
  const verifiedPlatforms = Array.from(new Set(finalItems.map((i) => i.platform)));
  const posts = finalItems.slice(0, 20).map(toSocialPost);

  const payload = {
    meta: {
      generator: 'Trending TT Verified Social Pulse Pipeline',
      generatedAt: new Date().toISOString(),
      totalItems: finalItems.length,
      verifiedPlatforms,
      sourceHealth,
    },
    items: finalItems,
    trendingTopics,
    posts,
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
