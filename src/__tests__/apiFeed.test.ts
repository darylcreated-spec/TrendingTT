import { describe, it, expect } from 'vitest';
import {
  parseRssItems,
  createStableId,
  VERIFIED_RSS_SOURCES,
} from '../../api/feed';
import { parseTtmsLevel } from '../../api/alerts';

describe('Verified T&T RSS & Alert Parsers', () => {
  it('parses RSS items with CDATA, HTML entities, and extracts media image URL', () => {
    const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/">
        <channel>
          <item>
            <title><![CDATA[Red Force clinch Super50 thriller &amp; advance to finals]]></title>
            <link>https://trinidadexpress.com/sports/red-force-super50-finals</link>
            <description><![CDATA[<p>Trinidad &amp; Tobago Red Force pulled off a dramatic win at Queen&#39;s Park Oval.</p>]]></description>
            <pubDate>Wed, 09 Dec 2026 15:00:00 -0400</pubDate>
            <media:content url="https://trinidadexpress.com/images/cricket.jpg" type="image/jpeg" />
          </item>
        </channel>
      </rss>`;

    const expressSports = VERIFIED_RSS_SOURCES.find((s) => s.key === 'express-sports')!;
    const posts = parseRssItems(sampleXml, expressSports);

    expect(posts).toHaveLength(1);
    expect(posts[0].title).toBe('Red Force clinch Super50 thriller & advance to finals');
    expect(posts[0].summary).toContain("Trinidad & Tobago Red Force pulled off a dramatic win at Queen's Park Oval.");
    expect(posts[0].category).toBe('sports');
    expect(posts[0].dataOrigin).toBe('live');
    expect(posts[0].media?.url).toBe('https://trinidadexpress.com/images/cricket.jpg');
  });

  it('handles TV6 RSS items with empty description cleanly and extracts inline img fallback if present', () => {
    const tv6Xml = `<?xml version="1.0" encoding="utf-8"?>
      <rss version="2.0">
        <channel>
          <item>
            <title>PREACTION SENT ON CLOSED AREA OP IN MALONEY</title>
            <description></description>
            <pubDate>Wed, 09 Dec 2026 07:30:00 -0400</pubDate>
            <link>https://www.tv6tnt.com/news/7pmnews/preaction-sent/article_123.html</link>
            <author>reporter@tv6tnt.com</author>
          </item>
        </channel>
      </rss>`;

    const tv6Source = VERIFIED_RSS_SOURCES.find((s) => s.key === 'tv6-news')!;
    const posts = parseRssItems(tv6Xml, tv6Source);

    expect(posts).toHaveLength(1);
    expect(posts[0].sourceId).toBe('tv6');
    expect(posts[0].summary).toBe('Latest report from CCN TV6.');
    expect(posts[0].publishedAt).toBe('2026-12-09T11:30:00.000Z');
  });

  it('extracts img src from HTML content when media:content is absent', () => {
    const cnc3Xml = `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/">
        <channel>
          <item>
            <title>Emergency Cabinet Briefing on Road Infrastructure</title>
            <link>https://www.cnc3.co.tt/road-infrastructure/</link>
            <content:encoded><![CDATA[<p>Works underway.</p><img src="https://www.cnc3.co.tt/wp-content/uploads/road.jpg" alt="road" />]]></content:encoded>
            <pubDate>Wed, 09 Dec 2026 14:00:00 -0400</pubDate>
          </item>
        </channel>
      </rss>`;

    const cnc3Source = VERIFIED_RSS_SOURCES.find((s) => s.key === 'cnc3-main')!;
    const posts = parseRssItems(cnc3Xml, cnc3Source);

    expect(posts).toHaveLength(1);
    expect(posts[0].media?.url).toBe('https://www.cnc3.co.tt/wp-content/uploads/road.jpg');
    expect(posts[0].isBreaking).toBe(true);
    expect(posts[0].category).toBe('breaking');
  });

  it('maps TTMS CAP alert levels accurately', () => {
    expect(parseTtmsLevel('Hot Spell Warning Discontinuation -GREEN LEVEL')).toBe('green');
    expect(parseTtmsLevel('Adverse Weather Alert #1 - YELLOW LEVEL')).toBe('yellow');
    expect(parseTtmsLevel('Riverine Flood Alert #2 - ORANGE LEVEL')).toBe('orange');
    expect(parseTtmsLevel('Hurricane Warning - RED LEVEL')).toBe('red');
  });

  it('generates deterministic stable IDs for identical source + URL pairs', () => {
    const id1 = createStableId('express', 'https://trinidadexpress.com/story-1');
    const id2 = createStableId('express', 'https://trinidadexpress.com/story-1');
    const id3 = createStableId('tv6', 'https://trinidadexpress.com/story-1');

    expect(id1).toBe(id2);
    expect(id1).not.toBe(id3);
    expect(id1.startsWith('express-')).toBe(true);
  });
});
