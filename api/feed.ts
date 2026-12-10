export interface FeedSourceConfig {
  key: string;
  sourceId: 'express' | 'cnc3' | 'ttt' | 'tv6';
  sourceName: string;
  sourceType: 'newspaper' | 'broadcast';
  defaultCategory: 'broadcast' | 'sports' | 'business';
  url: string;
}

export interface NormalizedFeedPost {
  id: string;
  title: string;
  summary: string;
  content: string;
  sourceId: 'express' | 'cnc3' | 'ttt' | 'tv6' | 'guardian';
  sourceName: string;
  sourceType: 'newspaper' | 'broadcast';
  author?: string;
  originalUrl: string;
  publishedAt: string;
  category: 'breaking' | 'broadcast' | 'social' | 'crime' | 'politics' | 'culture' | 'sports' | 'business';
  tags: string[];
  trendingScore: number;
  upvotes: number;
  commentsCount: number;
  isBreaking: boolean;
  dataOrigin: 'live';
  media?: {
    type: 'image';
    url: string;
    aspectRatio: 'landscape';
  };
}

export const VERIFIED_RSS_SOURCES: FeedSourceConfig[] = [
  {
    key: 'express-news',
    sourceId: 'express',
    sourceName: 'Trinidad Express',
    sourceType: 'newspaper',
    defaultCategory: 'broadcast',
    url: 'https://trinidadexpress.com/search/?f=rss&t=article&c=news&l=20&s=start_time&sd=desc',
  },
  {
    key: 'express-sports',
    sourceId: 'express',
    sourceName: 'Trinidad Express',
    sourceType: 'newspaper',
    defaultCategory: 'sports',
    url: 'https://trinidadexpress.com/search/?f=rss&t=article&c=sports&l=15&s=start_time&sd=desc',
  },
  {
    key: 'express-business',
    sourceId: 'express',
    sourceName: 'Trinidad Express',
    sourceType: 'newspaper',
    defaultCategory: 'business',
    url: 'https://trinidadexpress.com/search/?f=rss&t=article&c=business&l=10&s=start_time&sd=desc',
  },
  {
    key: 'cnc3-main',
    sourceId: 'cnc3',
    sourceName: 'CNC3 Television',
    sourceType: 'broadcast',
    defaultCategory: 'broadcast',
    url: 'https://www.cnc3.co.tt/feed/',
  },
  {
    key: 'cnc3-sports',
    sourceId: 'cnc3',
    sourceName: 'CNC3 Television',
    sourceType: 'broadcast',
    defaultCategory: 'sports',
    url: 'https://www.cnc3.co.tt/category/sports/feed/',
  },
  {
    key: 'cnc3-business',
    sourceId: 'cnc3',
    sourceName: 'CNC3 Television',
    sourceType: 'broadcast',
    defaultCategory: 'business',
    url: 'https://www.cnc3.co.tt/category/business/feed/',
  },
  {
    key: 'ttt-main',
    sourceId: 'ttt',
    sourceName: 'TTT Live Online',
    sourceType: 'broadcast',
    defaultCategory: 'broadcast',
    url: 'https://www.ttt.live/feed/',
  },
  {
    key: 'ttt-sports',
    sourceId: 'ttt',
    sourceName: 'TTT Live Online',
    sourceType: 'broadcast',
    defaultCategory: 'sports',
    url: 'https://www.ttt.live/category/sports/feed/',
  },
  {
    key: 'tv6-news',
    sourceId: 'tv6',
    sourceName: 'CCN TV6',
    sourceType: 'broadcast',
    defaultCategory: 'broadcast',
    url: 'https://www.tv6tnt.com/search/?f=rss&t=article&c=news&l=20&s=start_time&sd=desc',
  },
];

