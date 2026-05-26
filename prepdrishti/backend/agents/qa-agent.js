// ============================================================
// Agent 4: QA Agent
// Second-pass verification of every AI-generated MCQ
// Catches errors before they reach your review queue
// ============================================================

import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const QA_SYSTEM_PROMPT = `You are a UPSC fact-checker and examiner. 
Your job is to verify that AI-generated MCQs are factually correct.
Be strict — flag anything uncertain. It is better to flag too many than too few.
Return ONLY valid JSON.`;

const QA_PROMPT = (question) => `Verify this UPSC MCQ for factual accuracy.

QUESTION: ${question.question_text}
OPTION A: ${question.option_a}
OPTION B: ${question.option_b}
OPTION C: ${question.option_c}
OPTION D: ${question.option_d}
MARKED CORRECT: Option ${question.correct_option.toUpperCase()}
EXPLANATION: ${question.explanation}

Check for:
1. Is the marked answer actually correct?
2. Are any other options also correct? (double correct = bad question)
3. Is the explanation factually accurate?
4. Is the question ambiguous or poorly worded?
5. Are any facts in the question demonstrably wrong?

Return this JSON:
{
  "passed": <true|false>,
  "confidence": <"high"|"medium"|"low">,
  "flags": ["<issue1 if any>", "<issue2 if any>"],
  "suggested_correct": "<a|b|c|d if you think the answer is wrong, else null>",
  "notes": "<brief note for the human reviewer>"
}`;

export async function qaAgent(question) {
  try {
    const response = await client.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 400,
      system: QA_SYSTEM_PROMPT,
      messages: [{ role: 'user', content: QA_PROMPT(question) }]
    });

    const text = response.content[0].text.trim();
    const clean = text.replace(/```json|```/g, '').trim();
    const result = JSON.parse(clean);

    return {
      ...question,
      qa_passed: result.passed === true && result.confidence !== 'low',
      qa_flags: result.flags || [],
      reviewer_note: [
        result.notes,
        result.suggested_correct ? `QA suggests answer may be: ${result.suggested_correct.toUpperCase()}` : null,
        result.confidence === 'low' ? '⚠️ Low confidence — please verify carefully' : null
      ].filter(Boolean).join(' | ')
    };

  } catch (err) {
    console.error(`[QA Agent] Error: ${err.message}`);
    // On error, fail safe — mark as not passed so human reviews it
    return {
      ...question,
      qa_passed: false,
      qa_flags: ['QA check failed — manual review required'],
      reviewer_note: 'Automated QA could not verify this question'
    };
  }
}
