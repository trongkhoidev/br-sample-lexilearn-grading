import { academicService as store } from '../services/academic.service.js';
import { academicExams } from '../data/academic/index.js';
import { mockOverall, questions, skillName, skills } from '../utils/academic.js';
import { escapeHtml as h } from '../utils/helpers.js';
import { navigateTo } from '../router.js';
import { bindListeningCheck, listeningCheck } from './academic-media.js';
import { bindMicCheck, micCheck } from './academic-speaking.js';

const buttonLink = (path, name) => `<a class="btn btn-secondary btn-sm" href="#${path}">${name}</a>`;
const date = value => new Date(value).toLocaleDateString('vi-VN');
const mockPath = id => `/academic/mock/${id}`;

export function mockResults(state, mock) {
  return Object.fromEntries(skills.map(skill => [skill, state.attempts[mock.sections[skill]]?.result]));
}

export function renderMock(root, state, id, start, userId) {
  const mock = state.mocks[id];
  const all = Object.values(state.mocks).sort((a, b) => b.createdAt - a.createdAt);
  const back = buttonLink('/academic', '← IELTS Academic');
  if (!id) {
    root.innerHTML = `${back}<h1>Full Mock</h1><section class="card">
      <h2>IELTS Academic Demo</h2>
      <p>Listening → Reading → Writing. Speaking được lên phiên riêng trong cùng bộ kết quả.</p>
      <button class="btn btn-primary" data-new-mock>Tạo Full Mock</button>
      </section><section class="card"><h2>Lịch sử Full Mock</h2>${mockList(state, all)}</section>`;
    root.querySelector('[data-new-mock]').onclick = async event => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        const mockId = await store.startMock(userId);
        if (root.isConnected) navigateTo(mockPath(mockId));
      } catch (error) {
        button.disabled = false;
        root.querySelector('[data-mock-error]')?.remove();
        const alert = document.createElement('p');
        alert.dataset.mockError = '';
        alert.setAttribute('role', 'alert');
        alert.textContent = error.message;
        button.after(alert);
      }
    };
    return;
  }
  if (!mock) throw new Error('Không tìm thấy Full Mock trên trình duyệt này.');
  const results = mockResults(state, mock);
  const overall = mockOverall(results);
  const next = skills.find(skill => !results[skill]);
  const exam = academicExams[next];
  const active = state.attempts[mock.sections[next]];
  const written = skills.slice(0, 3).every(skill => results[skill]);
  root.innerHTML = `${buttonLink('/academic/mock', '← Full Mock')}<h1>Full Mock · Academic Demo</h1>
    <section class="card"><h2>Bộ kết quả · ${date(mock.createdAt)}</h2>
      ${overall == null ? '<p data-overall-status>Overall sẽ xuất hiện sau khi đủ bốn kết quả hợp lệ của phiên này.</p>' :
        `<p><strong>Overall ước lượng ${overall.toFixed(1)}</strong></p>`}
      <ul class="academic-list">${skills.map(skill => {
        const result = results[skill];
        const resultPath = `/academic/results/${mock.sections[skill]}`;
        const summary = result?.total == null ? '' : `${result.raw}/${result.total} đúng · `;
        const band = Number.isFinite(result?.band) ? `Band ${result.band.toFixed(1)}${result.feedback?.source ? ' · ' + h(result.feedback.source) : ''}` :
          result?.incomplete ? 'Phiên gián đoạn' : result ? 'Đã lưu' : 'Chưa nộp';
        return `<li><strong>${skillName(skill)}</strong><span>${written ? summary + band : result ? 'Đã chốt' : 'Chưa nộp'}</span>
         ${result && written ? buttonLink(resultPath, 'Xem kết quả ' + skillName(skill)) : ''}</li>`;
      }).join('')}</ul>
    </section>
    ${next ? `<section class="card"><h2>${next === 'speaking' ? 'Phiên Speaking riêng' : 'Phần tiếp theo · ' + skillName(next)}</h2>
      ${active ? buttonLink(`/academic/room/${active.id}`, 'Tiếp tục ' + skillName(next)) : `
        ${next === 'listening' ? listeningCheck(exam) : next === 'speaking' ? micCheck : ''}
        <button data-start class="btn btn-primary">Bắt đầu ${skillName(next)}</button>`}
    </section>` : ''}`;
  bindListeningCheck(root);
  bindMicCheck(root);
  const begin = root.querySelector('[data-start]');
  if (begin) begin.onclick = () => start(exam, 'mock', undefined, { mockId: id });
}

function mockList(state, mocks) {
  if (!mocks.length) return '<p>Chưa có Full Mock.</p>';
  return `<ul class="academic-list">${mocks.map(mock => {
    const results = mockResults(state, mock);
    const overall = mockOverall(results);
    return `<li><a href="#${mockPath(mock.id)}">Full Mock · ${date(mock.createdAt)}</a>
      <span>${skills.filter(skill => results[skill]).length}/4 phần đã nộp
      ${overall == null ? '' : ` · Overall ${overall.toFixed(1)}`}</span></li>`;
  }).join('')}</ul>`;
}

function findQuestion(skill, n) {
  return academicExams[skill].parts.flatMap(questions).find(item => item.n === n)?.block?.config.question_texts[n];
}

