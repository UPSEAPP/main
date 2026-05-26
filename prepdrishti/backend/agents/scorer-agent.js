// ============================================================
// Agent 2: Scorer Agent
// Uses Claude to score each article for UPSC relevance
// Returns structured metadata for each article
// ============================================================

import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const SCORER_SYSTEM_PROMPT = `You are a senior UPSC expert with 20 years of experience setting 
Prelims questions. You evaluate newspaper articles for their UPSC examination relevance.

You score articles on these 6 criteria:
1. Syllabus match — direct mapping to UPSC GS syllabus topics
2. Recency relevance — new development UPSC is likely tracking
3. Factual density — named schemes, bodies, articles, treaties, statistics
4. Question potential — can generate 3+ non-trivial MCQs
5. Past trend — similar questions asked in UPSC 2021-2024
6. Multi-GS linkage — spans more than one GS paper

Return ONLY valid JSON, no markdown, no explanation.`;

const SCORER_PROMPT = (article) => `Score this article for UPSC Prelims relevance.

ARTICLE TITLE: ${article.title}
ARTICLE BODY: ${article.body.substring(0, 2000)}

Return this exact JSON structure:
{
  "score": <number 1.0-10.0>,
  "gs_paper": "<GS1|GS2|GS3|GS4>",
  "topic": "<main topic e.g. International Relations>",
  "subtopic": "<specific subtopic e.g. India-US Relations>",
  "why_relevant": "<1-2 sentences explaining UPSC relevance>",
  "syllabus_keywords": ["<keyword1>", "<keyword2>", "<keyword3>"],
  "summary": "<2-3 sentence UPSC-focused summary of the article>"
}

Scoring guide:
9-10: Directly from government policy, constitutional matters, major IR events
7-8: Important economic/environmental/security developments
5-6: Marginally relevant, might appear as context in a question
Below 6: Not relevant for UPSC`;

export async function scorerAgent(article) {
  try {
    const response = await client.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 500,
      system: SCORER_SYSTEM_PROMPT,
      messages: [{ role: 'user', content: SCORER_PROMPT(article) }]
    });

    const text = response.content[0].text.trim();
    const clean = text.replace(/```json|```/g, '').trim();
    const scored = JSON.parse(clean);

    return {
      ...article,
      relevance_score: parseFloat(scored.score) || 0,
      gs_paper: scored.gs_paper || 'GS2',
      topic: scored.topic || 'General',
      subtopic: scored.subtopic || '',
      why_relevant: scored.why_relevant || '',
      syllabus_keywords: scored.syllabus_keywords || [],
      summary: scored.summary || article.summary
    };
  } catch (err) {
    console.error(`[Scorer Agent] Error scoring "${article.title}": ${err.message}`);
    return { ...article, relevance_score: 0 };
  }
}
