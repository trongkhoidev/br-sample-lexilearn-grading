import { escapeHtml } from '../../utils/helpers.js';
import { renderIcon } from '../../utils/icons.js';
import { listeningService } from '../../services/listening.service.js';
import { ttsService } from '../../services/tts.service.js';
import * as aiGateway from '../../services/ai-gateway.service.js';
import { showToast } from '../../components/Toast.js';
import { getCurrentUser } from '../../utils/supabase.js';
import { navigateTo } from '../../router.js';
import { BROWSER_STYLE, renderFilterHeader, renderContentGrid } from '../../utils/listening-ui.util.js';
import { similarityPercent, createDiffHtml } from '../../utils/string-similarity.util.js';

export async function renderDictationMode(selector) {
  const container = document.querySelector(selector);
  if (!container) return;

  const state = {
    view: 'browser',
    filters: { band: '', topic: '' },
    topics: [],
    activeItem: null,
    difficulty: 'normal',
    activeSentenceIndex: 0,
    userText: '',
    result: null,
    isChecking: false,
    isSpeaking: false,
    currentSessionId: null,
    playCount: 0,
    completedSentences: new Set(),
    sessionStats: { correct: 0, total: 0 },
  };

  const PLAY_LIMITS = { easy: 5, normal: 3, hard: 1 };

  const render = () => {
    if (state.view === 'browser') renderBrowser();
    else if (state.view === 'difficulty') renderDifficulty();
    else if (state.view === 'player') renderPlayer();
    else if (state.view === 'summary') renderSummary();
  };

  // ─── Browser View ──────────────────────────────────────────────
  const renderBrowser = async () => {
    container.innerHTML = `
      ${BROWSER_STYLE}
      <div class="animate-fade-in browser-container">
        ${renderFilterHeader(
          'Dictation Mode', 
          'Luyện kỹ năng nghe chép chính tả.', 
          '<span class="px-2 py-0.5 bg-orange-100 text-orange-700 text-[10px] font-black uppercase rounded">Writing</span>',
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
        const items = await listeningService.listContent({ ...state.filters, type: 'dictation' });
        if (!items || items.length === 0) {
          sectionsContainer.innerHTML = `
            <div class="text-center py-20 bg-white rounded-3xl border border-dashed border-slate-200">
              <div class="text-5xl mb-4">✍️</div>
              <p class="text-slate-400 font-medium">Chưa có nội dung Dictation phù hợp.</p>
            </div>`;
          return;
        }

        const grouped = items.reduce((acc, item) => {
          const band = item.band_level || 'General';
          if (!acc[band]) acc[band] = [];
          acc[band].push(item);
          return acc;
        }, {});

        sectionsContainer.innerHTML = renderContentGrid(grouped, '✍️');

        sectionsContainer.querySelectorAll('.content-card').forEach(card => {
          card.onclick = () => {
            state.activeItem = items.find(i => i.id === card.dataset.id);
            state.view = 'difficulty';
            render();
          };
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

  // ─── Difficulty Selection ──────────────────────────────────────
  const renderDifficulty = () => {
    container.innerHTML = `
      <div class="animate-fade-in" style="max-width: 600px; margin: 0 auto;">
        <button class="btn btn-ghost btn-sm mb-6" id="btn-back-to-browser">← Quay lại danh sách</button>
        
        <div class="card p-8 bg-white border border-slate-100 shadow-xl" style="border-radius:32px;">
          <h3 class="font-bold text-2xl mb-2 text-center">${escapeHtml(state.activeItem.title)}</h3>
          <p class="text-slate-500 text-sm text-center mb-8">Chọn độ khó cho bài luyện chính tả</p>
          
          <div class="space-y-4">
            <div class="difficulty-card p-6 border-2 border-slate-100 rounded-2xl cursor-pointer hover:border-green-400 hover:bg-green-50 transition-all flex items-center justify-between group" data-diff="easy">
              <div class="flex items-center gap-4">
                <div class="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center text-2xl">🌱</div>
                <div>
                  <h4 class="font-bold text-slate-800">Easy</h4>
                  <p class="text-xs text-slate-500">Tốc độ 0.8x • Nghe ${PLAY_LIMITS.easy} lần • Gợi ý 3 từ đầu</p>
                </div>
              </div>
              <div class="w-6 h-6 rounded-full border-2 border-slate-200 group-hover:border-green-500 flex items-center justify-center">
                <div class="w-3 h-3 bg-green-500 rounded-full scale-0 group-hover:scale-100 transition-transform"></div>
              </div>
            </div>

            <div class="difficulty-card p-6 border-2 border-slate-100 rounded-2xl cursor-pointer hover:border-blue-400 hover:bg-blue-50 transition-all flex items-center justify-between group" data-diff="normal">
              <div class="flex items-center gap-4">
                <div class="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center text-2xl">🔥</div>
                <div>
                  <h4 class="font-bold text-slate-800">Normal</h4>
                  <p class="text-xs text-slate-500">Tốc độ 1.0x • Nghe ${PLAY_LIMITS.normal} lần • Chuẩn IELTS</p>
                </div>
              </div>
               <div class="w-6 h-6 rounded-full border-2 border-slate-200 group-hover:border-blue-500 flex items-center justify-center">
                <div class="w-3 h-3 bg-blue-500 rounded-full scale-0 group-hover:scale-100 transition-transform"></div>
              </div>
            </div>

            <div class="difficulty-card p-6 border-2 border-slate-100 rounded-2xl cursor-pointer hover:border-red-400 hover:bg-red-50 transition-all flex items-center justify-between group" data-diff="hard">
              <div class="flex items-center gap-4">
                <div class="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center text-2xl">⚡</div>
                <div>
                  <h4 class="font-bold text-slate-800">Hard</h4>
                  <p class="text-xs text-slate-500">Tốc độ 1.15x • Nghe ${PLAY_LIMITS.hard} lần • Thử thách</p>
                </div>
              </div>
               <div class="w-6 h-6 rounded-full border-2 border-slate-200 group-hover:border-red-500 flex items-center justify-center">
                <div class="w-3 h-3 bg-red-500 rounded-full scale-0 group-hover:scale-100 transition-transform"></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    document.getElementById('btn-back-to-browser').onclick = () => { state.view = 'browser'; render(); };
    container.querySelectorAll('.difficulty-card').forEach(card => {
      card.onclick = () => {
        state.difficulty = card.dataset.diff;
        startDictationSession();
      };
    });
  };

  // ─── Start Session ─────────────────────────────────────────────
  const startDictationSession = async () => {
    try {
      const user = getCurrentUser();
      const session = await listeningService.createSession({
        user_id: user.id,
        mode: 'dictation',
        content_id: state.activeItem.id,
        difficulty: state.difficulty,
        status: 'in_progress'
      });
      state.currentSessionId = session[0].id;
      state.view = 'player';
      state.activeSentenceIndex = 0;
      state.userText = '';
      state.result = null;
      state.playCount = 0;
      state.completedSentences = new Set();
      state.sessionStats = { correct: 0, total: 0 };
      render();
    } catch (err) {
      showToast('Lỗi khởi tạo', 'error');
    }
  };

  // ─── Player View ───────────────────────────────────────────────
  const renderPlayer = () => {
    const item = state.activeItem;
    const sentences = item.transcript || [];
    const activeSentence = sentences[state.activeSentenceIndex];
    if (!activeSentence) {
      state.view = 'summary';
      render();
      return;
    }

    const maxPlays = PLAY_LIMITS[state.difficulty] || 3;
    const playsRemaining = Math.max(0, maxPlays - state.playCount);
    const progress = Math.round((state.completedSentences.size / sentences.length) * 100);
    const diffColors = { easy: 'green', normal: 'blue', hard: 'red' };
    const diffColor = diffColors[state.difficulty] || 'blue';

    container.innerHTML = `
      <div class="animate-fade-in" style="max-width: 900px; margin: 0 auto;">
        <div class="flex items-center justify-between mb-8">
          <button class="btn btn-ghost btn-sm" id="btn-exit-player">← Thoát</button>
          <div class="flex items-center gap-3">
             <div class="h-2 w-24 bg-slate-100 rounded-full overflow-hidden">
               <div class="h-full bg-${diffColor}-500 rounded-full transition-all" style="width: ${progress}%"></div>
             </div>
             <span class="text-xs font-bold text-slate-400">Câu ${state.activeSentenceIndex + 1}/${sentences.length}</span>
             <span class="band-badge ${getBandClass(state.difficulty === 'easy' ? '3.0' : state.difficulty === 'hard' ? '7.0' : '5.0')}">${state.difficulty.toUpperCase()}</span>
          </div>
        </div>

        <div class="card p-10 bg-white shadow-xl shadow-slate-200/50" style="border-radius:40px;">
          <!-- TTS Play Zone -->
          <div class="flex flex-col items-center mb-10">
            <div class="flex items-center gap-6 mb-4 mt-4">
              <button class="dictation-play-btn ${state.isSpeaking ? 'speaking' : ''} ${playsRemaining === 0 ? 'disabled' : ''}" 
                      id="btn-play-dictation" ${playsRemaining === 0 ? 'disabled' : ''}>
                ${state.isSpeaking ? '🔊' : '▶'}
              </button>
              <div class="text-center">
                 <p class="text-sm text-slate-400 font-bold uppercase mb-1">${state.isSpeaking ? 'Đang đọc...' : 'Nhấn để nghe'}</p>
                 <div class="flex items-center gap-3">
                    <p class="text-xs text-slate-300">Tốc độ: ${state.difficulty === 'easy' ? '0.8x' : state.difficulty === 'hard' ? '1.15x' : '1.0x'}</p>
                    <span class="text-xs font-bold ${playsRemaining <= 1 ? 'text-red-400' : 'text-slate-300'}">
                      Còn ${playsRemaining}/${maxPlays} lần
                    </span>
                 </div>
              </div>
            </div>
            
            <!-- Play count dots -->
            <div class="flex gap-2 mt-2">
              ${Array.from({ length: maxPlays }, (_, i) => `
                <div class="w-2.5 h-2.5 rounded-full transition-all ${i < state.playCount ? 'bg-' + diffColor + '-500' : 'bg-slate-200'}"></div>
              `).join('')}
            </div>
          </div>

          <!-- Input Area -->
          <div class="space-y-6">
            <textarea id="dictation-input" class="dictation-input" placeholder="Gõ nội dung bạn nghe được... (Enter để kiểm tra)" rows="4" ${state.isChecking ? 'disabled' : ''}>${state.userText}</textarea>
            
            <div class="flex items-center justify-between pt-4 flex-wrap gap-3">
              <button class="btn btn-ghost px-8" id="btn-show-hint" ${state.difficulty !== 'easy' ? 'style="opacity:0.3; pointer-events:none;" title="Chỉ dùng trong Easy mode"' : ''}>
                👁️ Gợi ý
              </button>
              <div class="flex gap-3">
                 <button class="btn btn-primary px-10 py-4 font-bold rounded-2xl" id="btn-check-answer" ${state.isChecking ? 'disabled' : ''}>
                   ${state.isChecking ? '<div class="spinner-sm"></div>' : 'Kiểm tra'}
                 </button>
                 <button class="btn btn-ghost px-6 opacity-50 hover:opacity-100" id="btn-next-sentence">Sau →</button>
              </div>
            </div>
          </div>
          
          <!-- Result Area -->
          <div id="result-area" class="mt-10 pt-10 border-t border-slate-50">
             ${state.isChecking ? `
              <div class="flex flex-col items-center py-10 opacity-50">
                 <div class="spinner mb-4"></div>
                 <p class="text-sm">Đang so sánh đáp án và phân tích từ vựng...</p>
              </div>
             ` : state.result ? renderResult(state.result) : ''}
          </div>
        </div>
      </div>
    `;

    attachPlayerEvents();
  };

  // ─── Result Renderer ───────────────────────────────────────────
  const renderResult = (res) => `
    <div class="animate-fade-in-up">
      <div class="flex items-center justify-between mb-6">
         <h4 class="font-bold text-slate-800">Kết quả: <span class="${res.accuracy >= 80 ? 'text-green-600' : res.accuracy >= 50 ? 'text-yellow-600' : 'text-red-500'}">${res.accuracy}% chính xác</span></h4>
         <span class="text-xs text-slate-400">${res.word_count} words</span>
      </div>

      <!-- Original sentence -->
      <div class="bg-green-50 rounded-2xl p-4 mb-4 border border-green-100">
        <p class="text-[10px] text-green-600 font-bold uppercase mb-1">Câu gốc</p>
        <p class="text-sm text-green-800 font-medium">${escapeHtml(res.original)}</p>
      </div>

      <!-- Diff -->
      <div class="text-lg leading-relaxed mb-8 p-6 bg-slate-50 rounded-3xl border border-slate-100">
         <p class="text-[10px] text-slate-400 font-bold uppercase mb-2">So sánh chi tiết</p>
         ${res.diffHtml}
      </div>
      
      <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div class="bg-blue-50 p-6 rounded-3xl border border-blue-100">
           <h5 class="font-bold text-blue-800 text-sm mb-4 flex items-center gap-2">
             ${renderIcon('decks', 18)} Từ vựng quan trọng
           </h5>
           <ul class="space-y-3">
             ${res.vocabulary?.map(v => `
               <li class="text-sm">
                 <strong class="text-blue-700">${escapeHtml(v.word)}</strong>: ${escapeHtml(v.meaning)}
                 ${v.collocations?.length ? `<p class="text-[10px] text-slate-500 mt-1">Collocations: ${v.collocations.join(', ')}</p>` : ''}
                 ${v.example ? `<p class="text-[10px] text-slate-400 mt-0.5 italic">"${escapeHtml(v.example)}"</p>` : ''}
               </li>
             `).join('') || '<li class="text-xs opacity-50">Đang phân tích...</li>'}
           </ul>
        </div>
        <div class="bg-indigo-50 p-6 rounded-3xl border border-indigo-100">
           <h5 class="font-bold text-indigo-800 text-sm mb-4 flex items-center gap-2">
             ${renderIcon('grading', 18)} Tips cho bạn
           </h5>
           <p class="text-xs text-slate-600 leading-normal">${res.tips || 'Hãy chú ý hơn vào các âm cuối và mạo từ.'}</p>
           ${res.grammar_note ? `<p class="text-xs text-amber-600 mt-3 p-2 bg-amber-50 rounded-lg"><strong>📝 Grammar:</strong> ${escapeHtml(res.grammar_note)}</p>` : ''}
        </div>
      </div>
    </div>
  `;

  // ─── Session Summary ──────────────────────────────────────────
  const renderSummary = () => {
    const sentences = state.activeItem?.transcript || [];
    const avgAccuracy = state.sessionStats.total > 0 ? Math.round(state.sessionStats.correct / state.sessionStats.total) : 0;

    container.innerHTML = `
      <div class="animate-fade-in" style="max-width: 600px; margin: 0 auto;">
        <div class="card p-10 bg-white shadow-xl text-center" style="border-radius:40px;">
          <div class="text-6xl mb-6">🎉</div>
          <h2 class="font-bold text-2xl mb-2">Hoàn thành!</h2>
          <p class="text-slate-500 mb-8">${escapeHtml(state.activeItem?.title || 'Bài luyện tập')}</p>
          
          <div class="grid grid-cols-3 gap-4 mb-8">
            <div class="bg-blue-50 p-4 rounded-2xl">
              <p class="text-2xl font-bold text-blue-600">${state.completedSentences.size}/${sentences.length}</p>
              <p class="text-[10px] text-slate-500 mt-1">Câu hoàn thành</p>
            </div>
            <div class="bg-green-50 p-4 rounded-2xl">
              <p class="text-2xl font-bold text-green-600">${avgAccuracy}%</p>
              <p class="text-[10px] text-slate-500 mt-1">TB chính xác</p>
            </div>
            <div class="bg-indigo-50 p-4 rounded-2xl">
              <p class="text-2xl font-bold text-indigo-600">${state.difficulty}</p>
              <p class="text-[10px] text-slate-500 mt-1">Độ khó</p>
            </div>
          </div>
          
          <div class="flex gap-3 justify-center">
            <button class="btn btn-primary px-8 py-3 font-bold rounded-2xl" id="btn-retry">🔄 Làm lại</button>
            <button class="btn btn-ghost px-8 py-3" id="btn-back-list">Chọn bài khác</button>
          </div>
        </div>
      </div>
    `;

    document.getElementById('btn-retry').onclick = () => {
      state.activeSentenceIndex = 0;
      state.userText = '';
      state.result = null;
      state.playCount = 0;
      state.completedSentences = new Set();
      state.sessionStats = { correct: 0, total: 0 };
      state.view = 'player';
      render();
    };
    document.getElementById('btn-back-list').onclick = () => {
      state.view = 'browser';
      render();
    };
  };

  // ─── Player Events ─────────────────────────────────────────────
  const attachPlayerEvents = () => {
    const input = document.getElementById('dictation-input');
    const sentences = state.activeItem.transcript || [];
    const activeSentence = sentences[state.activeSentenceIndex];

    // Play via TTS
    document.getElementById('btn-play-dictation').onclick = () => {
      const maxPlays = PLAY_LIMITS[state.difficulty] || 3;
      if (state.playCount >= maxPlays || state.isSpeaking) return;

      state.playCount++;
      state.isSpeaking = true;
      renderPlayer();

      ttsService.speakSentence(activeSentence.text, state.difficulty, {
        voice: state.activeItem.tts_voice || 'en-US',
        onEnd: () => {
          state.isSpeaking = false;
          renderPlayer();
          // Re-focus input after speech ends
          const inp = document.getElementById('dictation-input');
          if (inp) inp.focus();
        },
      }).catch(() => {
        state.isSpeaking = false;
        showToast('TTS không khả dụng', 'warning');
        renderPlayer();
      });
    };

    // Input
    if (input) {
      input.focus();
      input.oninput = (e) => state.userText = e.target.value;
      input.onkeydown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          checkAnswer();
        }
      };
    }

    // Check answer
    document.getElementById('btn-check-answer').onclick = checkAnswer;

    // Hint (easy mode only)
    const hintBtn = document.getElementById('btn-show-hint');
    if (hintBtn) {
      hintBtn.onclick = () => {
        if (state.difficulty !== 'easy') return;
        const words = activeSentence.text.split(' ');
        const hint = words.slice(0, 3).join(' ') + ' ...';
        const inp = document.getElementById('dictation-input');
        if (inp) {
          inp.value = hint;
          state.userText = hint;
        }
      };
    }

    // Next sentence
    document.getElementById('btn-next-sentence').onclick = () => {
      ttsService.stop();
      if (state.activeSentenceIndex < sentences.length - 1) {
        state.activeSentenceIndex++;
        state.userText = '';
        state.result = null;
        state.playCount = 0;
        state.isSpeaking = false;
        renderPlayer();
      } else {
        state.view = 'summary';
        render();
      }
    };

    // Exit
    document.getElementById('btn-exit-player').onclick = () => {
      ttsService.stop();
      state.view = 'difficulty';
      render();
    };
  };

  // ─── Check Answer ──────────────────────────────────────────────
  const checkAnswer = async () => {
    if (!state.userText.trim()) return showToast('Hãy nhập nội dung bạn nghe được!', 'warning');

    state.isChecking = true;
    renderPlayer();

    const original = state.activeItem.transcript[state.activeSentenceIndex].text;
    const user = state.userText;

    try {
      // 1. Algorithmic Scoring & Diff (Instant & Free)
      const accuracy = similarityPercent(original, user);
      const diffHtml = createDiffHtml(original, user);

      // Track stats
      state.sessionStats.correct += accuracy;
      state.sessionStats.total += 1;

      // 2. Simplified Result (No per-sentence AI for now)
      // AI will be called at the end of the session for a full summary
      state.result = {
        accuracy,
        word_count: original.split(/\s+/).length,
        original,
        diffHtml,
        vocabulary: [], // To be populated by end-session AI
        tips: accuracy >= 90 ? 'Tuyệt vời! Hãy tiếp tục phát huy.' : accuracy >= 70 ? 'Rất tốt, chỉ cần chú ý một vài lỗi nhỏ.' : 'Hãy nghe kỹ lại và chú ý các âm tiết nhé.',
        grammar_note: null
      };

      state.completedSentences.add(state.activeSentenceIndex);

      // 3. Save to DB (Background)
      listeningService.saveDictationRecord({
        session_id: state.currentSessionId,
        user_id: getCurrentUser().id,
        content_id: state.activeItem.id,
        sentence_index: state.activeSentenceIndex,
        original_text: original,
        user_text: user,
        word_accuracy_percent: accuracy,
        ai_feedback: state.result
      });

    } catch (err) {
      console.error(err);
      showToast('Lỗi phân tích kết quả', 'error');
    } finally {
      state.isChecking = false;
      renderPlayer();
    }
  };


  render();
}
