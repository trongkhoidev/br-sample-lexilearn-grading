import { writingDrills } from '../data/academic/writing.js';
import { getCurrentUser } from '../utils/supabase.js';
import { lookupWord } from '../utils/wordLookup.js';
import { escapeHtml as h } from '../utils/helpers.js';
import { navigateTo } from '../router.js';
import { renderAudioRecorder, setupAudioRecorder } from '../components/AudioRecorder.js';
import { renderQuestionBlock, setupQuestionBlockEvents } from '../components/QuestionBlock.js';
import { academicService as store } from '../services/academic.service.js';
import { academicExams } from '../data/academic/index.js';
import { answered, gradeObjective, modes, questions, skillName, skills, timeLabel } from '../utils/academic.js';
import { bindListeningCheck, listeningCheck, playCue, reviewAudio, setupListening } from './academic-media.js';
import { renderWritingReview, writingChoices, writingPart } from './academic-writing.js';
import { bindMicCheck, micCheck, renderSpeakingReview, renderSpeakingRoom } from './academic-speaking.js';
import { renderMock, renderProgress } from './academic-progress.js';

const blockLabels = {
  true_false_ng: 'True / False / Not Given', yes_no_ng: 'Yes / No / Not Given', multiple_choice: 'Multiple Choice',
  matching_headings: 'Matching Headings', matching_information: 'Matching Information', matching_features: 'Matching Features',
  sentence_completion: 'Sentence Completion', short_answer: 'Short Answer', fill_blank: 'Gap Completion',
  diagram_completion: 'Diagram Completion'
};

const link = (path, label, kind = 'secondary') => `<a class="btn btn-${kind}" href="#${path}">${label}</a>`;
const attemptPath = attempt => `/academic/${attempt.result ? 'results' : 'room'}/${attempt.id}`;
const history = (state, skill) => Object.values(state.attempts)
  .filter(attempt => attempt.result && (!skill || attempt.skill === skill))
  .sort((a, b) => b.result.submittedAt - a.result.submittedAt);
const score = result => [
  result.total != null ? `${result.raw}/${result.total} đúng` : '',
  Number.isFinite(result.band) ? `Band ước lượng ${result.band.toFixed(1)}` : ''
].filter(Boolean).join(' · ') || 'Đã lưu bài';

function resultList(attempts) {
  return attempts.length ? `<ul class="academic-list">${attempts.map(attempt => `<li>
    <a href="#${attemptPath(attempt)}">${skillName(attempt.skill)} · ${modes[attempt.mode].label}</a>
    <span>${score(attempt.result)} · ${new Date(attempt.result.submittedAt).toLocaleDateString('vi-VN')}</span>
  </li>`).join('')}</ul>` : '<p>Chưa có kết quả.</p>';
}

const legacyLinks = {
  reading: ['/reading', 'Reading với tài liệu của bạn'],
  listening: ['/listening', 'Dictation và Shadowing'],
  speaking: ['/practice-mode', 'Speaking tự do']
};