const SPORTS_KEYWORDS = [
  'cricket', 'cpl', 't20', 'red force', 'brian lara', "queen's park oval", 'queens park oval',
  'tarouba', 'pooran', 'pollard', 'narine', 'bravo', 'windies', 'west indies', 'super50',
  'soca warriors', 'football', 'soccer', 'ttfa', 'concacaf', 'fifa', 'hasely crawford',
  'pro league', 'premier football league', 'ttpfl', 'intercol', 'ssfl', 'olympic', 'olympics',
  'track and field', 'athletics', 'keshorn', 'carifta', 'swimming', 'cycling', 'netball',
  'basketball', 'volleyball', 'rugby', 'boxing', 'marathon',
];

const BREAKING_KEYWORDS = [
  'breaking', 'urgent bulletin', 'emergency', 'national security alert',
  'severe weather alert', 'flood warning', 'curfew', 'fatal crash', 'state of emergency',
];

const CRIME_KEYWORDS = ['police', 'ttps', 'homicide', 'murder', 'shooting', 'robbery', 'court', 'magistrate', 'arrest'];
const POLITICS_KEYWORDS = ['parliament', 'prime minister', 'minister', 'tha', 'opposition', 'senate', 'election', 'cabinet'];
const BUSINESS_KEYWORDS = ['economy', 'gdp', 'central bank', 'energy chamber', 'point lisas', 'petrochemical', 'budget', 'forex', 'business'];

export function decodeXmlEntities(input: string): string {
  if (!input) return '';
  let out = input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;|&rsquo;|&lsquo;/gi, "'")
    .replace(/&rdquo;|&ldquo;/gi, '"')
    .replace(/&ndash;|&mdash;/gi, ' - ')
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    });

  return out.replace(/\s+/g, ' ').trim();
}

export function stripHtml(input: string): string {
  if (!input) return '';
  const unwrapped = input.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  return decodeXmlEntities(unwrapped.replace(/<[^>]*>/g, ' '));
}

export function createStableId(sourceId: string, linkOrTitle: string): string {
  let hash = 2166136261;
  const str = `${sourceId}:${linkOrTitle.trim().toLowerCase()}`;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `${sourceId}-${(hash >>> 0).toString(36)}`;
}

export function classifyCategory(
  title: string,
  summary: string,
  link: string,
  defaultCategory: FeedSourceConfig['defaultCategory'],
  rawCategories: string[] = []
): {
  category: NormalizedFeedPost['category'];
  isBreaking: boolean;
  tags: string[];
} {
  const combined = `${title} ${summary} ${rawCategories.join(' ')}`.toLowerCase();
  const lowerLink = link.toLowerCase();
  const isSports =
    defaultCategory === 'sports' ||
    lowerLink.includes('/sports/') ||
    lowerLink.includes('/sport/') ||
    SPORTS_KEYWORDS.some((kw) => combined.includes(kw));

  const isBreaking = BREAKING_KEYWORDS.some((kw) => combined.includes(kw));
  const tags: string[] = [];

  if (isSports) {
    tags.push('Trinbago Sports');
    if (isBreaking) tags.push('Breaking Sports');
    return { category: 'sports', isBreaking, tags };
  }

  if (isBreaking) {
    tags.push('Breaking TT');
    return { category: 'breaking', isBreaking: true, tags };
  }

  if (defaultCategory === 'business' || BUSINESS_KEYWORDS.some((kw) => combined.includes(kw))) {
    tags.push('Business & Energy');
    return { category: 'business', isBreaking: false, tags };
  }

  if (CRIME_KEYWORDS.some((kw) => combined.includes(kw))) {
    tags.push('Crime & Security');
    return { category: 'crime', isBreaking: false, tags };
  }

  if (POLITICS_KEYWORDS.some((kw) => combined.includes(kw))) {
    tags.push('Politics & THA');
    return { category: 'politics', isBreaking: false, tags };
  }

  return { category: defaultCategory, isBreaking: false, tags: ['National News'] };
}

function extractTagContent(block: string, tagName: string): string {
  const regex = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const match = block.match(regex);
  return match ? match[1].trim() : '';
}

