// ============================================================
// PrepDrishti — Orchestrator Agent
// Runs daily at 6 AM via Vercel cron
// Coordinates all 6 specialist sub-agents in sequence
// ============================================================

import Anthropic from '@anthropic-ai/sdk';
import { createClient } from '@supabase/supabase-js';
import { ingestAgent } from './ingest-agent.js';
import { scorerAgent } from './scorer-agent.js';
import { mcqAgent } from './mcq-agent.js';
import { qaAgent } from './qa-agent.js';
import { notifierAgent } from './notifier-agent.js';
import { seoAgent } from './seo-agent.js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

export async function runOrchestrator() {
  const startTime = Date.now();
  console.log(`[Orchestrator] Starting pipeline at ${new Date().toISOString()}`);

  const report = {
    date: new Date().toISOString().split('T')[0],
    articlesIngested: 0,
    articlesScored: 0,
    articlesFiltered: 0,
    questionsGenerated: 0,
    questionsPassed: 0,
    questionsFlagged: 0,
    errors: []
  };

  try {
    // ── AGENT 1: Ingest ─────────────────────────────────────
    console.log('[Orchestrator] → Delegating to Ingest Agent');
    const rawArticles = await ingestAgent();
    report.articlesIngested = rawArticles.length;
    console.log(`[Orchestrator] ✓ Ingested ${rawArticles.length} articles`);

    if (rawArticles.length === 0) {
      await notifierAgent({ report, questions: [] });
      return report;
    }

    // ── AGENT 2: Score (runs in parallel batches of 5) ──────
    console.log('[Orchestrator] → Delegating to Scorer Agent');
    const scoredArticles = await Promise.all(
      rawArticles.map(article => scorerAgent(article))
    );
    report.articlesScored = scoredArticles.length;

    // Filter: keep only articles with relevance >= 6.0
    const filteredArticles = scoredArticles.filter(a => a.relevance_score >= 6.0);
    report.articlesFiltered = filteredArticles.length;
    console.log(`[Orchestrator] ✓ Scored: ${scoredArticles.length}, kept: ${filteredArticles.length}`);

    // Save filtered articles to Supabase
    const { data: savedArticles, error: articleError } = await supabase
      .from('articles')
      .insert(filteredArticles.map(a => ({
        title: a.title,
        body: a.body,
        summary: a.summary,
        source: a.source,
        source_url: a.source_url,
        published_at: new Date().toISOString().split('T')[0],
        relevance_score: a.relevance_score,
        gs_paper: a.gs_paper,
        topic: a.topic,
        subtopic: a.subtopic,
        syllabus_keywords: a.syllabus_keywords,
        why_relevant: a.why_relevant,
        status: 'pending_review'
      })))
      .select();

    if (articleError) throw new Error(`Article save failed: ${articleError.message}`);

    // ── AGENT 3: MCQ Generation (parallel) ──────────────────
    console.log('[Orchestrator] → Delegating to MCQ Agent');
    const allQuestions = [];
    for (const article of savedArticles) {
      const questions = await mcqAgent(article);
      allQuestions.push(...questions.map(q => ({ ...q, article_id: article.id })));
    }
    report.questionsGenerated = allQuestions.length;
    console.log(`[Orchestrator] ✓ Generated ${allQuestions.length} questions`);

    // ── AGENT 4: QA Check ───────────────────────────────────
    console.log('[Orchestrator] → Delegating to QA Agent');
    const checkedQuestions = await Promise.all(
      allQuestions.map(q => qaAgent(q))
    );
    const passedQuestions = checkedQuestions.filter(q => q.qa_passed);
    const flaggedQuestions = checkedQuestions.filter(q => !q.qa_passed);
    report.questionsPassed = passedQuestions.length;
    report.questionsFlagged = flaggedQuestions.length;

    // Save all questions to Supabase
    if (checkedQuestions.length > 0) {
      const { error: qError } = await supabase
        .from('questions')
        .insert(checkedQuestions.map(q => ({
          article_id: q.article_id,
          question_text: q.question_text,
          option_a: q.option_a,
          option_b: q.option_b,
          option_c: q.option_c,
          option_d: q.option_d,
          correct_option: q.correct_option,
          explanation: q.explanation,
          difficulty: q.difficulty,
          question_type: q.question_type,
          qa_passed: q.qa_passed,
          qa_flags: q.qa_flags,
          reviewer_status: 'pending'
        })));
      if (qError) throw new Error(`Question save failed: ${qError.message}`);
    }

    // ── AGENT 5: SEO Content (runs independently) ───────────
    console.log('[Orchestrator] → Delegating to SEO Agent');
    seoAgent(filteredArticles).catch(err =>
      console.error('[SEO Agent] Non-critical error:', err.message)
    );

    // ── AGENT 6: Notify reviewer (you) ──────────────────────
    console.log('[Orchestrator] → Delegating to Notifier Agent');
    await notifierAgent({ report, questions: checkedQuestions, articles: savedArticles });

    const duration = Math.round((Date.now() - startTime) / 1000);
    console.log(`[Orchestrator] ✓ Pipeline complete in ${duration}s`);
    console.log('[Orchestrator] Report:', JSON.stringify(report, null, 2));

    return report;

  } catch (error) {
    report.errors.push(error.message);
    console.error('[Orchestrator] ✗ Pipeline failed:', error);

    // Always notify even on failure
    await notifierAgent({ report, questions: [], error: error.message }).catch(() => {});
    throw error;
  }
}
