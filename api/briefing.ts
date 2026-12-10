import { GoogleGenAI } from '@google/genai';

interface IncomingPostItem {
  id: string;
  title: string;
  summary?: string;
  sourceName?: string;
  category?: string;
  publishedAt?: string;
  originalUrl?: string;
  dataOrigin?: string;
}

export function validateGroundedBriefings(
  briefings: IntelligenceBriefingResponse[],
  suppliedPosts: IncomingPostItem[]
): IntelligenceBriefingResponse[] {
  if (!Array.isArray(briefings) || !Array.isArray(suppliedPosts) || suppliedPosts.length === 0) {
    return [];
  }

  const validPostById = new Map<string, IncomingPostItem>();
  const validUrls = new Set<string>();
  for (const p of suppliedPosts) {
    if (p.id) validPostById.set(p.id, p);
    if (p.originalUrl) validUrls.add(p.originalUrl.trim().toLowerCase());
  }

  const verified: IntelligenceBriefingResponse[] = [];
  for (const brief of briefings) {
    if (!brief || !brief.title || !brief.executiveSummary) continue;

    const groundedIds = Array.isArray(brief.sourcePostIds)
      ? brief.sourcePostIds.filter((id) => validPostById.has(id))
      : [];

    const groundedSources = Array.isArray(brief.primarySources)
      ? brief.primarySources.filter((s) => s?.url && validUrls.has(s.url.trim().toLowerCase()))
      : [];

    // Reconstruct primarySources from groundedIds if LLM reformatted URLs slightly, ONLY from supplied posts
    const finalSources =
      groundedSources.length > 0
        ? groundedSources
        : groundedIds
            .map((id) => validPostById.get(id))
            .filter((p): p is IncomingPostItem => Boolean(p && p.originalUrl))
            .map((p) => ({ name: p.sourceName || 'Verified Source', url: p.originalUrl! }));

    if (groundedIds.length === 0 && finalSources.length === 0) {
      continue;
    }

    verified.push({
      ...brief,
      sourcePostIds: groundedIds,
      primarySources: finalSources,
    });
  }

  return verified;
}

interface IntelligenceBriefingResponse {
  id: string;
  generatedAt: string;
  topic: string;
  category: 'breaking' | 'sports' | 'social' | 'national';
  title: string;
  executiveSummary: string;
  keyTakeaways: string[];
  primarySources: Array<{
    name: string;
    url: string;
  }>;
  socialDrafts: {
    whatsapp: string;
    facebook: string;
    xTwitter: string;
    telegram: string;
  };
  sourcePostIds: string[];
}

// In-memory rate limiting: max 10 requests per 60 seconds per IP
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 10;

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);

  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }

  if (entry.count >= MAX_REQUESTS_PER_WINDOW) {
    return false;
  }

  entry.count += 1;
  return true;
}