function extractImageUrl(itemBlock: string, rawDescription: string, rawContent: string): string | undefined {
  const mediaContent = itemBlock.match(/<media:content\b[^>]*\burl=["']([^"']+)["'][^>]*>/i);
  if (mediaContent?.[1]) return decodeXmlEntities(mediaContent[1]);

  const mediaThumb = itemBlock.match(/<media:thumbnail\b[^>]*\burl=["']([^"']+)["'][^>]*>/i);
  if (mediaThumb?.[1]) return decodeXmlEntities(mediaThumb[1]);

  const enclosureImg = itemBlock.match(/<enclosure\b[^>]*\burl=["']([^"']+)["'][^>]*\btype=["']image\/[^"']+["'][^>]*>/i)
    || itemBlock.match(/<enclosure\b[^>]*\btype=["']image\/[^"']+["'][^>]*\burl=["']([^"']+)["'][^>]*>/i);
  if (enclosureImg?.[1]) return decodeXmlEntities(enclosureImg[1]);

  const htmlCombined = `${rawContent} ${rawDescription}`;
  const decodedHtml = htmlCombined.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  const imgTag = decodedHtml.match(/<img\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/i);
  if (imgTag?.[1] && /^https?:\/\//i.test(imgTag[1])) {
    return decodeXmlEntities(imgTag[1]);
  }

  return undefined;
}

export function parseRssItems(xml: string, source: FeedSourceConfig): NormalizedFeedPost[] {
  if (!xml) return [];

  const posts: NormalizedFeedPost[] = [];
  const itemMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];

  for (const itemBlock of itemMatches) {
    const rawTitle = extractTagContent(itemBlock, 'title');
    const rawLink = extractTagContent(itemBlock, 'link');
    const title = stripHtml(rawTitle);
    const link = decodeXmlEntities(rawLink);

    if (!title || !link) continue;

    const rawDesc = extractTagContent(itemBlock, 'description');
    const rawContent = extractTagContent(itemBlock, 'content:encoded');
    const cleanedDesc = stripHtml(rawDesc || rawContent);
    const summary = cleanedDesc
      ? cleanedDesc.slice(0, 260)
      : `Latest report from ${source.sourceName}.`;

    const rawPubDate = extractTagContent(itemBlock, 'pubDate') || extractTagContent(itemBlock, 'dc:date');
    const parsedTime = rawPubDate ? Date.parse(decodeXmlEntities(rawPubDate)) : NaN;
    const publishedAt = Number.isFinite(parsedTime)
      ? new Date(parsedTime).toISOString()
      : new Date().toISOString();

    const rawAuthor = extractTagContent(itemBlock, 'dc:creator') || extractTagContent(itemBlock, 'author');
    const author = stripHtml(rawAuthor) || undefined;

    const catMatches = itemBlock.match(/<category(?:\s[^>]*)?>[\s\S]*?<\/category>/gi) || [];
    const rawCategories = catMatches
      .map((c) => stripHtml(c.replace(/<\/?category[^>]*>/gi, '')))
      .filter(Boolean);

    const { category, isBreaking, tags } = classifyCategory(
      title,
      summary,
      link,
      source.defaultCategory,
      rawCategories
    );

    const allTags = Array.from(new Set([...tags, ...rawCategories.slice(0, 2), source.sourceName])).slice(0, 5);
    const imageUrl = extractImageUrl(itemBlock, rawDesc, rawContent);

    const hoursOld = Math.max(0.1, (Date.now() - Date.parse(publishedAt)) / (1000 * 60 * 60));
    const baseScore = isBreaking ? 96 : Math.max(55, Math.round(92 - Math.min(35, hoursOld * 1.4)));

    posts.push({
      id: createStableId(source.sourceId, link || title),
      title,
      summary,
      content: stripHtml(rawContent || rawDesc) || summary,
      sourceId: source.sourceId,
      sourceName: source.sourceName,
      sourceType: source.sourceType,
      author,
      originalUrl: link,
      publishedAt,
      category,
      tags: allTags,
      trendingScore: baseScore,
      upvotes: 0,
      commentsCount: 0,
      isBreaking,
      dataOrigin: 'live',
      ...(imageUrl
        ? {
            media: {
              type: 'image' as const,
              url: imageUrl,
              aspectRatio: 'landscape' as const,
            },
          }
        : {}),
    });
  }

  return posts;
}

