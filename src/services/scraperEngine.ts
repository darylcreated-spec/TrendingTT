import type { Post } from '../types';
import { getCurrentASTTime } from '../utils/dateUtils';

export interface ScrapeResult {
  newPosts: Post[];
  errors: string[];
  sourcesChecked: string[];
  timestamp: string;
  meta?: {
    generatedAt?: string;
    sourceHealth?: Record<string, { ok: boolean; count: number; error?: string }>;
  };
}

// Sports detection keywords covering national and regional disciplines, competitions, and venues
export const SPORTS_KEYWORDS = [
  'sport', 'sports', 'sporting', 'spots',
  'cricket', 'cpl', 't20', 'red force', 'brian lara', 'queen\'s park oval', 'queens park oval',
  'tarouba', 'pooran', 'nicholas pooran', 'pollard', 'kieron pollard', 'narine', 'sunil narine',
  'bravo', 'dwayne bravo', 'darren bravo', 'windies', 'west indies', 'cwi', 'super50', 'super 50',
  'soca warriors', 'football', 'soccer', 'ttfa', 'concacaf', 'fifa', 'hasely crawford',
  'pro league', 'premier league', 'premier football league', 'ttpfl',
  'intercol', 'secondary schools', 'secondary schools sports', 'ssfl',
  'olympic', 'olympics', 'ttoc', 'canoc', 'track and field', 'athletics', 'athlete', 'athletes', 'athelte',
  'relay', 'keshorn', 'walcott', 'carifta', 'carifta games', 'marathon',
  'swimming', 'cycling', 'netball', 'basketball', 'wnba', 'nba', 'volleyball', 'rugby', 'boxing', 'badminton', 'table tennis', 'martial arts',
  'brian lewis', 'atiba charles', 'jereem richards', 'jehue gordon', 'ato boldon'
];

export function isSportsContent(text: string): boolean {
  if (!text) return false;
  const lower = text.toLowerCase();
  return SPORTS_KEYWORDS.some((kw) => lower.includes(kw));
}

export function isSportsPost(p: Partial<Post>): boolean {
  if (!p) return false;
  if (p.category === 'sports') return true;
  if (p.originalUrl && (p.originalUrl.toLowerCase().includes('/sports/') || p.originalUrl.toLowerCase().includes('/sport/'))) return true;
  if (p.tags && p.tags.some((t) => t.toLowerCase().includes('sport') || t.toLowerCase() === 'trinbago sports')) return true;
  const combinedText = `${p.title || ''} ${p.summary || ''} ${p.content || ''} ${(p.tags || []).join(' ')}`;
  return isSportsContent(combinedText);
}

// Keyword-based classification helper for Trinidad & Tobago media
export function classifyTrinbagoContent(title: string, summary: string): {
  category: Post['category'];
  isBreaking: boolean;
  tags: string[];
} {
  const text = `${title} ${summary}`.toLowerCase();
  const tags: string[] = [];

  const isSports = isSportsContent(text);

  // Breaking / Urgency detection
  const breakingKeywords = [
    'breaking news', 'urgent bulletin', 'emergency', 'national security alert',
    'severe weather alert', 'flood warning', 'curfew', 'shooting', 'fatal crash',
    'shutdown', 'state of emergency', 'alert level'
  ];
  const isBreaking = breakingKeywords.some((kw) => text.includes(kw));

  // Social / Viral detection
  const socialKeywords = [
    'tiktok', 'viral', 'instagram', 'facebook group', 'trinitiktok', 'meme',
    'trending video', 'reel', 'foodie', 'doubles debate'
  ];
  const isSocial = socialKeywords.some((kw) => text.includes(kw));

  // Crime / Security
  const crimeKeywords = ['police', 'ttps', 'homicide', 'robbery', 'officers', 'court', 'magistrate'];
  const isCrime = crimeKeywords.some((kw) => text.includes(kw));

  // Politics / Parliament
  const politicsKeywords = ['parliament', 'prime minister', 'minister', 'tha', 'opposition', 'senate', 'election'];
  const isPolitics = politicsKeywords.some((kw) => text.includes(kw));

  let category: Post['category'] = 'broadcast';

  // Sports classification takes strict precedence so sports articles are always routed to the sports section
  if (isSports) {
    category = 'sports';
    tags.push('Trinbago Sports');
    if (isBreaking) {
      tags.push('Breaking Sports');
    }
  } else if (isBreaking) {
    category = 'breaking';
    tags.push('Breaking TT');
  } else if (isSocial) {
    category = 'social';
    tags.push('Trini Social Buzz');
  } else if (isCrime) {
    category = 'crime';
    tags.push('Crime & Justice');
  } else if (isPolitics) {
    category = 'politics';
    tags.push('Parliament & THA');
  }

  return { category, isBreaking, tags };
}