export function renderProgress(root, state, userId, start, redraw) {
  const now = Date.now();
  const due = Object.entries(state.review).filter(([, item]) => item.dueAt <= now);
  const future = Object.entries(state.review).filter(([, item]) => item.dueAt > now).sort((a, b) => a[1].dueAt - b[1].dueAt);
  const errors = [...due, ...future].filter(([, item]) => item.type === 'error');
  const completed = Object.values(state.attempts).filter(attempt => attempt.result && !attempt.mockId)
    .sort((a, b) => b.result.submittedAt - a.result.submittedAt);
  const days = state.goal.date ? Math.ceil((Date.parse(state.goal.date + 'T23:59:59') - now) / 86_400_000) : null;
  const latestBands = skills.map(skill => {
    const objective = Object.values(state.attempts)
      .filter(attempt => attempt.skill === skill && Number.isFinite(attempt.result?.band))
      .sort((a, b) => b.result.submittedAt - a.result.submittedAt)[0];
    return [skill, objective?.result.band];
  });
  const weak = latestBands.filter(([, band]) => Number.isFinite(band) && band < state.goal.band).sort((a, b) => a[1] - b[1])[0]?.[0];
  const next = errors.find(([, item]) => item.skill === weak && item.dueAt <= now)?.[1] ||
    due.find(([, item]) => item.type === 'error')?.[1] || errors[0]?.[1];
  const action = item => `<button class="btn btn-secondary btn-sm" data-train="${item.skill}:${item.question}:${item.attemptId}">Luyện lỗi này</button>`;
  const cards = entries => entries.length ? `<ul class="academic-list">${entries.map(([key, item]) => item.type === 'error' ?
    `<li><div><strong>${skillName(item.skill)} · Câu ${item.question}</strong>
      <p>${h(findQuestion(item.skill, item.question) || '')}</p>
      <a href="#/academic/results/${item.attemptId}">Xem bài gốc</a> · Ôn ${date(item.dueAt)}</div>${action(item)}</li>` :
    `<li><div><details><summary>${h(item.phrase)}</summary><p>${h(item.paraphrase || '')}</p>
      <blockquote>${h(item.original)}</blockquote><a href="#/academic/results/${item.attemptId}">Xem câu gốc</a></details>
      <span>Ôn ${date(item.dueAt)}</span></div>
      <div class="academic-actions"><button class="btn btn-secondary btn-sm" data-vocab="${h(key)}" data-recalled="yes">Đã nhớ</button>
        <button class="btn btn-ghost btn-sm" data-vocab="${h(key)}" data-recalled="no">Ôn lại</button></div></li>`).join('')}</ul>` :
    '<p>Chưa có mục nào.</p>';

  root.innerHTML = `${buttonLink('/academic', '← IELTS Academic')}<h1>Tiến độ và sổ lỗi</h1>
    <section class="card"><h2>Mục tiêu</h2>
    <form class="academic-actions" data-goal>
      <label>Band mục tiêu <input class="input" type="number" name="band" min="1" max="9" step=".5" value="${state.goal.band || ''}"></label>
      <label>Ngày thi <input class="input" type="date" name="date" value="${h(state.goal.date || '')}"></label>
      <button class="btn btn-primary" type="submit">Lưu mục tiêu</button>
    </form><p role="status" data-progress-status></p>
    ${days == null ? '' : `<p>${days >= 0 ? `Còn ${days} ngày đến ngày thi` : 'Ngày thi đã qua'}${state.goal.band ? ' · Mục tiêu ' + state.goal.band.toFixed(1) : ''}.</p>`}
    <h3>Bài tiếp theo</h3>
    ${next ? `<p>${days != null && days <= 14 && days >= 0 ? 'Ưu tiên một lượt ôn ngắn trước ngày thi. ' : ''}
      ${weak ? skillName(weak) + ' đang dưới band mục tiêu. ' : ''}Ôn lỗi ${skillName(next.skill)} câu ${next.question} từ bài đã nộp.</p>${action(next)}` :
      `<p>${weak ? skillName(weak) + ' đang dưới band mục tiêu.' : 'Hãy làm một bài để tạo lịch sử luyện.'}</p>
      ${buttonLink('/academic/skill/' + (weak || 'reading') + '/practice', 'Chọn bài luyện')}`}
    </section>
    <section class="card"><h2>Đến hạn ôn · ${due.length}</h2>${cards(due)}</section>
    <section class="card"><h2>Đã lên lịch · ${future.length}</h2>${cards(future)}</section>
    <section class="card"><h2>Lịch sử Full Mock</h2>${mockList(state, Object.values(state.mocks).sort((a, b) => b.createdAt - a.createdAt))}</section>
    <section class="card"><h2>Bài luyện ngắn và thi từng kỹ năng</h2>${completed.length ?
      `<ul class="academic-list">${completed.map(attempt => `<li><a href="#/academic/results/${attempt.id}">${skillName(attempt.skill)} ·
      ${attempt.mode === 'practice' ? 'Luyện tập' : 'Thi thử từng kỹ năng'}</a><span>${date(attempt.result.submittedAt)}</span></li>`).join('')}</ul>` :
      '<p>Chưa có bài đã nộp.</p>'}</section>`;
  const update = operation => operation.then(redraw).catch(error => {
    if (root.isConnected) root.querySelector('[data-progress-status]').textContent = error.message;
  });
  root.querySelector('[data-goal]').onsubmit = event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void update(store.setGoal(userId, { band: Number(data.get('band')) || null, date: data.get('date') }));
  };
  root.querySelectorAll('[data-train]').forEach(button => button.onclick = () => {
    const [skill, n, attemptId] = button.dataset.train.split(':');
    start(academicExams[skill], 'practice', `question-${n}`, { previous: attemptId });
  });
  root.querySelectorAll('[data-vocab]').forEach(button => button.onclick = () =>
    void update(store.reviewVocabulary(userId, button.dataset.vocab, button.dataset.recalled === 'yes')));
}