export const GOOGLE_NEWS_TT_URL =
  'https://news.google.com/rss/search?q=site:trinidadexpress.com+OR+site:cnc3.co.tt+OR+site:tv6tnt.com+OR+site:ttt.live+OR+site:guardian.co.tt&hl=en&gl=TT&ceid=TT:en';

const VERIFIED_OUTLET_MAP: Array<{
  domain: string;
  sourceId: NormalizedFeedPost['sourceId'];
  sourceName: string;
  sourceType: 'newspaper' | 'broadcast';
}> = [
  { domain: 'trinidadexpress.com', sourceId: 'express', sourceName: 'Trinidad Express', sourceType: 'newspaper' },
  { domain: 'cnc3.co.tt', sourceId: 'cnc3', sourceName: 'CNC3 Television', sourceType: 'broadcast' },
  { domain: 'tv6tnt.com', sourceId: 'tv6', sourceName: 'CCN TV6', sourceType: 'broadcast' },
  { domain: 'ttt.live', sourceId: 'ttt', sourceName: 'TTT Live Online', sourceType: 'broadcast' },
  { domain: 'guardian.co.tt', sourceId: 'guardian', sourceName: 'Trinidad Guardian', sourceType: 'newspaper' },
];

export function parseGoogleNewsTtItems(xml: string): NormalizedFeedPost[] {
  if (!xml) return [];
  const posts: NormalizedFeedPost[] = [];
  const itemMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];

  for (const itemBlock of itemMatches) {
    const sourceTag = itemBlock.match(/<source\b[^>]*\burl=["']([^"']+)["'][^>]*>([\s\S]*?)<\/source>/i);
    const sourceUrl = sourceTag?.[1] ? decodeXmlEntities(sourceTag[1]).toLowerCase() : '';
    const rawSourceLabel = sourceTag?.[2] ? stripHtml(sourceTag[2]) : '';

    const matchedOutlet = VERIFIED_OUTLET_MAP.find((o) => sourceUrl.includes(o.domain));
    if (!matchedOutlet) continue;

    const rawTitle = stripHtml(extractTagContent(itemBlock, 'title'));
    const link = decodeXmlEntities(extractTagContent(itemBlock, 'link'));
    if (!rawTitle || !link) continue;

    // Strip trailing " - Source Name" suffix Google News appends to titles
    let title = rawTitle;
    if (rawSourceLabel && title.endsWith(` - ${rawSourceLabel}`)) {
      title = title.slice(0, -(` - ${rawSourceLabel}`).length).trim();
    } else {
      const dashIdx = title.lastIndexOf(' - ');
      if (dashIdx > 20 && title.slice(dashIdx + 3).toLowerCase().includes(matchedOutlet.sourceName.split(' ')[1]?.toLowerCase() || '')) {
        title = title.slice(0, dashIdx).trim();
      }
    }

    const rawPubDate = extractTagContent(itemBlock, 'pubDate');
    const parsedTime = rawPubDate ? Date.parse(decodeXmlEntities(rawPubDate)) : NaN;
    const publishedAt = Number.isFinite(parsedTime)
      ? new Date(parsedTime).toISOString()
      : new Date().toISOString();

    const cleanedDesc = stripHtml(extractTagContent(itemBlock, 'description'));
    const summary = cleanedDesc && cleanedDesc.toLowerCase() !== title.toLowerCase()
      ? cleanedDesc.slice(0, 260)
      : `Verified headline indexed from ${matchedOutlet.sourceName}.`;

    const { category, isBreaking, tags } = classifyCategory(title, summary, link, 'broadcast', []);
    const hoursOld = Math.max(0.1, (Date.now() - Date.parse(publishedAt)) / (1000 * 60 * 60));
    const baseScore = isBreaking ? 96 : Math.max(55, Math.round(92 - Math.min(35, hoursOld * 1.4)));

    posts.push({
      id: createStableId(matchedOutlet.sourceId, title),
      title,
      summary,
      content: summary,
      sourceId: matchedOutlet.sourceId,
      sourceName: matchedOutlet.sourceName,
      sourceType: matchedOutlet.sourceType,
      originalUrl: link,
      publishedAt,
      category,
      tags: Array.from(new Set([...tags, matchedOutlet.sourceName])).slice(0, 5),
      trendingScore: baseScore,
      upvotes: 0,
      commentsCount: 0,
      isBreaking,
      dataOrigin: 'live',
    });
  }

  return posts;
}