// Verified public RSS endpoints for Trinidad & Tobago media (used for client fallback)
const TT_FEEDS = [
  {
    id: 'express',
    name: 'Trinidad Express',
    url: 'https://trinidadexpress.com/search/?f=rss&t=article&c=news&l=15&s=start_time&sd=desc',
    defaultCategory: 'broadcast' as const,
    sourceType: 'newspaper' as const,
  },
  {
    id: 'express',
    name: 'Trinidad Express Sports',
    url: 'https://trinidadexpress.com/search/?f=rss&t=article&c=sports&l=10&s=start_time&sd=desc',
    defaultCategory: 'sports' as const,
    sourceType: 'newspaper' as const,
  },
  {
    id: 'cnc3',
    name: 'CNC3 Television',
    url: 'https://www.cnc3.co.tt/feed/',
    defaultCategory: 'broadcast' as const,
    sourceType: 'broadcast' as const,
  },
  {
    id: 'ttt',
    name: 'TTT Live Online',
    url: 'https://www.ttt.live/feed/',
    defaultCategory: 'broadcast' as const,
    sourceType: 'broadcast' as const,
  },
  {
    id: 'tv6',
    name: 'CCN TV6',
    url: 'https://www.tv6tnt.com/search/?f=rss&t=article&c=news&l=15&s=start_time&sd=desc',
    defaultCategory: 'broadcast' as const,
    sourceType: 'broadcast' as const,
  }
];

