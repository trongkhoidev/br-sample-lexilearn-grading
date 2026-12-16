import { backendFetch } from '../../services/backend.service.js';
import { escapeHtml } from '../../utils/helpers.js';
import { renderIcon } from '../../utils/icons.js';
import { listeningService } from '../../services/listening.service.js';
import { ttsService } from '../../services/tts.service.js';
import * as aiGateway from '../../services/ai-gateway.service.js';
import { showToast } from '../../components/Toast.js';
import { getCurrentUser } from '../../utils/supabase.js';
import { BROWSER_STYLE, renderFilterHeader, renderContentGrid } from '../../utils/listening-ui.util.js';
import { similarityPercent, createDiffHtml, strictWordCompare } from '../../utils/string-similarity.util.js';
import { getIPA } from '../../utils/ipa-dictionary.js';

export async function renderShadowingMode(selector) {
  const container = document.querySelector(selector);
  if (!container) return;

  const state = {
    view: 'browser',
    filters: { band: '', topic: '' },
    topics: [],
    activeItem: null,
    activeSentenceIndex: 0,
    isRecording: false,
    mediaRecorder: null,
    audioChunks: [],
    feedback: null,
    isLoadingAI: false,
    isSpeaking: false,
    currentSessionId: null,
    loopEnabled: false,
    playbackSpeed: 1.0,
    completedSentences: new Set(),
    timeRemaining: 0,
    maxTime: 0,
    timerInterval: null,
    userTranscript: '',
    recognition: null,
    persistentErrors: [],
    cachedIPAWords: null,
    lastWordResults: null, // Stores phonetic alignment after recording
  };

  const render = () => {
    if (state.view === 'browser') renderBrowser();
    else if (state.view === 'player') renderPlayer();
  };

  // ─── Browser View ──────────────────────────────────────────────
  const renderBrowser = async () => {
    container.innerHTML = `
      ${BROWSER_STYLE}
      <div class="animate-fade-in browser-container">
        ${renderFilterHeader(
          'Shadowing Mode', 
          'Nghe và nhại lại giọng người bản xứ.', 
          '<span class="px-2 py-0.5 bg-green-100 text-green-700 text-[10px] font-black uppercase rounded">Voice</span>',
          state
        )}
        <div id="band-sections" class="space-y-16">
          <div class="flex justify-center py-20"><div class="spinner"></div></div>
        </div>
      </div>
    `;

    if (state.topics.length === 0) {
      try {
        state.topics = await listeningService.listTopics();
        const topicSelect = document.getElementById('filter-topic');
        if (topicSelect) {
          topicSelect.innerHTML = `<option value="">Tất cả Chủ đề</option>${state.topics.map(t => `<option value="${t}">${t}</option>`).join('')}`;
        }
      } catch (e) { /* ignore */ }
    }

    const fetchAndRenderGrid = async () => {
      const sectionsContainer = document.getElementById('band-sections');
      if (!sectionsContainer) return;
      try {
        const items = await listeningService.listContent({ ...state.filters, type: 'shadowing' });
        if (!items || items.length === 0) {
          sectionsContainer.innerHTML = `
            <div class="text-center py-20 bg-white rounded-3xl border border-dashed border-slate-200">
              <div class="text-5xl mb-4">🔇</div>
              <p class="text-slate-400 font-medium">Chưa có nội dung Shadowing phù hợp.</p>
            </div>`;
          return;
        }

        const grouped = items.reduce((acc, item) => {
          const band = item.band_level || 'General';
          if (!acc[band]) acc[band] = [];
          acc[band].push(item);
          return acc;
        }, {});

        sectionsContainer.innerHTML = renderContentGrid(grouped, '▶');

        sectionsContainer.querySelectorAll('.content-card').forEach(card => {
          card.onclick = () => startSession(card.dataset.id);
        });
      } catch (err) {
        sectionsContainer.innerHTML = `<div class="text-center text-red-500 bg-red-50 p-10 rounded-2xl">Lỗi tải dữ liệu. Vui lòng tải lại trang.</div>`;
      }
    };

    document.getElementById('filter-band').onchange = (e) => { state.filters.band = e.target.value; fetchAndRenderGrid(); };
    document.getElementById('filter-topic').onchange = (e) => { state.filters.topic = e.target.value; fetchAndRenderGrid(); };
    fetchAndRenderGrid();
  };

  const getBandClass = (band) => {
    if (band.includes('3.0')) return 'band-3-4';
    if (band.includes('4.0')) return 'band-4-5';
    if (band.includes('5.0')) return 'band-5-6';
    if (band.includes('6.5')) return 'band-6-7';
    return 'band-7-8';
  };

  // ─── Start Session ─────────────────────────────────────────────
  const startSession = async (contentId) => {
    try {
      const item = await listeningService.getContent(contentId);
      const user = getCurrentUser();
      const session = await listeningService.createSession({
        user_id: user.id,
        mode: 'shadowing',
        content_id: contentId,
        status: 'in_progress'
      });
      state.activeItem = item;
      state.currentSessionId = session[0].id;
      state.view = 'player';
      state.activeSentenceIndex = 0;
      state.feedback = null;
      state.completedSentences = new Set();
      render();
      setTimeout(playSentence, 800);
    } catch (err) {
      showToast('Lỗi khởi tạo session', 'error');
    }
  };

  // ─── Player View ──────────────────────────────────────────────
  const renderPlayer = () => {
    const item = state.activeItem;
    const sentences = item.transcript || [];
    const activeSentence = sentences[state.activeSentenceIndex];
    if (!activeSentence) return;

    let shell = container.querySelector('.focus-mode-container');
    if (!shell) {
      container.innerHTML = `
        <div class="animate-fade-in focus-mode-container">
          <div class="focus-top-bar">
            <button class="focus-exit-btn" id="btn-exit-shadowing">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
              Thoát
            </button>
            <div class="focus-status">
               <span class="sentence-count" id="sentence-counter"></span>
               <span class="band-badge ${getBandClass(item.band_level)}">${item.band_level}</span>
            </div>
          </div>

          <div class="focus-hero">
            <div class="focus-topic-title">${escapeHtml(item.title)}</div>
            <div class="focus-layer-1">
              <button class="control-icon-btn large" id="btn-play-sentence" title="Nghe câu mẫu (R)">
                <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
              </button>
              <select id="playback-speed" class="playback-select">
                <option value="0.75" ${state.playbackSpeed === 0.75 ? 'selected' : ''}>0.75x</option>
                <option value="1.0" ${state.playbackSpeed === 1.0 ? 'selected' : ''}>1.0x</option>
                <option value="1.25" ${state.playbackSpeed === 1.25 ? 'selected' : ''}>1.25x</option>
              </select>
              <button class="control-icon-btn large" id="btn-loop" title="Lặp lại câu này">
                <svg viewBox="0 0 24 24"><path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z"/></svg>
              </button>
            </div>
            
            <div class="focus-target-text" id="target-sentence-text"></div>
            <div class="focus-sub-line mt-2" id="focus-user-transcript"></div>
            
            <div id="accuracy-circle-container" class="mt-4 min-h-[100px] flex flex-col items-center justify-center"></div>
            <div id="feedback-panel-container" class="w-full mt-4"></div>

            <div class="visual-timer-container mt-6 w-full max-w-md mx-auto">
              <div class="flex justify-between items-end mb-2 px-1">
                 <span class="text-[11px] font-medium text-slate-400 uppercase tracking-wider">Time Limit</span>
                 <span class="text-sm font-black text-slate-700 font-mono" id="timer-text-countdown">0.0s</span>
              </div>
              <div class="bg-slate-100 h-2 w-full rounded-full overflow-hidden border border-slate-200/60 shadow-inner">
                 <div class="bg-blue-500 h-full w-full transition-all duration-100 ease-linear shadow-[0_0_8px_rgba(59,130,246,0.5)]" id="timer-progress"></div>
              </div>
            </div>
          </div>

          <div class="focus-action-bar">
            <div class="focus-controls">
              <button class="focus-nav-btn" id="btn-prev-sentence" title="Câu trước">
                <span>❮</span>
              </button>
              <button class="focus-action-btn record" id="btn-shadow-action"></button>
              <button class="focus-nav-btn" id="btn-next-sentence" title="Câu sau">
                <span>❯</span>
              </button>
            </div>
            <div class="keyboard-hint" id="keyboard-hints"></div>
          </div>
        </div>
      `;
      attachPlayerEvents();
      preloadSentenceIPA(); // Load IPA from pre-generated cache
    }

    // Update Counter
    const counterEl = document.getElementById('sentence-counter');
    if (counterEl) counterEl.textContent = `Sentence ${state.activeSentenceIndex + 1}/${sentences.length}`;
    
    // Hero UI States
    const heroEl = document.querySelector('.focus-hero');
    if (heroEl) heroEl.className = `focus-hero ${state.isRecording ? 'is-recording' : ''}`;

    const targetTextEl = document.getElementById('target-sentence-text');
    if (targetTextEl) {
      targetTextEl.className = `focus-target-text ${state.isSpeaking ? 'speaking' : ''}`;
      targetTextEl.innerHTML = renderTargetWithIPA(
        activeSentence.text,
        state.persistentErrors,
        state.cachedIPAWords,
        state.lastWordResults
      );
    }

    // Subline
    const subLineEl = document.getElementById('focus-user-transcript');
    if (subLineEl && !state.userTranscript) {
      subLineEl.innerHTML = '<span class="text-white/40 italic text-[14px]">Ready to shadow...</span>';
    }

    // Action Button
    const actionBtn = document.getElementById('btn-shadow-action');
    if (actionBtn) {
      if (state.isLoadingAI) {
        actionBtn.innerHTML = '<div class="spinner small"></div> Phân tích...';
        actionBtn.disabled = true;
      } else {
        actionBtn.disabled = false;
        actionBtn.className = `focus-action-btn ${state.isRecording ? 'recording' : 'record'}`;
        actionBtn.innerHTML = state.isRecording ? '⏹ Dừng ghi' : '🎤 Shadow Now';
      }
    }

    // Navigation
    const prevBtn = document.getElementById('btn-prev-sentence');
    const nextBtn = document.getElementById('btn-next-sentence');
    if (prevBtn) prevBtn.disabled = state.activeSentenceIndex === 0;
    if (nextBtn) nextBtn.disabled = state.activeSentenceIndex >= sentences.length - 1;

    // Loop & Play
    const loopBtn = document.getElementById('btn-loop');
    if (loopBtn) loopBtn.className = `control-icon-btn large ${state.loopEnabled ? 'active' : ''}`;

    const playBtn = document.getElementById('btn-play-sentence');
    if (playBtn) playBtn.innerHTML = state.isSpeaking ? 
      '<svg viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>' : 
      '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>';
      
    // Lock Keyboard Hint when grading
    if (state.isLoadingAI) {
      document.removeEventListener('keydown', state._keyHandler);
    } else if (state._keyHandler) {
      document.addEventListener('keydown', state._keyHandler);
    }

    // Hints
    const hints = document.getElementById('keyboard-hints');
    if (hints) {
      hints.innerHTML = `
        <div class="flex items-center gap-4">
          <div class="flex items-center gap-2"><span class="key-badge">SPACE</span><span class="hint-text">Ghi âm</span></div>
          <div class="flex items-center gap-2"><span class="key-badge">←</span><span class="key-badge">→</span><span class="hint-text">Chuyển câu</span></div>
          <div class="flex items-center gap-2"><span class="key-badge">R</span><span class="hint-text">Nghe lại</span></div>
        </div>
      `;
    }

    // Feedback Panel & Accuracy Circle
    renderFeedbackUI();
  };

  const renderTargetWithIPA = (text, errors, cachedWords = null, wordResults = null) => {
    const words = text.split(/\s+/);
    const clean = (w) => w.toLowerCase().replace(/[^\w]/g, '');
    
    return words.map(w => {
      const cleanW = clean(w);
      const err = errors.find(e => clean(e.word) === cleanW);
      const cachedWord = cachedWords?.find(c => clean(c.word) === cleanW);
      const refIpa = cachedWord?.ipa || getIPA(w);
      
      const spokenRes = wordResults?.find(r => clean(r.word) === cleanW);
      let typeClass = '';
      if (err) typeClass = err.issue === 'Omission' ? 'word-omission' : err.issue === 'Close' ? 'word-close' : 'word-error';
      
      let userIpaHtml = '';
      if (spokenRes) {
        const uStatus = spokenRes.status === 'Correct' ? 'correct' : (spokenRes.status === 'Close' ? 'close' : (spokenRes.status === 'Omission' ? 'omitted' : 'wrong'));
        userIpaHtml = `<span class="ipa-user ${uStatus}">${escapeHtml(spokenRes.spoken_ipa || (spokenRes.status === 'Omission' ? 'MISSING' : '—'))}</span>`;
      }

      return `
        <span class="word-w-ipa ${typeClass}">
          <span class="word-text opacity-25 text-[10px] uppercase font-bold">${escapeHtml(w)}</span>
          <span class="ipa-label">${escapeHtml(refIpa)}</span>
          ${userIpaHtml}
        </span>`;
    }).join(' ');
  };

  const renderFeedbackUI = () => {
    const accuracyContainer = document.getElementById('accuracy-circle-container');
    const feedbackPanel = document.getElementById('feedback-panel-container');
    if (!accuracyContainer || !feedbackPanel) return;

    if (state.feedback) {
      // Create Circle
      if (!accuracyContainer.querySelector('.accuracy-circle')) {
        accuracyContainer.innerHTML = `
          <div class="accuracy-circle">0%</div>
          <div class="accuracy-label">Accuracy Score</div>
        `;
        animateAccuracy(state.feedback.accuracy);
      } else {
        accuracyContainer.querySelector('.accuracy-circle').textContent = `${Math.round(state.feedback.accuracy)}%`;
      }

      feedbackPanel.innerHTML = `
        <div class="feedback-card animate-slide-up">
          <div class="feedback-message">${escapeHtml(state.feedback.overall_feedback)}</div>
          ${state.feedback.pronunciation_errors.length > 0 ? `
            <div class="error-list mt-3">
              ${state.feedback.pronunciation_errors.map(err => `
                <div class="error-item">
                  <span class="error-word font-bold text-red-600">${escapeHtml(err.word)}</span>: 
                  <span class="error-tip text-slate-500 italic text-[13px]">${escapeHtml(err.tip)}</span>
                </div>
              `).join('')}
            </div>
          ` : '<div class="text-green-600 font-bold mt-2">Phát âm hoàn hảo!</div>'}
        </div>
      `;
    } else {
      accuracyContainer.innerHTML = '';
      feedbackPanel.innerHTML = '';
    }
  };

  const animateAccuracy = (target) => {
    const circle = document.querySelector('.accuracy-circle');
    if (!circle) return;
    let current = 0;
    const step = Math.max(1, target / 20);
    const interval = setInterval(() => {
      current += step;
      if (current >= target) {
        current = target;
        clearInterval(interval);
      }
      circle.textContent = Math.round(current) + '%';
    }, 30);
  };

  // ─── Player Events ─────────────────────────────────────────────
  const attachPlayerEvents = () => {
    document.getElementById('btn-exit-shadowing').onclick = () => {
      cleanupBeforeNav();
      state.view = 'browser';
      render();
    };

    document.getElementById('btn-play-sentence').onclick = () => {
      if (state.isSpeaking) { ttsService.stop(); state.isSpeaking = false; renderPlayer(); }
      else playSentence();
    };

    document.getElementById('playback-speed').onchange = (e) => {
      state.playbackSpeed = parseFloat(e.target.value);
    };

    document.getElementById('btn-loop').onclick = () => {
      state.loopEnabled = !state.loopEnabled;
      renderPlayer();
    };

    document.getElementById('btn-shadow-action').onclick = () => {
      if (state.isRecording) stopRecording();
      else startRecording();
    };

    document.getElementById('btn-prev-sentence').onclick = () => navigateToPrevSentence();
    document.getElementById('btn-next-sentence').onclick = () => navigateToNextSentence();
  };

  const navigateToPrevSentence = () => {
    if (state.activeSentenceIndex > 0) {
      cleanupBeforeNav();
      state.activeSentenceIndex--;
      resetSentenceState();
      renderPlayer();
      setTimeout(playSentence, 100);
    }
  };

  const navigateToNextSentence = () => {
    const sentences = state.activeItem?.transcript || [];
    if (state.activeSentenceIndex < sentences.length - 1) {
      cleanupBeforeNav();
      state.activeSentenceIndex++;
      resetSentenceState();
      renderPlayer();
      setTimeout(playSentence, 100);
    }
  };

  const resetSentenceState = () => {
    state.feedback = null;
    state.userTranscript = '';
    state.persistentErrors = [];
    state.cachedIPAWords = null;
    state.lastWordResults = null;
    preloadSentenceIPA();
  };

  const cleanupBeforeNav = () => {
    ttsService.stop();
    state.isSpeaking = false;
    if (state.isRecording) stopRecording();
    if (state.timerInterval) clearInterval(state.timerInterval);
    if (state.recognition) {
       state.recognition.stop();
       state.recognition = null;
    }
  };

  // ─── TTS Playback ──────────────────────────────────────────────
  const playSentence = async () => {
    const sentence = state.activeItem?.transcript[state.activeSentenceIndex];
    if (!sentence) return;

    state.isSpeaking = true;
    renderPlayer();

    try {
      await ttsService.speak(sentence.text, {
        rate: state.playbackSpeed,
        voice: state.activeItem.tts_voice || 'en-US',
        onEnd: () => {
          state.isSpeaking = false;
          if (state.loopEnabled) setTimeout(() => playSentence(), 500);
          else renderPlayer();
        },
      });
    } catch (err) {
      state.isSpeaking = false;
      showToast('TTS không khả dụng', 'warning');
      renderPlayer();
    }
  };

  // ─── Recording ─────────────────────────────────────────────────
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 
                       MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : 'audio/ogg';
      
      state.mediaRecorder = new MediaRecorder(stream, { mimeType });
      state.audioChunks = [];
      state.isRecording = true;

      state.mediaRecorder.ondataavailable = (e) => state.audioChunks.push(e.data);
      state.mediaRecorder.onstop = () => processAudio(mimeType);

      state.mediaRecorder.start();
      renderPlayer();
      startTimeBox();
      state.userTranscript = '';
      state.feedback = null;
      initRealTimeSTT();

      const targetText = document.getElementById('target-sentence-text');
      if (targetText) targetText.classList.add('speaking');
    } catch (err) {
      console.error('Microphone access error:', err);
      showToast('Cần quyền Micro để Shadowing', 'warning');
    }
  };

  const stopRecording = () => {
    if (state.mediaRecorder && state.mediaRecorder.state !== 'inactive') {
      state.mediaRecorder.stop();
      state.mediaRecorder.stream.getTracks().forEach(t => t.stop());
      state.isRecording = false;
      state.isSpeaking = false;
      if (state.timerInterval) clearInterval(state.timerInterval);
      if (state.recognition) { state.recognition.stop(); state.recognition = null; }
    }
  };

  const initRealTimeSTT = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;
    
    state.recognition = new SpeechRecognition();
    state.recognition.continuous = true;
    state.recognition.interimResults = true;
    state.recognition.lang = 'en-US';

    state.recognition.onresult = (event) => {
      let interimTranscript = '';
      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) state.userTranscript = event.results[i][0].transcript;
        else interimTranscript += event.results[i][0].transcript;
      }
      updateSubLine(interimTranscript || state.userTranscript);
    };
    state.recognition.start();
  };

  const updateSubLine = (text) => {
    const subLine = document.getElementById('focus-user-transcript');
    if (!subLine) return;
    subLine.innerHTML = createLiveDiffHtml(state.activeItem.transcript[state.activeSentenceIndex].text, text);
  };

  const createLiveDiffHtml = (original, userPartial) => {
    const { segments } = strictWordCompare(original, userPartial);
    return segments.map(seg => {
      if (seg.type === 'correct') return `<span class="word-correct">${escapeHtml(seg.userText || seg.text)}</span>`;
      return `<span class="word-wrong">${escapeHtml(seg.userText || seg.text)}</span>`;
    }).join(' ');
  };

  // ─── IPA Cache Loader ─────────────────────────────────────────
  let _ipaCache = null;
  const loadIPACache = async () => {
    if (_ipaCache) return _ipaCache;
    try {
      const res = await fetch('/src/data/shadowing-ipa-cache.json');
      if (res.ok) {
        _ipaCache = await res.json();
        console.log(`[IPA Cache] Loaded ${Object.keys(_ipaCache).length} sentences`);
      }
    } catch (e) {
      console.warn('[IPA Cache] Not available, using offline dict');
    }
    return _ipaCache || {};
  };

  // Preload IPA for current sentence and store in state (for renderTargetWithIPA)
  const preloadSentenceIPA = async () => {
    const activeSentence = state.activeItem?.transcript?.[state.activeSentenceIndex];
    if (!activeSentence) return;
    const cache = await loadIPACache();
    const entry = cache[activeSentence.text];
    state.cachedIPAWords = entry?.words || null;
    if (state.cachedIPAWords) {
      renderPlayer(); // Re-render with IPA from cache
    }
  };

  // ─── Gemini Audio Processing ─────────────────────────────────
  const toBase64 = (blob) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result.split(',')[1]);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });

  const processAudio = async (mimeType) => {
    state.isLoadingAI = true;
    renderPlayer();

    try {
      const audioBlob = new Blob(state.audioChunks, { type: mimeType });
      if (audioBlob.size < 1000) throw new Error('Âm thanh quá ngắn.');
      
      const activeSentence = state.activeItem.transcript[state.activeSentenceIndex];
      
      // Step 1: Push offline to allosaurus
      const formData = new FormData();
      formData.append('file', audioBlob, 'recording' + (mimeType.includes('webm') ? '.webm' : '.ogg'));
      formData.append('targetText', activeSentence.text);

      console.log('[Shadowing] Sending to offline IPA microservice...');
      const res = await backendFetch('/api/shadowing-check', {
         body: formData
      });

      if (!res.ok) throw new Error('Offline API failed: ' + await res.text());
      const extractResult = await res.json();
      
      if (extractResult.error) throw new Error(extractResult.error);

      const targetWords = activeSentence.text.split(/\s+/);

      // Step 2: Compare speaker IPA vs reference IPA (from Offline API)
      const accuracy = extractResult.accuracy;
      const wordResults = targetWords.map(w => ({ word: w, status: 'Correct', spoken_ipa: '' }));
      const errors = [];

      // Update Subline
      const subLine = document.getElementById('focus-user-transcript');
      if (subLine) {
        subLine.innerHTML = `<span class="user-word opacity-60 text-blue-500 font-mono tracking-widest text-[16px]">${extractResult.user_ipa}</span>`;
      }

      // Step 3: Build feedback message
      let msg = accuracy >= 85 ? 'Phát âm tuyệt vời! Các âm vị rất rõ ràng 🌟' :
                accuracy >= 65 ? 'Khá tốt! IPA tương đối sát với bản gốc 👍' :
                accuracy >= 45 ? 'Cần cải thiện độ trôi chảy và bắt âm 💪' :
                'Phát âm chưa chuẩn! Hãy đối chiếu kỹ IPA gốc nhé 🎧';

      state.feedback = {
        accuracy,
        overall_feedback: msg,
        pronunciation_errors: errors,
        isPipelineV2: true
      };

      state.completedSentences.add(state.activeSentenceIndex);
      state.isLoadingAI = false;
      renderPlayer();
      
      // Save record
      await listeningService.saveShadowingRecord({
        session_id: state.currentSessionId,
        user_id: getCurrentUser().id,
        content_id: state.activeItem.id,
        sentence_index: state.activeSentenceIndex,
        original_text: activeSentence.text,
        user_transcript: wordResults.map(w => w.word).join(' '),
        similarity_percent: accuracy,
        ai_feedback: state.feedback
      });

    } catch (err) {
      console.error('[Shadowing] processAudio error:', err);
      state.isLoadingAI = false;
      renderPlayer();
      showToast(`Lỗi phân tích: ${err.message}`, 'warning');
      await fallbackOfflineProcess();
    }
  };

  // ─── Legacy Evaluation (when no IPA cache available) ──────────
  const legacyEvaluate = async (audioBase64, activeSentence, mimeType) => {
    try {
      const aiResult = await aiGateway.evaluateShadowing(audioBase64, activeSentence.text, mimeType);
      if (!aiResult?.words) throw new Error('AI data error.');

      const errors = aiResult.words.filter(w => w.status !== 'None').map(w => ({
        word: w.word, issue: w.status,
        tip: w.status === 'Omission' ? 'Bỏ lỡ từ' : 'Phát âm chưa chuẩn',
        phonetic: w.target_ipa || getIPA(w.word)
      }));

      let accuracy = Math.round(aiResult.overall_accuracy || 0);
      if (errors.length > 0 && accuracy >= 100) {
        accuracy = Math.max(0, 100 - errors.reduce((a, e) => a + (e.issue === 'Omission' ? 15 : 10), 0));
      }

      let msg = accuracy >= 90 ? 'Xuất sắc 🌟' : accuracy >= 70 ? 'Rất tốt 👍' : 'Cố gắng lên 💪';
      state.feedback = { accuracy, overall_feedback: msg, pronunciation_errors: errors };
      state.completedSentences.add(state.activeSentenceIndex);
      state.isLoadingAI = false;
      renderPlayer();
    } catch (e) {
      state.isLoadingAI = false;
      renderPlayer();
    }
  };


  const fallbackOfflineProcess = () => {
    const activeSentence = state.activeItem.transcript[state.activeSentenceIndex];
    const { accuracy } = strictWordCompare(activeSentence.text, state.userTranscript);
    state.feedback = { accuracy, overall_feedback: 'Offline Fallback', pronunciation_errors: [] };
    renderPlayer();
  };

  const startTimeBox = () => {
    const sentence = state.activeItem.transcript[state.activeSentenceIndex];
    if (!sentence) return;
    const wordCount = sentence.text.split(/\s+/).length;
    // Dynamic Time Formular
    state.maxTime = (wordCount * 0.6) + 1.5;
    state.timeRemaining = state.maxTime;
    
    if (state.timerInterval) clearInterval(state.timerInterval);
    const progressEl = document.getElementById('timer-progress');
    const timerTextEl = document.getElementById('timer-text-countdown');
    
    state.timerInterval = setInterval(() => {
      state.timeRemaining -= 0.1;
      const rTime = Math.max(0, state.timeRemaining);
      const pct = (rTime / state.maxTime) * 100;
      
      if (progressEl) {
        progressEl.style.width = `${pct}%`;
        // Switch to red when < 20%
        if (pct < 20) {
          progressEl.classList.remove('bg-blue-500', 'shadow-[0_0_8px_rgba(59,130,246,0.5)]');
          progressEl.classList.add('bg-red-500', 'shadow-[0_0_8px_rgba(239,68,68,0.6)]');
        } else {
          progressEl.classList.add('bg-blue-500', 'shadow-[0_0_8px_rgba(59,130,246,0.5)]');
          progressEl.classList.remove('bg-red-500', 'shadow-[0_0_8px_rgba(239,68,68,0.6)]');
        }
      }
      
      if (timerTextEl) {
         timerTextEl.textContent = `${rTime.toFixed(1)}s`;
         if (pct < 20) timerTextEl.classList.add('text-red-500');
         else timerTextEl.classList.remove('text-red-500');
      }

      if (rTime <= 0) {
        // Auto Stop!
        clearInterval(state.timerInterval);
        stopRecording();
      }
    }, 100);
  };

  const attachKeyboardShortcuts = () => {
    state._keyHandler = (e) => {
      if (state.view !== 'player') return;
      if (document.activeElement.tagName === 'INPUT') return;
      // Do not process hotkeys when AI is loading
      if (state.isLoadingAI) return;

      if (e.code === 'Space' || e.code === 'Enter') { 
        e.preventDefault(); 
        if (state.isRecording) stopRecording();
        else startRecording(); 
      }
      if ((e.metaKey || e.ctrlKey) && e.code === 'ArrowRight') navigateToNextSentence();
      if ((e.metaKey || e.ctrlKey) && e.code === 'ArrowLeft') navigateToPrevSentence();
      if (e.code === 'KeyR') playSentence();
    };
    document.addEventListener('keydown', state._keyHandler);
    return () => document.removeEventListener('keydown', state._keyHandler);
  };

  const cleanupShortcuts = attachKeyboardShortcuts();
  render();

  // Cleanup on unmount (simulated)
  return () => {
    cleanupShortcuts();
    cleanupBeforeNav();
  };
}
