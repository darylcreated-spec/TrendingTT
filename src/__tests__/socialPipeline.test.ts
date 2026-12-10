import { describe, it, expect } from 'vitest';
import {
  parseYouTubeAtomFeed,
  parseMastodonStatuses,
  extractTrendingTopics,
  VERIFIED_YOUTUBE_CHANNELS,
} from '../../api/social';
import { parseGoogleNewsTtItems } from '../../api/feed';
import { validateGroundedBriefings } from '../../api/briefing';
import { filterTrafficIncidents } from '../../api/alerts';

describe('Zero-Hallucination Social & Feed Pipelines', () => {
  it('parses YouTube Atom feed with exact views, likes, thumbnail, and zero fake counts', () => {
    const sampleAtom = `<?xml version="1.0" encoding="UTF-8"?>
      <feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/">
        <entry>
          <id>yt:video:abc123XYZ</id>
          <yt:videoId>abc123XYZ</yt:videoId>
          <title>Carnival 2027 Mix - #Soca #Trinidad</title>
          <link rel="alternate" href="https://www.youtube.com/watch?v=abc123XYZ"/>
          <published>2026-12-09T21:24:52+00:00</published>
          <media:group>
            <media:thumbnail url="https://i2.ytimg.com/vi/abc123XYZ/hqdefault.jpg" width="480" height="360"/>
            <media:description>Fresh soca release for Carnival 2027 in Port of Spain #Trinidad</media:description>
            <media:community>
              <media:starRating count="412" average="4.90" min="1" max="5"/>
              <media:statistics views="18450"/>
            </media:community>
          </media:group>
        </entry>
      </feed>`;

    const channel = VERIFIED_YOUTUBE_CHANNELS.find((c) => c.key === 'yt-julianspromos')!;
    const items = parseYouTubeAtomFeed(sampleAtom, channel);

    expect(items).toHaveLength(1);
    expect(items[0].platform).toBe('youtube');
    expect(items[0].topic).toBe('soca-music');
    expect(items[0].channelOrAuthor).toBe('JulianspromosTV');
    expect(items[0].url).toBe('https://www.youtube.com/watch?v=abc123XYZ');
    expect(items[0].thumbnailUrl).toBe('https://i2.ytimg.com/vi/abc123XYZ/hqdefault.jpg');
    expect(items[0].engagement.views).toBe(18450);
    expect(items[0].engagement.likes).toBe(412);
    expect(items[0].hashtags).toContain('#Soca');
    expect(items[0].dataOrigin).toBe('live');
  });

  it('filters out non-T&T Mastodon posts (Cuba/Colorado) and captures real engagement', () => {
    const statuses = [
      {
        id: 'm1',
        created_at: '2026-12-10T12:00:00.000Z',
        url: 'https://mastodon.social/@user/1',
        content: '<p>Visiting Valle de los Ingenios near Trinidad, Cuba today! #trinidad</p>',
        favourites_count: 15,
        reblogs_count: 3,
        replies_count: 1,
        account: { acct: 'traveler', display_name: 'Cuba Traveler' },
        tags: [{ name: 'trinidad' }],
        media_attachments: [],
      },
      {
        id: 'm2',
        created_at: '2026-12-10T14:00:00.000Z',
        url: 'https://mastodon.social/@trini/2',
        content: '<p>Pan yard rehearsal sounding sweet in Port of Spain tonight #Trinbago #Steelpan</p>',
        favourites_count: 27,
        reblogs_count: 9,
        replies_count: 4,
        account: { acct: 'panlover@mastodon.social', display_name: 'Trini Pan' },
        tags: [{ name: 'Trinbago' }, { name: 'Steelpan' }],
        media_attachments: [{ type: 'image', preview_url: 'https://example.com/pan.jpg' }],
      },
    ];

    const items = parseMastodonStatuses(statuses);
    expect(items).toHaveLength(1);
    expect(items[0].platform).toBe('mastodon');
    expect(items[0].url).toBe('https://mastodon.social/@trini/2');
    expect(items[0].engagement.likes).toBe(27);
    expect(items[0].engagement.shares).toBe(9);
    expect(items[0].engagement.replies).toBe(4);
    expect(items[0].thumbnailUrl).toBe('https://example.com/pan.jpg');
  });

  it('derives trending topics strictly from supplied social items', () => {
    const channel = VERIFIED_YOUTUBE_CHANNELS[0];
    const items = [
      ...parseYouTubeAtomFeed(
        `<feed><entry><yt:videoId>v1</yt:videoId><title>Soca Mix #Soca</title><link rel="alternate" href="https://youtube.com/watch?v=v1"/><published>2026-12-10T10:00:00Z</published><media:description>Carnival in Trinidad #Soca</media:description></entry></feed>`,
        channel
      ),
      ...parseMastodonStatuses([
        {
          id: 'm3',
          created_at: '2026-12-10T11:00:00Z',
          url: 'https://mastodon.social/@a/3',
          content: '<p>Love #Soca music in Trinidad</p>',
          favourites_count: 5,
          reblogs_count: 1,
          replies_count: 0,
          account: { acct: 'a' },
          tags: [{ name: 'Soca' }],
        },
      ]),
    ];

    const topics = extractTrendingTopics(items);
    expect(topics.some((t) => t.tag.toLowerCase() === '#soca' && t.count === 2)).toBe(true);
    expect(topics.some((t) => t.tag.toLowerCase() === '#trinidad' && t.count === 2)).toBe(true);
    // Unrelated term must not appear
    expect(topics.some((t) => t.tag.toLowerCase().includes('basketball'))).toBe(false);
  });

  it('maps Google News T&T items to verified local outlets and drops non-T&T domains', () => {
    const gnXml = `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0">
        <channel>
          <item>
            <title>Cabinet approves Port of Spain upgrade - Trinidad Guardian</title>
            <link>https://news.google.com/rss/articles/CBMi1</link>
            <pubDate>Wed, 09 Dec 2026 17:46:57 GMT</pubDate>
            <source url="https://www.guardian.co.tt">Trinidad Guardian</source>
          </item>
          <item>
            <title>Unrelated foreign clickbait - Random Foreign Blog</title>
            <link>https://news.google.com/rss/articles/CBMi2</link>
            <pubDate>Wed, 09 Dec 2026 17:46:57 GMT</pubDate>
            <source url="https://randomforeignblog.example.com">Random Foreign Blog</source>
          </item>
        </channel>
      </rss>`;

    const posts = parseGoogleNewsTtItems(gnXml);
    expect(posts).toHaveLength(1);
    expect(posts[0].sourceId).toBe('guardian');
    expect(posts[0].title).toBe('Cabinet approves Port of Spain upgrade');
    expect(posts[0].upvotes).toBe(0);
    expect(posts[0].commentsCount).toBe(0);
    expect(posts[0].dataOrigin).toBe('live');
  });

  it('drops hallucinated briefings and ungrounded source citations in validateGroundedBriefings', () => {
    const supplied = [
      {
        id: 'real-post-1',
        title: 'Water restoration in Chaguanas',
        sourceName: 'CNC3 Television',
        originalUrl: 'https://www.cnc3.co.tt/wasa-update',
      },
    ];

    const llmOutput = [
      {
        id: 'brief-1',
        generatedAt: '2026-12-10T12:00:00Z',
        topic: 'National Affairs',
        category: 'national' as const,
        title: 'Chaguanas water update',
        executiveSummary: 'Supply being restored per CNC3.',
        keyTakeaways: ['Supply restoring'],
        primarySources: [
          { name: 'CNC3 Television', url: 'https://www.cnc3.co.tt/wasa-update' },
          { name: 'Hallucinated Outlet', url: 'https://fake-hallucination.example.com/news' },
        ],
        socialDrafts: { whatsapp: '', facebook: '', xTwitter: '', telegram: '' },
        sourcePostIds: ['real-post-1', 'hallucinated-id-999'],
      },
      {
        id: 'brief-2',
        generatedAt: '2026-12-10T12:00:00Z',
        topic: 'Sports',
        category: 'sports' as const,
        title: 'Invented Cricket Match',
        executiveSummary: 'Completely invented match.',
        keyTakeaways: ['Invented score'],
        primarySources: [{ name: 'Fake Sports', url: 'https://fake-sports.example.com' }],
        socialDrafts: { whatsapp: '', facebook: '', xTwitter: '', telegram: '' },
        sourcePostIds: ['fake-id-123'],
      },
    ];

    const verified = validateGroundedBriefings(llmOutput, supplied);
    expect(verified).toHaveLength(1);
    expect(verified[0].id).toBe('brief-1');
    expect(verified[0].sourcePostIds).toEqual(['real-post-1']);
    expect(verified[0].primarySources).toEqual([
      { name: 'CNC3 Television', url: 'https://www.cnc3.co.tt/wasa-update' },
    ]);
  });

  it('filters verified road and highway traffic bulletins while rejecting unrelated news', () => {
    const samplePosts = [
      {
        id: 'p1',
        title: 'Major accident blocks southbound lane on Uriah Butler Highway near Grand Bazaar',
        sourceName: 'CNC3 Television',
        originalUrl: 'https://www.cnc3.co.tt/ubh-accident',
        publishedAt: '2026-12-10T16:00:00Z',
      },
      {
        id: 'p2',
        title: 'Cabinet hosts annual energy policy symposium in Port of Spain',
        sourceName: 'Trinidad Express',
        originalUrl: 'https://trinidadexpress.com/cabinet-symposium',
        publishedAt: '2026-12-10T15:00:00Z',
      },
      {
        id: 'p3',
        title: 'MOWT announces weekend paving and Priority Bus Route diversion near Curepe',
        sourceName: 'TTT Live Online',
        originalUrl: 'https://www.ttt.live/mowt-pbr',
        publishedAt: '2026-12-10T14:00:00Z',
      },
    ];

    const incidents = filterTrafficIncidents(samplePosts);
    expect(incidents).toHaveLength(2);
    expect(incidents.map((i) => i.id)).toEqual(['p1', 'p3']);
    expect(incidents[0].dataOrigin).toBe('live');
  });
});
