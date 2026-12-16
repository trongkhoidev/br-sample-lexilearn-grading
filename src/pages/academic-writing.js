import { escapeHtml as h } from '../utils/helpers.js';
import { wordCount } from '../utils/academic.js';
import { writingDrills } from '../data/academic/writing.js';
import { gradeAcademicWriting, requestFeedback } from '../services/academic-grading.service.js';

export function writingChoices(exam) {
  return `<div class="academic-actions">
    ${exam.parts.map(part => `<button class="btn btn-secondary" data-start="writing_task${part.task}">Task ${part.task}</button>`).join('')}
    ${Object.entries(writingDrills).map(([key, drill]) =>
      `<button class="btn btn-secondary" data-start="${key}">${drill.label}</button>`).join('')}
  </div>`;
}

export function writingPart(part, drill) {
  if (!drill) return part;
  return { ...part, blocks: part.blocks.map(block => ({ ...block, instruction: drill.instruction })) };
}

function essayMarkup(essay, quote, id) {
  const start = essay.indexOf(quote);
  return h(essay.slice(0, start)) + `<mark tabindex="-1" id="${id}">${h(quote)}</mark>` + h(essay.slice(start + quote.length));
}

export function renderWritingReview(root, exam, attempt, state, start, userId) {
  const drill = writingDrills[attempt.selection];
  const parts = exam.parts.filter(part => !attempt.selection || (drill?.task ?? Number(attempt.selection.at(-1))) === part.task);
  const previous = state.attempts[attempt.previous];
  let result = attempt.result;
  let busy = false;
  const content = root.querySelector('[data-productive-result]');
  const formatCriterion = key => ({
    task_achievement: 'Task Achievement', task_response: 'Task Response',
    coherence_cohesion: 'Coherence and Cohesion', lexical_resource: 'Lexical Resource',
    grammatical_range: 'Grammatical Range and Accuracy'
  })[key];

  function render() {
    const feedback = result.feedback;
    content.innerHTML = `<div class="academic-actions">
      ${Number.isFinite(result.band) ? `<strong>Band Writing ước lượng ${result.band.toFixed(1)} · ${h(feedback.source)}</strong>` : ''}
      ${feedback?.status !== 'graded' ? '<button data-grade class="btn btn-primary">Chấm lại bằng AI</button>' : ''}
      <span role="status" data-grade-status>${feedback?.status === 'failed' ? h(feedback.message) : feedback?.status === 'grading' ? 'Đang chấm từ bài đã lưu…' : ''}</span>
    </div>
    ${parts.map(part => {
      const essay = attempt.answers[part.task] || '';
      const grade = feedback?.scores?.find(item => item.task === part.task);
      return `<section class="card">
        <h2>Task ${part.task}</h2>
        <details><summary>Đề bài</summary><p>${h(part.prompt)}</p>${part.material}</details>
        <p>${wordCount(essay)} từ ${drill ? '' : `· Tối thiểu ${part.minimum}${wordCount(essay) < part.minimum ? ' · Chưa đạt số từ' : ''}`}
          ${grade ? ` · Band ${grade.score.toFixed(1)} · ${h(feedback.source)}` : ''}</p>
        <div class="${previous ? 'academic-comparison' : ''}">
          ${previous ? `<div><h3>Bản trước</h3><div class="academic-essay">${h(previous.answers[part.task] || 'Bỏ trống')}</div></div>` : ''}
          <div><h3>Bài đã lưu</h3><div class="academic-essay" data-essay="${part.task}">${h(essay || 'Bỏ trống')}</div></div>
        </div>
        ${grade ? `<ul class="academic-criteria">${Object.entries(grade.criteria).map(([key, item]) => `<li>
          <strong>${formatCriterion(key)} · ${item.score}</strong>
          <button class="btn btn-ghost btn-sm" data-quote="${part.task}:${key}">Đến đoạn nhận xét</button>
          <blockquote>${h(item.quote)}</blockquote><p>${h(item.revision)}</p>
        </li>`).join('')}</ul>` : ''}
        <button class="btn btn-secondary" data-rewrite="${part.task}">Viết lại Task ${part.task}</button>
      </section>`;
    }).join('')}`;
    content.querySelector('[data-grade]')?.addEventListener('click', grade);
    content.querySelectorAll('[data-rewrite]').forEach(button => button.onclick = () =>
      start(exam, 'practice', drill ? attempt.selection : `writing_task${button.dataset.rewrite}`, { previous: attempt.id }));
    content.querySelectorAll('[data-quote]').forEach(button => button.onclick = () => {
      const [task, key] = button.dataset.quote.split(':');
      const quote = feedback.scores.find(item => item.task === Number(task)).criteria[key].quote;
      const essay = content.querySelector(`[data-essay="${task}"]`);
      essay.innerHTML = essayMarkup(attempt.answers[task], quote, 'writing-evidence');
      essay.querySelector('mark').focus();
    });
  }

  async function grade() {
    if (busy || !root.isConnected) return;
    busy = true;
    content.querySelector('[data-grade]').disabled = true;
    content.querySelector('[data-grade-status]').textContent = 'Đang chấm từ bài đã lưu…';
    try {
      result = await requestFeedback(userId, attempt, () => gradeAcademicWriting(userId, attempt, parts, drill?.instruction)) || result;
      if (root.isConnected) render();
    } catch (error) {
      if (root.isConnected) {
        content.querySelector('[data-grade]').disabled = false;
        content.querySelector('[data-grade-status]').textContent = error.message;
      }
    } finally {
      busy = false;
    }
  }

  render();
  if (!result.feedback) void grade();
}
