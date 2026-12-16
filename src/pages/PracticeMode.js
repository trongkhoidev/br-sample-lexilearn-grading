import { db, getCurrentUser } from '../utils/supabase.js';
import { supabaseUpload, SUPABASE_URL } from '../core/db.js';
import { navigateTo } from '../router.js';
import { escapeHtml, renderEmptyState } from '../utils/helpers.js';
import { renderIcon } from '../utils/icons.js';
import { exerciseService } from '../services/exercise.service.js';
import { showToast } from '../components/Toast.js';
import { renderReadingPractice } from './ReadingPractice.js';
import { renderSpeakingPractice } from './speaking/Practice.js';

export async function renderPracticeMode(container) {
  const state = {
    selectedSkill: null, // 'reading', 'listening', 'speaking', 'writing'
    viewMode: 'skills', // 'skills', 'options', 'teacher_list', 'self_create', 'listening_practice', 'speaking_practice'
    exams: [],
    isLoading: false,
    selectedFile: null,
    activeTab: 'url' // 'url' or 'upload'
  };

  const render = () => {
    if (state.selectedSkill === 'reading' && state.viewMode === 'self_create') {
      renderReadingPractice(container);
      return;
    }

    if (state.selectedSkill === 'listening' && state.viewMode === 'listening_practice') {
      import('./ListeningPractice.js').then(m => m.renderListeningPractice(container));
      return;
    }

    if (state.selectedSkill === 'speaking' && state.viewMode === 'speaking_practice') {
      renderSpeakingPractice(container, {
        onBack: () => {
          state.viewMode = 'skills';
          state.selectedSkill = null;
          render();
        }
      });
      return;
    }

    if (state.isLoading) {
      container.innerHTML = `<div class="flex justify-center items-center h-64"><div class="spinner"></div></div>`;
      return;
    }

    let content = '';
    if (state.viewMode === 'skills') content = renderSkillSelection();
    else if (state.viewMode === 'options') content = renderPracticeOptions();
    else if (state.viewMode === 'teacher_list') content = renderExamsList();
    else if (state.viewMode === 'self_create') content = renderSelfCreateForm();

    container.innerHTML = `
      <div class="animate-fade-in-up" style="max-width:1100px;margin:0 auto;padding-bottom:100px;">
        <div class="page-header mb-8">
           <div class="flex items-center justify-between">
             <div class="flex items-center gap-3">
               <div style="color: var(--color-accent);">${renderIcon('test', 28)}</div>
               <h1 style="margin:0;">🎯 Luyện tập (Practice Mode)</h1>
             </div>
             ${state.viewMode !== 'skills' ? `<button class="btn btn-ghost btn-sm" id="back-btn">← Quay lại</button>` : ''}
           </div>
           <p class="text-muted mt-1">Luyện tập từng kỹ năng IELTS để cải thiện điểm số.</p>
        </div>
        ${content}
      </div>
    `;
    attachEvents();
  }

  function renderSkillSelection() {
    const skills = [
      { id: 'reading', icon: '📖', title: 'Reading', color: '#eff6ff', border: '#bfdbfe' },
      { id: 'listening', icon: '🎧', title: 'Listening', color: '#f0fdf4', border: '#bbf7d0' },
      { id: 'writing', icon: '✍️', title: 'Writing', color: '#fff7ed', border: '#ffedd5' },
      { id: 'speaking', icon: '🎤', title: 'Speaking', color: '#fdf4ff', border: '#f5d0fe' }
    ];

    return `
      <div class="grid grid-4 gap-6">
        ${skills.map(s => `
          <div class="card card-interactive p-6 text-center skill-card cursor-pointer flex flex-col items-center justify-center h-48" style="background:${s.color}; border: 1.5px solid ${s.border}; border-radius:20px;" data-skill="${s.id}">
            <div style="font-size:3.5rem;margin-bottom:0.75rem;">${s.icon}</div>
            <h3 class="font-bold text-lg text-slate-800 mb-1">${s.title}</h3>
            <p class="text-xxs text-slate-500">Xem danh sách đề</p>
          </div>
        `).join('')}
      </div>
    `;
  }

  function renderPracticeOptions() {
    return `
      <div class="grid grid-2 gap-6" style="max-width: 600px; margin: 40px auto 0;">
        <div class="card card-interactive p-6 text-center option-card cursor-pointer flex flex-col items-center justify-center h-48 bg-white" data-option="teacher" style="border-radius:20px; border: 1px solid #e2e8f0;">
          <div style="font-size:3.5rem;margin-bottom:0.75rem;">🎒</div>
          <h3 class="font-bold text-lg text-slate-800 mb-1">Đề của Giáo Viên</h3>
          <p class="text-xxs text-slate-500">Làm các đề do giáo viên cung cấp</p>
        </div>
        <div class="card card-interactive p-6 text-center option-card cursor-pointer flex flex-col items-center justify-center h-48 bg-white" data-option="self" style="border-radius:20px; border: 1px solid #e2e8f0;">
          <div style="font-size:3.5rem;margin-bottom:0.75rem;">🛠️</div>
          <h3 class="font-bold text-lg text-slate-800 mb-1">Tự Tạo Đề Luyện Tập</h3>
          <p class="text-xxs text-slate-500">Tự nhập đề và trả lời form trống</p>
        </div>
      </div>
    `;
  }

  function renderSelfCreateForm() {
    return `
      <div class="card p-8 max-w-md mx-auto space-y-5 bg-white" style="border-radius:24px; border: 1px solid #e2e8f0;">
        <h3 class="font-bold text-lg text-slate-800 text-center mb-2">Tạo Đề Luyện Tập ${state.selectedSkill}</h3>
        
        <div class="input-group">
          <label class="form-label font-bold text-xs text-slate-600 mb-1 block">Tiêu đề *</label>
          <input type="text" id="self-title" class="input p-3" placeholder="VD: IELTS Reading Test 1" required style="border-radius:10px;">
        </div>

        <div>
          <label class="form-label font-bold text-xs text-slate-600 mb-1 block">Tài liệu luyện tập (Questions) *</label>
          <p class="text-[10px] text-slate-400 mb-2">Dán nội dung câu hỏi hoặc file bài làm của bạn.</p>
          <textarea id="self-questions-content" class="input p-3 min-h-[200px]" placeholder="Dán nội dung câu hỏi tại đây..." style="border-radius:10px;"></textarea>
        </div>

        <button class="btn btn-primary w-full font-bold py-3 mt-4" id="create-self-btn" style="border-radius:12px;">Bắt đầu Luyện Tập 🚀</button>
      </div>
    `;
  }

  function renderExamsList() {
    if (state.isLoading) return `<div class="p-12 text-center"><div class="spinner"></div></div>`;
    if (state.exams.length === 0) {
      return renderEmptyState({ 
        icon: '📂', 
        title: `No ${state.selectedSkill} exams found`, 
        message: 'Your teacher has not uploaded any assignments for this skill yet.' 
      });
    }

    return `
      <div class="space-y-3">
        ${state.exams.map(e => `
          <div class="assignment-mini-card flex items-center justify-between p-4 cursor-pointer exam-item card card-interactive" data-id="${e.id}" style="background:white;border-radius:16px;border:1px solid #f1f5f9;">
            <div class="flex items-center gap-4">
              <div class="text-2xl">${getSkillIcon(state.selectedSkill)}</div>
              <div>
                <h4 class="font-bold text-slate-800 text-sm mb-0.5">${escapeHtml(e.title)}</h4>
                <p class="text-[10px] text-slate-400">Questions: ${e.total_questions || 'N/A'} • Time: ${e.time_limit_minutes} Mins</p>
              </div>
            </div>
            <button class="btn btn-primary btn-sm font-bold" style="border-radius:10px;">Làm đề</button>
          </div>
        `).join('')}
      </div>
    `;
  }

  function getSkillIcon(skill) {
    if (skill === 'reading') return '📖';
    if (skill === 'listening') return '🎧';
    if (skill === 'writing') return '✍️';
    return '🎤';
  }

  function attachEvents() {
    // Skill selection
    container.querySelectorAll('.skill-card').forEach(card => {
      card.addEventListener('click', () => {
        state.selectedSkill = card.dataset.skill;
        if (state.selectedSkill === 'listening') {
          state.viewMode = 'listening_practice';
        } else if (state.selectedSkill === 'speaking') {
          state.viewMode = 'speaking_practice';
        } else {
          state.viewMode = 'options';
        }
        render();
      });
    });

    // Option selection
    container.querySelectorAll('.option-card').forEach(card => {
      card.addEventListener('click', async () => {
        const option = card.dataset.option;
        if (option === 'teacher') {
          state.viewMode = 'teacher_list';
          state.isLoading = true;
          render();
          try {
            state.exams = await exerciseService.listExams({ filters: { module: state.selectedSkill, status: 'published' } });
          } catch (err) {
            console.error(err);
          } finally {
            state.isLoading = false;
            render();
          }
        } else {
          state.viewMode = 'self_create';
          render();
        }
      });
    });

    // Back nav
    document.getElementById('back-btn')?.addEventListener('click', () => {
      if (state.viewMode === 'options' || state.viewMode === 'listening_practice' || state.viewMode === 'speaking_practice') state.viewMode = 'skills';
      else if (state.viewMode === 'teacher_list' || state.viewMode === 'self_create') state.viewMode = 'options';
      render();
    });

    // Create self-practice logic
    const createBtn = document.getElementById('create-self-btn');
    createBtn?.addEventListener('click', async () => {
      const title = document.getElementById('self-title').value.trim();
      const content = document.getElementById('self-questions-content')?.value.trim();

      if (!title) return showToast('Vui lòng nhập tiêu đề!', 'warning');
      if (!content) return showToast('Vui lòng nhập nội dung luyện tập!', 'warning');

      createBtn.disabled = true;
      createBtn.textContent = 'Đang khởi tạo...';

      try {
        const user = getCurrentUser();
        const examData = {
          title,
          module: state.selectedSkill,
          time_limit_minutes: 60,
          instructions: 'SELF_PRACTICE',
          pdf_url: '',
          total_questions: 1,
          teacher_id: user.id,
          status: 'published'
        };

        const savedExam = await exerciseService.saveExam(examData);
        const finalExamId = savedExam[0].id;

        const blockData = {
          exam_id: finalExamId,
          block_type: 'fill_blank',
          question_start: 1,
          question_end: 1,
          instruction: 'Luyện tập kỹ năng của bạn',
          config: { content },
          answers: {},
          block_order: 1
        };

        await exerciseService.saveQuestionBlock(blockData);

        showToast('Bắt đầu làm bài!', 'success');
        navigateTo(`/exam/take/${finalExamId}`);
      } catch (err) {
        showToast(err.message || 'Lỗi hệ thống', 'error');
        createBtn.disabled = false;
        createBtn.textContent = 'Bắt đầu Luyện Tập 🚀';
      }
    });

    // Exam item click Delegation
    container.querySelectorAll('.exam-item').forEach(item => {
      item.addEventListener('click', () => {
        const id = item.dataset.id;
        navigateTo(`/exam/take/${id}`);
      });
    });
  }

  render();
}
