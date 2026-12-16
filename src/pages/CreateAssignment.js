import { exerciseService } from '../services/exercise.service.js';
import { db, getCurrentUser } from '../utils/supabase.js';
import { navigateTo } from '../router.js';
import { showToast } from '../components/Toast.js';
import { escapeHtml } from '../utils/helpers.js';

import { backendFetch } from '../services/backend.service.js';

export async function renderCreateAssignment(container, params) {
  console.log("[CreateAssignment] Page loaded with params:", params);
  const classroomId = params.classId;
  console.log("[CreateAssignment] classroomId initialized to:", classroomId);
  if (!classroomId) {
    console.log("[CreateAssignment] ERROR: classroomId is Falsy! Div layout load aborted.");
    container.innerHTML = `<div class="card p-12 text-center text-red-600">Classroom ID missing.</div>`;
    return;
  }

  let pdfReady;
  const loadPdf = () => {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    pdfReady ||= new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.min.js';
      script.onload = () => {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.worker.min.js';
        resolve(window.pdfjsLib);
      };
      script.onerror = () => reject(new Error('Không tải được công cụ đọc PDF.'));
      document.head.appendChild(script);
    }).catch(error => { pdfReady = undefined; throw error; });
    return pdfReady;
  };

  let state = {
    classroomId,
    step: 1, // 1: Type Select, 2: Configure, 3: Review/Save
    type: 'reading', // reading, listening, speaking, retelling, custom
    title: '',
    due_at: '',
    time_limit: '',
    band_target: '6.5',
    notes: '',
    
    // Reading specific
    pdfFile: null,
    pdfUrl: '',
    selectedPage: 1,
    parsedData: null, // From backend API
    selectedQuestions: [],
    examId: '',
    exams: null,
    examError: '',
    confirmed: false
  };

  function render() {
    container.innerHTML = `
      <div class="animate-fade-in-up" style="max-width:1000px;margin:0 auto;padding-bottom:100px;">
        <button class="btn btn-ghost btn-sm mb-4" id="back-btn">← Back to Class</button>
        
        <div class="page-header mb-6">
          <h1>Giao bài tập mới</h1>
          <p class="text-sm text-muted">Tạo và giao bài tập cho lớp học.</p>
        </div>

        <!-- Step Indicator -->
        <div class="flex items-center justify-center gap-4 mb-8">
          <div class="flex items-center gap-2">
            <span class="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${state.step >= 1 ? 'bg-blue-600 text-white' : 'bg-gray-200'}">1</span>
            <span class="text-sm font-medium">Bản chất</span>
          </div>
          <div class="w-12 h-0.5 bg-gray-200"></div>
          <div class="flex items-center gap-2">
            <span class="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${state.step >= 2 ? 'bg-blue-600 text-white' : 'bg-gray-200'}">2</span>
            <span class="text-sm font-medium">Cấu hình</span>
          </div>
          <div class="w-12 h-0.5 bg-gray-200"></div>
          <div class="flex items-center gap-2">
            <span class="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${state.step >= 3 ? 'bg-blue-600 text-white' : 'bg-gray-200'}">3</span>
            <span class="text-sm font-medium">Hoàn tất</span>
          </div>
        </div>

        ${state.step === 1 ? renderStep1() : ''}
        ${state.step === 2 ? renderStep2() : ''}
        ${state.step === 3 ? renderStep3() : ''}

        <div class="flex justify-end gap-3 mt-8 pt-4 border-t">
          ${state.step > 1 ? `<button class="btn btn-secondary" id="prev-btn">Quay lại</button>` : ''}
          ${state.step < 3 
            ? `<button class="btn btn-primary" id="next-btn" ${state.step === 2 && ((state.type === 'reading' && !state.parsedData) || (state.type === 'exam' && !state.examId)) ? 'disabled' : ''}>Tiếp theo</button>`
            : `<button class="btn btn-success" id="save-btn">Giao bài ngay</button>`
          }
        </div>
      </div>
    `;

    attachEvents();
  }

  function renderStep1() {
    const types = [
      { id: 'exam', title: 'Đề IELTS đã duyệt', desc: 'Giao đề đã xuất bản từ Exam Builder', icon: '📝' },
      { id: 'reading', title: 'Reading Assignment', desc: 'Trích xuất từ file Cambridge (Split View)', icon: '📖' },
      { id: 'speaking', title: 'Speaking Assignment', desc: 'Trả lời bằng ghi âm theo Part/Full', icon: '🎤' },
      { id: 'retelling', title: 'Retelling Script', desc: 'Quay video thuật lại bài đọc/nghe', icon: '🎥' },
      { id: 'custom', title: 'Bài tập Linh hoạt', desc: 'Essay, Mindmap hoặc Tự nhập', icon: '🛠️' }
    ];

    return `
      <div class="card p-6">
        <h3 class="font-bold mb-4">1. Chọn loại bài tập</h3>
        <div class="grid grid-2 gap-4">
          ${types.map(t => `
            <div class="card card-interactive p-4 border-2 ${state.type === t.id ? 'border-blue-500 bg-blue-50/20' : 'border-gray-100'}" data-type="${t.id}">
              <div class="text-3xl mb-2">${t.icon}</div>
              <h4 class="font-bold mb-1">${t.title}</h4>
              <p class="text-xs text-muted leading-relaxed">${t.desc}</p>
            </div>
          `).join('')}
        </div>
        
        <div class="mt-6">
          <label class="label">Tiêu đề bài tập</label>
          <input type="text" id="assignment-title" class="input w-full" placeholder="Ví dụ: Reading Passage 1 - Cambridge 14 Test 1" value="${escapeHtml(state.title)}">
        </div>
      </div>
    `;
  }

  function renderStep2() {
    if (state.type === 'exam') {
      return `<section class="card p-6">
        <h3>Chọn đề đã xuất bản</h3>
        ${state.exams?.length ? `<label>Đề IELTS <select id="assignment-exam" class="input"><option value="">Chọn đề</option>
          ${state.exams.map(exam => `<option value="${exam.id}" ${state.examId === exam.id ? 'selected' : ''}>${escapeHtml(exam.title)} · ${escapeHtml(exam.module)}</option>`).join('')}
        </select></label>` : state.exams ? '<p>Chưa có đề đã xuất bản.</p><a href="#/exam/new">Tạo đề</a>' :
        state.examError ? `<p role="alert">${escapeHtml(state.examError)}</p>` : '<p>Đang tải đề…</p>'}
      </section>`;
    }
    if (state.type === 'reading') {
        return `
          <div class="grid grid-12 gap-6">
            <div class="col-span-12 md:col-span-4">
              <div class="card p-4">
                <h3 class="font-bold mb-3">Upload Sách Cambridge</h3>
                <div class="border-2 border-dashed border-gray-200 rounded-xl p-6 text-center hover:bg-gray-50 cursor-pointer transition-colors" id="upload-zone">
                  <div class="text-3xl mb-2">📄</div>
                  <div class="text-sm font-medium">Click để upload PDF</div>
                  <div class="text-xxs text-muted mt-1">Hệ thống sẽ render thumbnail các trang</div>
                </div>
                <input type="file" id="pdf-input" class="hidden" accept="application/pdf">
                
                <div id="pdf-thumbnails" class="grid grid-2 gap-2 mt-4 max-h-[400px] overflow-y-auto p-1 bg-gray-50 rounded-lg">
                   <!-- Thumbnails will render here -->
                </div>
              </div>
            </div>
            
            <div class="col-span-12 md:col-span-8">
              <div class="card p-6 h-full flex flex-col">
                <div class="flex items-center justify-between mb-4">
                  <h3 class="font-bold">Xem trước & Trích xuất</h3>
                  ${state.selectedPage ? `<span class="badge badge-accent">Trang đã chọn: ${state.selectedPage}</span>` : ''}
                </div>
                
                <div class="flex-1 flex flex-col justify-center items-center bg-gray-50 rounded-xl p-4 border-2 border-dashed" id="preview-container">
                  ${state.parsedData ? renderParsedPreview() : `
                     <div class="text-center text-muted">
                        <div class="text-3xl mb-2">🔍</div>
                        <p class="text-sm">Chọn trang và nhấn <strong>Trích xuất AI</strong> để hiển thị câu hỏi</p>
                        <button class="btn btn-secondary btn-sm mt-3" id="extract-ai-btn" ${!state.pdfFile ? 'disabled' : ''}>Trích xuất AI</button>
                     </div>
                  `}
                </div>
              </div>
            </div>
          </div>
        `;
    }
    
    return `
      <div class="card p-6">
         <h3 class="font-bold mb-4">Cấu hình bài tập (${state.type.toUpperCase()})</h3>
         <div class="p-8 text-center text-muted">Giao diện cấu hình cho ${state.type} đang được phát triển nâng cấp.</div>
      </div>
    `;
  }

  function renderParsedPreview() {
    const data = state.parsedData;
    return `
      <div class="w-full text-left">
        <div class="border-b pb-3 mb-4">
          <h4 class="font-bold text-blue-600">${data.passage_title || ' Reading Passage'}</h4>
          <p class="text-xxs text-muted">Dạng bài: ${data.question_types?.join(', ') || 'General'}</p>
        </div>
        
        <div class="grid grid-12 gap-4">
          <div class="col-span-7 max-h-[300px] overflow-y-auto p-3 bg-white border rounded-lg text-sm">
             <div class="font-bold mb-2">Nội dung bài đọc:</div>
             <div class="leading-relaxed text-gray-700">${escapeHtml(data.content || '').replace(/\n/g, '<br>')}</div>
          </div>
          <div class="col-span-5 max-h-[300px] overflow-y-auto">
             <div class="font-bold mb-2 text-sm">Chọn câu hỏi giao bài:</div>
             <div class="space-y-2">
                ${data.questions?.map(q => `
                  <label class="flex items-start gap-2 p-2 bg-gray-50 rounded-lg cursor-pointer hover:bg-gray-100 text-xs">
                     <input type="checkbox" class="question-checkbox mt-0.5" data-num="${q.question_num}"
                       ${state.selectedQuestions.includes(q.question_num) ? 'checked' : ''}>
                     <div>
                        <strong>Q${q.question_num} (${q.type.toUpperCase()})</strong>: ${escapeHtml(q.text)}
                     <label>Đáp án đã kiểm tra <input class="input ocr-answer" data-num="${q.question_num}" value="${escapeHtml(q.correct_answer || '')}"></label>
                     </div>
                  </label>
                `).join('') || '<p class="text-xxs text-muted italic">Không bóc tách được câu hỏi.</p>'}
             </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderStep3() {
    return `
      <div class="card p-6">
        <h3 class="font-bold mb-6">3. Thiết lập thông tin giao bài</h3>
        ${state.type === 'reading' ? `<label><input type="checkbox" id="confirm-ocr" ${state.confirmed ? 'checked' : ''}>
          Tôi đã kiểm tra nội dung OCR và xác nhận đáp án của các câu đã chọn.</label>` : ''}
        <div class="grid grid-2 gap-4">
          <div>
            <label class="label">Deadline</label>
            <input type="date" id="due-at" class="input w-full" value="${state.due_at}">
          </div>
          <div>
            <label class="label">Band Mục tiêu</label>
            <select id="band-target" class="input w-full">
              ${['5.5', '6.0', '6.5', '7.0', '7.5', '8.0'].map(b => `<option value="${b}" ${state.band_target === b ? 'selected' : ''}>Band ${b}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="label">Thời gian giới hạn (Phút)</label>
            <input type="number" id="time-limit" class="input w-full" placeholder="Ví dụ: 20" value="${state.time_limit}">
          </div>
        </div>

        <div class="mt-4">
          <label class="label">Ghi chú từ giáo viên</label>
          <textarea id="notes" class="input w-full h-24" placeholder="Nhập hướng dẫn làm bài...">${state.notes}</textarea>
        </div>
      </div>
    `;
  }

  function attachEvents() {
    document.getElementById('back-btn')?.addEventListener('click', () => navigateTo(`/class/${classroomId}`));
    document.getElementById('prev-btn')?.addEventListener('click', () => { state.step--; render(); });
    document.getElementById('next-btn')?.addEventListener('click', async () => {
      if (state.step === 1 && !state.title.trim()) {
        showToast('Vui lòng nhập tiêu đề bài tập', 'error');
        return;
      }
      state.step++;
      render();
      if (state.step === 2 && state.type === 'exam' && !state.exams) {
        try {
          state.exams = await exerciseService.listExams({ filters: { status: 'published', teacher_id: getCurrentUser().id } });
        } catch (error) {
          state.examError = error.message;
        }
        if (window.location.hash === `#/create-assignment/${classroomId}`) render();
      }
    });

    if (state.step === 1) {
      container.querySelectorAll('.card-interactive').forEach(card => {
        card.addEventListener('click', () => {
          state.type = card.dataset.type;
          render();
        });
      });
      document.getElementById('assignment-title')?.addEventListener('input', (e) => state.title = e.target.value);
    }

    if (state.step === 2 && state.type === 'exam') {
      document.getElementById('assignment-exam')?.addEventListener('change', event => {
        state.examId = event.target.value;
        document.getElementById('next-btn').disabled = !state.examId;
      });
    }
    if (state.step === 2 && state.type === 'reading') {
        const zone = document.getElementById('upload-zone');
        const input = document.getElementById('pdf-input');
        
        zone?.addEventListener('click', () => input?.click());
        input?.addEventListener('change', async (e) => {
           const file = e.target.files[0];
           if (!file) return;
           state.pdfFile = file;
           state.parsedData = null; // Clear old
           showToast("Đang tải PDF & render... vui lòng chờ", "info");
           try { await loadPdf(); await renderThumbnails(file); } catch (error) { showToast(error.message, 'error'); }
        });

        document.getElementById('extract-ai-btn')?.addEventListener('click', handleExtractAI);
        container.querySelectorAll('.question-checkbox').forEach(input => input.onchange = () => {
          state.selectedQuestions = [...container.querySelectorAll('.question-checkbox:checked')].map(item => Number(item.dataset.num));
          state.confirmed = false;
        });
        container.querySelectorAll('.ocr-answer').forEach(input => input.onchange = () => {
          state.parsedData.questions.find(question => question.question_num === Number(input.dataset.num)).correct_answer = input.value.trim();
          state.confirmed = false;
        });
    }

    if (state.step === 3) {
      document.getElementById('due-at')?.addEventListener('input', (e) => state.due_at = e.target.value);
      document.getElementById('band-target')?.addEventListener('change', (e) => state.band_target = e.target.value);
      document.getElementById('time-limit')?.addEventListener('input', (e) => state.time_limit = e.target.value);
      document.getElementById('notes')?.addEventListener('input', (e) => state.notes = e.target.value);
      document.getElementById('confirm-ocr')?.addEventListener('change', event => { state.confirmed = event.target.checked; });
      document.getElementById('save-btn')?.addEventListener('click', handleSave);
    }
  }

  async function renderThumbnails(file) {
    const list = document.getElementById('pdf-thumbnails');
    if (!list) return;

    const arrayBuffer = await file.arrayBuffer();
    const pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    list.innerHTML = '';

    for (let pageNum = 1; pageNum <= Math.min(pdf.numPages, 30); pageNum++) { // Limit 30 pages thumbnail
       const canvas = document.createElement('canvas');
       canvas.className = `border rounded cursor-pointer hover:border-blue-500 transition-all ${state.selectedPage === pageNum ? 'border-2 border-blue-600' : ''}`;
       canvas.dataset.page = pageNum;
       list.appendChild(canvas);

       canvas.addEventListener('click', () => {
          state.selectedPage = pageNum;
          container.querySelectorAll('#pdf-thumbnails canvas').forEach(c => c.classList.remove('border-2', 'border-blue-600'));
          canvas.classList.add('border-2', 'border-blue-600');
          document.getElementById('extract-ai-btn')?.removeAttribute('disabled');
       });

       const page = await pdf.getPage(pageNum);
       const viewport = page.getViewport({ scale: 0.3 });
       canvas.height = viewport.height;
       canvas.width = viewport.width;

       await page.render({ canvasContext: canvas.getContext('2d'), viewport: viewport }).promise;
    }
  }

  async function handleExtractAI() {
     const btn = document.getElementById('extract-ai-btn');
     if (btn) btn.innerHTML = '<div class="spinner-sm"></div> Trích xuất...';

     try {
        const formData = new FormData();
        formData.append('file', state.pdfFile);
        formData.append('pageNum', state.selectedPage);

        const response = await backendFetch('/api/parse-assignment-page', {
           body: formData
        });

        if (!response.ok) throw new Error("Failed to call structural AI extraction");

        const data = await response.json();
        state.parsedData = data;
        state.selectedQuestions = (data.questions || []).map(question => question.question_num);
        state.confirmed = false;
        render(); // Update for Step 2 preview
        showToast("Trích xuất trang thành công!", "success");
     } catch (err) {
        showToast(err.message, "error");
        if (btn) btn.innerHTML = 'Trích xuất AI';
     }
  }

  async function handleSave() {
     const saveBtn = document.getElementById('save-btn');
     saveBtn.disabled = true;
     saveBtn.innerHTML = '<div class="spinner-sm"></div> Đang giao bài...';

     try {
        const exam = state.exams?.find(item => item.id === state.examId);
        const questions = state.parsedData?.questions?.filter(question => state.selectedQuestions.includes(question.question_num));
        if (state.type === 'reading' && (!state.confirmed || !questions?.length || questions.some(question => !String(question.correct_answer ?? '').trim()))) {
          throw new Error('Hãy xác nhận OCR và điền đáp án cho tất cả các câu đã chọn.');
        }
        if (state.type === 'exam' && !exam) throw new Error('Chọn một đề đã xuất bản.');
        await db.assignments.create({
          classroom_id: classroomId,
          title: state.title,
          source_type: exam ? 'exam' : `assignment_${state.type}`,
          ...(exam ? { source_ref_id: exam.id } : {}),
          module: exam?.module || 'reading',
          task_type: exam ? exam.module.toUpperCase() : state.type.toUpperCase(),
          time_limit_minutes: state.time_limit ? parseInt(state.time_limit) : null,
          due_at: state.due_at ? new Date(state.due_at).toISOString() : null,
          allow_multiple_submissions: !exam,
          metadata: state.parsedData && state.type === 'reading' ? {
            passage_title: state.parsedData.passage_title,
            passage_num: state.parsedData.passage_num,
            content: state.parsedData.content,
            questions
          } : null
        });
        showToast("Giao bài tập thành công!", "success");
        navigateTo(`/class/${state.classroomId}`);

     } catch (err) {
        showToast(err.message, "error");
        saveBtn.disabled = false;
        saveBtn.innerHTML = 'Giao bài ngay';
     }
  }

  render();
}