function renderLanding(root, state, params, start) {
  const { skill, view } = params;
  const exam = academicExams[skill];
  const active = Object.values(state.attempts).filter(attempt => !attempt.result).sort((a, b) => b.startedAt - a.startedAt);
  if (!skill) {
    root.innerHTML = `<section class="academic-hero">
      <p>LexiLearn</p><h1>IELTS Academic on Computer</h1>
      <div class="academic-actions">${link('/my-assignments', 'My Assignments')}
      ${link('/academic/mock', 'Full Mock')}
      ${link('/academic/progress', 'Tiến độ và sổ lỗi')}
      ${active[0] ? link(attemptPath(active[0]), 'Tiếp tục bài đang làm', 'primary') : ''}</div>
    </section>
    <div class="academic-skills">${skills.map(name => `<article class="card">
      <h2>${skillName(name)}</h2>
      <div class="academic-actions">${link(`/academic/skill/${name}/mock`, 'Thi thử')}
      ${link(`/academic/skill/${name}/practice`, 'Luyện theo dạng')}
      ${link(`/academic/skill/${name}/history`, 'Lịch sử', 'ghost')}</div>
    </article>`).join('')}</div>
    <section class="card"><h2>Kết quả gần đây</h2>${resultList(history(state).slice(0, 5))}</section>`;
    return;
  }
  root.innerHTML = `${link('/academic', '← IELTS Academic', 'ghost')}<h1>${h(skillName(skill))}</h1>
    <nav class="academic-actions">${Object.entries(modes).map(([key, mode]) => link(`/academic/skill/${skill}/${key}`, key === 'practice' ? 'Luyện theo dạng' : mode.label)).join('')}
    ${link(`/academic/skill/${skill}/history`, 'Lịch sử')}</nav>
    <section class="card">
    ${view === 'history' ? `<h2>Lịch sử</h2>${resultList(history(state, skill))}` : exam ? `
      <h2>${h(exam.title)}</h2><p>Dữ liệu demo gốc của LexiLearn</p>
      ${view === 'mock' ? `<p>${exam.seconds / 60} phút · ${exam.skill === 'speaking' ? '3 part' : exam.skill === 'writing' ? '2 task' : exam.parts.flatMap(questions).length + ' câu'}</p>
        ${exam.audio ? listeningCheck(exam) : exam.skill === 'speaking' ? micCheck : ''}<button class="btn btn-primary" data-start="">Bắt đầu thi thử</button>` : exam.skill === 'writing' ? writingChoices(exam) : exam.skill === 'speaking' ? `${micCheck}
        <div class="academic-actions">${exam.parts.map(part => `<button class="btn btn-secondary" data-start="${part.part}">Part ${part.part}</button>`).join('')}</div>` : `
        <div class="academic-actions">${[...new Set(exam.parts.flatMap(questions).map(({ block }) => block.block_type))]
          .map(type => `<button class="btn btn-secondary" data-start="${type}">${h(blockLabels[type] || type.replaceAll('_', ' '))}</button>`).join('')}</div>`}
      ` : '<p>Chọn một bài luyện hiện có bên dưới.</p>'}
    </section>
    ${legacyLinks[skill] ? link(...legacyLinks[skill]) : ''}`;
  bindListeningCheck(root);
  bindMicCheck(root);
  root.querySelectorAll('[data-start]').forEach(button => button.onclick = () => start(exam, view, button.dataset.start || undefined));
}

function selectParts(exam, attempt) {
  if (!attempt.selection) return exam.parts;
  if (attempt.selection.startsWith('question-')) {
    const n = Number(attempt.selection.slice('question-'.length));
    const part = exam.parts.find(part => questions(part).some(item => item.n === n));
    const { block } = questions(part).find(item => item.n === n);
    return [{ ...part, blocks: [{ ...block, question_start: n, question_end: n }] }];
  }
  const drill = writingDrills[attempt.selection];
  if (drill && exam.skill === 'writing') return [writingPart(exam.parts.find(part => part.task === drill.task), drill)];
  return exam.parts.map(part => ({
    ...part, blocks: part.blocks.filter(block => block.block_type === attempt.selection)
  })).filter(part => part.blocks.length);
}

function renderPassage(part, highlights = []) {
  return `<h2>${h(part.title)}</h2>${(part.paragraphs || []).map((paragraph, index) => {
    let html = h(paragraph);
    for (const text of highlights) {
      const value = h(text);
      const offset = html.indexOf(value);
      if (offset !== -1) {
        html = html.slice(0, offset) + '<mark>' + value + '</mark>' + html.slice(offset + value.length);
        break;
      }
    }
    return `<p id="evidence-${index}" tabindex="-1">${html}</p>`;
  }).join('')}${part.material || ''}`;
}

