// ============================================================
// Agent 1: Ingest Agent
// Fetches articles from PIB RSS + NewsAPI
// Deduplicates against yesterday's articles
// ============================================================

import { createClient } from '@supabase/supabase-js';
import { parseStringPromise } from 'xml2js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const PIB_RSS_FEEDS = [
  'https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3',   // Ministry of Finance
  'https://pib.gov.in/RssMain.aspx?ModId=2&Lang=1&Regid=3',   // PMO
  'https://pib.gov.in/RssMain.aspx?ModId=1&Lang=1&Regid=3',   // Latest releases
];

export async function ingestAgent() {
  console.log('[Ingest Agent] Starting article ingestion');
  const allArticles = [];

  // ── Fetch PIB RSS feeds ──────────────────────────────────
  for (const feedUrl of PIB_RSS_FEEDS) {
    try {
      const response = await fetch(feedUrl, {
        headers: { 'User-Agent': 'PrepDrishti/1.0 (UPSC EdTech Platform)' }
      });
      const xml = await response.text();
      const parsed = await parseStringPromise(xml);
      const items = parsed?.rss?.channel?.[0]?.item || [];

      for (const item of items.slice(0, 10)) {
        const title = item.title?.[0] || '';
        const description = item.description?.[0] || '';
        const link = item.link?.[0] || '';
        const pubDate = item.pubDate?.[0] || '';

        if (title && description) {
          allArticles.push({
            title: title.trim(),
            body: description.replace(/<[^>]*>/g, '').trim(),
            summary: description.replace(/<[^>]*>/g, '').substring(0, 300).trim(),
            source: 'PIB',
            source_url: link,
            published_date: pubDate
          });
        }
      }
      console.log(`[Ingest Agent] PIB feed: fetched ${items.length} items`);
    } catch (err) {
      console.error(`[Ingest Agent] PIB feed error: ${err.message}`);
    }
  }

  // ── Fetch NewsAPI (Indian sources) ──────────────────────
  if (process.env.NEWS_API_KEY) {
    try {
      const today = new Date().toISOString().split('T')[0];
      const queries = [
        'India government policy scheme',
        'India economy RBI budget',
        'India environment climate',
        'India Supreme Court constitution',
        'India foreign policy international'
      ];

      for (const q of queries) {
        const url = `https://newsapi.org/v2/everything?` +
          `q=${encodeURIComponent(q)}&` +
          `from=${today}&` +
          `language=en&` +
          `sortBy=relevancy&` +
          `pageSize=5&` +
          `sources=the-hindu,indian-express,ndtv,times-of-india&` +
          `apiKey=${process.env.NEWS_API_KEY}`;

        const res = await fetch(url);
        const data = await res.json();

        if (data.articles) {
          for (const article of data.articles) {
            if (article.content && article.title) {
              allArticles.push({
                title: article.title.trim(),
                body: article.content.replace(/\[\+\d+ chars\]$/, '').trim(),
                summary: article.description || '',
                source: article.source?.name || 'NewsAPI',
                source_url: article.url,
                published_date: article.publishedAt
              });
            }
          }
        }
      }
      console.log(`[Ingest Agent] NewsAPI: fetched articles`);
    } catch (err) {
      console.error(`[Ingest Agent] NewsAPI error: ${err.message}`);
    }
  }

  // ── Deduplicate against existing articles ────────────────
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 7);

  const { data: existingArticles } = await supabase
    .from('articles')
    .select('title')
    .gte('created_at', yesterday.toISOString());

  const existingTitles = new Set(
    (existingArticles || []).map(a => a.title.toLowerCase().slice(0, 50))
  );

  const deduped = allArticles.filter(article => {
    const key = article.title.toLowerCase().slice(0, 50);
    if (existingTitles.has(key)) return false;
    existingTitles.add(key);
    return article.body.length > 100; // filter very short articles
  });

  console.log(`[Ingest Agent] Total: ${allArticles.length}, after dedup: ${deduped.length}`);
  return deduped;
}
