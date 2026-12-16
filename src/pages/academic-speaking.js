import { openMicrophone, startAudioCapture } from '../components/AudioRecorder.js';
import { speakingTurns } from '../data/academic/speaking.js';
import { academicService as store } from '../services/academic.service.js';
import { requestFeedback } from '../services/academic-grading.service.js';
import { chooseFollowUp, gradeAcademicSpeaking } from '../services/academic-speaking.service.js';
import { ttsService } from '../services/tts.service.js';
import { timeLabel } from '../utils/academic.js';
import { escapeHtml as h } from '../utils/helpers.js';
import { navigateTo } from '../router.js';

export const micCheck = `<div class="academic-actions">
  <button class="btn btn-secondary" data-mic-check>Kiểm tra micro</button><span role="status" data-mic-status></span>
</div>`;

export function bindMicCheck(root) {
  const check = root.querySelector('[data-mic-check]');
  if (!check) return;
  const starts = [...root.querySelectorAll('[data-start]')];
  starts.forEach(button => { button.disabled = true; });
  check.onclick = async () => {
    check.disabled = true;
    const status = root.querySelector('[data-mic-status]');
    try {
      const stream = await openMicrophone();
      const available = stream.getAudioTracks().some(track => track.readyState === 'live');
      stream.getTracks().forEach(track => track.stop());
      if (!available) throw new Error('Micro chưa sẵn sàng.');
      starts.forEach(button => { button.disabled = false; });
      status.textContent = 'Đã truy cập được micro.';
    } catch (error) {
      starts.forEach(button => { button.disabled = true; });
      status.textContent = 'Không truy cập được micro. Kiểm tra quyền và thử lại. ' + error.message;
    } finally {
      check.disabled = false;
    }
  };
}

