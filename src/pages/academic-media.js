import { timeLabel } from '../utils/academic.js';

const asset = path => import.meta.env.BASE_URL + path;

export function listeningCheck(exam) {
  return `<p>Nghe đoạn kiểm tra và chỉnh âm lượng trước khi bắt đầu.</p>
    <audio controls preload="metadata" data-sound-check src="${asset(exam.soundCheck)}"></audio>
    <p data-check-status role="status"></p>`;
}

export function bindListeningCheck(root) {
  const audio = root.querySelector('[data-sound-check]');
  if (!audio) return;
  const button = root.querySelector('[data-start]');
  button.disabled = true;
  audio.onplaying = () => { button.disabled = false; };
  audio.onerror = () => {
    button.disabled = true;
    root.querySelector('[data-check-status]').textContent = 'Không tải được đoạn kiểm tra âm thanh. Tải lại trang để thử lại.';
  };
}

export function setupListening(root, exam, attempt, onIncomplete) {
  const timed = attempt.mode === 'mock';
  const extra = root.querySelector('[data-room-extra]');
  extra.innerHTML = `<div class="academic-audio">
    <audio data-exam-audio preload="auto" ${timed ? '' : 'controls'}></audio>
    ${timed ? '<button class="btn btn-secondary btn-sm" data-play>Phát hoặc nối lại audio</button><button class="btn btn-ghost btn-sm" data-end-audio hidden>Kết thúc phiên do lỗi audio</button>' : ''}
    <span data-audio-status role="status"></span>
  </div>`;
  const audio = extra.querySelector('audio');
  if (Number.isFinite(attempt.volume)) audio.volume = attempt.volume;
  const play = extra.querySelector('[data-play]');
  const end = extra.querySelector('[data-end-audio]');
  const status = extra.querySelector('[data-audio-status]');
  const url = asset(exam.audio);
  let disposed = false;
  let failed = false;
  let review = false;
  let expectedSeek = 0;
  let stall;
  const elapsed = () => (Date.now() - attempt.startedAt) / 1000;

  function error(message) {
    if (disposed || review) return;
    status.textContent = message;
    if (play) {
      failed = true;
      play.hidden = false;
      end.hidden = false;
    }
  }

  function tick() {
    if (!timed || elapsed() < exam.audioSeconds) return;
    if (!review) {
      review = true;
      audio.pause();
      play.hidden = true;
      end.hidden = true;
    }
    status.textContent = `Rà đáp án · ${timeLabel(attempt.deadline - Date.now())} còn lại${failed ? ' · audio bị gián đoạn' : ''}`;
  }

  async function resume() {
    if (disposed || elapsed() >= exam.audioSeconds) return tick();
    status.textContent = 'Đang nối lại audio theo thời gian đề…';
    try {
      if (audio.error || !audio.src) audio.src = url;
      if (!Number.isFinite(audio.duration)) {
        await new Promise((resolve, reject) => {
          const abort = new AbortController();
          const finish = callback => () => {
            abort.abort();
            clearTimeout(timeout);
            callback();
          };
          const timeout = setTimeout(finish(reject), 8000);
          audio.addEventListener('loadedmetadata', finish(resolve), { signal: abort.signal });
          audio.addEventListener('error', finish(reject), { signal: abort.signal });
        });
      }
      if (disposed || elapsed() >= exam.audioSeconds) return tick();
      expectedSeek = elapsed();
      if (expectedSeek > 1) audio.currentTime = expectedSeek;
      await audio.play();
      if (disposed || review) return audio.pause();
      failed = false;
      play.hidden = true;
      end.hidden = true;
      status.textContent = 'Audio đang phát';
    } catch {
      error('Không phát được audio. Khi thử lại, audio tiếp tục tại mốc hiện tại và đồng hồ vẫn chạy.');
    }
  }

  audio.onerror = () => error('Tải audio thất bại. Bạn có thể thử lại hoặc kết thúc phiên.');
  if (timed) {
    audio.disableRemotePlayback = true;
    audio.onratechange = () => { if (audio.playbackRate !== 1) audio.playbackRate = 1; };
    audio.onseeking = () => {
      const target = Math.min(exam.audioSeconds, elapsed());
      if (Math.abs(audio.currentTime - target) > 2 && Math.abs(audio.currentTime - expectedSeek) > 0.5) audio.currentTime = target;
    };
    audio.onwaiting = () => {
      status.textContent = 'Audio đang đệm…';
      clearTimeout(stall);
      stall = setTimeout(() => error('Audio bị gián đoạn. Thử nối lại theo mốc hiện tại.'), 4000);
    };
    audio.onplaying = () => {
      clearTimeout(stall);
      if (!review) {
        if (failed && Math.abs(audio.currentTime - elapsed()) > 2) {
          expectedSeek = elapsed();
          audio.currentTime = expectedSeek;
        }
        status.textContent = 'Audio đang phát';
        play.hidden = true;
        end.hidden = true;
        failed = false;
      }
    };
    play.onclick = resume;
    end.onclick = onIncomplete;
    void resume();
  } else audio.src = url;
  return {
    tick,
    select(part) {
      if (timed) return;
      if (Number.isFinite(audio.duration)) audio.currentTime = part.start;
      else audio.onloadedmetadata = () => { audio.currentTime = part.start; };
      audio.ontimeupdate = part.end ? () => { if (audio.currentTime >= part.end) audio.pause(); } : null;
    },
    incomplete() {
      return timed && (failed || (!review && audio.paused));
    },
    dispose() {
      disposed = true;
      clearTimeout(stall);
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
  };
}

export function reviewAudio(exam) {
  return `<audio data-review-audio controls preload="metadata" src="${asset(exam.audio)}"></audio>`;
}

export function playCue(root, start, end) {
  const audio = root.querySelector('[data-review-audio]');
  audio.currentTime = start;
  audio.ontimeupdate = () => {
    if (audio.currentTime >= end) {
      audio.pause();
      audio.ontimeupdate = null;
    }
  };
  audio.play().catch(() => {
    root.querySelector('[data-review-audio-status]').textContent = 'Không phát được đoạn audio.';
  });
}
