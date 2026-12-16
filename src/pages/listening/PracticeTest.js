import { escapeHtml } from '../../utils/helpers.js';
import { renderIcon } from '../../utils/icons.js';
import { navigateTo } from '../../router.js';
import { getCurrentUser } from '../../utils/supabase.js';
import { exerciseService } from '../../services/exercise.service.js';
import { listeningService } from '../../services/listening.service.js';
import { supabaseUpload, SUPABASE_URL } from '../../core/db.js';
import { showToast } from '../../components/Toast.js';

export async function renderPracticeTestMode(selector) {
  const container = document.querySelector(selector);
  if (!container) return;

  const state = {
    view: 'selection', // 'selection', 'teacher_list', 'self_create'
    exams: [],
    isLoading: false,
    selectedFile: null,
    activeTab: 'url', // 'url' or 'upload'
  };

  const render = () => {
    if (state.view === 'selection') renderSelection();
    else if (state.view === 'teacher_list') renderTeacherList();
    else if (state.view === 'self_create') renderSelfCreateForm();
  };

  // ─── Selection ─────────────────────────────────────────────────
  const renderSelection = () => {
    container.innerHTML = `
      <div class="grid grid-cols-1 md:grid-cols-2 gap-8 animate-fade-in-up" style="max-width: 900px; margin: 0 auto; padding-top: 20px;">
        <div class="listening-card p-12 text-center cursor-pointer group" id="btn-teacher-exams" style="border-radius: 40px; border: 1.5px solid #e2e8f0; background: #f8fafc;">
          <div class="text-7xl mb-8 transition-transform group-hover:scale-110">🎒</div>
          <h3 class="font-black text-2xl mb-3 text-slate-800 tracking-tight">Đề của Giáo Viên</h3>
          <p class="text-base text-slate-500 font-medium">Làm các đề thi Listening do giáo viên giao hoặc từ thư viện chuẩn.</p>
        </div>
        <div class="listening-card p-12 text-center cursor-pointer group" id="btn-self-practice" style="border-radius: 40px; border: 1.5px solid #e2e8f0; background: #f8fafc;">
          <div class="text-7xl mb-8 transition-transform group-hover:scale-110">🛠️</div>
          <h3 class="font-black text-2xl mb-3 text-slate-800 tracking-tight">Tự Tạo Đề Luyện Tập</h3>
          <p class="text-base text-slate-500 font-medium">Tự nhập URL audio hoặc tải file lên để làm đề luyện tập cá nhân.</p>
        </div>
      </div>
    `;

    document.getElementById('btn-teacher-exams').onclick = () => {
      state.view = 'teacher_list';
      fetchTeacherExams();
    };

    document.getElementById('btn-self-practice').onclick = () => {
      state.view = 'self_create';
      render();
    };
  };

  // ─── Teacher Exams ─────────────────────────────────────────────
  const fetchTeacherExams = async () => {
    state.isLoading = true;
    render();
    try {
      state.exams = await exerciseService.listExams({ filters: { module: 'listening', status: 'published' } });
    } catch (err) {
      showToast('Lỗi tải danh sách đề', 'error');
    } finally {
      state.isLoading = false;
      render();
    }
  };

  const renderTeacherList = () => {
    container.innerHTML = `
      <div class="animate-fade-in">
        <div class="flex items-center justify-between mb-6">
          <button class="btn btn-ghost btn-sm" id="btn-back-to-selection">← Quay lại</button>
          <div class="text-xs font-bold text-slate-400 uppercase tracking-widest">${state.exams.length} Exams Found</div>
        </div>
        
        ${state.isLoading ? `
          <div class="flex justify-center p-20"><div class="spinner"></div></div>
        ` : state.exams.length === 0 ? `
          <div class="text-center p-20 bg-white rounded-3xl border border-dashed border-slate-200">
            <div class="text-5xl mb-4">📂</div>
            <h3 class="font-bold text-slate-800">Không tìm thấy đề nào</h3>
            <p class="text-sm text-slate-500">Liên hệ giáo viên của bạn để nhận thêm bài tập.</p>
          </div>
        ` : `
          <div class="grid grid-cols-1 gap-4">
            ${state.exams.map(e => `
              <div class="listening-card p-5 flex items-center justify-between cursor-pointer exam-row" data-id="${e.id}">
                <div class="flex items-center gap-4">
                  <div class="w-12 h-12 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center font-bold">
                    🎧
                  </div>
                  <div>
                    <h4 class="font-bold text-slate-800 text-sm">${escapeHtml(e.title)}</h4>
                    <p class="text-[10px] text-slate-400 mt-0.5">Questions: ${e.total_questions || 40} • Time: ${e.time_limit_minutes || 30} mins</p>
                  </div>
                </div>
                <button class="btn btn-primary btn-sm px-6 font-bold" style="border-radius:10px;">Làm bài</button>
              </div>
            `).join('')}
          </div>
        `}
      </div>
    `;

    document.getElementById('btn-back-to-selection').onclick = () => {
      state.view = 'selection';
      render();
    };

    container.querySelectorAll('.exam-row').forEach(row => {
      row.onclick = () => navigateTo(`/exam/take/${row.dataset.id}`);
    });
  };

  // ─── Self Create Form ──────────────────────────────────────────
  const renderSelfCreateForm = () => {
    container.innerHTML = `
      <div class="animate-fade-in">
        <div class="flex items-center justify-between mb-6">
          <button class="btn btn-ghost btn-sm" id="btn-back-to-selection">← Quay lại</button>
        </div>

        <div class="card p-8 max-w-md mx-auto space-y-6 bg-white border border-slate-100 shadow-sm" style="border-radius:24px;">
          <div class="text-center">
            <div class="text-4xl mb-2">🛠️</div>
            <h3 class="font-bold text-xl text-slate-800">Tạo Đề Listening Cá Nhân</h3>
            <p class="text-xs text-slate-500 mt-1">Hệ thống sẽ tạo form trả lời cho file nghe của bạn.</p>
          </div>
          
          <div class="space-y-4">
            <div class="input-group">
              <label class="form-label font-bold text-xxs text-slate-400 uppercase tracking-wider mb-1.5 block">Tiêu đề đề thi</label>
              <input type="text" id="self-title" class="input w-full p-3 bg-slate-50 border-none text-sm font-bold" placeholder="VD: IELTS Listening Practice 01" style="border-radius:12px;">
            </div>

            <div>
              <label class="form-label font-bold text-xxs text-slate-400 uppercase tracking-wider mb-2 block">Nguồn âm thanh (Audio Source)</label>
              <div class="flex gap-2 p-1 bg-slate-100 rounded-xl mb-4">
                <button class="btn btn-xs flex-1 tab-btn ${state.activeTab === 'url' ? 'btn-primary' : 'btn-ghost'}" data-tab="url">🔗 URL</button>
                <button class="btn btn-xs flex-1 tab-btn ${state.activeTab === 'upload' ? 'btn-primary' : 'btn-ghost'}" data-tab="upload">📁 Tải file</button>
              </div>

              <div id="tab-url" class="tab-content" style="${state.activeTab === 'url' ? 'display:block;' : 'display:none;'}">
                <input type="url" id="self-url" class="input w-full p-3 bg-slate-50 border-none text-sm" placeholder="Nhập link file audio (mp3, wav...)" style="border-radius:12px;">
              </div>

              <div id="tab-upload" class="tab-content" style="${state.activeTab === 'upload' ? 'display:block;' : 'display:none;'}">
                <div class="border-2 border-dashed border-slate-200 p-8 text-center cursor-pointer rounded-2xl hover:border-blue-400 hover:bg-blue-50/30 transition-all" id="audio-drop-zone">
                  <div class="text-3xl mb-2">🎵</div>
                  <p class="text-xs font-bold text-slate-700">Thả file audio vào đây</p>
                  <p class="text-[10px] text-slate-400 mt-1">MP3, WAV (Tối đa 50MB)</p>
                  <input type="file" id="audio-file-input" accept="audio/*" style="display:none;">
                  <div id="file-name-display" class="${state.selectedFile ? 'block' : 'hidden'} mt-3 p-2 bg-blue-100 text-blue-700 rounded-lg text-[10px] font-bold">
                    ${state.selectedFile ? escapeHtml(state.selectedFile.name) : ''}
                  </div>
                </div>
              </div>
            </div>

            <div class="input-group">
              <label class="form-label font-bold text-xxs text-slate-400 uppercase tracking-wider mb-1.5 block">Số lượng câu hỏi</label>
              <input type="number" id="self-questions" class="input w-full p-3 bg-slate-50 border-none text-sm font-bold" value="40" min="1" max="100" style="border-radius:12px;">
            </div>
          </div>

          <button class="btn btn-primary w-full font-black py-4 mt-4 shadow-lg shadow-blue-100" id="create-self-btn" style="border-radius:16px;">
            BẮT ĐẦU LUYỆN TẬP 🚀
          </button>
        </div>
      </div>
    `;

    document.getElementById('btn-back-to-selection').onclick = () => {
      state.view = 'selection';
      render();
    };

    // Tab Logic
    container.querySelectorAll('.tab-btn').forEach(btn => {
      btn.onclick = () => {
        state.activeTab = btn.dataset.tab;
        render();
      };
    });

    // File Upload Logic
    const zone = document.getElementById('audio-drop-zone');
    const input = document.getElementById('audio-file-input');
    zone?.addEventListener('click', () => input?.click());
    input?.addEventListener('change', (e) => {
      if (e.target.files?.[0]) {
        state.selectedFile = e.target.files[0];
        document.getElementById('file-name-display').textContent = state.selectedFile.name;
        document.getElementById('file-name-display').classList.remove('hidden');
      }
    });

    // Create Action
    document.getElementById('create-self-btn').onclick = async function() {
      const title = document.getElementById('self-title').value.trim();
      const url = document.getElementById('self-url')?.value.trim();
      const questionsCount = parseInt(document.getElementById('self-questions').value) || 40;

      if (!title) return showToast('Vui lòng nhập tiêu đề bài thi', 'warning');
      if (state.activeTab === 'url' && !url) return showToast('Vui lòng nhập link audio', 'warning');
      if (state.activeTab === 'upload' && !state.selectedFile) return showToast('Vui lòng chọn file audio', 'warning');

      this.disabled = true;
      this.textContent = 'Đang khởi tạo...';

      try {
        const user = getCurrentUser();
        let targetUrl = url;

        if (state.activeTab === 'upload' && state.selectedFile) {
          const fileExt = state.selectedFile.name.split('.').pop();
          const filePath = `self-practice-listening/audio_${Date.now()}.${fileExt}`;
          await supabaseUpload('exam-pdfs', filePath, state.selectedFile);
          targetUrl = `${SUPABASE_URL}/storage/v1/object/public/exam-pdfs/${filePath}`;
        }

        const savedExam = await exerciseService.saveExam({
          title,
          module: 'listening',
          time_limit_minutes: 40,
          instructions: 'SELF_PRACTICE',
          pdf_url: targetUrl,
          total_questions: questionsCount,
          teacher_id: user.id,
          status: 'published'
        });

        await exerciseService.saveQuestionBlock({
          exam_id: savedExam[0].id,
          block_type: 'fill_blank',
          question_start: 1,
          question_end: questionsCount,
          instruction: 'Gõ đáp án của bạn cho từng câu hỏi',
          config: {},
          answers: {},
          block_order: 1
        });

        showToast('Khởi tạo thành công! Bắt đầu làm bài.', 'success');
        navigateTo(`/exam/take/${savedExam[0].id}`);
      } catch (err) {
        showToast(err.message || 'Lỗi hệ thống', 'error');
        this.disabled = false;
        this.textContent = 'BẮT ĐẦU LUYỆN TẬP 🚀';
      }
    };
  };

  render();
}