export function renderSpeakingRoom(root, exam, initial, userId) {
  const turns = speakingTurns(exam, initial.selection);
  let attempt = initial;
  let current = attempt.position.turn || 0;
  let recording;
  let captured;
  let recordingAt;
  let stopAt;
  let working = false;
  let disposed = false;
  let submitting = false;
  let retryAt = 0;
  let noteSave = Promise.resolve();
  let statusText = attempt.position.recordingAt ?
    'Bản ghi đang dở đã gián đoạn. Bắt đầu lại lượt này hoặc nộp phần đã lưu.' : '';

  const roomChannel = new BroadcastChannel(`academic-${userId}-${attempt.id}`);
  roomChannel.onmessage = ({ data }) => {
    if (data === 'submitted') navigateTo(`/academic/results/${attempt.id}`);
  };
  const save = async (mutate, options) => {
    const saved = await store.update(userId, attempt.id, mutate, options);
    attempt = saved;
    current = saved.position.turn || 0;
    if (saved.result && !disposed) navigateTo(`/academic/results/${saved.id}`);
    return saved;
  };

  root.classList.add('academic-room');
  root.innerHTML = `<header class="academic-bar">
    <a class="btn btn-ghost" href="#/academic">← Rời phòng</a>
    <strong>${h(exam.title)}</strong><span>${attempt.mode === 'mock' ? 'Thi thử' : 'Luyện tập'}</span>
    <span data-clock class="academic-clock" role="timer"></span>
    <button class="btn btn-primary" data-submit>Nộp phiên</button>
  </header><div></div><main class="academic-speaking script-surface" data-turn></main>
  <footer class="academic-footer"><span data-turn-progress></span><span role="status" data-speaking-status></span></footer>`;
  const pane = root.querySelector('[data-turn]');
  const status = root.querySelector('[data-speaking-status]');
  const showStatus = text => { statusText = text; status.textContent = text; };
  const isExpired = () => attempt.deadline && Date.now() >= attempt.deadline;

  function render() {
    if (disposed) return;
    const turn = turns[current];
    const prompt = attempt.position.prompts?.[current] || turn?.text;
    const prepUntil = attempt.position.prepareUntil;
    const live = recording && !captured;
    const prepared = !turn?.prepare || (prepUntil && Date.now() >= prepUntil);
    root.querySelector('[data-turn-progress]').textContent = `${Object.keys(attempt.recordings).length}/${turns.length} lượt đã lưu`;
    status.textContent = statusText;
    pane.innerHTML = !turn ? '<h2>Đã hoàn tất các lượt hỏi đáp</h2><button class="btn btn-primary" data-finish>Nộp phiên</button>' : `
      <p>Part ${turn.part} · Lượt ${current + 1}/${turns.length}</p>
      <h2>${h(turn.title)}</h2>
      ${turn.prepare && !prepUntil ? '<button class="btn btn-primary" data-prepare>Mở cue card</button>' : `
        <div class="card"><h3>${h(prompt)}</h3>
          ${turn.points ? `<ul>${turn.points.map(point => `<li>${h(point)}</li>`).join('')}</ul>` : ''}
          ${turn.prepare ? `<label>Ghi chú chuẩn bị <textarea class="input" spellcheck="false" data-cue-notes>${h(attempt.notes[current] || '')}</textarea></label>` : ''}
        </div>
        <div class="academic-actions">
          ${!live && !captured ? '<button class="btn btn-secondary" data-ask>Nghe câu hỏi</button>' : ''}
          ${captured ? '<button class="btn btn-primary" data-retry-recording>Lưu lại bản ghi</button>' : live ?
            '<button class="btn btn-primary" data-stop>Kết thúc lượt và lưu</button>' : prepared ?
            '<button class="btn btn-primary" data-record>Ghi câu trả lời</button>' : ''}
          <span data-turn-clock></span>
        </div>`}
      ${turn.prepare && prepUntil && !prepared ? '<p>Chuẩn bị trong 1 phút. Nút ghi âm sẽ mở khi hết giờ chuẩn bị.</p>' : ''}
    `;
    if (turn?.prepare && prepUntil && !prepared) {
      const note = pane.querySelector('[data-cue-notes]');
      note.oninput = () => {
        const value = note.value;
        const index = current;
        noteSave = noteSave.then(() => save(saved => { saved.notes[index] = value; })).catch(error => showStatus(error.message));
      };
    } else if (pane.querySelector('[data-cue-notes]')) pane.querySelector('[data-cue-notes]').readOnly = true;
  }

  async function ask() {
    const turn = turns[current];
    if (!turn || recording || disposed) return;
    const prompt = attempt.position.prompts?.[current] || turn.text;
    showStatus('Đang đọc câu hỏi…');
    try {
      await ttsService.speak(prompt, { rate: 0.92, voice: 'en-GB' });
      if (!disposed && !recording) showStatus('');
    } catch {
      if (!disposed && !recording) showStatus('Giọng đọc chưa sẵn sàng. Bạn có thể đọc câu hỏi trên màn hình.');
    }
  }

  async function prepare() {
    if (attempt.position.prepareUntil || isExpired()) return;
    await save(saved => { saved.position.prepareUntil ||= Date.now() + 60_000; });
    render();
    void ask();
  }

  async function record() {
    const turn = turns[current];
    if (!turn || working || recording || captured || isExpired()) return;
    working = true;
    ttsService.stop();
    showStatus('Đang mở micro…');
    try {
      recording = await startAudioCapture();
      if (disposed || isExpired()) {
        await recording.stop();
        recording = null;
        return;
      }
      recordingAt = Date.now();
      stopAt = Math.min(recordingAt + turn.seconds * 1000, attempt.deadline ?? Infinity);
      const started = recording;
      started.done.catch(error => {
        if (!disposed && recording === started && !working) {
          recording = null;
          showStatus('Lỗi ghi âm. ' + error.message);
          render();
        }
      });
      await save(saved => { saved.position.recordingAt = recordingAt; });
      showStatus('Đang ghi âm');
      render();
    } catch (error) {
      recording?.stop().catch(() => {});
      recording = null;
      showStatus('Lỗi micro. ' + error.message);
      render();
    } finally {
      working = false;
    }
  }

  async function finishTurn(advance = true) {
    if (working || (!recording && !captured)) return false;
    working = true;
    const index = current;
    const duration = recording ? Math.max(0, Math.min(Date.now(), stopAt) - recordingAt) : captured.duration;
    let success = false;
    try {
      if (recording) {
        const stream = recording;
        recording = null;
        const blob = await stream.stop();
        if (!blob.size) throw new Error('Bản ghi trống. Hãy kiểm tra micro và thử lại.');
        captured = {
          blob, duration, offset: recordingAt - attempt.startedAt,
          question: attempt.position.prompts?.[index] || turns[index].text
        };
      }
      const response = captured;
      await noteSave;
      await save(saved => {
        if ((saved.position.turn || 0) !== index) return;
        saved.recordings[index] = response;
        saved.position.turn = index + 1;
        delete saved.position.prepareUntil;
        delete saved.position.recordingAt;
      }, { afterDeadline: true });
      captured = null;
      const turn = turns[current];
      if (advance && turn?.followUps && !disposed && !isExpired()) {
        const candidate = attempt.recordings[turns.findIndex(item => item.prepare)]?.blob;
        const prompt = await chooseFollowUp(turn, candidate);
        if (prompt !== turn.text) await save(saved => {
          saved.position.prompts ??= {};
          saved.position.prompts[current] = prompt;
        }, { afterDeadline: true });
      }
      showStatus('Đã lưu bản ghi');
      success = true;
    } catch (error) {
      showStatus('Không lưu được lượt. ' + error.message);
    } finally {
      working = false;
      render();
    }
    if (success && advance && !isExpired() && !turns[current]?.prepare) void ask();
    return success;
  }

  async function submit(automatic = false) {
    if (working || submitting || disposed) return;
    if (recording || captured) {
      if (!await finishTurn(false)) return;
    }
    if (!automatic && current < turns.length && !window.confirm('Còn lượt chưa ghi. Nộp phiên đã lưu?')) return;
    submitting = true;
    try {
      const saved = await store.submit(userId, attempt.id, current => ({
        band: null, incomplete: Object.keys(current.recordings).length !== turns.length
      }));
      if (!disposed) {
        roomChannel.postMessage('submitted');
        navigateTo(`/academic/results/${saved.id}`);
      }
    } catch (error) {
      retryAt = Date.now() + 2000;
      showStatus(error.message);
      submitting = false;
    }
  }

  root.onclick = event => {
    const button = event.target.closest('button');
    if (!button || working) return;
    if (button.matches('[data-submit], [data-finish]')) void submit();
    if (button.matches('[data-prepare]')) void prepare().catch(error => showStatus(error.message));
    if (button.matches('[data-ask]')) void ask();
    if (button.matches('[data-record]')) void record();
    if (button.matches('[data-stop], [data-retry-recording]')) void finishTurn();
  };

  function tick() {
    const now = Date.now();
    root.querySelector('[data-clock]').textContent = attempt.deadline ? timeLabel(attempt.deadline - now) : 'Luyện từng part';
    const timer = pane.querySelector('[data-turn-clock]');
    const prepUntil = attempt.position.prepareUntil;
    if (timer) {
      if (recording) timer.textContent = `Còn ${timeLabel(stopAt - now)} cho lượt nói`;
      else if (prepUntil > now) timer.textContent = `Chuẩn bị · ${timeLabel(prepUntil - now)}`;
      else if (!working && prepUntil && !pane.querySelector('[data-record], [data-retry-recording]')) render();
    }
    if (working || now < retryAt) return;
    if (isExpired()) {
      retryAt = now + 2000;
      void submit(true);
    } else if (recording && now >= stopAt) void finishTurn();
  }

  render();
  tick();
  const interval = setInterval(tick, 250);
  return () => {
    disposed = true;
    clearInterval(interval);
    ttsService.stop();
    if (recording && !working) void finishTurn(false);
    else recording?.stop().catch(() => {});
    roomChannel.close();
  };
}

