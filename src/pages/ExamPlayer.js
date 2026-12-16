import { exerciseService } from '../services/exercise.service.js';
import { gradingEngine } from '../utils/grading.js';
import { getCurrentUser } from '../utils/supabase.js';
import { showToast } from '../components/Toast.js';
import { navigateTo } from '../router.js';
import { renderQuestionBlock, setupQuestionBlockEvents } from '../components/QuestionBlock.js';
import { escapeHtml } from '../utils/helpers.js';
import { answered, modes } from '../utils/academic.js';

export function renderExamPlayer(container, params) {
  const examId = params.id;
  const user = getCurrentUser();
  const assignmentId = params.assignmentId || null;

  let exam = null;
  let submission = null;
  let userAnswers = {}; // { questionNum: value }
  let userNotes = {};   // { questionNum: string }
  let timeLeft = 0;
  let timerInterval = null;
  let isSubmitting = false;
  let disposed = false;
  let deadline;
  let mediaCleanup;
  let saving = Promise.resolve();
  const draftTimers = new Map();
  let discardTimer;
  const formRoot = document.createElement('div');
  const mode = () => exam?.instructions === 'SELF_PRACTICE' ? modes.practice : modes.mock;

  function cacheKey() { return `exam_progress_${submission.id}`; }


  container.replaceChildren(formRoot);
  formRoot.innerHTML = '<div class="flex items-center justify-center h-screen"><div class="spinner"></div></div>';
  void load();

  async function load() {
    try {
      exam = await exerciseService.getExam(examId);
      if (disposed) return;
      if (!exam || exam.status !== 'published') throw new Error('Exam is unavailable.');
      submission = await exerciseService.startSubmission(examId, assignmentId);
      if (disposed) return;
      if (submission.status !== 'in_progress') return navigateTo(`/exam/results/${submission.id}`);
      const answers = await exerciseService.getAnswers(submission.id);
      if (disposed) return;
      for (const answer of answers) {
        userAnswers[answer.question_num] = answer.essay_text ?? answer.audio_url ?? answer.user_answers ?? answer.user_answer;
        userNotes[answer.question_num] = answer.student_notes || '';
      }
      try { Object.assign(userAnswers, JSON.parse(localStorage.getItem(cacheKey()) || '{}')); } catch {}
      try { Object.assign(userNotes, JSON.parse(localStorage.getItem(cacheKey() + '_notes') || '{}')); } catch {}
      deadline = submission.deadline_at ? Date.parse(submission.deadline_at) : null;
      timeLeft = deadline ? Math.max(0, Math.ceil((deadline - Date.now()) / 1000)) : 0;
      render();
      if (deadline) startTimer();
    } catch (error) {
      if (!disposed) formRoot.innerHTML = `<div class="card p-8" role="alert">${escapeHtml(error.message)}</div>`;
    }
  }

  function render() {
    const parser = new DOMParser();
    const doc = parser.parseFromString(exam.instructions || '', 'text/html');
    doc.body.querySelectorAll('script, iframe, object, embed, style, svg, math, form, meta, link').forEach(node => node.remove());
    doc.body.querySelectorAll('*').forEach(node => {
      for (const attr of [...node.attributes]) {
        if (attr.name.startsWith('on') || ['style', 'srcdoc', 'srcset'].includes(attr.name) ||
            (['href', 'src'].includes(attr.name) && !/^https?:\/\/|^\//i.test(attr.value))) node.removeAttribute(attr.name);
      }
    });
    let safeInstructions = doc.body.innerHTML;
    const title = escapeHtml(exam.title);
    const attachment = /^(https?:\/\/|\/)/i.test(exam.pdf_url || '') ? escapeHtml(exam.pdf_url) : '';
    
    // Auto-format legacy plain text exams to have proper HTML paragraphs
    if (safeInstructions && !safeInstructions.includes('<p') && !safeInstructions.includes('<br') && !safeInstructions.includes('<div') && !safeInstructions.includes('<h')) {
      safeInstructions = safeInstructions
        .split(/\n+/)
        .filter(p => p.trim())
        .map(p => `<p class="mb-5 text-justify" style="font-size:1.05rem; line-height:1.9; color: var(--color-text-primary);">${p}</p>`)
        .join('');
    }

    formRoot.classList.add('legacy-exam-room');
    formRoot.innerHTML = `
      <style>
         .question-nav-grid::-webkit-scrollbar { display: none; }
         .question-nav-grid { -ms-overflow-style: none; scrollbar-width: none; }
         .question-nav-grid button {
            width: 32px; height: 32px; flex-shrink: 0;
            border-radius: 8px; font-weight: 700; font-size: 11px;
            background: #ffffff; color: #64748b;
            border: 1.5px solid #e2e8f0; cursor: pointer;
            transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
            display: flex; align-items: center; justify-content: center;
         }
         .question-nav-grid button:hover { background: #f8fafc; border-color: #cbd5e1; }
         .question-nav-grid button.answered { background: #10b981; color: white; border-color: #10b981; }
         .question-nav-grid button.answered:hover { background: #059669; }
         .highlight-flash { animation: flashHighlight 1.5s ease-out; border: 2px solid #3b82f6 !important; }
         @keyframes flashHighlight { 0% { background-color: #eff6ff; } 100% { background-color: white; } }
         .reading-text { font-family: 'Inter', system-ui, -apple-system, sans-serif; line-height: 1.8; font-size: 1.05rem; text-align: justify; }
      </style>
      <div class="exam-player-container flex flex-col h-screen overflow-hidden bg-gray-50 relative">
        <!-- Header -->
        <header class="h-16 bg-white border-b px-6 flex items-center justify-between shadow-sm z-10">
          <div class="flex items-center gap-4">
            <button class="btn btn-ghost btn-sm" id="exit-btn">← Exit</button>
            <div class="h-8 w-px bg-gray-200"></div>
            <div>
              <div class="font-bold text-sm truncate max-w-xs">${title}</div>
              <div class="text-xxs text-muted uppercase font-black tracking-widest">${exam.module} Module</div>
            </div>
          </div>

          <div class="flex items-center gap-6">
            <div class="timer-box px-4 py-2 bg-blue-50 border border-blue-100 rounded-xl flex items-center gap-2">
              <span class="text-blue-500">⏱️</span>
              <span class="font-mono font-bold text-blue-700" id="timer-display">${deadline ? formatTime(timeLeft) : 'Practice'}</span>
            </div>
            <button class="btn btn-primary btn-sm px-6" id="submit-exam-btn">Submit Test</button>
          </div>
        </header>

        <!-- Main Content (Split Screen) -->
        <main class="flex-1 flex overflow-hidden">
          <!-- Left: PDF / Material -->
          <div class="w-3/5 flex-shrink-0 h-full border-r bg-gray-200 relative">
            ${attachment ? `
              ${exam.pdf_url.match(/\.(mp3|wav|m4a|ogg|webm)/i) || (exam.module === 'listening' && exam.instructions === 'SELF_PRACTICE') ? `
                <div class="p-12 h-full flex flex-col items-center justify-center bg-white">
                  <div class="text-6xl mb-6">🎧</div>
                  <h3 class="font-bold text-xl mb-4 text-slate-800">${title}</h3>
                  <p class="text-sm text-slate-500 mb-6 font-medium">Bấm play để nghe và điền đáp án bên phải.</p>
                  <audio src="${attachment}" controls class="w-full max-w-md shadow-sm" style="border-radius:12px;"></audio>
                </div>
              ` : `
                <iframe src="${attachment}" class="w-full h-full border-0" id="pdf-viewer"></iframe>
              `}
            ` : `
              <div class="p-12 h-full overflow-auto bg-white prose max-w-none">
                 <h1 class="text-3xl font-bold mb-6">${title}</h1>
                 <div class="text-gray-700 leading-relaxed reading-text" id="reading-passage">${safeInstructions || 'Follow the instructions on the right to complete the exam.'}</div>
              </div>
            `}
          </div>

          <!-- Right: Questions -->
          <div class="w-2/5 flex-shrink-0 h-full overflow-y-auto p-10 bg-gray-50/50" id="questions-pane" style="position:relative;">
            ${exam.question_blocks.sort((a,b) => a.block_order - b.block_order).map(block => 
              renderQuestionBlock(block, { userAnswers, showTips: mode().aids, examMode: !mode().aids })
            ).join('')}
            
            <div class="mt-10 p-12 text-center bg-white rounded-3xl border-2 border-dashed border-gray-200">
               <div class="text-4xl mb-4">🏁</div>
               <h3 class="font-bold text-xl mb-2">End of Test</h3>
               <p class="text-muted mb-6">Make sure to check all your answers before submitting.</p>
               <button class="btn btn-primary btn-lg px-12" onclick="document.getElementById('submit-exam-btn').click()">Review & Submit</button>
            </div>
          </div>
        </main>

        <!-- Bottom Grid Navigation Bar -->
        <footer class="h-14 bg-white border-t px-6 flex items-center gap-4 z-20 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)]">
          <div class="text-xxs font-black text-slate-400 uppercase tracking-wider">Direct navigation</div>
          <div class="flex-1 overflow-x-auto flex items-center gap-2 question-nav-grid py-2">
             ${exam.question_blocks.sort((a,b) => a.block_order - b.block_order).map((block, idx) => {
                const totalInBlock = block.question_end - block.question_start + 1;
                const answeredInBlock = Object.keys(userAnswers).filter(k => parseInt(k) >= block.question_start && parseInt(k) <= block.question_end).length;
                const isAllAnswered = answeredInBlock === totalInBlock;
                return `
                  <button class="px-3 py-1.5 rounded-xl text-xs font-bold transition-all border ${isAllAnswered ? 'bg-green-100 text-green-800 border-green-200' : 'bg-white text-slate-600 border-slate-200'} hover:bg-slate-50 flex items-center gap-1 shadow-sm" data-nav-block="${block.question_start}">
                    <span class="text-xxs opacity-60">Block ${idx + 1}:</span> Q${block.question_start}-${block.question_end} 
                    <span class="badge ${isAllAnswered ? 'bg-green-200' : 'bg-slate-100'} text-xxs px-1.5 py-0.5 rounded-md" id="nav-block-count-${block.question_start}">${answeredInBlock}/${totalInBlock}</span>
                  </button>
                `;
             }).join('')}
          </div>
          <div class="h-6 w-px bg-slate-200"></div>
          <div class="flex items-center gap-2 text-xs font-bold text-slate-500">
             <span>Progress:</span>
             <span class="bg-slate-100 px-2 py-0.5 rounded-md text-slate-800" id="progress-text">${Object.keys(userAnswers).length} / ${exam.total_questions}</span>
          </div>
          <div class="h-6 w-px bg-slate-200"></div>
          <div class="flex items-center gap-1.5 text-xxs font-bold text-slate-400">
             <span id="save-status">Auto-Saved</span>
             <div class="h-1.5 w-1.5 rounded-full bg-green-500"></div>
          </div>
        </footer>
      </div>
    `;

    setupEvents();
  }

  function setupEvents() {
    document.getElementById('exit-btn')?.addEventListener('click', () => {
      if (confirm('Are you sure you want to exit? Your progress is saved.')) {
        if (user.role === 'teacher') navigateTo('/classes');
        else navigateTo(assignmentId ? '/my-assignments' : '/practice-mode');
      }
    });

    document.getElementById('submit-exam-btn')?.addEventListener('click', () => void handleSubmit());
    formRoot.querySelectorAll('.q-note').forEach(note => { note.value = userNotes[note.dataset.qnum] || ''; });

    // Question Block Event Delegation
    mediaCleanup = setupQuestionBlockEvents(document.getElementById('questions-pane'), {
      onAnswerChange: (qNum, value) => handleAnswerChange(qNum, value),
      onNoteChange: (qNum, value) => handleNoteChange(qNum, value)
    });

    // Footer Navigation Click Listeners (Block-based)
    document.querySelectorAll('[data-nav-block]').forEach(btn => {
       btn.addEventListener('click', () => {
          const qNum = btn.dataset.navBlock;
          const target = container.querySelector(`[data-qnum="${qNum}"]`);
          if (target) {
             target.scrollIntoView({ behavior: 'smooth', block: 'center' });
             target.classList.add('highlight-flash');
             setTimeout(() => target.classList.remove('highlight-flash'), 1500);
          }
       });
    });

    // Highlighting Logic for Reading Passage
    const passageEl = document.getElementById('reading-passage');
    if (passageEl) {
      passageEl.addEventListener('mouseup', () => {
        const selection = window.getSelection();
        const text = selection.toString().trim();
        if (text.length > 0) {
          const range = selection.getRangeAt(0);
          const mark = document.createElement('mark');
          mark.className = 'bg-yellow-200 px-0.5 rounded shadow-sm';
          try {
            range.surroundContents(mark);
          } catch (err) {
            console.warn('Highlight failed for items crossing nodes:', err);
          }
          selection.removeAllRanges(); // Clear selection
        }
      });
    }
  }

  function handleNoteChange(qNum, value) {
    if (isSubmitting || (deadline && Date.now() >= deadline)) return;
    userNotes[qNum] = value;
    cache('_notes', userNotes);
    scheduleDraft(qNum);
  }

  function handleAnswerChange(qNum, value) {
    if (isSubmitting || (deadline && Date.now() >= deadline)) return;
    userAnswers[qNum] = value;
    const countContainer = document.getElementById('progress-text');
    const count = Object.values(userAnswers).filter(answered).length;
    if (countContainer) countContainer.textContent = `${count} / ${exam.total_questions}`;
    
    cache('', Object.fromEntries(Object.entries(userAnswers).filter(([, item]) => !(item instanceof Blob))));
    if (value instanceof Blob) saveAnswerToDb(qNum);
    else scheduleDraft(qNum);

    // UI Feedback for answered question
    const qEl = document.querySelector(`[data-qnum="${qNum}"]`);
    if (qEl) qEl.classList.add('answered');

    // Update Block Badge in Footer
    const block = exam.question_blocks.find(b => parseInt(qNum) >= b.question_start && parseInt(qNum) <= b.question_end);
    if (block) {
       const totalInBlock = block.question_end - block.question_start + 1;
       const answeredInBlock = Object.keys(userAnswers).filter(k => parseInt(k) >= block.question_start && parseInt(k) <= block.question_end).length;
       
       const badge = document.getElementById(`nav-block-count-${block.question_start}`);
       const btn = document.querySelector(`[data-nav-block="${block.question_start}"]`);
       
       if (badge) {
          badge.textContent = `${answeredInBlock}/${totalInBlock}`;
          if (answeredInBlock === totalInBlock) {
             badge.className = 'badge bg-green-200 text-xxs px-1.5 py-0.5 rounded-md';
             if (btn) btn.className = 'px-3 py-1.5 rounded-xl text-xs font-bold transition-all border bg-green-100 text-green-800 border-green-200 hover:bg-slate-50 flex items-center gap-1 shadow-sm';
          } else {
             badge.className = 'badge bg-slate-100 text-xxs px-1.5 py-0.5 rounded-md';
             if (btn) btn.className = 'px-3 py-1.5 rounded-xl text-xs font-bold transition-all border bg-white text-slate-600 border-slate-200 hover:bg-slate-50 flex items-center gap-1 shadow-sm';
          }
       }
    }
    
  }

  function makeAnswer(block, number, value) {
    const base = { question_num: Number(number), block_id: block.id, student_notes: userNotes[number] || '' };
    if (block.block_type.startsWith('writing')) return { ...base, essay_text: value || null };
    if (block.block_type.startsWith('speaking')) return { ...base, audio_url: value || null };
    if (Array.isArray(value)) return { ...base, user_answers: value };
    return { ...base, user_answer: value ?? null };
  }

  function cache(suffix, values) {
    try { localStorage.setItem(cacheKey() + suffix, JSON.stringify(values)); } catch {}
  }

  function scheduleDraft(qNum) {
    formRoot.querySelector('#save-status').textContent = 'Saving…';
    clearTimeout(draftTimers.get(qNum));
    draftTimers.set(qNum, setTimeout(() => {
      draftTimers.delete(qNum);
      saveAnswerToDb(qNum);
    }, 300));
  }

  function flushDrafts() {
    for (const [qNum, timer] of draftTimers) {
      clearTimeout(timer);
      saveAnswerToDb(qNum);
    }
    draftTimers.clear();
  }

  function saveAnswerToDb(qNum) {
    const block = exam.question_blocks.find(b => qNum >= b.question_start && qNum <= b.question_end);
    const value = userAnswers[qNum];
    const note = userNotes[qNum];
    const status = formRoot.querySelector('#save-status');
    status.textContent = 'Saving…';
    saving = saving.then(async () => {
      try {
        const stored = value instanceof Blob ? await exerciseService.uploadAudio(submission.id, qNum, value) : value;
        if (value instanceof Blob && userAnswers[qNum] === value) userAnswers[qNum] = stored;
        const answer = { ...makeAnswer(block, qNum, stored), student_notes: note || '' };
        await exerciseService.saveDraft(submission.id, answer);
        if (!disposed) status.textContent = 'Saved';
      } catch {
        if (!disposed) status.textContent = 'Sync failed · retry on submit';
      }
    });
  }

  function startTimer() {
    function tick() {
      timeLeft = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      const display = formRoot.querySelector('#timer-display');
      if (display) display.textContent = formatTime(timeLeft);
      if (!timeLeft) {
        formRoot.querySelector('#questions-pane').inert = true;
        void handleSubmit(true);
      }
    }
    timerInterval = setInterval(tick, 1000);
    tick();
  }

  function formatTime(seconds) {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return `${h > 0 ? h + ':' : ''}${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }

  async function handleSubmit(automatic = false) {
    if (isSubmitting || disposed || discardTimer) return;
    const hasAnswer = value => value instanceof Blob || answered(value);
    const unanswered = exam.total_questions - Object.values(userAnswers).filter(hasAnswer).length;
    if (!automatic && unanswered > 0 && !confirm(`You have ${unanswered} unanswered questions. Submit anyway?`)) return;
    isSubmitting = true;
    const button = formRoot.querySelector('#submit-exam-btn');
    const pane = formRoot.querySelector('#questions-pane');
    button.disabled = true;
    pane.inert = true;
    button.textContent = 'Submitting…';
    try {
      flushDrafts();
      await saving;
      const records = [];
      let raw = 0;
      const objective = ['reading', 'listening'].includes(exam.module) && exam.instructions !== 'SELF_PRACTICE';
      for (const block of exam.question_blocks) {
        for (let n = block.question_start; n <= block.question_end; n++) {
          const value = userAnswers[n];
          const stored = value instanceof Blob ? await exerciseService.uploadAudio(submission.id, n, value) : value;
          const answer = makeAnswer(block, n, stored);
          if (objective && block.answers?.[n] != null) {
            answer.is_correct = gradingEngine.grade(value, block.answers?.[n], block.block_type, block.config);
            if (answer.is_correct) raw++;
          }
          records.push(answer);
        }
      }
      const scores = { raw: objective ? raw : null, total: objective ? records.length : null,
        band: objective && records.every(record => typeof record.is_correct === 'boolean') ?
          gradingEngine.calculateBand(raw, records.length, exam.module) : null };
      await exerciseService.finalizeSubmission(submission.id, records, scores);
      localStorage.removeItem(cacheKey());
      localStorage.removeItem(cacheKey() + '_notes');
      if (!disposed) navigateTo(`/exam/results/${submission.id}`);
    } catch (error) {
      if (disposed) return;
      showToast(error.message, 'error');
      isSubmitting = false;
      button.disabled = false;
      pane.inert = !!deadline && Date.now() >= deadline;
      button.textContent = 'Retry Submit';
      discardTimer = setTimeout(() => { discardTimer = undefined; }, 3000);
    }
  }

  return () => {
    flushDrafts();
    disposed = true;
    clearInterval(timerInterval);
    clearTimeout(discardTimer);
    mediaCleanup?.();
  };
}
