import { gradingEngine } from './grading.js';

export const skills = ['listening', 'reading', 'writing', 'speaking'];
export const skillName = skill => skill[0].toUpperCase() + skill.slice(1);
export const modes = {
  mock: { label: 'Thi thử', aids: false },
  practice: { label: 'Luyện tập', aids: true }
};

export const answered = value => Array.isArray(value) ? value.length > 0 : Boolean(String(value ?? '').trim());
export const wordCount = text => text?.trim() ? text.trim().split(/\s+/).length : 0;
export const nearestHalf = value => Math.round(value * 2) / 2;

export function questions(part) {
  return (part.blocks || []).flatMap(block => Array.from(
    { length: block.question_end - block.question_start + 1 },
    (_, index) => ({ n: block.question_start + index, block })
  ));
}

export function gradeObjective(parts, answers, skill, full) {
  const items = parts.flatMap(questions).map(({ n, block }) => ({
    n,
    correct: gradingEngine.grade(answers[n], block.answers[n], block.block_type, block.config)
  }));
  const raw = items.filter(item => item.correct).length;
  const total = items.length;
  return { raw, total, items, band: full ? gradingEngine.calculateBand(raw, total, skill) : null };
}

export function timeLabel(milliseconds) {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function mockOverall(results) {
  const bands = skills.map(skill => results[skill]?.incomplete ? null : results[skill]?.band);
  return bands.every(band => Number.isFinite(band) && band >= 0 && band <= 9) ?
    nearestHalf(bands.reduce((sum, band) => sum + band, 0) / 4) : null;
}
