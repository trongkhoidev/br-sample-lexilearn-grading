/* ============================================
   LexiLearn — IELTS Exercise Generator (Refactored)
   ============================================
   Routes exercise generation through ai-gateway.service.js.
   Primary: Groq (speed) | Backup: DeepSeek
*/

import { callAI } from '../services/ai-gateway.service.js';

/**
 * Generate IELTS exercises from a passage
 * @param {string} passage - The reading passage text
 * @param {string} band - Target band level (6.0, 7.0, 8.0+)
 * @returns {Promise<Object>} Structured questions
 */
export async function generateExercises(passage, band = '7.0') {
  const prompt = `
    Passage: "${passage.substring(0, 4000)}"

    Target IELTS Band: ${band}

    Task: Generate a set of IELTS Reading exercises based on the passage above.
    Include a mix of these question types:
    1. Multiple Choice (MCQ) - 3 questions
    2. True/False/Not Given (TFNG) - 3 questions
    3. Summary Completion (cloze test) - 4 gaps

    For Band ${band}, ensure the level of vocabulary, paraphrasing, and traps are highly appropriate. 
    Higher bands should have subtle distractors and complex paraphrasing.

    CRITICAL INSTRUCTION: For MCQ and TFNG, provide deep analytical reasoning by including 'trap' and 'paraphrase' fields.
    - 'trap': Why might a student incorrectly choose a specific wrong option? What keyword is deliberately misleading them? Keep it concise.
    - 'paraphrase': How did you paraphrase the wording from the passage into the question prompt or correct answer? Keep it concise.

    Return the result as a JSON object with this exact structure:
    {
      "title": "A suitable title for the passage",
      "questions": [
        {
          "id": 1,
          "type": "mcq",
          "text": "The question text...",
          "options": ["Option A", "Option B", "Option C", "Option D"],
          "answer": "A",
          "explanation": "VERY CONCISE: Explain why A is correct and briefly why other options are wrong.",
          "trap": "Option D uses the exact word 'urban' from paragraph 2, making it a tempting distractor, but it misinterprets the conclusion.",
          "paraphrase": "The passage states 'reduces distances', which is paraphrased in the question as 'shortens transport loops'."
        },
        {
          "id": 4,
          "type": "tfng",
          "text": "The statement text...",
          "answer": "TRUE",
          "explanation": "Why it aligns, contradicts, or represents missing info...",
          "trap": "The passage mentions the subject but NOT the specific outcome described, leading an unwary student to choose FALSE instead of NOT GIVEN.",
          "paraphrase": "..."
        },
        {
          "id": 7,
          "type": "summary",
          "text": "A summary paragraph with gaps like [GAP].",
          "gaps": [
            {"id": 1, "answer": "word1", "explanation": "..."},
            {"id": 2, "answer": "word2", "explanation": "..."}
          ]
        }
      ]
    }
  `;

  return await callAI('exercise_gen', prompt, { temperature: 0.7 });
}

/**
 * Parse and auto-grade explicitly provided user questions against the passage.
 * @param {string} passage - The reading passage text
 * @param {string} manualQuestions - Unformatted manual questions block
 * @returns {Promise<Object>} Structured questions exactly matching generator format
 */
export async function parseManualExercises(passage, manualQuestions) {
  const prompt = `
    Reading Passage: "${passage.substring(0, 4000)}"
    
    User Uploaded Questions:
    """
    ${manualQuestions.substring(0, 3000)}
    """

    Task: Be an expert IELTS examiner. The user has provided an unformatted list of questions for the provided passage. 
    Read their questions, categorize each one structurally into 'mcq', 'tfng', or 'fill_blank', and EXTRACT the technically correct answers by referencing the passage.

    Provide deep analytical reasoning by including 'trap' and 'paraphrase' fields for each question, so the user knows exactly why the answer is correct and what traps to avoid.

    Return the result as a JSON object with this exact structure:
    {
      "title": "Reading Practice - User Uploaded",
      "questions": [
        {
          "id": 1,
          "type": "mcq", // or 'tfng' or 'fill_blank'
          "text": "The parsed question text...",
          "options": ["A", "B", "C", "D"], // only if mcq
          "answer": "A", // Calculate the correct answer based on passage
          "explanation": "VERY CONCISE: Explain why the answer is correct and briefly why distractors are wrong.",
          "trap": "Concise distractor keyword analysis",
          "paraphrase": "Concise paraphrase breakdown"
        }
      ]
    }
  `;

  return await callAI('exercise_gen', prompt, { temperature: 0.1 }); // Low temp for extraction and accuracy
}