function renderReview(root, exam, attempt, state, start, userId) {
  const back = attempt.mockId ? link(`/academic/mock/${attempt.mockId}`, '← Full Mock', 'ghost') :
    link(`/academic/skill/${exam.skill}/history`, '← Lịch sử', 'ghost');
  if (['writing', 'speaking'].includes(exam.skill)) {
    root.innerHTML = `${back}
      <h1>${h(exam.title)}</h1><p>${exam.skill === 'writing' ? 'Bài viết' : 'Phiên nói'} đã lưu · Dữ liệu demo</p><div class="academic-review" data-productive-result></div>`;
    const render = exam.skill === 'writing' ? renderWritingReview : renderSpeakingReview;
    return render(root, exam, attempt, state, start, userId);
  }
  const parts = selectParts(exam, attempt);
  root.innerHTML = `${back}
    <h1>${h(exam.title)}</h1><p>${score(attempt.result)} · Dữ liệu demo</p>
    ${attempt.result.incomplete ? '<p>Phiên kết thúc khi audio bị gián đoạn. Kết quả này chưa đủ điều kiện tính Overall.</p>' : ''}
    ${exam.audio ? reviewAudio(exam) + '<p role="status" data-review-audio-status></p>' : ''}
    <form class="academic-actions" data-dictionary><label>Tra từ <input class="input" name="word" required maxlength="100"></label>
      <button class="btn btn-secondary btn-sm">Tra nghĩa</button><span role="status"></span></form>
    <div class="academic-review">${parts.map((part, index) => `<section class="card">
      <h2>${h(part.title)}</h2>
      ${exam.skill === 'reading' ? `<details id="review-passage-${index}"><summary>Xem bài đọc</summary>${renderPassage(part).replaceAll('id="evidence-', `id="part-${index}-evidence-`)}</details>` : part.material || ''}
      ${questions(part).map(({ n, block }) => {
        const item = attempt.result.items.find(item => item.n === n);
        const evidence = block.evidence[n];
        return `<article class="academic-review-item"><h3>${n}. ${h(block.config.question_texts[n])}</h3>
          <p>${item.correct ? 'Đúng' : 'Sai'} · Bài làm: ${h(String(attempt.answers[n] || 'Bỏ trống'))} · Đáp án: ${h([block.answers[n]].flat().join(' / '))}</p>
          ${attempt.notes[n] ? `<p>Ghi chú: ${h(attempt.notes[n])}</p>` : ''}
          ${!item.correct ? `<button data-train-error="${n}" class="btn btn-secondary btn-sm">Luyện lỗi này</button>` : ''}
          ${(exam.skill === 'reading' && Number.isInteger(evidence)) || exam.audio ? `<details>
             <summary>Lưu từ hoặc paraphrase</summary>
             <form class="academic-actions" data-vocabulary="${n}">
               <label>Từ/Cụm từ <input class="input" required name="phrase" maxlength="160"></label>
               <label>Paraphrase <input class="input" name="paraphrase" maxlength="300"></label>
               <button class="btn btn-secondary btn-sm">Lưu và lên lịch ôn</button><span role="status"></span>
             </form></details>` : ''}
          ${exam.audio ? `<details><summary>Transcript câu ${n}</summary><p>${h(evidence.text)}</p></details>
             <button class="btn btn-secondary btn-sm" data-cue="${evidence.start}:${evidence.end}">Nghe đoạn ${timeLabel(evidence.start * 1000)}</button>
             ${!item.correct ? `<button class="btn btn-ghost btn-sm" data-listening-drill="${n}">Dictation / Shadowing</button>` : ''}` :
          !item.correct ? Number.isInteger(evidence) ?
            `<button class="btn btn-secondary btn-sm" data-evidence="${index}:${evidence}">Đến đoạn bằng chứng</button>` :
            `<p>${h(evidence)}</p>` : ''}
        </article>`;
      }).join('')}
    </section>`).join('')}</div>`;
  root.querySelector('[data-dictionary]').onsubmit = async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const status = form.querySelector('[role="status"]');
    const word = String(new FormData(form).get('word')).trim();
    if (!word) return;
    status.textContent = 'Đang tra…';
    try {
      const result = await lookupWord(word);
      status.textContent = result?.meaning_vi || result?.definition || 'Chưa tìm thấy nghĩa.';
    } catch {
      status.textContent = 'Không kết nối được từ điển.';
    }
  };
  root.querySelectorAll('[data-train-error]').forEach(button => button.onclick = async () => {
    const n = Number(button.dataset.trainError);
    button.disabled = true;
    try {
      await store.saveError(userId, attempt, n);
      if (root.isConnected) await start(exam, 'practice', `question-${n}`, { previous: attempt.id });
    } catch (error) {
      button.disabled = false;
      button.textContent = error.message;
    }
  });
  root.querySelectorAll('[data-vocabulary]').forEach(form => form.onsubmit = async event => {
    event.preventDefault();
    const n = Number(form.dataset.vocabulary);
    const part = parts.find(part => questions(part).some(item => item.n === n));
    const { block } = questions(part).find(item => item.n === n);
    const evidence = block.evidence[n];
    const input = new FormData(form);
    const phrase = String(input.get('phrase')).trim();
    if (!phrase) return;
    const status = form.querySelector('[role="status"]');
    try {
      await store.saveVocabulary(userId, { attemptId: attempt.id, question: n, phrase,
        paraphrase: String(input.get('paraphrase')).trim(),
        original: exam.audio ? evidence.text : part.paragraphs[evidence] });
      form.reset();
      status.textContent = 'Đã lưu vào sổ ôn';
    } catch (error) {
      status.textContent = error.message;
    }
  });
  root.querySelectorAll('[data-cue]').forEach(button => button.onclick = () => playCue(root, ...button.dataset.cue.split(':').map(Number)));
  const drillCleanups = [];
  root.querySelectorAll('[data-listening-drill]').forEach(button => button.onclick = () => {
    const n = Number(button.dataset.listeningDrill);
    const { block } = parts.flatMap(questions).find(item => item.n === n);
    const cue = block.evidence[n];
    const drill = document.createElement('div');
    drill.innerHTML = `<label>Dictation <textarea class="input" spellcheck="false"></textarea></label>
      <button class="btn btn-secondary btn-sm" data-compare>So với transcript</button>
      <p data-drill-result></p>
      <p>Shadowing · phát đoạn trên và nói theo.</p>
      <div data-shadow-recorder>${renderAudioRecorder()}</div>`;
    button.replaceWith(drill);
    drill.querySelector('[data-compare]').onclick = () => {
      const normalize = text => text.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim().replace(/\s+/g, ' ');
      const match = normalize(drill.querySelector('textarea').value) === normalize(cue.text);
      drill.querySelector('[data-drill-result]').textContent = (match ? 'Khớp. ' : 'So sánh bản chép. ') + cue.text;
    };
    drillCleanups.push(setupAudioRecorder(drill.querySelector('[data-shadow-recorder]'), () => {}));
    drill.querySelector('textarea').focus();
  });
  root.querySelectorAll('[data-evidence]').forEach(button => button.onclick = () => {
    const [part, paragraph] = button.dataset.evidence.split(':');
    root.querySelector(`#review-passage-${part}`).open = true;
    const target = root.querySelector(`#part-${part}-evidence-${paragraph}`);
    target.focus();
    target.scrollIntoView({ block: 'center' });
  });
  return () => {
    root.querySelector('[data-review-audio]')?.pause();
    drillCleanups.forEach(dispose => dispose());
  };
}