export function renderSpeakingReview(root, exam, attempt, state, _start, userId) {
  const turns = speakingTurns(exam, attempt.selection);
  const previous = state.attempts[attempt.previous];
  const priorTurns = previous ? speakingTurns(exam, previous.selection) : [];
  const content = root.querySelector('[data-productive-result]');
  const urls = [];
  let result = attempt.result;
  let busy = false;
  const names = {
    fluency_coherence: 'Fluency and Coherence', lexical_resource: 'Lexical Resource',
    grammatical_range: 'Grammatical Range and Accuracy', pronunciation: 'Pronunciation'
  };
  const clearURLs = () => urls.splice(0).forEach(url => URL.revokeObjectURL(url));
  const audio = record => {
    const url = URL.createObjectURL(record.blob);
    urls.push(url);
    return `<audio controls preload="metadata" src="${url}"></audio>`;
  };

  function render() {
    clearURLs();
    const feedback = result.feedback;
    const indices = Object.keys(attempt.recordings);
    content.innerHTML = `
      ${result.incomplete ? '<p>Phiên thiếu bản ghi ở một số lượt. Phiên này chưa đủ điều kiện tính Overall.</p>' : ''}
      ${Number.isFinite(result.band) ? `<p>Band Speaking ước lượng ${result.band.toFixed(1)} · ${h(feedback.source)}</p>` : ''}
      <div class="academic-actions">
        ${indices.length && feedback?.status !== 'graded' ? '<button class="btn btn-primary" data-grade>Chấm lại bản ghi</button>' : ''}
        <span role="status" data-grade-status>${feedback?.status === 'failed' ? h(feedback.message) : feedback?.status === 'grading' ? 'Đang chấm các bản ghi đã lưu…' : ''}</span>
      </div>
      ${feedback?.criteria ? `<section class="card"><h2>Đánh giá cả phiên · ${h(feedback.source)}</h2>
      <ul class="academic-criteria">${Object.entries(feedback.criteria).map(([key, item]) =>
        `<li><strong>${names[key]} · ${item.score.toFixed(1)}</strong><p class="academic-essay">${h(item.feedback)}</p></li>`).join('')}</ul></section>` : ''}
      ${[...new Set(turns.map(turn => turn.part))].map(part => `<section class="card"><h2>Part ${part}</h2>
        ${turns.map((turn, index) => {
          if (turn.part !== part) return '';
          const record = attempt.recordings[index];
          const priorIndex = priorTurns.findIndex(item => item.part === turn.part && item.text === turn.text);
          const prior = previous?.recordings[priorIndex];
          const transcript = result.transcripts?.[index] || feedback?.transcripts?.[index];
          return `<article class="academic-review-item">
            <h3>${h(record?.question || turn.text)}</h3>
            <div class="${prior ? 'academic-comparison' : ''}"><div>
              ${record ? `<p>${timeLabel(record.offset)} · ${timeLabel(record.duration)} ghi âm</p>${audio(record)}` : '<p>Chưa có bản ghi.</p>'}
              ${transcript ? `<details><summary>Transcript</summary><p>${h(transcript)}</p></details>` : ''}
            </div>${prior ? `<div><h4>Bản trước</h4>${audio(prior)}</div>` : ''}</div>
          </article>`;
        }).join('')}
        <button class="btn btn-secondary" data-repeat="${part}">Luyện lại Part ${part}</button>
      </section>`).join('')}`;
    content.querySelector('[data-grade]')?.addEventListener('click', grade);
    content.querySelectorAll('[data-repeat]').forEach(button => button.onclick = () =>
      navigateTo(`/academic/speaking/repeat/${attempt.id}/${button.dataset.repeat}`));
  }

  async function grade() {
    if (busy || !root.isConnected) return;
    busy = true;
    content.querySelector('[data-grade]').disabled = true;
    content.querySelector('[data-grade-status]').textContent = 'Đang chấm các bản ghi đã lưu…';
    try {
      result = await requestFeedback(userId, attempt, () => gradeAcademicSpeaking(userId, attempt, turns, result.transcripts)) || result;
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
  if (!result.feedback && Object.keys(attempt.recordings).length) void grade();
  return clearURLs;
}
