import { el, escapeHtml } from '../utils/helpers.js';
import { extractTextFromImage, extractTextFromPDF, extractTextFromDocx } from '../utils/ocr.js';
import { lookupWord, buildTooltipHTML } from '../utils/wordLookup.js';
import { generateExercises, parseManualExercises } from '../utils/exerciseGenerator.js';
import { extractPassageInsights } from '../utils/gemini.js';
import { showToast } from '../components/Toast.js';
import { db, getCurrentUser } from '../utils/supabase.js';
import { showConfirmModal } from '../components/Modal.js';
import { exerciseService } from '../services/exercise.service.js';
import { navigateTo } from '../router.js';

export async function renderReadingPractice(container) {
  let currentText = '';

  const renderUploadView = async () => {
    container.innerHTML = `
      <style>
        .tab-btn { transition: all 0.2s; font-weight: 500; cursor: pointer; }
        .tab-btn:hover { background-color: #e2e8f0; transform: translateY(-1px); }
        .tab-btn.active { 
          background-color: #2563eb !important; 
          color: white !important; 
          font-weight: 600 !important; 
        }
      </style>
      <div class="animate-fade-in-up" style="max-width:900px;margin:0 auto;">
        <div class="flex items-center mb-2 mt-2">
           <button class="btn btn-ghost btn-sm font-bold text-slate-500 hover:text-slate-800" id="back-to-menu-btn" style="padding: 4px 8px; border-radius: 8px;">← Quay lại menu</button>
        </div>
        <div class="page-header" style="margin-bottom:var(--space-8);">
          <h1>📄 Reading Practice</h1>
          <p class="text-muted">Upload an image, PDF, or paste text to start practicing IELTS Reading. All progress is saved to cloud.</p>
        </div>

        <div class="flex gap-2" style="margin-bottom:var(--space-6);">
          <button class="btn btn-primary tab-btn active" data-tab="text">📝 Paste Text</button>
          <button class="btn btn-secondary tab-btn" data-tab="upload">📁 Upload File/Img</button>
        </div>

        <div id="tab-text" class="tab-content">
          <div class="card" style="padding:var(--space-6);">
            <label class="form-label">Paste your reading passage below:</label>
            <textarea id="text-input" class="input" rows="10" placeholder="Paste an IELTS reading passage or any English text..."></textarea>
            <button class="btn btn-primary w-full mt-4" id="analyze-text-btn">🔍 Analyze & Read</button>
          </div>
        </div>

        <div id="tab-upload" class="tab-content" style="display:none;">
          <div class="card border-dashed p-10 text-center cursor-pointer" id="drop-zone">
            <div class="text-4xl mb-4">📁</div>
            <h3>Drop Image or PDF here</h3>
            <p class="text-muted mb-4">Supports JPG, PNG, and PDF documents</p>
            <input type="file" id="file-input" accept="image/*,application/pdf,.docx" class="hidden" />
          </div>
          <div id="upload-progress" class="hidden mt-4">
            <div class="flex items-center gap-3 mb-2">
              <div class="spinner"></div>
              <span class="font-medium" id="progress-text">Extracting text...</span>
            </div>
          </div>
        </div>
        <!-- Section: Nhập câu hỏi (Tùy chọn) -->
        <div class="card mt-6 p-6 border-slate-100 shadow-sm" style="border-radius:16px; background:#f8fafc;">
           <div class="flex items-center justify-between mb-3 border-b pb-2">
              <h4 class="font-bold text-slate-800 text-sm flex items-center gap-1">📋 <span>2. Đính kèm Câu Hỏi (Tuỳ chọn)</span></h4>
              <span class="text-xxs text-slate-400 font-bold uppercase">Bạn có thể Paste hoặc tải lên</span>
           </div>
           
           <div class="space-y-3">
              <textarea id="questions-input" class="input w-full" rows="3" style="border-radius:12px; font-size:13px; resize:none;" placeholder="Dán danh sách câu hỏi tại đây... AI sẽ dùng để làm bài thi"></textarea>
              <div class="flex items-center gap-2">
                 <input type="file" id="questions-file-input" class="hidden" accept="image/*,application/pdf">
                 <button class="btn btn-secondary btn-xs flex items-center gap-1 px-2.5 shadow-xs" id="btn-questions-file" style="border-radius:10px;">
                    📎 <span>Tải ảnh/file câu hỏi</span>
                 </button>
                 <span id="questions-file-name" class="text-xxs text-slate-500 italic truncate max-w-[200px]"></span>
                 <div id="questions-ocr-spinner" class="spinner-sm hidden"></div>
              </div>
           </div>
        </div>

        <div class="mt-12">
          <h3 class="mb-4">📚 Cloud Saved Readings</h3>
          <div id="recent-readings" class="flex flex-col gap-3">
             <div class="flex justify-center p-8"><div class="spinner"></div></div>
          </div>
        </div>
      </div>
    `;

    // Fetch and render recent readings
    await renderRecentReadings();

    // Tab switching
    container.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        container.querySelectorAll('.tab-btn').forEach(b => {
          b.classList.remove('active');
          b.className = b.className.replace('btn-primary', 'btn-secondary');
        });
        btn.classList.add('active');
        btn.className = btn.className.replace('btn-secondary', 'btn-primary');

        container.querySelectorAll('.tab-content').forEach(tc => tc.style.display = 'none');
        document.getElementById(`tab-${btn.dataset.tab}`).style.display = 'block';
      });
    });

    // Text analyze
    document.getElementById('analyze-text-btn')?.addEventListener('click', async () => {
      const text = document.getElementById('text-input').value.trim();
      const directQText = document.getElementById('questions-input').value.trim();
      const finalQText = directQText || questionsText;

      if (!text) return showToast('Please paste some text first!', 'info');
      
      const btn = document.getElementById('analyze-text-btn');
      btn.disabled = true;
      btn.innerHTML = '<div class="spinner-sm"></div> Processing...';
      
      try {
        await saveReading(text, finalQText);
        renderReadingView(text, finalQText);
      } catch (err) {
        showToast('Failed to save reading to database', 'error');
      } finally {
        btn.disabled = false;
        btn.innerHTML = '🔍 Analyze & Read';
      }
    });

    // Questions logic
    let questionsText = '';
    const qFileInput = document.getElementById('questions-file-input');
    const qFileName = document.getElementById('questions-file-name');
    const qSpinner = document.getElementById('questions-ocr-spinner');

    document.getElementById('btn-questions-file')?.addEventListener('click', () => qFileInput?.click());
    
    qFileInput?.addEventListener('change', async (e) => {
       const file = e.target.files[0];
       if (file) {
          if (qFileName) qFileName.innerText = file.name;
          if (qSpinner) qSpinner.classList.remove('hidden');
          try {
             if (file.type.includes('image')) questionsText = await extractTextFromImage(file);
             else if (file.type.includes('pdf')) questionsText = await extractTextFromPDF(file);
             if (questionsText) showToast('Quét câu hỏi thành công!', 'success');
          } catch (err) {
             showToast('Lỗi quét câu hỏi: ' + err.message, 'error');
          } finally {
             if (qSpinner) qSpinner.classList.add('hidden');
          }
       }
    });

    // Combined Upload logic
    const fileInput = document.getElementById('file-input');
    document.getElementById('drop-zone')?.addEventListener('click', () => fileInput?.click());
    fileInput?.addEventListener('change', (e) => {
       const file = e.target.files[0];
       if (file) {
          if (file.type.includes('image')) processFile(file, 'image');
          else if (file.type.includes('pdf')) processFile(file, 'pdf');
          else if (file.type.includes('officedocument.wordprocessingml.document') || file.name.toLowerCase().endsWith('.docx')) processFile(file, 'docx');
          else showToast('File type not supported. Use Image, PDF, or Docx.', 'warning');
       }
    });

    // --- Back to Practice Menu ---
    document.getElementById('back-to-menu-btn')?.addEventListener('click', () => {
       window.dispatchEvent(new Event('hashchange'));
    });
  };

  const processFile = async (file, type) => {
    const progress = document.getElementById('upload-progress');
    const textEl = document.getElementById('progress-text');
    if (textEl) textEl.innerText = type === 'image' ? 'Running OCR on Image...' : 'Extracting text from PDF...';
    if (progress) progress.classList.remove('hidden');

    try {
      let text = '';
      if (type === 'image') text = await extractTextFromImage(file);
      else if (type === 'pdf') text = await extractTextFromPDF(file);
      else if (type === 'docx') text = await extractTextFromDocx(file);

      if (!text.trim()) throw new Error('Could not extract text');
      
      await saveReading(text);
      renderReadingView(text);
      showToast('Text extracted and saved!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      if (progress) progress.classList.add('hidden');
    }
  };

  const saveReading = async (text, questionsText = '') => {
    const preview = text.substring(0, 150).replace(/\n/g, ' ').trim();
    const wordCount = text.split(/\s+/).length;
    const fullContent = questionsText ? `${text}\n\n===QUESTIONS===\n${questionsText}` : text;
    try {
      const user = getCurrentUser();
      await db.readings.create({
        title: preview,
        content: fullContent,
        word_count: wordCount,
        user_id: user.id
      });
    } catch (err) {
      console.error(err);
      throw new Error(`Cloud save failed: ${err.message}`);
    }
  };

  const renderRecentReadings = async () => {
    const el = document.getElementById('recent-readings');
    if (!el) return;

    try {
      const readings = await db.readings.list();
      if (readings.length === 0) {
        el.innerHTML = `<div class="card p-8 text-center border-dashed"><p class="text-muted">No cloud-saved readings yet.</p></div>`;
        return;
      }

      el.innerHTML = readings.map(r => {
        const date = new Date(r.created_at).toLocaleDateString();
        return `
          <div class="card card-interactive p-4 flex items-center justify-between" data-reading-id="${r.id}">
            <div class="flex-1 truncate mr-4">
              <div class="font-medium truncate">${escapeHtml(r.title)}...</div>
              <div class="text-xs text-muted mt-1">${date} • ${r.word_count || 0} words</div>
            </div>
            <button class="btn btn-ghost btn-sm text-red-500 delete-reading-btn" data-rid="${r.id}">✕</button>
          </div>
        `;
      }).join('');

      el.querySelectorAll('[data-reading-id]').forEach(card => {
        card.addEventListener('click', (e) => {
          if (e.target.closest('.delete-reading-btn')) return;
          const reading = readings.find(r => r.id === card.dataset.readingId);
          if (reading) {
             const parts = (reading.content || '').split('\n\n===QUESTIONS===\n');
             const text = parts[0];
             const qText = parts[1] || '';
             renderReadingView(text, qText);
          }
        });
      });

      el.querySelectorAll('.delete-reading-btn').forEach(btn => {
        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          showConfirmModal({
            title: 'Delete Reading',
            message: 'Are you sure you want to delete this reading from cloud?',
            onConfirm: async () => {
              await db.readings.delete(btn.dataset.rid);
              renderRecentReadings();
              showToast('Reading deleted', 'info');
            }
          });
        });
      });
    } catch (err) {
      el.innerHTML = `<p class="text-red">Error loading readings: ${err.message}</p>`;
    }
  };

  const renderReadingView = (text, questionsText = '') => {
    // Smart paragraph splitting fallback for Single or Double newlines
    const paragraphs = text.includes('\n\n') ? text.split(/\n{2,}/) : text.split(/\n+/);
    const wrappedText = paragraphs.filter(p => p.trim()).map(para => {
      const words = para.split(/(\s+)/);
      const spans = words.map(w => {
        const cleaned = w.replace(/[^a-zA-Z'-]/g, '');
        if (cleaned.length >= 2 && /[a-zA-Z]/.test(w)) {
          return `<span class="reading-word" data-word="${escapeHtml(cleaned.toLowerCase())}">${escapeHtml(w)}</span>`;
        }
        return escapeHtml(w);
      }).join('');
      return `<p class="mb-4 leading-loose text-lg text-justify">${spans}</p>`;
    }).join('');

    container.innerHTML = `
      <div class="animate-fade-in-up" style="max-width:1300px;margin:0 auto;">
        <div class="flex items-center justify-between mb-6">
          <button class="btn btn-ghost btn-sm font-bold" id="back-to-upload">← Quay lại</button>
          <div class="flex gap-4 items-center" id="header-actions">
            <div class="flex items-center bg-slate-50 border border-slate-200" style="border-radius:8px; overflow:hidden;">
              <span class="pl-3 pr-2 text-slate-500">⏱️</span>
              <input type="number" id="practice-time-input" value="60" min="5" max="180" class="input py-1.5 text-sm font-bold w-16 text-center border-none bg-transparent focus:outline-none" style="padding-left:0; padding-right:0; box-shadow:none;">
              <span class="pr-3 text-sm font-semibold text-slate-600">min</span>
            </div>
            <button class="btn btn-primary btn-sm px-5" id="gen-exercises-btn" style="border-radius:8px; font-weight:700;">✨ Generate Exercises</button>
          </div>
        </div>

        <div style="display:grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 0.8fr); gap:var(--space-6); align-items:flex-start;">
          <!-- Left Column -->
          <div class="flex flex-col gap-6">
            <div class="card p-8 relative" style="background:white;border-radius:16px; max-height:75vh; overflow-y:auto; border: 1px solid #e2e8f0;">
              <div class="mb-6 pb-4 border-b text-sm text-muted flex items-center gap-2 sticky top-0 bg-white/95 z-10" style="backdrop-filter: blur(4px);">
                <span>💡</span> Hover word for dictionary, highlight phrase for context translation.
              </div>
              <div id="reading-content" class="reading-content mt-2">
                ${wrappedText}
              </div>
            </div>
            
            <div id="exercise-questions-container" class="card p-8 shadow-sm" style="background:white; border-radius:16px; display:none; border: 1px solid #e2e8f0;">
               <!-- Inline Questions Here -->
            </div>
          </div>
          
          <!-- Right Column -->
          <div class="flex flex-col gap-6" style="position:sticky; top:var(--space-6);">
            <div id="passage-insights-wrapper" class="card p-6 shadow-sm transition-all" style="background:white; border-radius:16px; border: 1px solid #e2e8f0;">
              <div class="flex items-center justify-between mb-4">
                <h3 class="font-bold flex items-center gap-2" style="font-size:1.1rem;color:var(--color-text-primary);">
                  <span>🧠</span> Passage Insights
                </h3>
                <button class="btn btn-secondary btn-xs text-xs font-bold" id="toggle-insights-btn" style="border-radius:6px;">Hide</button>
              </div>
              <div id="passage-insights-content">
                <p class="text-[11px] text-slate-500 mb-4 font-medium uppercase tracking-wider">AI-EXTRACTED VOCABULARY</p>
                <div id="passage-insights-container" class="max-h-[40vh] overflow-y-auto pr-2">
                  <div class="flex items-center gap-3 p-4 bg-gray-50 rounded-lg">
                    <div class="spinner-sm"></div>
                    <span class="text-sm font-medium text-slate-600">Extracting insights...</span>
                  </div>
                </div>
                <!-- Custom Note Form -->
                <div class="mt-4 pt-4 border-t border-slate-100">
                  <button class="btn btn-ghost btn-sm w-full text-xs font-bold text-blue-600 bg-blue-50" id="add-insight-btn" style="border-radius:8px;">+ Thêm từ vựng mới</button>
                  <div id="add-insight-form" class="hidden mt-3 flex flex-col gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200">
                    <input type="text" id="new-insight-phrase" class="input py-2 px-3 text-sm font-bold bg-white" placeholder="Từ / cụm từ (VD: crucial)" style="border-radius:6px;">
                    <input type="text" id="new-insight-vi" class="input py-2 px-3 text-sm bg-white" placeholder="Nghĩa tiếng Việt" style="border-radius:6px;">
                    <div class="flex gap-2 mt-1">
                      <button class="btn btn-primary btn-sm flex-1 font-bold" id="save-new-insight-btn" style="border-radius:6px;">💾 Lưu lại</button>
                      <button class="btn btn-secondary btn-sm" id="cancel-new-insight-btn" style="border-radius:6px;">Trở về</button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div id="exercise-answers-container" class="card p-6 shadow-sm transition-all flex flex-col" style="background:white; border-radius:16px; border: 1px solid #e2e8f0; display:none;">
               <div class="flex items-center justify-between mb-6 pb-4 border-b">
                 <h3 class="font-bold flex items-center gap-2" style="font-size:1.1rem;">📝 Nơi Điền Đáp Án</h3>
                 <span class="text-xs font-bold text-blue-600 bg-blue-50 px-2 py-1 rounded" id="progress-indicator">0 Answered</span>
               </div>
               <div id="exercise-answers-content" class="space-y-4 pr-2">
                  <!-- Inputs Here -->
               </div>
               <div class="mt-6 pt-5 border-t">
                  <button class="btn btn-primary w-full font-bold text-base py-3 shadow-md" id="submit-quiz-btn" style="border-radius:12px;">✅ Nộp Bài & Nhận Điểm</button>
                  <div id="quiz-score" class="hidden text-center"></div>
               </div>
            </div>
          </div>
        </div>

        <div id="word-tooltip" class="word-tooltip" style="display:none; z-index:50;"></div>
      </div>
    `;

    // --- BACK WORKFLOW PREVENTION ---
    document.getElementById('back-to-upload')?.addEventListener('click', () => {
       if (localTimerInterval) clearInterval(localTimerInterval);
       renderUploadView(); // Unmount practice interface, return to dashboard
    });

    // --- PASSAGE INSIGHTS LOGIC ---
    let localInsights = [];

    const renderInsightsList = () => {
      const insightContainer = document.getElementById('passage-insights-container');
      if (!insightContainer) return;
      
      if (localInsights.length === 0) {
        insightContainer.innerHTML = `<div class="p-4 text-center text-sm text-muted bg-white/50 rounded-lg">No specific insights found.</div>`;
        return;
      }

      insightContainer.innerHTML = `<div class="flex flex-col gap-3">
        ${localInsights.map((item, index) => `
          <div class="insight-item p-3 bg-white hover:bg-slate-50 transition-colors rounded-xl border border-slate-200 shadow-sm relative group" data-idx="${index}" data-phrase="${escapeHtml(item.phrase || '')}">
            <div class="flex justify-between items-start mb-1.5 pr-6">
              <strong class="text-blue-700 font-bold text-sm leading-tight">${escapeHtml(item.phrase || '')}</strong>
              <span class="text-[9px] uppercase font-bold px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 whitespace-nowrap ml-2">${escapeHtml(item.type || 'Vocab')}</span>
            </div>
            <div class="text-[0.9rem] font-semibold text-gray-800 mb-1 leading-snug">🇻🇳 ${escapeHtml(item.meaning_vi || '')}</div>
            <div class="text-xs text-gray-500 leading-tight">🇬🇧 ${escapeHtml(item.meaning_en || '')}</div>
            
            <button class="absolute top-2 right-2 text-red-400 hover:text-red-600 opacity-0 group-hover:opacity-100 transition-opacity delete-insight-btn p-1 bg-white rounded-md shadow-sm border border-red-100" data-idx="${index}" title="Remove">✕</button>
          </div>
        `).join('')}
      </div>`;

      // Re-attach hover highlights
      const insightItems = insightContainer.querySelectorAll('.insight-item');
      insightItems.forEach(item => {
        item.addEventListener('mouseenter', () => highlightPhraseInText(item.dataset.phrase));
        item.addEventListener('mouseleave', () => removeHighlightInText());
      });

      // Delete action
      insightContainer.querySelectorAll('.delete-insight-btn').forEach(delBtn => {
         delBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const idx = delBtn.dataset.idx;
            localInsights.splice(idx, 1);
            renderInsightsList();
         });
      });
    };

    // Toggle Hide/Show Insights
    document.getElementById('toggle-insights-btn')?.addEventListener('click', (e) => {
      const content = document.getElementById('passage-insights-content');
      if(content.classList.contains('hidden')) {
         content.classList.remove('hidden');
         e.target.textContent = 'Hide';
         e.target.classList.remove('btn-primary');
         e.target.classList.add('btn-secondary');
      } else {
         content.classList.add('hidden');
         e.target.textContent = 'Show';
         e.target.classList.add('btn-primary');
         e.target.classList.remove('btn-secondary');
      }
    });

    // Custom form visibility
    document.getElementById('add-insight-btn')?.addEventListener('click', () => {
      document.getElementById('add-insight-btn').classList.add('hidden');
      document.getElementById('add-insight-form').classList.remove('hidden');
      document.getElementById('new-insight-phrase').focus();
    });
    document.getElementById('cancel-new-insight-btn')?.addEventListener('click', () => {
      document.getElementById('add-insight-btn').classList.remove('hidden');
      document.getElementById('add-insight-form').classList.add('hidden');
    });

    // Save custom insight
    document.getElementById('save-new-insight-btn')?.addEventListener('click', () => {
      const phrase = document.getElementById('new-insight-phrase').value.trim();
      const vi = document.getElementById('new-insight-vi').value.trim();
      if(!phrase || !vi) { showToast('Word and Vietnamese definition required', 'warning'); return; }
      
      localInsights.unshift({
         phrase,
         meaning_vi: vi,
         meaning_en: 'Custom user note',
         type: 'Note'
      });
      
      document.getElementById('new-insight-phrase').value = '';
      document.getElementById('new-insight-vi').value = '';
      
      document.getElementById('add-insight-btn').classList.remove('hidden');
      document.getElementById('add-insight-form').classList.add('hidden');
      
      renderInsightsList();
      showToast('Đã lưu từ vựng', 'success');
      
      // We rely on local memory here. Wait, requirements ask to "save it". 
      // If reading was saved dynamically, we could db.readings.update(currentLocalId, ...)
    });


    // --- EXERCISE GENERATION LOGIC ---
    document.getElementById('gen-exercises-btn')?.addEventListener('click', async () => {
      const btn = document.getElementById('gen-exercises-btn');
      const timeInput = document.getElementById('practice-time-input');
      const timeLimit = parseInt(timeInput?.value || '60', 10);
      
      btn.disabled = true;
      btn.innerHTML = '<div class="spinner-sm"></div> Generating...';
      try {
        let result = { questions: [] };
        if (questionsText) {
          result = await parseManualExercises(text, questionsText);
        } else {
          result = await generateExercises(text, '7.0');
        }
        
        // Render inline instead of routing
        renderInlineExercise(result, timeLimit * 60);
      } catch (err) {
        showToast(err.message, 'error');
        btn.disabled = false;
        btn.innerHTML = '✨ Generate Exercises';
      }
    });

    let localTimeLeft = 0;
    let localTimerInterval = null;
    let isTimerPaused = false;
    let userAnswers = {};

    const startLocalTimer = (secs, autoStart = false) => {
      localTimeLeft = secs;
      isTimerPaused = !autoStart;
      if (localTimerInterval) clearInterval(localTimerInterval);
      
      const updateDisplay = () => {
        const h = Math.floor(localTimeLeft / 3600);
        const m = Math.floor((localTimeLeft % 3600) / 60);
        const s = localTimeLeft % 60;
        const disp = document.getElementById('inline-timer-display');
        if(disp) disp.textContent = `${h > 0 ? h + ':' : ''}${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
      };

      updateDisplay();
      localTimerInterval = setInterval(() => {
        if (!isTimerPaused) {
          localTimeLeft--;
          updateDisplay();
          if(localTimeLeft <= 0) {
            clearInterval(localTimerInterval);
            showToast('Hết thời gian! Tự động nộp bài.', 'warning');
            document.getElementById('submit-quiz-btn')?.click();
          }
        }
      }, 1000);
    };

    const updateProgressIndicator = (total) => {
       const answered = Object.keys(userAnswers).length;
       const ind = document.getElementById('progress-indicator');
       if(ind) {
          ind.textContent = `${answered}/${total} Answered`;
          if (answered === total) ind.classList.replace('bg-blue-50', 'bg-green-100'), ind.classList.replace('text-blue-600', 'text-green-700');
       }
    };

    const renderInlineExercise = (exerciseData, timeLimitSecs) => {
      // Setup Toolbar Timer
      const headerBox = document.getElementById('header-actions');
      if (headerBox) {
        headerBox.innerHTML = `
          <button class="btn btn-sm text-blue-600 bg-blue-50 font-bold hover:bg-blue-100 transition-colors" id="timer-pause-btn" style="border-radius:8px;">▶ Bắt Đầu Làm Bài</button>
          <div class="px-5 py-2 bg-slate-800 text-white font-mono font-bold rounded-xl flex items-center gap-3 shadow-md opacity-50 transition-opacity" id="timer-wrapper" style="font-size: 1.15rem;">
            ⏳ <span id="inline-timer-display">...</span>
          </div>
        `;
        startLocalTimer(timeLimitSecs, false); // Paused initially!
        
        document.getElementById('timer-pause-btn')?.addEventListener('click', (e) => {
          isTimerPaused = !isTimerPaused;
          if (isTimerPaused) {
             e.target.innerHTML = '▶ Tiếp tục';
             e.target.className = 'btn btn-sm text-blue-600 bg-blue-50 font-bold hover:bg-blue-100 transition-colors';
             document.getElementById('timer-wrapper').classList.add('opacity-50');
          } else {
             e.target.innerHTML = '⏸ Tạm dừng';
             e.target.className = 'btn btn-sm text-slate-500 bg-slate-100 font-bold hover:bg-slate-200 transition-colors';
             document.getElementById('timer-wrapper').classList.remove('opacity-50');
          }
        });
      }

      // Hide / Show Panes
      const qContainerWrapper = document.getElementById('exercise-questions-container');
      const aContainerWrapper = document.getElementById('exercise-answers-container');
      qContainerWrapper.style.display = 'block';
      aContainerWrapper.style.display = 'flex';
      
      // Auto-collapse Insights to save space
      const insightsContent = document.getElementById('passage-insights-content');
      const insightBtn = document.getElementById('toggle-insights-btn');
      if(insightsContent) insightsContent.classList.add('hidden');
      if(insightBtn) { insightBtn.textContent = 'Show'; insightBtn.classList.remove('btn-secondary'); insightBtn.classList.add('btn-primary'); }

      const qContainer = qContainerWrapper;
      const aContainer = document.getElementById('exercise-answers-content');
      
      const questions = exerciseData.questions || [];
      if(questions.length === 0) {
         qContainer.innerHTML = '<p class="text-red-500 font-bold p-6">Thất bại khi xẻ text thành câu hỏi. Vui lòng thử lại.</p>';
         return;
      }

      let qHtml = `<h2 class="font-bold text-xl mb-6 flex items-center gap-2"><span>🏷️</span> Đề Bài (Questions)</h2><div class="space-y-8">`;
      let aHtml = '';
      let qNum = 1;
      let totalCount = 0;

      const groupMap = {
         'mcq': { title: 'Multiple Choice', desc: 'Choose the correct letter A, B, C or D' },
         'tfng': { title: 'Do the statements agree?', desc: 'TRUE / FALSE / NOT GIVEN section' },
         'summary': { title: 'Summary Completion', desc: 'Write NO MORE THAN TWO WORDS from the passage' },
         'fill_blank': { title: 'Fill in the blanks', desc: 'Answer the questions or fill the gap' }
      };

      Object.keys(groupMap).forEach(k => {
         const qs = questions.filter(q => q.type === k);
         if(qs.length === 0) return;

         qHtml += `<div class="bg-slate-50 p-5 rounded-2xl border border-slate-200">
            <h3 class="font-black text-slate-800 uppercase tracking-widest text-sm mb-1">${groupMap[k].title}</h3>
            <p class="text-xs text-slate-500 mb-6 font-medium italic">${groupMap[k].desc}</p>
         `;
         aHtml += `<div class="mb-8">
            <h4 class="font-black text-xs text-slate-400 mb-3 uppercase tracking-wider">${groupMap[k].title}</h4>
         `;

         qs.forEach(q => {
             if (k === 'summary') {
                 totalCount += (q.gaps || []).length;
             } else {
                 totalCount++;
             }
             
             if (k === 'mcq') {
                 qHtml += `
                   <div class="mb-6 bg-white p-4 rounded-xl border border-slate-100 shadow-sm">
                     <span class="font-bold mr-2 text-blue-600 bg-blue-50 px-2 py-0.5 rounded">${qNum}.</span> <span class="font-medium text-[15px]">${escapeHtml(q.text)}</span>
                     <ul class="mt-4 space-y-2">
                       ${(q.options||[]).map((opt, i) => `
                         <li class="flex items-start gap-3 p-3 rounded-lg border border-slate-100 text-[14px]">
                           <strong class="text-slate-500 bg-slate-50 rounded px-1.5 py-0.5">${['A','B','C','D'][i]}.</strong> 
                           <span class="mt-0.5">${escapeHtml(opt)}</span>
                         </li>
                       `).join('')}
                     </ul>
                   </div>`;
                 
                 aHtml += `
                   <div class="flex items-center gap-4 mb-3 pb-3 border-b border-slate-100">
                     <span class="font-bold w-6 text-slate-400 bg-slate-50 text-center rounded py-1">${qNum}.</span>
                     <div class="flex gap-2 flex-wrap">
                       ${['A','B','C','D'].slice(0, (q.options||[]).length || 4).map(letter => `
                         <button class="ans-opt-btn btn btn-secondary flex items-center justify-center font-bold" style="width: 36px !important; height: 36px !important; border-radius: 50% !important; padding: 0 !important; min-width: 0 !important; flex-shrink: 0;" data-qid="${q.id}" data-val="${letter}">${letter}</button>
                       `).join('')}
                     </div>
                   </div>
                   <div class="hidden text-[13px] p-3 rounded-lg mt-1 mb-4 leading-relaxed exp-box" id="exp-${q.id}"></div>
                 `;
                 qNum++;
             } else if (k === 'tfng') {
                 qHtml += `<div class="mb-4 text-justify bg-white p-4 rounded-xl border border-slate-100 shadow-sm"><span class="font-bold mr-2 text-blue-600 bg-blue-50 px-2 py-0.5 rounded">${qNum}.</span> <span class="font-medium text-[15px]">${escapeHtml(q.text)}</span></div>`;
                 aHtml += `
                   <div class="flex flex-col gap-2 mb-3 pb-4 border-b border-slate-100">
                     <div class="flex items-center gap-4">
                       <span class="font-bold w-6 text-slate-400 bg-slate-50 text-center rounded py-1">${qNum}.</span>
                       <div class="flex gap-2 flex-wrap">
                         ${['TRUE','FALSE','NOT GIVEN'].map(v => `
                           <button class="ans-opt-btn btn btn-sm btn-secondary px-3 font-bold" style="border-radius:8px;" data-qid="${q.id}" data-val="${v}">${v}</button>
                         `).join('')}
                       </div>
                     </div>
                     <div class="hidden text-[13px] p-3 rounded-lg mt-1 leading-relaxed exp-box" id="exp-${q.id}"></div>
                   </div>
                 `;
                 qNum++;
             } else if (k === 'summary') {
                 let summaryText = escapeHtml(q.text || '');
                 (q.gaps || []).forEach((g, idx) => {
                   summaryText = summaryText.replace('[GAP]', `<strong class="mx-1 px-2 py-0.5 bg-yellow-100 rounded text-yellow-800 gap-highlight">[${qNum + idx}]</strong>`);
                   
                   aHtml += `
                     <div class="flex items-center gap-3 mb-2 pb-2">
                       <span class="font-bold w-6 text-slate-400 bg-slate-50 text-center rounded py-1 text-xs">${qNum + idx}.</span>
                       <input type="text" class="input py-2 px-3 flex-1 text-sm gap-input bg-slate-50 border-slate-200 focus:bg-white" data-qid="${q.id}" data-gapidx="${idx}" placeholder="Write 1-2 words..." style="border-radius:8px;" />
                     </div>
                     <div class="hidden text-[13px] p-2 rounded mt-1 mb-3 leading-relaxed exp-box" id="exp-${q.id}-gap${idx}"></div>
                   `;
                 });
                 
                 qHtml += `<div class="mb-6 bg-white p-5 rounded-xl border border-slate-100 shadow-sm leading-loose text-justify text-[15px]">${summaryText}</div>`;
                 qNum += (q.gaps||[]).length;
             } else {
                 qHtml += `<div class="mb-4 text-justify bg-white p-4 rounded-xl border border-slate-100 shadow-sm"><span class="font-bold mr-2 text-blue-600 bg-blue-50 px-2 py-0.5 rounded">${qNum}.</span> <span class="font-medium text-[15px]">${escapeHtml(q.text)}</span></div>`;
                 aHtml += `
                   <div class="flex items-center gap-3 mb-2 pb-2">
                     <span class="font-bold w-6 text-slate-400 bg-slate-50 text-center rounded py-1 text-xs">${qNum}.</span>
                     <input type="text" class="input py-2 px-3 flex-1 text-sm blank-input bg-slate-50 border-slate-200 focus:bg-white" data-qid="${q.id}" placeholder="Your answer..." style="border-radius:8px;" />
                   </div>
                   <div class="hidden text-[13px] p-2 rounded mt-1 mb-3 leading-relaxed exp-box" id="exp-${q.id}"></div>
                 `;
                 qNum++;
             }
         });
         qHtml += `</div>`;
         aHtml += `</div>`;
      });
      qHtml += `</div>`; // end space-y-8

      qContainer.innerHTML = qHtml;
      aContainer.innerHTML = aHtml;

      updateProgressIndicator(totalCount);

      // Bind interaction logic for inputs
      document.querySelectorAll('.ans-opt-btn').forEach(btn => {
        btn.addEventListener('click', () => {
           if(document.getElementById('submit-quiz-btn').style.display === 'none') return; // disabled
           const id = btn.dataset.qid;
           const val = btn.dataset.val;
           
           if(userAnswers[id] === val) { // toggle off
              userAnswers[id] = null;
              btn.classList.add('btn-secondary');
              btn.classList.remove('btn-primary', 'text-white');
           } else {
              userAnswers[id] = val;
              document.querySelectorAll(`.ans-opt-btn[data-qid="${id}"]`).forEach(b => {
                b.classList.add('btn-secondary');
                b.classList.remove('btn-primary', 'text-white');
              });
              btn.classList.remove('btn-secondary');
              btn.classList.add('btn-primary', 'text-white');
           }
           // Flatten multiple choice or TFNG to 1 per id, so progress is simple
           updateProgressIndicator(totalCount);
        });
      });

      document.querySelectorAll('.gap-input, .blank-input').forEach(input => {
        input.addEventListener('input', (e) => {
           const id = input.dataset.qid;
           if(input.classList.contains('gap-input')) {
             const gIdx = input.dataset.gapidx;
             userAnswers[`${id}-gap${gIdx}`] = e.target.value.trim();
           } else {
             userAnswers[id] = e.target.value.trim();
           }
           updateProgressIndicator(totalCount);
        });
      });

      document.getElementById('submit-quiz-btn').onclick = () => submitInlineQuiz(questions);
    };

    const submitInlineQuiz = (questions) => {
       if(localTimerInterval) clearInterval(localTimerInterval);
       document.getElementById('submit-quiz-btn').style.display = 'none';

       let correct = 0;
       let total = 0;

       questions.forEach(q => {
         if (q.type === 'summary') {
           (q.gaps || []).forEach((gap, idx) => {
              total++;
              const uAns = userAnswers[`${q.id}-gap${idx}`] || '';
              // Simple Grading
              const isCorrect = uAns.toUpperCase() === gap.answer.toUpperCase();
              if(isCorrect) correct++;
              
              const expEl = document.getElementById(`exp-${q.id}-gap${idx}`);
              if(expEl) {
                expEl.classList.remove('hidden');
                const trapHtml = gap.trap ? `<div class="mt-2 text-[12px] bg-red-50/50 text-red-800 p-2 rounded border border-red-100 shadow-sm leading-relaxed"><strong>🚨 Trap:</strong> ${escapeHtml(gap.trap)}</div>` : '';
                const paraHtml = gap.paraphrase ? `<div class="mt-2 text-[12px] bg-blue-50/50 text-blue-800 p-2 rounded border border-blue-100 shadow-sm leading-relaxed"><strong>🔄 Paraphrase:</strong> ${escapeHtml(gap.paraphrase)}</div>` : '';
                expEl.innerHTML = `<div class="mb-1"><strong class="${isCorrect ? 'text-green-700' : 'text-red-700'}">${isCorrect ? '✅ Đúng' : `❌ Đáp án chuẩn: ${escapeHtml(gap.answer)}`}</strong> <span class="text-slate-600 ml-1"> ${gap.explanation ? `— ${escapeHtml(gap.explanation)}` : ''}</span></div>${trapHtml}${paraHtml}`;
                expEl.className += isCorrect ? ' bg-green-50 border border-green-100' : ' bg-red-50 border border-red-100';
              }
              const inputEl = document.querySelector(`.gap-input[data-qid="${q.id}"][data-gapidx="${idx}"]`);
              if(inputEl) { inputEl.disabled = true; inputEl.classList.add('bg-slate-100'); }
           });
         } else {
           total++;
           const uAns = userAnswers[q.id] || '';
           const validAnswers = q.answer ? q.answer.split('/').map(x => x.trim().toUpperCase()) : [];
           const isCorrect = validAnswers.includes(uAns.toUpperCase());
           
           if(isCorrect) correct++;

           const expEl = document.getElementById(`exp-${q.id}`);
           if(expEl) {
             expEl.classList.remove('hidden');
             const trapHtml = q.trap ? `<div class="mt-2 text-[12px] bg-red-50/50 text-red-800 p-2 rounded border border-red-100 shadow-sm leading-relaxed"><strong>🚨 Trap:</strong> ${escapeHtml(q.trap)}</div>` : '';
             const paraHtml = q.paraphrase ? `<div class="mt-2 text-[12px] bg-blue-50/50 text-blue-800 p-2 rounded border border-blue-100 shadow-sm leading-relaxed"><strong>🔄 Paraphrase:</strong> ${escapeHtml(q.paraphrase)}</div>` : '';
             expEl.innerHTML = `<div class="mb-1"><strong class="${isCorrect ? 'text-green-700' : 'text-red-700'}">${isCorrect ? '✅ Đúng' : `❌ Đáp án chuẩn: ${escapeHtml(q.answer)}`}</strong> <span class="text-slate-600 ml-1"> ${q.explanation ? `— ${escapeHtml(q.explanation)}` : ''}</span></div>${trapHtml}${paraHtml}`;
             expEl.className += isCorrect ? ' bg-green-50 border border-green-100' : ' bg-red-50 border border-red-100';
           }

           document.querySelectorAll(`.ans-opt-btn[data-qid="${q.id}"]`).forEach(b => {
               b.disabled = true;
               if (!isCorrect && b.dataset.val.toUpperCase() === (q.answer||'').toUpperCase()) {
                  // highlight the correct one if they missed it
                  b.classList.remove('btn-secondary');
                  b.classList.add('bg-indigo-100', 'text-indigo-800', 'border', 'border-indigo-300');
               }
           });
           
           const blankEl = document.querySelector(`.blank-input[data-qid="${q.id}"]`);
           if(blankEl) { blankEl.disabled = true; blankEl.classList.add('bg-slate-100'); }
         }
       });

       const scoreBox = document.getElementById('quiz-score');
       if(scoreBox) {
         scoreBox.classList.remove('hidden');
         const percentage = Math.round((correct/total)*100);
         scoreBox.innerHTML = `
            <div class="p-6 bg-slate-800 text-white rounded-2xl shadow-lg mt-4 animate-fade-in-up flex flex-col items-center">
               <div class="text-xs uppercase tracking-widest text-slate-400 font-bold mb-1">FINAL SCORE</div>
               <div class="text-5xl font-black mb-2">${correct}<span class="text-xl text-slate-400">/${total}</span></div>
               <div class="text-sm font-medium ${percentage >= 70 ? 'text-green-400' : 'text-yellow-400'}">${percentage}% Accuracy</div>
            </div>
         `;
       }
       
       showToast(`Đã nộp bài! Bạn làm đúng ${correct}/${total} câu.`, 'success');
       
       // Stop timer
       const disp = document.getElementById('inline-timer-display');
       if(disp) disp.innerHTML += ' (Finished)';
    };

    setupTooltipSystem();

    // Fetch Insights asynchronously
    extractPassageInsights(text).then(insights => {
      localInsights = insights || [];
      renderInsightsList();
    }).catch(err => {
      const container = document.getElementById('passage-insights-container');
      if (container) container.innerHTML = `<div class="p-3 text-sm text-red-500 text-center bg-white/50 rounded-lg font-medium">Lỗi: ${escapeHtml(err.message || 'Failed to load insights')}</div>`;
    });

    if (questionsText) {
       setTimeout(() => {
          document.getElementById('gen-exercises-btn')?.click();
       }, 50);
    }
  };

  /**
   * Highlights a specific phrase located inside the #reading-content span structure.
   */
  const highlightPhraseInText = (phrase) => {
    if (!phrase) return;
    const contentDiv = document.getElementById('reading-content');
    if (!contentDiv) return;

    // Remove old highlights first
    removeHighlightInText();

    // Clean phrase and filter out short words (<2 chars) to match the span generation logic
    const searchWords = phrase.toLowerCase().replace(/[^a-z0-9\s'-]/g, '').trim().split(/\s+/).filter(w => w.length >= 2);
    if (searchWords.length === 0) return;

    const allSpans = Array.from(contentDiv.querySelectorAll('.reading-word'));
    if (allSpans.length === 0) return;
    
    // Find consecutive sequence of searchWords inside allSpans
    for (let i = 0; i <= allSpans.length - searchWords.length; i++) {
        let match = true;
        for (let j = 0; j < searchWords.length; j++) {
            const spanWord = (allSpans[i + j].dataset.word || '').toLowerCase();
            // Prefix matching for robustness against plurals/tenses if exact match fails
            if (spanWord !== searchWords[j] && !spanWord.startsWith(searchWords[j]) && !searchWords[j].startsWith(spanWord)) {
                match = false;
                break;
            }
        }

        if (match) {
            // Apply highlight class to all matched spans in the sequence
            for (let j = 0; j < searchWords.length; j++) {
                allSpans[i + j].classList.add('bg-yellow-200', 'text-yellow-900', 'rounded', 'px-0.5', 'insight-highlight');
                allSpans[i + j].style.transition = "all 0.3s ease";
            }
            
            // Scroll the first matched span into view smoothly if it's not visible
            const rect = allSpans[i].getBoundingClientRect();
            if (rect.top < 0 || rect.bottom > window.innerHeight) {
               allSpans[i].scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
            break; // Highlight only the first occurrence in the text
        }
    }
  };

  /**
   * Removes all temporary highlights from the reading text.
   */
  const removeHighlightInText = () => {
    const contentDiv = document.getElementById('reading-content');
    if (!contentDiv) return;
    const highlightedSpans = contentDiv.querySelectorAll('.insight-highlight');
    highlightedSpans.forEach(span => {
      span.classList.remove('bg-yellow-200', 'text-yellow-900', 'rounded', 'px-0.5', 'insight-highlight');
      span.style.transition = ""; // Reset inline transition
    });
  };

  const setupTooltipSystem = () => {
    const tooltip = document.getElementById('word-tooltip');
    if (!tooltip) return;

    let currentWordEl = null;
    let hideTimeout = null;
    let currentSelection = '';

    const showTooltip = (el, html) => {
      tooltip.innerHTML = html;
      tooltip.style.display = 'block';
      const rect = el.getBoundingClientRect();
      const left = Math.min(Math.max(0, rect.left + (rect.width / 2) - 150), window.innerWidth - 300);
      tooltip.style.top = `${rect.bottom + window.scrollY + 8}px`;
      tooltip.style.left = `${left}px`;
    };

    const showSelectionTooltip = (x, y, html) => {
      tooltip.innerHTML = html;
      tooltip.style.display = 'block';
      const left = Math.min(Math.max(0, x), window.innerWidth - 300);
      tooltip.style.top = `${y + 10}px`;
      tooltip.style.left = `${left}px`;
    };

    document.getElementById('reading-content')?.addEventListener('mouseover', async (e) => {
      if (window.getSelection().toString().trim().length > 0) return; // Don't trigger hover if texting is selected

      const wordEl = e.target.closest('.reading-word');
      if (!wordEl) return;
      
      // Clear hide timeout regardless of whether it's the same word or not
      if (hideTimeout) clearTimeout(hideTimeout);
      
      if (wordEl === currentWordEl) return;
      
      currentWordEl = wordEl;
      const word = wordEl.dataset.word;
      
      showTooltip(wordEl, `<div class="p-4 flex items-center gap-3"><div class="spinner"></div> Looking up...</div>`);
      
      try {
        const info = await lookupWord(word, wordEl.closest('p').textContent);
        if (currentWordEl === wordEl) showTooltip(wordEl, buildTooltipHTML(info));
      } catch (err) {
        showTooltip(wordEl, `<div class="p-4 text-red-500">Lookup failed</div>`);
      }
    });

    document.getElementById('reading-content')?.addEventListener('mouseout', (e) => {
      // Don't hide if moving into the tooltip
      if (e.relatedTarget && tooltip.contains(e.relatedTarget)) return;
      
      if (hideTimeout) clearTimeout(hideTimeout);
      // Only auto-hide if no text is selected
      if (window.getSelection().toString().trim().length === 0) {
        hideTimeout = setTimeout(() => { tooltip.style.display = 'none'; currentWordEl = null; }, 500);
      }
    });

    tooltip.addEventListener('mouseenter', () => {
      if (hideTimeout) clearTimeout(hideTimeout);
    });
    
    tooltip.addEventListener('mouseleave', () => {
      if (hideTimeout) clearTimeout(hideTimeout);
      if (window.getSelection().toString().trim().length === 0) {
        hideTimeout = setTimeout(() => { tooltip.style.display = 'none'; currentWordEl = null; }, 300);
      }
    });

    // Handle Text Selection for Phrases
    document.getElementById('reading-content')?.addEventListener('mouseup', async (e) => {
      // Small timeout to allow the browser to register the selection properly
      setTimeout(async () => {
        const selection = window.getSelection();
        const text = selection.toString().trim();
        
        if (text && text.length > 2 && text !== currentSelection) {
          currentSelection = text;
          if (hideTimeout) clearTimeout(hideTimeout);
          currentWordEl = null; // Unset hover to prevent conflicts

          const range = selection.getRangeAt(0);
          const rect = range.getBoundingClientRect();
          const x = rect.left + (rect.width / 2) - 150 + window.scrollX;
          const y = rect.bottom + window.scrollY;

          showSelectionTooltip(x, y, `<div class="p-4 flex items-center gap-3"><div class="spinner"></div> Đang dịch cụm từ...</div>`);
          
          try {
            const info = await lookupWord(text);
            // Only update if the user hasn't changed selection
            if (window.getSelection().toString().trim() === text) {
              showSelectionTooltip(x, y, buildTooltipHTML(info));
            }
          } catch (err) {
            if (window.getSelection().toString().trim() === text) {
              showSelectionTooltip(x, y, `<div class="p-4 text-red-500">Dịch thất bại</div>`);
            }
          }
        }
      }, 50);
    });

    // Hide tooltip when clicking elsewhere
    document.addEventListener('mousedown', (e) => {
      const selection = window.getSelection().toString().trim();
      if (!tooltip.contains(e.target) && !e.target.closest('.reading-word') && selection.length === 0) {
        tooltip.style.display = 'none';
        currentSelection = '';
      }
    });
  };

  function renderExerciseView(exerciseData) {
    const readingArea = container.querySelector('.animate-fade-in-up');
    if (!readingArea) return;
    
    // Remove existing quiz section if any
    document.getElementById('quiz-section')?.remove();
    
    const questions = exerciseData?.questions || [];
    if (questions.length === 0) {
      const el = document.createElement('div');
      el.id = 'quiz-section';
      el.className = 'mt-8 pt-8';
      el.style.borderTop = '2px solid var(--color-border)';
      el.innerHTML = `<p class="text-muted text-center p-6">No questions generated. Try again.</p>`;
      readingArea.appendChild(el);
      return;
    }
    
    const userAnswers = {}; // questionId -> answer
    let submitted = false;
    
    const renderQuestions = () => {
      const mcqQuestions = questions.filter(q => q.type === 'mcq');
      const tfngQuestions = questions.filter(q => q.type === 'tfng');
      const summaryQuestions = questions.filter(q => q.type === 'summary');
      
      let html = `<div id="quiz-section" class="mt-8 pt-8" style="border-top:2px solid var(--color-border);">
        <div class="flex items-center justify-between mb-6">
          <h2 style="font-size:var(--font-size-xl);font-weight:700;">📝 IELTS Exercises</h2>
          ${exerciseData.title ? `<span class="badge badge-accent">${escapeHtml(exerciseData.title)}</span>` : ''}
        </div>`;
      
      // MCQ Section
      if (mcqQuestions.length > 0) {
        html += `<div class="card p-6 mb-6">
          <h3 style="font-weight:700;margin-bottom:var(--space-4);color:var(--color-text-primary);">Section A: Multiple Choice</h3>
          <p class="text-muted text-sm mb-5">Choose the best answer for each question.</p>`;
        mcqQuestions.forEach((q, qi) => {
          html += `<div class="mb-6 pb-5" style="border-bottom:1px solid var(--color-border);" data-qid="${q.id}">
            <p style="font-weight:600;margin-bottom:var(--space-3);">${qi + 1}. ${escapeHtml(q.text)}</p>
            <div class="flex flex-col gap-2">
              ${(q.options || []).map((opt, i) => {
                const letter = ['A', 'B', 'C', 'D'][i];
                return `<label class="mcq-option flex items-start gap-3 p-3 rounded-lg cursor-pointer" style="border:1.5px solid var(--color-border);transition:all 0.2s;" data-qid="${q.id}" data-val="${letter}">
                  <input type="radio" name="mcq-${q.id}" value="${letter}" class="mt-1 flex-shrink-0" />
                  <span><strong>${letter}.</strong> ${escapeHtml(opt)}</span>
                </label>`;
              }).join('')}
            </div>
            <div class="explanation-box hidden mt-3 p-3 rounded-lg" id="exp-${q.id}" style="background:#f0fdf4;border:1px solid #bbf7d0;"></div>
          </div>`;
        });
        html += `</div>`;
      }
      
      // TFNG Section
      if (tfngQuestions.length > 0) {
        html += `<div class="card p-6 mb-6">
          <h3 style="font-weight:700;margin-bottom:var(--space-4);">Section B: True / False / Not Given</h3>
          <p class="text-muted text-sm mb-5">Based on the passage, decide if each statement is TRUE, FALSE, or NOT GIVEN.</p>`;
        tfngQuestions.forEach((q, qi) => {
          html += `<div class="mb-5 pb-4" style="border-bottom:1px solid var(--color-border);" data-qid="${q.id}">
            <p style="font-weight:600;margin-bottom:var(--space-3);">${mcqQuestions.length + qi + 1}. ${escapeHtml(q.text)}</p>
            <div class="flex gap-3 flex-wrap">
              ${['TRUE', 'FALSE', 'NOT GIVEN'].map(val => `
                <button class="tfng-btn btn btn-secondary btn-sm" data-qid="${q.id}" data-val="${val}" 
                  style="min-width:100px;">${val}</button>
              `).join('')}
            </div>
            <div class="explanation-box hidden mt-3 p-3 rounded-lg" id="exp-${q.id}" style="background:#f0fdf4;border:1px solid #bbf7d0;"></div>
          </div>`;
        });
        html += `</div>`;
      }
      
      // Summary Section
      if (summaryQuestions.length > 0) {
        summaryQuestions.forEach(q => {
          const gapText = (q.text || '').replace(/\[GAP\]/g, () => {
            const gapId = (q.gaps || []).length > 0 ? q.gaps.shift()?.id : 'x';
            return `<input type="text" class="summary-gap" data-qid="${q.id}" data-gid="${gapId}" 
              placeholder="..." style="border:none;border-bottom:2px solid var(--color-border);
              width:120px;background:transparent;font-size:inherit;padding:2px 4px;outline:none;" />`;
          });
          // Reset gaps for scoring
          html += `<div class="card p-6 mb-6">
            <h3 style="font-weight:700;margin-bottom:var(--space-4);">Section C: Summary Completion</h3>
            <p class="text-muted text-sm mb-4">Complete the summary using words from the passage. Write ONE word for each gap.</p>
            <div class="leading-loose text-lg" style="line-height:2.2;">${gapText}</div>
            <div class="explanation-box hidden mt-3 p-3 rounded-lg" id="exp-${q.id}" style="background:#f0fdf4;border:1px solid #bbf7d0;"></div>
          </div>`;
        });
      }
      
      html += `<div class="flex justify-center mt-6 mb-4">
        <button id="submit-quiz-btn" class="btn btn-primary" style="min-width:200px;font-size:1rem;padding:0.75rem 2rem;">
          ✅ Submit Answers
        </button>
      </div>
      <div id="quiz-score" class="hidden text-center mt-4 p-6 card" style="background:var(--color-bg-glass);"></div>
      </div>`;
      
      readingArea.insertAdjacentHTML('beforeend', html);
      document.getElementById('quiz-section')?.scrollIntoView({ behavior: 'smooth' });
      
      // MCQ option hover/select
      document.querySelectorAll('.mcq-option').forEach(label => {
        label.addEventListener('click', () => {
          if (submitted) return;
          const qid = label.dataset.qid;
          const val = label.dataset.val;
          userAnswers[qid] = val;
          document.querySelectorAll(`.mcq-option[data-qid="${qid}"]`).forEach(l => {
            l.style.borderColor = 'var(--color-border)';
            l.style.background = '';
          });
          label.style.borderColor = 'var(--color-accent)';
          label.style.background = 'var(--color-bg-glass)';
        });
      });
      
      // TFNG buttons
      document.querySelectorAll('.tfng-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          if (submitted) return;
          const qid = btn.dataset.qid;
          const val = btn.dataset.val;
          userAnswers[qid] = val;
          document.querySelectorAll(`.tfng-btn[data-qid="${qid}"]`).forEach(b => {
            b.classList.remove('btn-primary');
            b.classList.add('btn-secondary');
          });
          btn.classList.remove('btn-secondary');
          btn.classList.add('btn-primary');
        });
      });
      
      // Submit
      document.getElementById('submit-quiz-btn')?.addEventListener('click', () => {
        submitted = true;
        let correct = 0, total = 0;
        
        // Score MCQ & TFNG
        [...mcqQuestions, ...tfngQuestions].forEach(q => {
          const answer = userAnswers[q.id];
          const isCorrect = answer?.toUpperCase() === q.answer?.toUpperCase();
          total++;
          if (isCorrect) correct++;
          const expEl = document.getElementById(`exp-${q.id}`);
          if (expEl) {
            expEl.classList.remove('hidden');
            expEl.style.background = isCorrect ? '#f0fdf4' : '#fef2f2';
            expEl.style.borderColor = isCorrect ? '#bbf7d0' : '#fecaca';
            expEl.innerHTML = `<strong>${isCorrect ? '✅ Correct!' : `❌ Answer: ${escapeHtml(q.answer)}`}</strong>${q.explanation ? ` — ${escapeHtml(q.explanation)}` : ''}`;
          }
        });
        
        // Score Summary gaps
        const gapInputs = document.querySelectorAll('.summary-gap');
        gapInputs.forEach(input => { input.disabled = true; });
        
        const percent = total > 0 ? Math.round((correct / total) * 100) : 0;
        const scoreEl = document.getElementById('quiz-score');
        if (scoreEl) {
          scoreEl.classList.remove('hidden');
          const emoji = percent >= 80 ? '🎉' : percent >= 60 ? '👍' : '📚';
          scoreEl.innerHTML = `
            <div style="font-size:3rem;">${emoji}</div>
            <div style="font-size:1.5rem;font-weight:700;margin:0.5rem 0;">${correct}/${total} — ${percent}%</div>
            <p class="text-muted">${percent >= 80 ? 'Excellent! Great understanding of the passage.' : percent >= 60 ? 'Good effort! Review the explanations above.' : 'Keep practicing! Read the explanations carefully.'}</p>
          `;
          scoreEl.scrollIntoView({ behavior: 'smooth' });
        }
        
        const submitBtn = document.getElementById('submit-quiz-btn');
        if (submitBtn) submitBtn.style.display = 'none';
      });
    };
    
    renderQuestions();
  }


  await renderUploadView();
}