function renderRoom(root, exam, attempt, userId) {
  const parts = selectParts(exam, attempt);
  const list = parts.flatMap(questions);
  const mode = modes[attempt.mode];
  const destination = saved => saved.mockId && exam.skill !== 'writing' ? `/academic/mock/${saved.mockId}` :
    `/academic/results/${saved.id}`;
  let partIndex = Math.min(attempt.position.part || 0, parts.length - 1);
  let active = attempt.position.question || list[0]?.n;
  let submitting = false;
  let media;
  let pending = Promise.resolve();
  let saving = false;
  let capturedAt = Date.now();
  let saveFailed = false;
  let nextRetry = 0;
  let disposed = false;
  const draft = { answers: {}, notes: {}, marks: {}, highlights: {}, position: { scroll: {} } };
  const channel = new BroadcastChannel(`academic-${userId}-${attempt.id}`);
  channel.onmessage = ({ data }) => {
    if (data === 'submitted') navigateTo(destination(attempt));
  };
  const status = () => root.querySelector('[data-sync]');

  const canEdit = () => !submitting && (!attempt.deadline || Date.now() < attempt.deadline);
  const fields = ['answers', 'notes', 'marks', 'highlights'];
  const hasDraft = () => fields.some(field => Object.keys(draft[field]).length) ||
    draft.position.part != null || Object.keys(draft.position.scroll).length > 0;

  function save(field, key, value) {
    capturedAt = Date.now();
    draft[field][key] = value;
    flush();
  }

  function flush() {
    if (saving || !hasDraft()) return;
    const timestamp = capturedAt;
    const patch = structuredClone(draft);
    for (const field of fields) draft[field] = {};
    draft.position = { scroll: {} };
    saving = true;

    pending = (async () => {
      if (status()) status().textContent = 'Đang lưu…';
      try {
        const saved = await store.update(userId, attempt.id, current => {
          for (const field of fields) Object.assign(current[field], patch[field]);
          const { scroll, ...position } = patch.position;
          Object.assign(current.position, position, { scroll: { ...current.position.scroll, ...scroll } });
        }, { capturedAt: timestamp });
        saveFailed = false;
        if (saved?.result && !disposed) navigateTo(destination(saved));
      } catch {
        for (const field of fields) draft[field] = { ...patch[field], ...draft[field] };
        draft.position = { ...patch.position, ...draft.position, scroll: { ...patch.position.scroll, ...draft.position.scroll } };
        saveFailed = true;
        nextRetry = Date.now() + 2000;
      } finally {
        saving = false;
        if (status() && !disposed) status().textContent = saveFailed ? 'Lỗi lưu · sẽ thử lại' : hasDraft() ? 'Đang lưu…' : 'Đã lưu';
        if (!saveFailed) flush();
      }
    })();
  }

  async function submit(automatic = false, forceIncomplete = false) {
    if (submitting || disposed) return;
    const missing = list.some(({ n }) => !answered(attempt.answers[n]));
    if (!automatic && missing && !window.confirm('Vẫn còn câu hoặc task trống. Nộp bài?')) return;
    submitting = true;
    root.querySelector('[data-submit]').disabled = true;
    questionPane.inert = true;
    do {
      flush();
      await pending;
    } while (!saveFailed && (saving || hasDraft()));
    try {
      if (saveFailed) throw new Error('Chưa lưu xong bài. Đang thử lại.');
      const incomplete = Boolean(forceIncomplete || media?.incomplete());
      const saved = await store.submit(userId, attempt.id, current => ({
        ...(exam.skill === 'writing' ? { band: null } : gradeObjective(parts, current.answers, exam.skill, !attempt.selection && !incomplete)),
        incomplete
      }));
      if (!disposed) {
        channel.postMessage('submitted');
        navigateTo(destination(saved));
      }
    } catch (error) {
      nextRetry = Date.now() + 2500;
      if (status()) status().textContent = error.message;
      submitting = false;
      questionPane.inert = !canEdit();
      const button = root.querySelector('[data-submit]');
      if (button) button.disabled = false;
    }
  }

  root.classList.add('academic-room');
  root.innerHTML = `<header class="academic-bar">${link('/academic', '← Rời phòng', 'ghost')}
    <strong>${h(exam.title)}</strong><span>${mode.label}</span>
    <span class="academic-clock" data-clock role="timer"></span>
    <span data-sync role="status">Đã lưu</span>
    <button class="btn btn-primary" data-submit>Nộp bài</button>
  </header><div data-room-extra></div>
  <div class="academic-workspace"><section class="academic-pane" data-material></section>
    <section class="academic-pane academic-questions" data-questions></section></div>
  <footer class="academic-footer">
    <nav aria-label="Các phần" data-parts></nav><nav aria-label="Câu hỏi" data-numbers></nav>
    <div class="academic-actions"><button class="btn btn-secondary btn-sm" data-mark>Đánh dấu câu</button>
    <span data-progress></span></div>
  </footer>`;
  media = exam.audio && setupListening(root, exam, attempt, () => void submit(true, true));
  const material = root.querySelector('[data-material]');
  const questionPane = root.querySelector('[data-questions]');
  let scrollSave;
  let renderedPart;
  let pane;
  function setPosition() {
    attempt.position.part = partIndex;
    attempt.position.question = active;
    draft.position.part = partIndex;
    draft.position.question = active;
    flush();
  }

  function rememberScroll() {
    if (renderedPart == null || disposed) return;
    const scroll = [material.scrollTop, questionPane.scrollTop];
    attempt.position.scroll ||= {};
    attempt.position.scroll[renderedPart] = scroll;
    draft.position.scroll[renderedPart] = scroll;
  }

  function updateNavigation() {
    root.querySelector('[data-parts]').innerHTML = parts.map((part, index) =>
      `<button type="button" data-part="${index}" aria-pressed="${index === partIndex}">${exam.skill === 'writing' ? 'Task ' + part.task : (exam.skill === 'reading' ? 'Passage ' : 'Part ') + (exam.skill === 'listening' ? part.start / 420 + 1 : index + 1)}</button>`).join('');
    root.querySelector('[data-numbers]').innerHTML = questions(parts[partIndex]).map(({ n }) =>
      `<button type="button" data-number="${n}" class="${answered(attempt.answers[n]) ? 'is-answered' : ''} ${attempt.marks[n] ? 'is-marked' : ''}"
        aria-current="${n === active ? 'true' : 'false'}" aria-label="Câu ${n}, ${answered(attempt.answers[n]) ? 'đã trả lời' : 'còn trống'}${attempt.marks[n] ? ', đã đánh dấu' : ''}">${n}</button>`).join('');
    const mark = root.querySelector('[data-mark]');
    mark.setAttribute('aria-pressed', String(Boolean(attempt.marks[active])));
    mark.textContent = attempt.marks[active] ? 'Bỏ đánh dấu' : 'Đánh dấu câu';
    root.querySelector('[data-progress]').textContent = `${list.filter(({ n }) => answered(attempt.answers[n])).length}/${list.length} đã trả lời`;
  }

  function renderPart() {
    renderedPart = partIndex;
    const part = parts[partIndex];
    const cue = attempt.selection?.startsWith('question-') ? part.blocks[0].evidence[part.blocks[0].question_start] : null;
    media?.select(cue && exam.audio ? { start: cue.start, end: cue.end } : part);
    material.innerHTML = renderPassage(part, attempt.highlights[partIndex]) + (exam.skill === 'reading' ?
      '<button class="btn btn-secondary btn-sm" data-highlight>Highlight đoạn đã chọn</button>' : '') +
      (exam.audio && mode.aids ? `<details><summary>Transcript luyện tập</summary>
        ${questions(part).map(({ n, block }) => `<p>${n}. ${h(block.evidence[n].text)}</p>`).join('')}</details>` : '');
    questionPane.innerHTML = `<div>${part.blocks.map(block => renderQuestionBlock(block, {
      userAnswers: attempt.answers, showTips: mode.aids, examMode: !mode.aids
    })).join('')}</div>`;
    pane = questionPane.firstElementChild;
    pane.querySelectorAll('.question-item[data-qnum]').forEach(item => { item.tabIndex = -1; });
    pane.querySelectorAll('.q-note').forEach(note => { note.value = attempt.notes[note.dataset.qnum] || ''; });
    setupQuestionBlockEvents(pane, {
      onAnswerChange(n, value) {
        if (!canEdit()) return;
        active = Number(n);
        attempt.answers[n] = value;
        draft.position.part = partIndex;
        draft.position.question = active;
        save('answers', n, value);
        updateNavigation();
      },
      onNoteChange(n, value) {
        if (!canEdit()) return;
        attempt.notes[n] = value;
        save('notes', n, value);
      }
    });
    const [left, right] = attempt.position.scroll?.[partIndex] || [0, 0];
    material.scrollTop = left;
    questionPane.scrollTop = right;
    updateNavigation();
  }

  function goTo(n) {
    const index = parts.findIndex(part => questions(part).some(item => item.n === n));
    if (index === -1) return;
    active = n;
    if (partIndex !== index) {
      rememberScroll();
      partIndex = index;
      renderPart();
    }
    setPosition();
    updateNavigation();
    const target = pane.querySelector(`.question-item[data-qnum="${n}"]`);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'nearest' });
  }

  root.onclick = event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.hasAttribute('data-submit')) void submit();
    if (button.hasAttribute('data-part')) {
      rememberScroll();
      partIndex = Number(button.dataset.part);
      active = questions(parts[partIndex])[0]?.n;
      setPosition();
      renderPart();
      root.querySelector(`[data-part="${partIndex}"]`).focus();
    }
    if (button.hasAttribute('data-number')) goTo(Number(button.dataset.number));
    if (button.hasAttribute('data-mark') && active && canEdit()) {
      attempt.marks[active] = !attempt.marks[active];
      save('marks', active, attempt.marks[active]);
      updateNavigation();
    }
    if (button.hasAttribute('data-highlight') && canEdit()) {
      const selection = window.getSelection();
      const text = selection?.toString().trim();
      if (!text || !material.contains(selection.anchorNode) || !material.contains(selection.focusNode)) return;
      attempt.highlights[partIndex] = [...new Set([...(attempt.highlights[partIndex] || []), text])];
      save('highlights', partIndex, attempt.highlights[partIndex]);
      rememberScroll();
      renderPart();
      root.querySelector('[data-highlight]').focus();
    }
  };
  root.onkeydown = event => {
    const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!event.altKey || !direction) return;
    event.preventDefault();
    const next = list[list.findIndex(item => item.n === active) + direction];
    if (next) goTo(next.n);
  };
  for (const element of [material, questionPane]) element.onscroll = () => {
    rememberScroll();
    clearTimeout(scrollSave);
    scrollSave = setTimeout(flush, 200);
  };
  renderPart();

  function tick() {
    media?.tick();
    const clock = root.querySelector('[data-clock]');
    if (attempt.deadline) {
      const remaining = attempt.deadline - Date.now();
      clock.textContent = timeLabel(remaining);
      if (remaining <= 0) {
        questionPane.inert = true;
        if (Date.now() >= nextRetry) void submit(true);
      }
    } else clock.textContent = 'Không giới hạn';
    if (saveFailed && Date.now() >= nextRetry && !saving) flush();
  }
  const timer = setInterval(tick, 250);
  tick();
  return () => {
    clearInterval(timer);
    clearTimeout(scrollSave);
    flush();
    disposed = true;
    media?.dispose();
    channel.close();
  };
}

