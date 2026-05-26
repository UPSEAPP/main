// ============================================================
// Agent 3: MCQ Generator Agent
// Creates 5-8 UPSC Prelims format questions per article
// Includes statement, assertion-reason, and direct types
// ============================================================

import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const MCQ_SYSTEM_PROMPT = `You are a UPSC Prelims question setter with 20 years of experience.
You create questions exactly matching UPSC's style and difficulty.

UPSC MCQ rules you strictly follow:
- Statement-based: "Consider the following statements: 1... 2... 3... Which are correct?"
- Assertion-Reason: "Assertion (A): ... Reason (R): ..."  
- Direct factual: Single question with 4 options
- Options must be plausible — wrong answers are common misconceptions, not obviously wrong
- Never repeat information from the question in the correct answer
- Difficulty calibration: easy=factual recall, medium=application, hard=multi-concept

Return ONLY a valid JSON array, no markdown, no explanation outside the JSON.`;

const MCQ_PROMPT = (article, numQuestions) => `Generate exactly ${numQuestions} MCQs from this article.

ARTICLE TITLE: ${article.title}
GS PAPER: ${article.gs_paper}
TOPIC: ${article.topic}
ARTICLE CONTENT: ${article.body.substring(0, 3000)}

Return this exact JSON array structure:
[
  {
    "question_text": "<full question text>",
    "option_a": "<option A text>",
    "option_b": "<option B text>",  
    "option_c": "<option C text>",
    "option_d": "<option D text>",
    "correct_option": "<a|b|c|d>",
    "explanation": "<detailed explanation linking to UPSC syllabus, 3-4 sentences>",
    "difficulty": "<easy|medium|hard>",
    "question_type": "<statement|assertion_reason|direct|match>"
  }
]

Requirements:
- Mix question types: at least 2 statement-based, 1 assertion-reason, rest direct
- Each question must be answerable from the article content or general UPSC knowledge
- Wrong options must be plausible — use common UPSC misconceptions
- Explanation must mention which GS topic this connects to`;

export async function mcqAgent(article) {
  // Number of questions based on article relevance score
  const numQuestions = article.relevance_score >= 8.5 ? 8
    : article.relevance_score >= 7.0 ? 6
    : 5;

  try {
    const response = await client.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 4000,
      system: MCQ_SYSTEM_PROMPT,
      messages: [{ role: 'user', content: MCQ_PROMPT(article, numQuestions) }]
    });

    const text = response.content[0].text.trim();
    const clean = text.replace(/```json|```/g, '').trim();
    const questions = JSON.parse(clean);

    // Validate structure of each question
    return questions
      .filter(q =>
        q.question_text &&
        q.option_a && q.option_b && q.option_c && q.option_d &&
        ['a','b','c','d'].includes(q.correct_option) &&
        q.explanation
      )
      .map(q => ({
        question_text: q.question_text,
        option_a: q.option_a,
        option_b: q.option_b,
        option_c: q.option_c,
        option_d: q.option_d,
        correct_option: q.correct_option,
        explanation: q.explanation,
        difficulty: q.difficulty || 'medium',
        question_type: q.question_type || 'direct'
      }));

  } catch (err) {
    console.error(`[MCQ Agent] Error for "${article.title}": ${err.message}`);
    return [];
  }
}
