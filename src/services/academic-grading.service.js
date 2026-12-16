import { aiGradingService } from './ai-grading.service.js';
import { academicService } from './academic.service.js';
import { nearestHalf, wordCount } from '../utils/academic.js';

const writingCriteria = ['coherence_cohesion', 'lexical_resource', 'grammatical_range'];
export const validBand = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 9;
const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;

export function validateWritingFeedback(text, task, result) {
  const keys = [task === 1 ? 'task_achievement' : 'task_response', ...writingCriteria];
  const criteria = Object.fromEntries(keys.map(key => {
    const criterion = result?.criteria?.[key];
    if (!validBand(criterion?.score) || typeof criterion.quote !== 'string' ||
        !criterion.quote.trim() || !text.includes(criterion.quote) ||
        typeof criterion.revision !== 'string' || !criterion.revision.trim()) {
      throw new Error('AI trả về nhận xét thiếu trích dẫn chính xác hoặc cách sửa. Hãy thử chấm lại.');
    }
    return [key, { score: criterion.score, quote: criterion.quote, revision: criterion.revision }];
  }));
  const average = mean(Object.values(criteria).map(criterion => criterion.score));
  return { task, criteria, average, score: nearestHalf(average) };
}

export function writingBand(tasks) {
  const first = tasks.find(task => task.task === 1);
  const second = tasks.find(task => task.task === 2);
  return first && second ? nearestHalf((first.average + 2 * second.average) / 3) : null;
}

export async function gradeAcademicWriting(userId, attempt, parts, drill) {
  const tasks = parts.filter(part => wordCount(attempt.answers[part.task]));
  if (!tasks.length) throw new Error('Bài đã lưu. Cần có bài viết để yêu cầu AI chấm.');
  const scores = [];
  for (const part of tasks) {
    const text = attempt.answers[part.task];
    const grade = await aiGradingService.gradeWriting(text, `writing_task${part.task}`, part.prompt, {
      task: part.task, minimum: part.minimum, chart: part.chart, drill
    });
    scores.push(validateWritingFeedback(text, part.task, grade));
  }
  return {
    status: 'graded', source: 'AI', scores,
    band: attempt.mode === 'mock' ? writingBand(scores) : null
  };
}

export async function requestFeedback(userId, attempt, grade) {
  const lease = await academicService.beginFeedback(userId, attempt.id);
  if (!lease) return (await academicService.read(userId)).attempts[attempt.id]?.result;
  try {
    const result = await grade();
    return await academicService.feedback(userId, attempt.id, lease, result);
  } catch (error) {
    return await academicService.feedback(userId, attempt.id, lease, { status: 'failed', message: error.message });
  }
}