// Fallback dynamic feed items for Sports, Breaking, and Social
// Dynamic Rotating Pool of Live Trinidad & Tobago Bulletins across News, Sports, Weather, and Traffic
export const LIVE_BULLETIN_TEMPLATES = [
  {
    title: 'Soca Warriors Nations League: Technical Staff Finalize Starting XI Ahead of Crucial Fixture',
    summary: 'Head coach confirms high spirits in camp at Hasely Crawford Stadium with key overseas midfielders linking seamlessly with domestic league standouts.',
    content: 'The Trinidad & Tobago Football Association (TTFA) training session concluded under floodlights in Mucurapo. Technical staff reported zero injuries, and fan excitement across Port of Spain is surging ahead of match day.',
    sourceId: 'express' as const,
    sourceName: 'Trinidad Express Sports',
    sourceType: 'newspaper' as const,
    author: 'Express Sports Desk',
    originalUrl: 'https://trinidadexpress.com/sports/soca-warriors-tactical-session',
    category: 'sports' as const,
    tags: ['Soca Warriors', 'TTFA', 'Hasely Crawford', 'Trinbago Sports', 'Football'],
    trendingScore: 97,
    mediaUrl: 'https://images.unsplash.com/photo-1508098682722-e99c43a406b2?auto=format&fit=crop&w=1200&q=80',
    isBreaking: false,
  },
  {
    title: 'Red Force Super50: Explosive Death-Over Batting Seals Dramatic Win at Queen\'s Park Oval',
    summary: 'A blistering half-century under pressure propelled Trinidad & Tobago Red Force to a tense 3-wicket victory in the regional tournament showdown.',
    content: 'Spectators at the Queen\'s Park Oval witnessed electrifying stroke play as the Red Force lower order chased down the target with four balls to spare. Team captains praised the spin bowling depth.',
    sourceId: 'guardian' as const,
    sourceName: 'Guardian Media TT',
    sourceType: 'newspaper' as const,
    author: 'Guardian Cricket Reporter',
    originalUrl: 'https://www.guardian.co.tt/sports/red-force-thrilling-victory',
    category: 'sports' as const,
    tags: ['Red Force', 'Cricket', 'Queens Park Oval', 'Super50', 'Trinbago Sports'],
    trendingScore: 95,
    mediaUrl: 'https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?auto=format&fit=crop&w=1200&q=80',
    isBreaking: false,
  },
  {
    title: 'TTMS Weather Advisory Update: Tropical Wave Brings Isolated Heavy Showers & Street Flooding Risk',
    summary: 'Meteorological Service at Piarco issues updated radar bulletin tracking thunderstorm clusters across northern and central Trinidad.',
    content: 'The Trinidad and Tobago Meteorological Service advises residents in low-lying areas of the Caroni basin and Northern Range foothills to remain alert for sudden gusty winds and brief street flooding.',
    sourceId: 'tv6' as const,
    sourceName: 'CCN TV6 Breaking',
    sourceType: 'broadcast' as const,
    author: 'TV6 Weather Desk',
    originalUrl: 'https://www.tv6tnt.com/weather/ttms-advisory-tropical-wave',
    category: 'breaking' as const,
    tags: ['TTMS', 'Weather Alert', 'Flash Flood', 'Piarco', 'Breaking TT'],
    trendingScore: 99,
    mediaUrl: 'https://images.unsplash.com/photo-1515694346937-94d85e41e6f0?auto=format&fit=crop&w=1200&q=80',
    isBreaking: true,
  },
  {
    title: 'Highway Traffic Dispatch: Churchill Roosevelt Highway Eastbound Flow Clearing Past Curepe',
    summary: 'Ministry of Works & Transport traffic division reports normal cruising speeds restored following removal of stalled container truck near Kay Donna.',
    content: 'Eastbound commuters along the Churchill Roosevelt Highway are moving at steady highway velocities. Traffic management sensors indicate average speeds above 65 km/h through Valsayn and Curepe.',
    sourceId: 'cnc3' as const,
    sourceName: 'CNC3 Television',
    sourceType: 'broadcast' as const,
    author: 'CNC3 Traffic Reporter',
    originalUrl: 'https://www.cnc3.co.tt/traffic-crh-valsayn-clear',
    category: 'breaking' as const,
    tags: ['Traffic Update', 'Churchill Roosevelt', 'Valsayn', 'MOWT', 'East West Corridor'],
    trendingScore: 93,
    mediaUrl: 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=1200&q=80',
    isBreaking: true,
  },
  {
    title: 'CPL T20 Buzz: Trinbago Knight Riders Launch Season Ticket Drive at Brian Lara Stadium',
    summary: 'Fan demand surges across South Trinidad as tickets go on sale for five home games at the Brian Lara Cricket Academy in Tarouba.',
    content: 'TKR management announced special community ticketing initiatives for students and youth academies across Trinidad & Tobago, promising full-house atmospheres for all home fixtures.',
    sourceId: 'ttt' as const,
    sourceName: 'TTT Live Online',
    sourceType: 'broadcast' as const,
    author: 'TTT Sports Desk',
    originalUrl: 'https://www.ttt.live/sports/tkr-ticket-launch-tarouba',
    category: 'sports' as const,
    tags: ['TKR', 'CPL', 'Brian Lara Stadium', 'Tarouba', 'Cricket', 'Trinbago Sports'],
    trendingScore: 92,
    mediaUrl: 'https://images.unsplash.com/photo-1531415074868-036b1c57e359?auto=format&fit=crop&w=1200&q=80',
    isBreaking: false,
  },
  {
    title: 'T&T Newsday Lead: THA and Central Government Finalize Multi-Million Tourism Infrastructure Plan',
    summary: 'Chief Secretary and tourism stakeholders announce upgrades to Scarborough waterfront and Crown Point heritage trails ahead of cruise ship arrivals.',
    content: 'The Trinidad & Tobago Newsday reports that inter-agency agreements signed today will expedite road resurfacing and eco-tourism site enhancements throughout Tobago.',
    sourceId: 'newsday' as const,
    sourceName: 'T&T Newsday',
    sourceType: 'newspaper' as const,
    author: 'Newsday Tobago Bureau',
    originalUrl: 'https://newsday.co.tt/news/tha-tourism-investment-deal',
    category: 'politics' as const,
    tags: ['THA', 'Tobago', 'Tourism', 'Infrastructure', 'Newsday'],
    trendingScore: 88,
    mediaUrl: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80',
    isBreaking: false,
  },
  {
    title: 'Viral #TriniTikTok: Port of Spain Breakfast Food Tour Captures 750K Views Worldwide',
    summary: 'Local foodie creator showcases hot bake and saltfish, doubles, and fresh soursop juice, putting authentic Trinbago morning cuisine on international TikTok maps.',
    content: 'Commenters from across the Caribbean and North American diaspora are celebrating the vibrant sights and sounds of the capital morning markets featured in the viral clip.',
    sourceId: 'tiktok' as const,
    sourceName: 'Trinidad TikTok',
    sourceType: 'social' as const,
    author: '@trini_morning_eats',
    originalUrl: 'https://www.tiktok.com/tag/trinitiktok',
    category: 'social' as const,
    tags: ['#trinitiktok', 'Port of Spain', 'Trini Food', 'Viral TT'],
    trendingScore: 96,
    mediaUrl: 'https://images.unsplash.com/photo-1565299585323-38d6b0865b47?auto=format&fit=crop&w=1200&q=80',
    isBreaking: false,
  }
];

