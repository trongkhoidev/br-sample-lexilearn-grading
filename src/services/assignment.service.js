/* ============================================
   LexiLearn — Assignment Service
   ============================================
   Business logic on top of classrooms and submissions structure.
   Extends standard flow for Versioning and AI Evaluation.
*/

import { supabaseFetch, supabaseSave } from '../core/db.js';
import { getCurrentUser } from '../core/auth.js';
import { callAI } from './ai-gateway.service.js';

export const assignmentService = {
  submissions: {
    /**
     * Get list of submissions with latest flag
     */
    listByAssignment: (assignmentId) => 
      supabaseFetch('submissions', {
        select: '*, profile:student_id(full_name,email)',
        filters: { assignment_id: assignmentId },
        order: 'submitted_at.desc'
      }),

    /**
     * Get historical submission logs for comparison
     */
    getHistory: (assignmentId, studentId) => 
      supabaseFetch('submissions', {
        filters: { assignment_id: assignmentId, student_id: studentId },
        order: 'submitted_at.desc'
      }),

    /**
     * Handles submission with auto versioning logic
     */
    submit: async (data) => {
      const user = getCurrentUser();
      if (!user) throw new Error("Authentication required to submit.");

      // Save submission
      const submission = {
        ...data,
        student_id: user.id,
        submitted_at: new Date().toISOString()
      };

      const result = await supabaseSave('submissions', submission, !!data.id);
      return result[0] || result; // representations returns array
    },
    
    /**
     * Submits extra data (Writing/Speaking subtables)
     */
    saveWritingPayload: (data) => supabaseSave('writing_submissions', data),
    saveSpeakingPayload: (data) => supabaseSave('speaking_submissions', data),
  },

  ai: {
    /**
     * Automated evaluate for Speaking / Retelling Tasks
     */
    evaluateSpeaking: async (textAnswer, questionText, vocabList = []) => {
      const prompt = `
You are strict IELTS Speaking Examiner (band descriptors 2026).
Analyze the following student answer against the given question and required vocabulary terms.

Question: ${questionText}
Student Answer: "${textAnswer}"
Required Vocabularies: ${vocabList.join(', ') || 'None'}

Return ONLY valid JSON with the exact structure:
{
  "fluency_score": 0.0,
  "lexical_score": 0.0,
  "grammar_score": 0.0,
  "pronunciation_score": 0.0,
  "overall_band": 0.0,
  "strengths": ["string"],
  "weaknesses": ["string"],
  "improved_sample_answer": "text incorporating better vocab"
}
`;
      return await callAI('speaking_eval', prompt, { jsonMode: true, temperature: 0.1 });
    }
  }
};