export function renderAcademic(container, params = {}) {
  const userId = getCurrentUser().id;
  const root = document.createElement('div');
  root.className = 'academic';
  root.innerHTML = '<p role="status">Đang tải…</p>';
  container.replaceChildren(root);
  let clean;
  let starting = false;
  let alive = true;
  const isActive = () => alive && root.isConnected;
  const fail = error => {
    if (!isActive()) return;
    root.innerHTML = `<p role="alert">${h(error.message)}</p>${link('/academic', 'Về IELTS Academic')}`;
  };
  const start = async (exam, mode, selection, options = {}) => {
    if (starting) return;
    starting = true;
    try {
      const volume = root.querySelector('[data-sound-check]')?.volume;
      const attempt = await store.start(userId, exam, mode, { ...options, selection, volume });
      if (isActive()) navigateTo(attemptPath(attempt));
    } catch (error) {
      fail(error);
    } finally {
      starting = false;
    }
  };
  const redrawProgress = () => store.read(userId).then(state => {
    if (isActive()) renderProgress(root, state, userId, start, redrawProgress);
  });
  store.read(userId).then(state => {
    if (!isActive()) return;
    if (params.skill && (!skills.includes(params.skill) || !['mock', 'practice', 'history'].includes(params.view))) {
      throw new Error('Không tìm thấy kỹ năng hoặc chế độ luyện.');
    }
    if (params.page === 'progress') return renderProgress(root, state, userId, start, redrawProgress);
    if (params.page === 'mock') return renderMock(root, state, params.id, start, userId);
    if (params.part) {
      const prior = state.attempts[params.id];
      if (prior?.skill !== 'speaking' || !prior.result || !['1', '2', '3'].includes(params.part)) throw new Error('Không tìm thấy part để luyện lại.');
      root.innerHTML = `${link(attemptPath(prior), '← Bản ghi trước', 'ghost')}<section class="card">
        <h1>Luyện lại Part ${params.part}</h1>${micCheck}
        <button class="btn btn-primary" data-start>Bắt đầu</button></section>`;
      bindMicCheck(root);
      root.querySelector('[data-start]').onclick = () => start(academicExams.speaking, 'practice', params.part, { previous: prior.id });
      return;
    }
    if (!params.id) return renderLanding(root, state, params, start);
    const attempt = state.attempts[params.id];
    if (!attempt) throw new Error('Không tìm thấy lượt làm trên trình duyệt này.');
    const exam = academicExams[attempt.skill];
    if (attempt.result && attempt.mockId && ['reading', 'listening'].includes(attempt.skill)) {
      const mock = state.mocks[attempt.mockId];
      if (!state.attempts[mock?.sections.writing]?.result) {
        navigateTo(`/academic/mock/${attempt.mockId}`);
        return;
      }
    }
    if (attempt.result) clean = renderReview(root, exam, attempt, state, start, userId);
    else if (attempt.skill === 'speaking') clean = renderSpeakingRoom(root, exam, attempt, userId);
    else clean = renderRoom(root, exam, attempt, userId);
  }).catch(fail);
  return () => { alive = false; clean?.(); };
}
