import { showToast } from './Toast.js';

/**
 * AudioRecorder Component
 * Handles microphone recording and basic playback.
 */
export function renderAudioRecorder(options = {}) {
  const { 
    id = `rec-${Math.random().toString(36).substr(2, 9)}`,
    onComplete = () => {} 
  } = options;

  return `
    <div class="audio-recorder bg-gray-50 p-6 rounded-2xl border-2 border-dashed border-gray-200" id="${id}">
      <div class="flex flex-col items-center gap-4">
        <div class="timer text-3xl font-mono font-bold text-gray-700">00:00</div>
        
        <div class="controls flex items-center gap-4">
          <button class="btn btn-primary btn-circle btn-lg start-rec-btn">
            <span class="text-2xl">🎤</span>
          </button>
          <button class="btn btn-red btn-circle btn-lg stop-rec-btn hidden">
            <span class="text-2xl">⏹️</span>
          </button>
          <button class="btn btn-ghost btn-circle btn-lg restart-rec-btn hidden">
            <span class="text-2xl">🔄</span>
          </button>
        </div>

        <div class="playback-area hidden w-full mt-4 p-4 bg-white rounded-xl border flex items-center gap-4">
          <audio class="recording-preview flex-1 h-8" controls></audio>
        </div>

        <p class="status-text text-xxs font-black text-muted uppercase tracking-widest mt-2">Click microphone to start recording</p>
      </div>
    </div>
  `;
}

export async function openMicrophone() {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    throw new Error('Trình duyệt hoặc kết nối hiện tại không hỗ trợ ghi âm.');
  }
  return navigator.mediaDevices.getUserMedia({ audio: true });
}

export async function startAudioCapture() {
  const stream = await openMicrophone();
  try {
    const recorder = new MediaRecorder(stream);
    const chunks = [];
    const done = new Promise((resolve, reject) => {
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType || chunks[0]?.type }));
      recorder.onerror = event => reject(event.error || new Error('Ghi âm bị gián đoạn.'));
    });
    const stopTracks = () => stream.getTracks().forEach(track => track.stop());
    done.then(stopTracks, stopTracks);
    recorder.start(1000);
    return {
      done,
      stop() {
        if (recorder.state !== 'inactive') recorder.stop();
        else stopTracks();
        return done;
      }
    };
  } catch (error) {
    stream.getTracks().forEach(track => track.stop());
    throw error;
  }
}

export function setupAudioRecorder(container, onComplete) {
  let recording;
  let startTime;
  let timerInterval;
  let url;
  let disposed = false;

  const timerEl = container.querySelector('.timer');
  const startBtn = container.querySelector('.start-rec-btn');
  const stopBtn = container.querySelector('.stop-rec-btn');
  const restartBtn = container.querySelector('.restart-rec-btn');
  const playbackArea = container.querySelector('.playback-area');
  const preview = container.querySelector('.recording-preview');
  const statusTab = container.querySelector('.status-text');

  function reset() {
    if (url) URL.revokeObjectURL(url);
    url = null;
    playbackArea.classList.add('hidden');
    stopBtn.classList.add('hidden');
    restartBtn.classList.add('hidden');
    startBtn.classList.remove('hidden');
    timerEl.textContent = '00:00';
    statusTab.textContent = 'Click microphone to start recording';
    statusTab.classList.remove('text-red-500');
  }

  startBtn.addEventListener('click', async () => {
    startBtn.disabled = true;
    try {
      recording = await startAudioCapture();
      if (disposed) return await recording.stop();
      startTime = Date.now();
      timerInterval = setInterval(() => {
        const elapsed = Math.floor((Date.now() - startTime) / 1000);
        const m = Math.floor(elapsed / 60).toString().padStart(2, '0');
        const s = (elapsed % 60).toString().padStart(2, '0');
        timerEl.textContent = `${m}:${s}`;
      }, 1000);
      startBtn.classList.add('hidden');
      stopBtn.classList.remove('hidden');
      statusTab.textContent = 'Recording...';
      statusTab.classList.add('text-red-500');

      const audioBlob = await recording.done;
      if (disposed) return;
      url = URL.createObjectURL(audioBlob);
      preview.src = url;
      playbackArea.classList.remove('hidden');
      stopBtn.classList.add('hidden');
      restartBtn.classList.remove('hidden');
      statusTab.textContent = 'Recording complete';
      statusTab.classList.remove('text-red-500');
      onComplete(audioBlob);
    } catch (err) {
      recording?.stop().catch(() => {});
      if (!disposed) {
        reset();
        showToast('Could not record microphone: ' + err.message, 'error');
      }
    } finally {
      clearInterval(timerInterval);
      startBtn.disabled = false;
    }
  });

  stopBtn.addEventListener('click', () => { recording?.stop().catch(() => {}); });
  restartBtn.addEventListener('click', reset);
  return () => {
    disposed = true;
    recording?.stop().catch(() => {});
    clearInterval(timerInterval);
    if (url) URL.revokeObjectURL(url);
  };
}