export default async function handler(req: any, res?: any) {
  // Extract client IP
  const headers = req.headers || {};
  const forwarded = headers['x-forwarded-for'];
  const clientIp = (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '') ||
    headers['x-real-ip'] ||
    req.socket?.remoteAddress ||
    '127.0.0.1';

  // Apply rate limit
  if (!checkRateLimit(clientIp)) {
    const errorBody = {
      error: 'Rate limit exceeded. Maximum 10 briefing requests per minute per IP.',
      retryAfterSeconds: 60,
    };
    if (res && typeof res.status === 'function') {
      return res.status(429).json(errorBody);
    }
    return new Response(JSON.stringify(errorBody), {
      status: 429,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Handle request method
  const method = req.method || (req instanceof Request ? req.method : 'GET');
  if (method !== 'POST') {
    const errorBody = { error: 'Method not allowed. Use POST.' };
    if (res && typeof res.status === 'function') {
      return res.status(405).json(errorBody);
    }
    return new Response(JSON.stringify(errorBody), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Parse body
  let body: any = req.body;
  if (!body && typeof req.json === 'function') {
    try {
      body = await req.json();
    } catch {
      body = {};
    }
  }

  const rawPosts: IncomingPostItem[] = Array.isArray(body?.posts) ? body.posts : [];
  const posts = rawPosts.filter((p) => p && p.dataOrigin !== 'sample');
  if (posts.length === 0) {
    const errorBody = { error: 'No verified live posts available to summarize.' };
    if (res && typeof res.status === 'function') {
      return res.status(400).json(errorBody);
    }
    return new Response(JSON.stringify(errorBody), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Server-side Gemini API key check
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const errorBody = {
      error: 'GEMINI_API_KEY is not configured on the server.',
      fallbackAvailable: true,
    };
    if (res && typeof res.status === 'function') {
      return res.status(503).json(errorBody);
    }
    return new Response(JSON.stringify(errorBody), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Cap to 25 newest posts
  const cappedPosts = posts.slice(0, 25);
  const preferredModel = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

  try {
    const ai = new GoogleGenAI({ apiKey });

    const prompt = `You are a veteran Trinidadian newsroom editor and senior intelligence analyst at Trending TT.
Synthesize the supplied news posts into structured editorial briefings for Trinidad & Tobago readers.

STRICT CONSTRAINTS:
1. Language: Trinidadian English, crisp newsroom style.
2. NO EMOJIS: Never use sparkle, robot, or decorative AI emojis in output.
3. FACTUAL CITATION: Every briefing MUST reference ONLY actual post IDs in "sourcePostIds" and ONLY exact URLs from SUPPLIED POSTS in "primarySources".
4. ZERO HALLUCINATION: Never invent, extrapolate, or assume facts, statistics, locations, or events not explicitly stated in the supplied post data.
5. ONLY generate briefings for categories that actually have matching stories in SUPPLIED POSTS below (up to 4 categories: "breaking", "sports", "social", "national"). OMIT any category that has no matching supplied posts.

SUPPLIED POSTS (JSON):
${JSON.stringify(
  cappedPosts.map((p) => ({
    id: p.id,
    title: p.title,
    summary: p.summary || '',
    sourceName: p.sourceName || 'Verified Source',
    category: p.category || 'general',
    publishedAt: p.publishedAt,
    originalUrl: p.originalUrl || '',
  })),
  null,
  2
)}

Respond ONLY with valid JSON array (no markdown code fences):
[
  {
    "id": "brief-breaking-...",
    "topic": "Breaking News & Security Alerts",
    "category": "breaking",
    "title": "Headline grounded strictly in supplied posts",
    "executiveSummary": "Summary grounded strictly in supplied posts",
    "keyTakeaways": ["Bullet grounded in supplied posts"],
    "primarySources": [{"name": "Exact Source Name", "url": "Exact originalUrl from supplied post"}],
    "socialDrafts": {
      "whatsapp": "WhatsApp formatted text",
      "facebook": "Facebook formatted text",
      "xTwitter": "Twitter formatted text",
      "telegram": "Telegram formatted text"
    },
    "sourcePostIds": ["exact_supplied_post_id"]
  }
]`;

    let response;
    try {
      response = await ai.models.generateContent({
        model: preferredModel,
        contents: prompt,
        config: { temperature: 0.1 },
      });
    } catch (primaryErr) {
      if (preferredModel !== 'gemini-2.5-flash') {
        response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: prompt,
          config: { temperature: 0.1 },
        });
      } else {
        throw primaryErr;
      }
    }

    const responseText = response.text?.trim() || '';
    const cleanJson = responseText.replace(/^```json\s*/i, '').replace(/\s*```$/i, '').trim();
    const parsed: IntelligenceBriefingResponse[] = JSON.parse(cleanJson);
    const grounded = validateGroundedBriefings(parsed, cappedPosts);

    // Ensure generatedAt timestamp is attached
    const enriched = grounded.map((item) => ({
      ...item,
      id: item.id || `brief-${item.category}-${Date.now()}`,
      generatedAt: new Date().toISOString(),
    }));

    if (res && typeof res.status === 'function') {
      return res.status(200).json(enriched);
    }
    return new Response(JSON.stringify(enriched), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    const errorBody = {
      error: 'Briefing synthesis failed on server: ' + (err?.message || String(err)),
      fallbackAvailable: true,
    };
    if (res && typeof res.status === 'function') {
      return res.status(500).json(errorBody);
    }
    return new Response(JSON.stringify(errorBody), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