async function fetchSingleFeed(source: FeedSourceConfig): Promise<{
  key: string;
  ok: boolean;
  posts: NormalizedFeedPost[];
  error?: string;
}> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8500);

  try {
    const res = await fetch(source.url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });
    clearTimeout(timeout);

    if (!res.ok) {
      return { key: source.key, ok: false, posts: [], error: `HTTP ${res.status}` };
    }

    const xml = await res.text();
    const posts = parseRssItems(xml, source);
    return { key: source.key, ok: true, posts };
  } catch (err: any) {
    clearTimeout(timeout);
    return { key: source.key, ok: false, posts: [], error: err?.message || 'Fetch error' };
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

  const settled = await Promise.allSettled(VERIFIED_RSS_SOURCES.map((src) => fetchSingleFeed(src)));
  const sourceHealth: Record<string, { ok: boolean; count: number; error?: string }> = {};
  const collected: NormalizedFeedPost[] = [];

  settled.forEach((outcome, idx) => {
    const src = VERIFIED_RSS_SOURCES[idx];
    if (outcome.status === 'fulfilled') {
      const { ok, posts, error } = outcome.value;
      sourceHealth[src.key] = { ok, count: posts.length, ...(error ? { error } : {}) };
      if (posts.length > 0) {
        collected.push(...posts);
      }
    } else {
      sourceHealth[src.key] = {
        ok: false,
        count: 0,
        error: outcome.reason?.message || 'Rejected',
      };
    }
  });

  // Always supplement missing major T&T outlets (Express, CNC3, TV6, TTT, Guardian) from verified Google News index
  const representedOutlets = new Set(collected.map((p) => p.sourceId));
  const majorOutlets: Array<NormalizedFeedPost['sourceId']> = ['express', 'cnc3', 'tv6', 'ttt', 'guardian'];
  const missingMajorOutlets = majorOutlets.filter((id) => !representedOutlets.has(id));

  if (missingMajorOutlets.length > 0 || collected.length < 20) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6500);
    try {
      const gnRes = await fetch(GOOGLE_NEWS_TT_URL, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
        },
      });
      clearTimeout(timeout);
      if (gnRes.ok) {
        const xml = await gnRes.text();
        const gnPosts = parseGoogleNewsTtItems(xml);
        sourceHealth['google-news-tt-verified'] = { ok: true, count: gnPosts.length };
        if (gnPosts.length > 0) {
          collected.push(...gnPosts);
        }
      } else {
        sourceHealth['google-news-tt-verified'] = { ok: false, count: 0, error: `HTTP ${gnRes.status}` };
      }
    } catch (err: any) {
      clearTimeout(timeout);
      sourceHealth['google-news-tt-verified'] = { ok: false, count: 0, error: err?.message || 'Fetch error' };
    }
  }

  // Deduplicate by normalized link and title, preserving sports category if duplicate collides
  const seenUrls = new Set<string>();
  const seenTitles = new Set<string>();
  const deduped: NormalizedFeedPost[] = [];

  for (const post of collected) {
    const normUrl = post.originalUrl.trim().toLowerCase();
    const normTitle = post.title.trim().toLowerCase();
    if (seenUrls.has(normUrl) || seenTitles.has(normTitle)) continue;
    seenUrls.add(normUrl);
    seenTitles.add(normTitle);
    deduped.push(post);
  }

  deduped.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  const capped = deduped.slice(0, 80);

  const payload = {
    meta: {
      generator: 'Trending TT Serverless RSS Aggregator',
      generatedAt: new Date().toISOString(),
      totalNormalized: capped.length,
      sourceHealth,
    },
    posts: capped,
  };

  const cacheHeader = 'public, s-maxage=180, stale-while-revalidate=300';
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
