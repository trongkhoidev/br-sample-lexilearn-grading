import { supabaseFetch, supabaseSave, supabaseDelete, supabaseUpload, supabaseRpc, supabaseSignObject } from '../core/db.js';

export const exerciseService = {
  // EXAMS
  async listExams(filters = {}) {
    return await supabaseFetch('exams', {
      select: '*',
      order: 'created_at.desc',
      ...filters
    });
  },

  async getExam(id) {
    const exams = await supabaseFetch('exams', {
      select: '*, question_blocks(*)',
      filters: { id: `eq.${id}` }
    });
    return exams?.[0] || null;
  },

  async saveExam(data) {
    return await supabaseSave('exams', data);
  },

  async deleteExam(id) {
    return await supabaseDelete('exams', id);
  },

  // QUESTION BLOCKS
  async saveQuestionBlock(data) {
    return await supabaseSave('question_blocks', data);
  },

  async deleteQuestionBlock(id) {
    return await supabaseDelete('question_blocks', id);
  },

  async getQuestionBlocks(examId) {
    return await supabaseFetch('question_blocks', {
      select: '*',
      filters: { exam_id: `eq.${examId}` },
      order: 'block_order.asc'
    });
  },

  // SUBMISSIONS
  async startSubmission(examId, assignmentId = null) {
    return await supabaseRpc('start_lexilearn_exam', { p_exam: examId, p_assignment: assignmentId });
  },

  async saveDraft(submissionId, answer) {
    return await supabaseRpc('save_lexilearn_exam', { p_submission: submissionId, p_answers: [answer] });
  },

  async finalizeSubmission(submissionId, answers, scores) {
    return await supabaseRpc('save_lexilearn_exam', {
      p_submission: submissionId, p_answers: answers, p_finish: true,
      p_raw: scores.raw, p_total: scores.total, p_band: scores.band
    });
  },

  async gradeSubmission(submissionId, band, feedback) {
    return await supabaseRpc('grade_lexilearn_exam', {
      p_submission: submissionId, p_band: band, p_feedback: feedback
    });
  },

  async listAssignmentSubmissions(assignmentId) {
    return await supabaseFetch('exam_submissions', {
      filters: { assignment_id: assignmentId }, order: 'started_at.desc'
    });
  },

  async listStudentExamAttempts(studentId) {
    return await supabaseFetch('exam_submissions', {
      filters: { student_id: studentId }, order: 'started_at.desc'
    });
  },

  async getSubmission(id) {
    const submissions = await supabaseFetch('exam_submissions', {
      select: '*, exam_answers(*)',
      filters: { id: `eq.${id}` }
    });
    const submission = submissions[0];
    if (!submission) return null;
    submission.exam_answers = await Promise.all((submission.exam_answers || []).map(async answer => {
      if (!answer.audio_url?.startsWith('exam-audio:')) return answer;
      try {
        return { ...answer, audio_url: await supabaseSignObject('exam-audio', answer.audio_url.slice(11)) };
      } catch {
        return { ...answer, audio_url: null, audio_unavailable: true };
      }
    }));
    return submission;
  },

  async getUserSubmissions(studentId) {
    return await supabaseFetch('exam_submissions', {
      select: '*, exams:exam_id(title, module, total_questions)',
      filters: { student_id: `eq.${studentId}`, status: 'in.(submitted,graded)' },
      order: 'submitted_at.desc'
    });
  },

  async listAllSubmissions() {
    return await supabaseFetch('exam_submissions', {
      select: '*, profiles:student_id(full_name), exams:exam_id(title, module, total_questions)',
      filters: { status: 'in.(submitted,graded)' },
      order: 'submitted_at.desc'
    });
  },

  // ANSWERS (Detailed)
  async getAnswers(submissionId) {
    return await supabaseFetch('exam_answers', {
      select: '*',
      filters: { submission_id: `eq.${submissionId}` }
    });
  },

  // MEDIA
  async uploadAudio(submissionId, qNum, blob) {
    const mediaType = blob.type.split(';')[0];
    const extension = { 'audio/mp4': 'm4a', 'audio/ogg': 'ogg', 'audio/wav': 'wav' }[mediaType] || 'webm';
    const path = `${submissionId}/${qNum}-${crypto.randomUUID()}.${extension}`;
    await supabaseUpload('exam-audio', path, new Blob([blob], { type: mediaType }), { upsert: false });
    return `exam-audio:${path}`;
  }
};
