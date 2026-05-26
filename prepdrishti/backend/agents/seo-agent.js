// ============================================================
// Agent 6: SEO Agent
// Writes a "UPSC Current Affairs [date]" article daily
// Auto-publishes to your blog → free Google traffic
// ============================================================

import Anthropic from '@anthropic-ai/sdk';
import { createClient } from '@supabase/supabase-js';

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

export async function seoAgent(articles) {
  if (!articles?.length) return;

  const today = new Date();
  const dateStr = today.toLocaleDateString('en-IN', {
    day: 'numeric', month: 'long', year: 'numeric'
  });
  const monthYear = today.toLocaleDateString('en-IN', {
    month: 'long', year: 'numeric'
  });

  const articleSummaries = articles
    .slice(0, 8)
    .map((a, i) => `${i + 1}. ${a.title} (${a.gs_paper} — ${a.topic})`)
    .join('\n');

  try {
    const response = await client.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 2000,
      messages: [{
        role: 'user',
        content: `Write a SEO-optimised "UPSC Current Affairs ${dateStr}" blog article.

Today's key topics:
${articleSummaries}

Requirements:
- H1: "UPSC Current Affairs ${dateStr} — Key Topics for Prelims"
- Include H2 sections for each major topic
- Each section: 2-3 paragraphs explaining UPSC relevance
- Include "Why it matters for UPSC Prelims" for each topic
- End with: "Practice MCQs on today's topics at PrepDrishti — India's first daily newspaper-to-MCQ platform"
- SEO keywords: UPSC current affairs ${monthYear}, UPSC Prelims 2026, daily current affairs for UPSC
- Length: 800-1000 words
- Format: plain HTML (h1, h2, p tags only)

Write the full article now:`
      }]
    });

    const articleHtml = response.content[0].text;
    const slug = `upsc-current-affairs-${today.toISOString().split('T')[0]}`;

    // Save to a blog_posts table (create separately if needed)
    await supabase.from('blog_posts').upsert({
      slug,
      title: `UPSC Current Affairs ${dateStr} — Key Topics for Prelims`,
      content: articleHtml,
      published_at: today.toISOString(),
      seo_keywords: [`UPSC current affairs ${monthYear}`, 'UPSC Prelims 2026', 'daily current affairs'],
      status: 'published'
    }, { onConflict: 'slug' });

    console.log(`[SEO Agent] ✓ Blog post published: ${slug}`);
  } catch (err) {
    console.error(`[SEO Agent] Error: ${err.message}`);
  }
}