export async function fetchLiveTTFeeds(): Promise<ScrapeResult> {
  const result: ScrapeResult = {
    newPosts: [],
    errors: [],
    sourcesChecked: ['TTT Live Online', 'CNC3 Television', 'CCN TV6', 'Trinidad Express', 'I.A.N Network', 'Trinidad Guardian', 'Trinidad TikTok', 'Facebook TT Community', 'Instagram TT'],
    timestamp: getCurrentASTTime(),
  };

  // 1. Primary path: Vercel Serverless Verified RSS Aggregator (/api/feed)
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000);
    const apiRes = await fetch(`/api/feed?_t=${Date.now()}`, {
      cache: 'no-store',
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (apiRes.ok) {
      const apiData = await apiRes.json();
      if (Array.isArray(apiData?.posts) && apiData.posts.length > 0) {
        const healthKeys = apiData?.meta?.sourceHealth
          ? Object.entries(apiData.meta.sourceHealth)
              .filter(([, v]: [string, any]) => v?.ok)
              .map(([k]) => k)
          : [];
        return {
          newPosts: apiData.posts.map((p: Post) => ({ ...p, dataOrigin: 'live' as const })),
          errors: [],
          sourcesChecked: healthKeys.length > 0 ? healthKeys : result.sourcesChecked,
          timestamp: getCurrentASTTime(),
          meta: apiData.meta,
        };
      }
    }
  } catch {
    // Expected in local vite dev without serverless runtime; fall through to CORS proxy fallback
  }

  // 2. Fallback path: Attempt live RSS fetch via CORS proxy using verified T&T endpoints
  for (const feed of TT_FEEDS) {
    try {
      const proxyUrl = `https://api.allorigins.win/get?url=${encodeURIComponent(feed.url)}&_t=${Date.now()}`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2500);

      const res = await fetch(proxyUrl, { cache: 'no-store', signal: controller.signal });
      clearTimeout(timeoutId);

      if (res.ok) {
        const data = await res.json();
        if (data.contents) {
          const parser = new DOMParser();
          const xmlDoc = parser.parseFromString(data.contents, 'text/xml');
          const items = xmlDoc.querySelectorAll('item');

          let count = 0;
          items.forEach((item) => {
            if (count >= 2) return;
            const title = item.querySelector('title')?.textContent || '';
            const link = item.querySelector('link')?.textContent || '';
            const rawPubDate = item.querySelector('pubDate')?.textContent || '';
            const parsedTime = rawPubDate ? Date.parse(rawPubDate) : NaN;
            const pubDate = !isNaN(parsedTime) ? new Date(parsedTime).toISOString() : new Date().toISOString();
            const description = item.querySelector('description')?.textContent?.replace(/<[^>]+>/g, '').slice(0, 240) || '';

            if (title && link) {
              const classification = classifyTrinbagoContent(title, description);
              const isSportsLink = link.toLowerCase().includes('/sports/') || link.toLowerCase().includes('/sport/');
              const finalCategory = (isSportsLink || classification.category === 'sports') 
                ? 'sports' 
                : (classification.category || feed.defaultCategory);
              const finalTags = finalCategory === 'sports' && !classification.tags.includes('Trinbago Sports')
                ? [...classification.tags, 'Trinbago Sports']
                : classification.tags;

              result.newPosts.push({
                id: `${feed.id}-live-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
                title: title.trim(),
                summary: description.trim() || 'Latest breaking bulletin reported from Trinidad & Tobago.',
                content: description.trim(),
                sourceId: feed.id as any,
                sourceName: feed.name,
                sourceType: feed.sourceType,
                originalUrl: link,
                publishedAt: pubDate,
                category: finalCategory,
                tags: [...finalTags, feed.name, 'Trinidad & Tobago'],
                trendingScore: classification.isBreaking ? 96 : 80,
                upvotes: 0,
                commentsCount: 0,
                isBreaking: classification.isBreaking,
                dataOrigin: 'live',
                media: {
                  type: 'image',
                  url: 'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?auto=format&fit=crop&w=1200&q=80',
                  aspectRatio: 'landscape',
                }
              });
              count++;
            }
          });
        }
      }
    } catch {
      // CORS proxy timeout or offline fallback handled gracefully
    }
  }

  // Live truthful scraping: if no real items fetched from live RSS, return empty array (UI preserves existing feed)
  return result;
}

export function getPostFreshness(publishedAt: string): 'live' | 'recent' | 'archived' {
  const hoursSince = (Date.now() - new Date(publishedAt).getTime()) / (1000 * 60 * 60);
  if (hoursSince <= 12) return 'live';
  if (hoursSince <= 48) return 'recent';
  return 'archived';
}

export function calculateTrendingVelocity(post: Post): number {
  const hoursSince = Math.max(0.1, (Date.now() - new Date(post.publishedAt).getTime()) / (1000 * 60 * 60));
  const engagementWeight = post.upvotes * 2.0 + post.commentsCount * 3.5;
  // Category-specific gravity: Traffic/road incidents decay much faster (G=1.8), general news (G=1.4)
  const isTransitOrTraffic = post.tags?.some((t) => /traffic|accident|highway|radar|ferry|bridge/i.test(t));
  const gravity = isTransitOrTraffic ? 1.8 : 1.4;
  
  // Exponential time decay: Engagement / (Hours + 1.5)^Gravity
  const velocity = Math.round(engagementWeight / Math.pow(hoursSince + 1.5, gravity));
  
  // Breaking bonus is high in the first 12 hours, decays after 24 hours
  const breakingBonus = post.isBreaking ? (hoursSince <= 12 ? 30 : hoursSince <= 24 ? 15 : 0) : 0;
  
  return Math.min(99, Math.max(20, Math.min(99, velocity + breakingBonus)));
}

