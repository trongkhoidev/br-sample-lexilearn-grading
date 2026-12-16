import { exerciseService } from '../services/exercise.service.js';
import { db, getCurrentUser } from '../utils/supabase.js';
import { navigateTo } from '../router.js';
import { escapeHtml } from '../utils/helpers.js';
import { showToast } from '../components/Toast.js';
import { renderReviewModal } from './GradingHub.js';
import { assignmentService } from '../services/assignment.service.js';
import { uploadToCloudinary, getOptimizedVideoUrl } from '../utils/cloudinary.js';

export async function renderAssignmentDetail(container, params) {
  const assignmentId = params.id;
  const user = getCurrentUser();

  if (!user) {
    container.innerHTML = `<div class="card p-12 text-center text-muted">Please log in to view assignment details.</div>`;
    return;
  }

  const isTeacher = user.role === 'teacher';

  container.innerHTML = `
    <div class="flex items-center justify-center p-12">
      <div class="spinner"></div>
    </div>
  `;

  try {
    const assignment = await db.assignments.get(assignmentId);
    if (!assignment) {
      container.innerHTML = `<div class="card p-8 text-center text-red-600">Assignment not found.</div>`;
      return;
    }

    if (!isTeacher && assignment.source_type === 'exam') {
      navigateTo(`/exam/take/${assignment.source_ref_id}/${assignment.id}`);
      return;
    }
    if (isTeacher) {
      await renderTeacherView(container, assignment, user);
    } else {
      await renderStudentView(container, assignment, user);
    }
  } catch (err) {
    container.innerHTML = `<div class="card p-8 text-red-600">Error: ${err.message}</div>`;
  }
}

async function renderTeacherView(container, assignment, user) {
  const [submissions, members] = await Promise.all([
    assignment.source_type === 'exam' ? exerciseService.listAssignmentSubmissions(assignment.id) :
      db.submissions.listByAssignment(assignment.id),
    db.classroomMembers.listByClassroom(assignment.classroom_id)
  ]);

  const studentStatus = members.map(member => {
    const submission = submissions.find(s => s.student_id === member.student_id);
    return {
      profile: member.profile,
      student_id: member.student_id,
      status: submission ? (submission.status === 'submitted' || submission.status === 'graded' ? 'Submitted' : 'Draft') : 'Missing',
      score: submission?.teacher_band ?? submission?.score_band ?? submission?.score_band_equivalent,
      submitted_at: submission?.submitted_at || submission?.created_at,
      submission_id: submission?.id
    };
  });

  container.innerHTML = `
    <div class="animate-fade-in-up flex" style="height: calc(100vh - 120px); gap: 1.5rem; max-width: 100% !important; padding: 1.5rem; background: #f8fafc;">
       
       <!-- Left Side: Student List & Mini Stats -->
       <div class="flex flex-col bg-white rounded-2xl border p-5 overflow-hidden shadow-sm" style="width: 360px; min-width: 360px; flex-shrink: 0; border: 1px solid #e2e8f0;">
          <div class="border-b pb-3 mb-3">
             <button class="btn btn-ghost btn-xs mb-2" id="back-to-class">← Back to Class</button>
             <h2 class="font-bold text-base text-slate-800 truncate">${assignment.title}</h2>
             <p class="text-xxs text-muted uppercase font-black">${assignment.module} · Submissions</p>
          </div>

          <!-- Mini Stats -->
          <div class="grid grid-3 gap-2 mb-4">
             <div class="p-2 bg-blue-50/50 rounded-xl border border-blue-100/50 text-center">
                <div class="text-base font-black text-blue-600">${studentStatus.filter(s => s.status === 'Submitted').length} / ${studentStatus.length}</div>
                <div class="text-[9px] font-bold text-slate-400 uppercase">Submitted</div>
             </div>
             <div class="p-2 bg-slate-50 rounded-xl border text-center">
                <div class="text-base font-black">${assignment.time_limit_minutes || '∞'}</div>
                <div class="text-[9px] font-bold text-slate-400 uppercase">Min Limit</div>
             </div>
             <div class="p-2 bg-slate-50 rounded-xl border text-center">
                <div class="text-base font-black">${assignment.allow_multiple_submissions ? '∞' : '1'}</div>
                <div class="text-[9px] font-bold text-slate-400 uppercase">Attempts</div>
             </div>
          </div>

          <hr class="border-slate-100 mb-2" />

          <!-- Student Cards Scrollable -->
          <div class="flex-1 overflow-y-auto space-y-2 pr-1" id="student-list-sidebar">
             ${studentStatus.map(s => `
                <div class="student-item p-4 border border-slate-100 rounded-xl hover:bg-slate-50 cursor-pointer flex items-center justify-between transition-all ${s.submission_id ? 'border-l-4 border-l-blue-500 shadow-sm' : ''}" style="margin-bottom:8px;" data-student-id="${s.student_id}" data-submission-id="${s.submission_id || ''}">
                   <div class="flex-1 min-w-0 mr-2">
                      <div class="font-bold text-sm text-slate-800 truncate">${escapeHtml(s.profile?.full_name || 'Student')}</div>
                      <div class="flex items-center gap-1 mt-1">
                         <span class="badge ${s.status === 'Submitted' ? 'badge-green' : s.status === 'Draft' ? 'badge-yellow' : 'badge-outline'} text-[10px] px-1 py-0.5">${s.status}</span>
                         ${s.score ? `<span class="text-[10px] text-blue-600 font-bold">Band ${s.score}</span>` : ''}
                      </div>
                   </div>
                   ${s.submission_id ? `
                      <button class="btn btn-secondary btn-xs review-trigger-btn shadow-sm px-2">Review</button>
                   ` : '<span class="text-xxs text-slate-400 italic">No submit</span>'}
                </div>
             `).join('')}
          </div>
       </div>

       <!-- Right Side: Submission Viewer Workspace -->
       <div id="review-viewport" class="flex-1 flex flex-col bg-white rounded-2xl border overflow-hidden shadow-sm relative" style="border: 1px solid #e2e8f0;">
          <div class="flex flex-col items-center justify-center h-full text-slate-300">
             <div class="text-4xl mb-3">📄</div>
             <p class="text-xs font-bold uppercase tracking-wider text-slate-400">Chọn một học sinh đã nộp bài để xem</p>
          </div>
       </div>
    </div>
  `;

  document.getElementById('back-to-class')?.addEventListener('click', () => navigateTo(`/class/${assignment.classroom_id}`));

  const viewport = document.getElementById('review-viewport');
  const studentItems = container.querySelectorAll('.student-item');

  studentItems.forEach(item => {
     const reviewBtn = item.querySelector('.review-trigger-btn');
     const clickTarget = reviewBtn || item; 

     clickTarget.addEventListener('click', (e) => {
         e.stopPropagation(); 
         const submissionId = item.dataset.submissionId;
         if (!submissionId) return;

         studentItems.forEach(i => i.classList.remove('bg-indigo-50/50', 'border-indigo-200', 'shadow-sm'));
         item.classList.add('bg-indigo-50/50', 'border-indigo-200', 'shadow-sm');

         if (assignment.source_type === 'exam') {
           renderReviewModal(container, submissionId, String(assignment.module).toLowerCase(), 'exam', () => renderTeacherView(container, assignment, user));
         } else renderInlineReview(viewport, submissionId, assignment);
     });
  });
}

async function renderInlineReview(viewport, submissionId, assignment) {
  viewport.innerHTML = `<div class="flex items-center justify-center h-full"><div class="spinner"></div></div>`;
  const user = getCurrentUser();

  try {
     let detail = await db.submissions.get(submissionId);
     let answers = await db.submissionAnswers.listBySubmission(submissionId);

     if (!detail) throw new Error('Submission not found');

     let video = null;
     if (detail.file_url) {
        try {
           const files = JSON.parse(detail.file_url);
           video = files.find(f => f.type?.includes('video') || f.name?.toLowerCase().endsWith('.webm'));
        } catch (e) {}
     }

     viewport.innerHTML = `
        <div class="flex flex-col h-full animate-fade-in relative">
           <!-- Inline Toolbar -->
           <div class="px-6 py-4 border-b flex justify-between items-center bg-gray-50/50">
              <div>
                 <h3 class="font-bold text-slate-800 text-sm">Chi tiết Bài nộp</h3>
                 <div class="text-xxxs text-muted font-bold uppercase tracking-widest mt-0.5">ID: ${submissionId.substring(0,8)} | Status: ${detail.status}</div>
              </div>
              <button class="btn btn-secondary btn-xs flex items-center gap-1 shadow-sm" id="btn-toggle-exercise">
                 📋 <span>Xem Đề Bài</span>
              </button>
           </div>

           <!-- Content Drawer Overlay (Absolute Pos inside Relative viewport) -->
           <div id="exercise-drawer" class="hidden absolute top-14 left-0 w-full bg-white border-b shadow-md flex flex-col p-4 z-40 overflow-y-auto" style="height: calc(100% - 56px);">
              <div class="flex justify-between items-center mb-3">
                 <h4 class="font-bold text-sm text-slate-700">Đề bài & Tài liệu kèm theo</h4>
                 <button class="btn btn-ghost btn-xs text-lg" id="close-drawer">&times;</button>
              </div>
              <div class="flex-1 overflow-y-auto">
                 ${assignment.file_url || assignment.audio_url ? renderFilesList(assignment) : '<p class="text-xs text-slate-400">Không có tài liệu đính kèm.</p>'}
              </div>
           </div>

           <div class="flex-1 p-6 overflow-y-auto space-y-6" style="min-height:0; background: #ffffff;">
              
              <!-- Video Workspace -->
              ${video ? `
                 <div class="p-4 bg-slate-50 border border-slate-100 rounded-xl shadow-sm">
                    <h4 class="text-xxs font-black text-slate-400 uppercase mb-2 tracking-wider flex items-center gap-1">🎬 <span>Video Tường thuật</span></h4>
                    <video src="${getOptimizedVideoUrl(video.url)}" controls class="w-full rounded-xl border border-slate-200" style="max-height: 420px; aspect-ratio: 16 / 9; object-fit: contain; background: #09090b;"></video>
                 </div>
              ` : ''}

              <!-- Response Workspace -->
              <div>
                 <h4 class="text-xxs font-black text-slate-400 uppercase mb-2 tracking-wider">Đáp án / Câu trả lời</h4>
                 
                 ${answers.length > 0 ? `
                    <div class="grid grid-2 gap-3 max-h-[320px] overflow-y-auto p-1">
                       ${answers.map((a, idx) => `
                          <div class="flex items-center justify-between p-3.5 bg-slate-50 border border-slate-100 rounded-xl hover:bg-slate-100 transition-colors">
                             <div class="flex items-center gap-3">
                                <span class="w-7 h-7 rounded-lg bg-slate-200 flex items-center justify-center text-xs font-bold text-slate-700 shadow-sm">${a.question_num || (idx + 1)}</span>
                                <span class="text-sm font-semibold text-slate-800">${escapeHtml(a.user_answer || '')}</span>
                             </div>
                             <span class="badge ${a.is_correct === true ? 'badge-green' : a.is_correct === false ? 'badge-red' : 'badge-outline'} text-[10px] px-2 py-0.5 font-bold shadow-sm">
                                ${a.is_correct === true ? 'Đúng' : a.is_correct === false ? 'Sai' : '—'}
                             </span>
                          </div>
                       `).join('')}
                    </div>
                 ` : (() => {
                     const text = detail.content || detail.metadata?.text_answer || '';
                     const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);
                     const isList = lines.length > 0 && lines.every(l => l.length < 30);

                     if (isList) {
                        return `
                           <div class="grid grid-2 gap-2 max-h-[320px] overflow-y-auto p-1">
                              ${lines.map(line => `
                                 <div class="flex items-center gap-2 p-3 bg-slate-50 border border-slate-100 rounded-xl hover:bg-slate-100 transition-colors shadow-xs">
                                    <span class="w-2 h-2 rounded-full bg-blue-500 flex-shrink-0"></span>
                                    <span class="text-sm font-semibold text-slate-800">${escapeHtml(line)}</span>
                                 </div>
                              `).join('')}
                           </div>
                        `;
                     }
                     
                     return `
                        <div class="p-5 bg-slate-50 border border-slate-100 rounded-xl font-sans text-slate-800 leading-relaxed text-sm shadow-inner" style="white-space:pre-wrap; max-height:220px; overflow-y:auto;">
                           ${escapeHtml(text || 'Không có văn bản trả lời.')}
                        </div>
                     `;
                  })()}
              </div>

              <!-- Feedback Form -->
              <div class="border-t border-slate-100 pt-5 mt-auto">
                 <h4 class="text-xxs font-black text-slate-400 uppercase mb-3 tracking-wider flex items-center gap-1">💬 <span>Nhận xét sửa bài</span></h4>
                 <div class="space-y-4">
                    ${video ? `
                       <div class="p-3 bg-blue-50/50 rounded-xl border border-blue-100/50 shadow-sm">
                          <label class="text-xxs font-bold text-blue-600 uppercase mb-1.5 block">Nhận xét về Video / Phát âm</label>
                          <textarea class="input w-full p-3 text-xs" rows="3" id="feedback-video" style="border-radius:10px; background:white; border-color:#dbeafe; resize:none;" placeholder="Góp ý về cử chỉ, phát âm, độ trôi chảy...">${detail.metadata?.feedback_video || ''}</textarea>
                       </div>
                    ` : ''}
                    <div class="p-3 bg-slate-50 rounded-xl border shadow-sm">
                       <label class="text-xxs font-bold text-slate-500 uppercase mb-1.5 block">Nhận xét về Nội dung bài làm</label>
                       <textarea class="input w-full p-3 text-xs" rows="4" id="feedback-general" style="border-radius:10px; background:white;" placeholder="Nhập nhận xét của bạn...">${detail.feedback_overall || ''}</textarea>
                    </div>
                 </div>
              </div>
           </div>

           <!-- Actions Toolbar -->
           <div class="p-4 border-t bg-gray-50/80 flex justify-end gap-2">
              <button class="btn btn-primary btn-sm px-6 shadow-sm shadow-blue-100" id="save-inline-feedback">Gửi Nhận Xét</button>
           </div>
        </div>
     `;

     const drawer = viewport.querySelector('#exercise-drawer');
     viewport.querySelector('#btn-toggle-exercise')?.addEventListener('click', () => drawer.classList.toggle('hidden'));
     viewport.querySelector('#close-drawer')?.addEventListener('click', () => drawer.classList.add('hidden'));

     viewport.querySelector('#save-inline-feedback').addEventListener('click', async () => {
        const genText = viewport.querySelector('#feedback-general').value.trim();
        const videoText = viewport.querySelector('#feedback-video')?.value.trim() || '';

        try {
           let aggregatedFeedback = genText;
           if (videoText) {
              aggregatedFeedback = `[Video]: ${videoText}\n\n[Bài làm]: ${genText}`;
           }

           const updateData = {
              feedback_overall: aggregatedFeedback,
              status: 'graded',
              graded_at: new Date().toISOString(),
              metadata: {
                 ...(detail.metadata || {}),
                 feedback_video: videoText 
              }
           };

           await db.submissions.createOrUpdate({ id: submissionId, ...updateData });

            try {
               await db.notifications.create({
                  user_id: detail.student_id,
                  title: `Bài tập đã được nhận xét`,
                  body: `Giáo viên vừa đánh giá bài tập ${assignment.title}.`
               });
            } catch (notifErr) {
               console.error('Không gửi được thông báo:', notifErr);
               // Tolearte notification failure to avoid blocking grading
            }

           showToast('Gửi nhận xét thành công!', 'success');
           
           const sidebarItem = document.querySelector(`.student-item[data-submission-id="${submissionId}"]`);
           if (sidebarItem) {
              const badge = sidebarItem.querySelector('.badge');
              if (badge) {
                  badge.innerText = 'Graded';
                  badge.className = 'badge badge-green text-[10px] px-1 py-0.5';
              }
           }
        } catch (err) {
           showToast('Không lưu được nhận xét: ' + err.message, 'error');
        }
     });

  } catch (err) {
     viewport.innerHTML = `<div class="p-6 text-red-600">Error: ${err.message}</div>`;
  }
}

async function renderStudentView(container, assignment, user) {
  let isPlaying = false;
  let answers = {}; // For reading/listening
  let mediaBlob = null; // For speaking/video

  const submissions = await assignmentService.submissions.getHistory(assignment.id, user.id);
  let mySub = submissions.find(s => s.is_latest) || submissions[0];

  let responseFiles = [];
  if (mySub?.file_url) {
      try {
         const existing = JSON.parse(mySub.file_url);
         responseFiles = existing.filter(f => !f.name?.includes('cam-submission') && !['video/webm', 'video/mp4'].includes(f.type));
      } catch(e) {}
  }

  function renderStagedResponseFiles() {
      const list = container.querySelector('#response-staged-files');
      if (!list) return;
      if (responseFiles.length === 0) {
         list.innerHTML = '';
         return;
      }
      list.innerHTML = responseFiles.map((f, idx) => `
         <div class="flex items-center justify-between p-2.5 bg-slate-50 border border-slate-100 rounded-xl text-xxs mt-1 shadow-xs">
            <span class="truncate max-w-[200px] font-semibold text-slate-600">📎 ${f.name}</span>
            <button class="text-red-500 font-bold p-1 px-1.5 hover:bg-red-50 rounded remove-res-file" data-index="${idx}">×</button>
         </div>
      `).join('');

      list.querySelectorAll('.remove-res-file').forEach(btn => {
         btn.addEventListener('click', () => {
             responseFiles.splice(parseInt(btn.dataset.index), 1);
             renderStagedResponseFiles();
         });
      });
  }

  function render() {
    // Extract attached files & audios for direct preview
    let files = [];
    if (assignment.file_url) {
      if (assignment.file_url.startsWith('[') || assignment.file_url.startsWith('{')) {
        try { files = JSON.parse(assignment.file_url); } catch(e) {}
      } else {
        files = [{ url: assignment.file_url, name: 'Attached File' }];
      }
    }
    const pdfFile = files.find(f => f.type?.includes('pdf') || (f.name && f.name.toLowerCase().endsWith('.pdf')));
    const imageFile = files.find(f => f.type?.includes('image') || (f.name && /\.(jpg|jpeg|png|gif|webp)$/i.test(f.name)));

    let audios = [];
    if (assignment.audio_url) {
      if (assignment.audio_url.startsWith('[') || assignment.audio_url.startsWith('{')) {
        try { audios = JSON.parse(assignment.audio_url); } catch(e) {}
      } else {
        audios = [{ url: assignment.audio_url, name: 'Attached Audio' }];
      }
    }

    // Header Back navigation
    container.innerHTML = `
      <style>
         .workspace-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; height: calc(100vh - 120px); margin-top: 1rem; }
         @media (max-width: 1024px) { .workspace-grid { grid-template-columns: 1fr; height: auto; } }
         .preview-panel { background: #f8fafc; border-radius: 16px; padding: 1rem; display: flex; flex-direction: column; gap: 1rem; overflow-y: auto; }
         .submit-panel { background: white; border-radius: 16px; padding: 1.5rem; border: 1.5px solid #f1f5f9; display: flex; flex-direction: column; gap: 1rem; overflow-y: auto; }
         .drop-zone { border: 2px dashed #cbd5e1; border-radius: 12px; padding: 1.5rem; text-align: center; cursor: pointer; transition: all 0.2s; background: #fafafa; }
         .drop-zone:hover, .drop-zone.drag-over { border-color: #3b82f6; background: #eff6ff; }
      </style>

      <div class="animate-fade-in-up" style="max-width:1200px;margin:0 auto;">
        <button class="btn btn-ghost btn-sm" id="back-to-list">← My Assignments</button>

        <div class="workspace-grid">
           <!-- Cột Trái: Preview bài Đề -->
           <div class="preview-panel">
              <div class="text-xxs font-black text-slate-400 uppercase tracking-wider mb-1">Đề bài (Preview)</div>
              
              ${pdfFile ? `<iframe src="${pdfFile.url}#toolbar=0" class="w-full flex-1" style="min-height: 480px; border-radius:12px; border:1px solid #e2e8f0;"></iframe>` : ''}
              ${imageFile && !pdfFile ? `<img src="${imageFile.url}" class="w-full max-h-[480px] object-contain rounded-xl" />` : ''}
              ${!pdfFile && !imageFile && files.length > 0 ? `
                <div class="p-4 bg-white rounded-xl border">
                   ${renderFilesList(assignment)}
                </div>
              ` : ''}
              ${files.length === 0 ? `<div class="p-8 text-center text-slate-400 italic text-xs">No attached documents</div>` : ''}

              <!-- Section Audio -->
              ${audios.length > 0 ? `
                <div class="p-4 bg-white rounded-xl border mt-auto">
                   <div class="text-xs font-black text-slate-400 uppercase mb-3">Tín hiệu Âm thanh (Audios)</div>
                   <div class="space-y-3">
                     ${audios.map(a => `
                       <div class="flex flex-col gap-1">
                          <span class="text-xxs font-bold text-slate-500">${escapeHtml(a.name || 'Audio')}</span>
                          <audio src="${a.url}" controls class="w-full"></audio>
                       </div>
                     `).join('')}
                   </div>
                </div>
              ` : ''}
           </div>

           <!-- Cột Phải: Workspace Nộp Bài -->
           <div class="submit-panel">
              <div class="flex items-center justify-between">
                 <div>
                    <div class="text-xxs font-black text-blue-500 uppercase tracking-widest mb-0.5">${assignment.module || 'Study Task'}</div>
                    <h2 class="font-bold text-lg text-slate-800">${assignment.title}</h2>
                 </div>
                 <span class="badge ${mySub?.status === 'graded' ? 'badge-green' : mySub ? 'badge-yellow' : 'badge-outline'}">${mySub?.status || 'Assigned'}</span>
              </div>

              <hr class="border-slate-100" />

              <!-- Section A: My Response -->
              <div class="flex items-center justify-between mb-1">
                 <div class="text-xxs font-black text-slate-500 uppercase tracking-wider">My Response:</div>
                 <div class="flex items-center gap-1">
                    <input type="file" id="response-file-input" class="hidden" accept="image/*,application/pdf">
                    <button class="btn btn-secondary btn-xs flex items-center gap-1 shadow-sm px-2 py-1" id="btn-upload-file" style="border-radius:10px;">
                       📎 <span>Upload File/Ảnh</span>
                    </button>
                    <div id="upload-spinner" class="spinner-sm hidden"></div>
                 </div>
              </div>

             
              <textarea id="submit-text" class="input w-full flex-1 min-h-[120px] mb-1" style="resize:none; border-radius:12px; padding:12px; font-size:13px;" placeholder="Type your answers or notes here...">${mySub?.metadata?.text_answer || ''}</textarea>
              
              <div id="response-staged-files" class="space-y-1 mb-2"></div>

              <hr class="border-slate-100 mb-2" />

              <!-- Section B: Speaking & Retelling Workspace -->
              <div class="text-xxs font-black text-slate-400 uppercase tracking-wider mb-2">🎬 Speaking & Retelling Workspace</div>
              <div class="flex p-0.5 bg-slate-100 rounded-xl gap-1 mb-2">
                 <button class="tab-btn active flex-1 py-1.5 flex flex-col items-center justify-center rounded-lg transition-all bg-white shadow-sm text-blue-600" data-tab="tab-cam">
                    <span class="text-xxs font-bold">🎥 Record</span>
                    <span class="text-xxxs text-slate-400 font-medium">Use Webcam</span>
                 </button>
                 <button class="tab-btn flex-1 py-1.5 flex flex-col items-center justify-center rounded-lg transition-all text-slate-500 hover:text-slate-700" data-tab="tab-upload">
                    <span class="text-xxs font-bold">📁 Upload</span>
                    <span class="text-xxxs text-slate-400 font-medium">From Device</span>
                 </button>
                 <button class="tab-btn flex-1 py-1.5 flex flex-col items-center justify-center rounded-lg transition-all text-slate-500 hover:text-slate-700" data-tab="tab-link">
                    <span class="text-xxs font-bold">🔗 Link</span>
                    <span class="text-xxxs text-slate-400 font-medium">Drive/YouTube</span>
                 </button>
              </div>

              <div id="tab-hint" class="flex items-center gap-1.5 p-2 px-3 bg-blue-50 border border-blue-100/50 rounded-xl text-xxxs text-blue-800 font-medium mb-2">💡 Record directly from your webcam in a full-screen immersive interface.</div>

              <!-- Tab Contents for Speaking/Retelling -->
              <div id="tab-cam" class="tab-content flex flex-col items-center justify-center p-3.5 bg-slate-50 border border-slate-200 border-dashed rounded-xl gap-1.5">
                 <div class="text-xl">🎥</div>
                 <button class="btn btn-xs btn-primary px-3" id="open-recorder-btn" style="border-radius:10px;">Bật Camera</button>
                 <div id="recorded-status-inline" class="hidden text-xxs text-green-600 font-bold mt-1.5 flex items-center gap-1"><span>✓</span> <span>Video đã sẵn sàng để nộp</span></div>
              </div>

              <div id="tab-upload" class="tab-content hidden flex-1 flex flex-col gap-2">
                 <div id="drop-zone" class="drop-zone flex-1 flex flex-col items-center justify-center py-4 border-dashed" style="min-height:90px;">
                    <div class="text-xl">📁</div>
                    <div class="text-xxs font-bold text-slate-700">Kéo thả Video hoặc Bấm để tải lên</div>
                    <input type="file" id="file-input" class="hidden" accept="video/*">
                 </div>
                 <div id="staged-video-file" class="hidden flex items-center justify-between p-2 bg-slate-50 border border-slate-100 rounded-xl text-xxs">
                    <span class="truncate max-w-[180px] font-semibold text-slate-600" id="video-filename">Video.mp4</span>
                    <button class="text-red-500 font-bold p-1 px-1.5 hover:bg-red-50 rounded" id="remove-video-btn">×</button>
                 </div>
              </div>

              <div id="tab-link" class="tab-content hidden flex-1 flex flex-col justify-center gap-1">
                 <div class="text-xxs font-bold text-slate-500">Dán Link Bài Làm (Drive / YouTube):</div>
                 <input type="url" id="submission-link" class="input w-full" style="border-radius:12px; font-size:12px; padding:10px;" placeholder="https://drive.google.com/open?id=... or YouTube link" value="${mySub?.metadata?.drive_link || ''}">
              </div>

              ${mySub?.status === 'submitted' || mySub?.status === 'graded' ? `
                <button class="btn btn-outline w-full mt-2" disabled>Bài đã nộp</button>
              ` : `
                <button class="btn btn-primary w-full mt-2" id="submit-btn" style="background:#1e40af; border-radius:12px; font-weight:bold;">Nộp bài (Submit)</button>
              `}

              ${mySub?.feedback_overall ? `
                <div class="p-4 bg-green-50/50 border border-green-100 rounded-xl mt-2">
                   <div class="text-xxs font-black text-green-700 uppercase mb-1">Nhận xét của Giáo viên:</div>
                   <div class="text-xs italic text-slate-800 leading-relaxed">"${escapeHtml(mySub.feedback_overall)}"</div>
                </div>
              ` : ''}

              <!-- Discussion Section inside workspace -->
              ${mySub ? `
                <div class="border-t border-slate-100 pt-3 mt-auto">
                   <div class="text-xxs font-black text-slate-400 uppercase mb-3">Thảo luận</div>
                   <div id="comments-list" class="space-y-3 max-h-[180px] overflow-y-auto mb-2 text-xs">
                      <div class="flex justify-center p-2"><div class="spinner-sm"></div></div>
                   </div>
                   <div class="flex gap-2">
                      <input type="text" id="comment-input" class="input flex-1 text-xs" style="border-radius:10px;" placeholder="Nhắn tin với giáo viên...">
                      <button class="btn btn-primary btn-xs" id="send-comment-btn" style="border-radius:10px;">Gửi</button>
                   </div>
                </div>
              ` : ''}
           </div>
        </div>
      </div>
    `;

    // attach event handlers
    document.getElementById('back-to-list')?.addEventListener('click', () => navigateTo('/my-assignments'));
    renderStagedResponseFiles();

    // Paste & File Upload functionality for Response
    const resFileInput = container.querySelector('#response-file-input');
    const uploadSpinner = container.querySelector('#upload-spinner');
    container.querySelector('#btn-upload-file')?.addEventListener('click', () => resFileInput?.click());

    const handleUpload = async (file) => {
        try {
           if (uploadSpinner) uploadSpinner.classList.remove('hidden');
           const { uploadToCloudinary } = await import('../utils/cloudinary.js');
           const cloud = await uploadToCloudinary(file, 'auto');
           responseFiles.push({ name: file.name, url: cloud.url, type: file.type });
           renderStagedResponseFiles();
           showToast("Đính kèm thành công!", "success");
        } catch (err) {
           showToast("Lỗi tải file: " + err.message, "error");
        } finally {
           if (uploadSpinner) uploadSpinner.classList.add('hidden');
        }
    };

    resFileInput?.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) {
           handleUpload(e.target.files[0]);
           resFileInput.value = ""; 
        }
    });

    container.querySelector('#submit-text')?.addEventListener('paste', async (e) => {
        const items = (e.clipboardData || e.originalEvent.clipboardData).items;
        for (const item of items) {
           if (item.type.indexOf('image') === 0) {
              const file = item.getAsFile();
              const blobFile = new File([file], `paste_${Date.now()}.png`, { type: file.type });
              await handleUpload(blobFile);
           }
        }
    });
    let activeTab = 'tab-cam';
    let cameraStream = null;
    let recorder = null;
    let recordedChunks = [];
    let stagedVideoFile = null;

    const tabButtons = container.querySelectorAll('.tab-btn');
    const tabContents = container.querySelectorAll('.tab-content');
    const submitBtn = document.getElementById('submit-btn');

    tabButtons.forEach(btn => {
       btn.addEventListener('click', () => {
          const target = btn.dataset.tab;
          activeTab = target;

          const hints = {
             'tab-cam': '💡 Record directly from your webcam in a full-screen immersive interface.',
             'tab-upload': '💡 Upload a local video file from your computer or device.',
             'tab-link': '💡 Paste Google Drive or YouTube links for large submission mirrors.'
          };
          const hintEl = container.querySelector('#tab-hint');
          if (hintEl) hintEl.innerHTML = hints[target] || '';

          tabButtons.forEach(b => { 
             b.classList.remove('active', 'bg-white', 'shadow-sm', 'text-blue-600'); 
             b.classList.add('text-slate-500'); 
          });
          btn.classList.add('active', 'bg-white', 'shadow-sm', 'text-blue-600');
          btn.classList.remove('text-slate-500');

          tabContents.forEach(c => c.classList.add('hidden'));
          container.querySelector(`#${target}`)?.classList.remove('hidden');

          if (target === 'tab-cam') {
             openRecorder();
          }
       });
    });

    // 2. Full-Screen Dashboard Modal Injector
    async function openRecorder() {
        // Cleanup old modal if any leftover from hot reload
        const oldModal = document.getElementById('recorder-modal');
        if (oldModal) oldModal.remove();

        const modal = document.createElement('div');
        modal.id = "recorder-modal";
        
        // Use inline styles to guarantee full-screen overlay regardless of tailwind bundles
        modal.style.position = "fixed";
        modal.style.top = "0";
        modal.style.left = "0";
        modal.style.width = "100vw";
        modal.style.height = "100vh";
        modal.style.backgroundColor = "#0f172a"; // bg-slate-900
        modal.style.zIndex = "99999";
        modal.style.display = "flex";
        modal.style.flexDirection = "row";
        
        // Grab existing materials element (PDF/Image)
        const materialsNode = container.querySelector('.preview-panel');
        const leftPanelHtml = materialsNode ? materialsNode.outerHTML : '<div class="text-white">Không tải được tài liệu</div>';

        modal.innerHTML = `
           <!-- Left side: Script view -->
           <div style="width: 50%; height: 100%; border-right: 1px solid rgba(100, 116, 139, 0.3); background-color: #f8fafc; display: flex; flex-direction: column; padding: 24px; overflow: hidden;">
               <div style="font-size: 10px; font-weight: 800; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 8px;">Tài Liệu Ôn Tập (Script Preview)</div>
               <div style="flex: 1; border-radius: 16px; overflow: hidden; border: 1px solid #e2e8f0; background-color: #ffffff;">
                   ${leftPanelHtml}
               </div>
           </div>
           
           <!-- Right side: Camera Workplace -->
           <div style="width: 50%; height: 100%; background-color: #09090b; display: flex; flex-direction: column; align-items: center; justify-content: center; position: relative; overflow: hidden;">
               <button id="close-modal" style="position: absolute; top: 16px; right: 16px; color: #ffffff; font-size: 24px; font-weight: 700; background-color: rgba(0, 0, 0, 0.4); width: 40px; height: 40px; border-radius: 50%; display: flex; align-items: center; justify-content: center; z-index: 30; backdrop-filter: blur(4px); border: none; cursor: pointer;">×</button>
               
               <!-- Camera covering entire right panel -->
               <video id="live-camera-modal" autoplay muted style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; object-fit: cover; transform: scaleX(-1);"></video>
               <video id="recording-preview-modal" style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; object-fit: cover; display: none; z-index: 5;" controls></video>

               <!-- Gradient bottom shading to read buttons -->
               <div style="position: absolute; bottom: 0; left: 0; right: 0; height: 192px; background: linear-gradient(to top, rgba(0,0,0,0.85), rgba(0,0,0,0.4), transparent); z-index: 10;"></div>

               <!-- Overlays -->
               <div style="position: absolute; bottom: 32px; left: 0; right: 0; display: flex; flex-direction: column; align-items: center; gap: 12px; z-index: 20;">
                  <h3 style="color: #ffffff; font-weight: 700; font-size: 14px; display: flex; align-items: center; gap: 6px; text-shadow: 0 1px 2px rgba(0,0,0,0.8);"><span style="width: 10px; height: 10px; background-color: #ef4444; border-radius: 50%;"></span> Ghi Hình Tường Thuật</h3>
                  
                  <div style="display: flex; gap: 10px;">
                     <button id="record-start-modal" style="background-color: #dc2626; color: #ffffff; border-radius: 9999px; padding: 12px 24px; font-size: 12px; font-weight: 800; border: none; display: flex; align-items: center; gap: 6px; box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.4); cursor: pointer;">
                        <span style="width: 8px; height: 8px; background-color: #ffffff; border-radius: 50%;"></span> Bắt đầu Quay
                     </button>
                     <button id="record-stop-modal" class="hidden" style="background-color: #111827; color: #ffffff; border-radius: 9999px; padding: 12px 24px; font-size: 12px; font-weight: 800; border: none; display: flex; align-items: center; gap: 6px; box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.4); cursor: pointer;">
                        <span style="width: 8px; height: 8px; background-color: #ffffff; border-radius: 2px;"></span> Dừng lại
                     </button>
                     <button id="record-reset-modal" class="hidden" style="background-color: #1e293b; color: #ffffff; border-radius: 9999px; padding: 12px 20px; font-size: 12px; font-weight: 800; border: none; cursor: pointer; box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.4);">
                        ↻ Làm lại
                     </button>
                     <button id="record-save-modal" class="hidden" style="background-color: #16a34a; color: #ffffff; border-radius: 9999px; padding: 12px 20px; font-size: 12px; font-weight: 800; border: none; cursor: pointer; box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.4);">
                         Lưu Video
                     </button>
                  </div>
               </div>
           </div>
        `;

        document.body.appendChild(modal);

        const liveCamModal = document.getElementById('live-camera-modal');
        const previewModal = document.getElementById('recording-preview-modal');
        const bStartModal = document.getElementById('record-start-modal');
        const bStopModal = document.getElementById('record-stop-modal');
        const bResetModal = document.getElementById('record-reset-modal');
        const bSaveModal = document.getElementById('record-save-modal');
        const closeModal = document.getElementById('close-modal');

        // lazy activate stream
        try {
           cameraStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
           if (liveCamModal) liveCamModal.srcObject = cameraStream;
        } catch (err) {
           showToast("Cannot access camera/mic: " + err.message, "error");
        }

        bStartModal?.addEventListener('click', () => {
           if (!cameraStream) return showToast("Cam not ready", "error");
           recordedChunks = [];
           
           const options = {
               mimeType: 'video/webm;codecs=vp9',
               videoBitsPerSecond: 1500000 // 1.5 Mbps
           };
           if (!MediaRecorder.isTypeSupported(options.mimeType)) {
               delete options.mimeType;
           }
           recorder = new MediaRecorder(cameraStream, options);

           recorder.ondataavailable = (e) => { if (e.data.size > 0) recordedChunks.push(e.data); };
           
           recorder.onstop = () => {
               mediaBlob = new Blob(recordedChunks, { type: 'video/webm' });
               if (previewModal) { 
                   previewModal.src = URL.createObjectURL(mediaBlob); 
                   previewModal.style.display = "block"; 
               }
               if (liveCamModal) liveCamModal.style.display = "none";
               if (bStopModal) bStopModal.style.display = "none";
               if (bResetModal) bResetModal.style.display = "flex";
               if (bSaveModal) bSaveModal.style.display = "flex";
           };

           recorder.start();
           if (bStartModal) bStartModal.style.display = "none";
           if (bStopModal) bStopModal.style.display = "flex";
        });

        bStopModal?.addEventListener('click', () => { if (recorder && recorder.state === 'recording') recorder.stop(); });

        bResetModal?.addEventListener('click', () => {
           recordedChunks = [];
           mediaBlob = null;
           if (previewModal) { previewModal.style.display = "none"; previewModal.src = ""; }
           if (liveCamModal) liveCamModal.style.display = "block";
           if (bResetModal) bResetModal.style.display = "none";
           if (bSaveModal) bSaveModal.style.display = "none";
           if (bStartModal) bStartModal.style.display = "flex";
        });

        bSaveModal?.addEventListener('click', () => {
           showToast("Video ghi hình đã được lưu!", "success");
           container.querySelector('#recorded-status-inline')?.classList.remove('hidden');
           modal.style.display = "none";
           if (cameraStream) { cameraStream.getTracks().forEach(t => t.stop()); cameraStream = null; }
        });

        closeModal?.addEventListener('click', () => {
           modal.style.display = "none";
           if (cameraStream) { cameraStream.getTracks().forEach(t => t.stop()); cameraStream = null; }
        });
    };

    const openRecorderBtn = container.querySelector('#open-recorder-btn');
    if (openRecorderBtn) {
        openRecorderBtn.addEventListener('click', openRecorder);
    }

    // 3. Simple Video File Upload Trigger
    const dropZone = container.querySelector('#drop-zone');
    const fileInput = container.querySelector('#file-input');
    const stagedVideoRow = container.querySelector('#staged-video-file');
    const videoFilename = container.querySelector('#video-filename');
    const removeVideoBtn = container.querySelector('#remove-video-btn');

    dropZone?.addEventListener('click', () => fileInput?.click());
    fileInput?.addEventListener('change', (e) => {
       if (e.target.files && e.target.files[0]) {
          stagedVideoFile = e.target.files[0];
          if (videoFilename) videoFilename.innerText = stagedVideoFile.name;
          stagedVideoRow?.classList.remove('hidden');
          dropZone?.classList.add('hidden');
       }
    });

    removeVideoBtn?.addEventListener('click', () => {
       stagedVideoFile = null;
       stagedVideoRow?.classList.add('hidden');
       dropZone?.classList.remove('hidden');
       if (fileInput) fileInput.value = "";
    });

    // 4. Combined Submit Handler
    submitBtn?.addEventListener('click', async () => {
         submitBtn.disabled = true;
         const originalHtml = submitBtn.innerHTML;
         submitBtn.innerHTML = '<div class="spinner-sm"></div> Đang gửi...';
         
         try {
             let fileUrls = [];
             let metadata = {};

             // A. Always pull Text Response
             const textAnswer = container.querySelector('#submit-text')?.value.trim();
             if (textAnswer) metadata.text_answer = textAnswer;

             let hasVideo = false;
             const docLink = container.querySelector('#submission-link')?.value.trim();
             
             if (activeTab === 'tab-cam' && mediaBlob) hasVideo = true;
             if (activeTab === 'tab-upload' && stagedVideoFile) hasVideo = true;
             if (activeTab === 'tab-link' && docLink) hasVideo = true;

             if (!textAnswer && !hasVideo) {
                 throw new Error("Vui lòng nhập câu trả lời hoặc đính kèm video bài làm để nộp bài!");
             }

             if (activeTab === 'tab-cam' && mediaBlob) {
                 showToast("Gửi video lên Cloudinary...", "info");
                 const { uploadToCloudinary } = await import('../utils/cloudinary.js');
                 const cloud = await uploadToCloudinary(mediaBlob, 'video');
                 fileUrls = [{ name: 'cam-submission.webm', url: cloud.url, type: 'video/webm' }];
             } else if (activeTab === 'tab-upload' && stagedVideoFile) {
                 showToast("Gửi video lên Cloudinary...", "info");
                 const { uploadToCloudinary } = await import('../utils/cloudinary.js');
                 const cloud = await uploadToCloudinary(stagedVideoFile, 'video');
                 fileUrls = [{ name: stagedVideoFile.name, url: cloud.url, type: 'video/mp4' }];
             } else if (activeTab === 'tab-link' && docLink) {
                 metadata.drive_link = docLink;
                 fileUrls = [{ name: 'Link nộp bài', url: docLink, type: 'link' }];
             }

              fileUrls = [...fileUrls, ...responseFiles];

              const payload = {
                assignment_id: assignment.id,
                status: 'submitted',
                file_url: fileUrls.length > 0 ? JSON.stringify(fileUrls) : null,
                metadata: Object.keys(metadata).length > 0 ? metadata : null
             };

             await assignmentService.submissions.submit(payload);
             showToast("Nộp bài thành công!", "success");

             // close overlay if alive
             document.getElementById('recorder-modal')?.remove();

             const newHistory = await assignmentService.submissions.getHistory(assignment.id, user.id);
             mySub = newHistory.find(s => s.is_latest) || newHistory[0];
             render();
             
         } catch (err) {
             showToast(err.message, "error");
             submitBtn.disabled = false;
             submitBtn.innerHTML = originalHtml;
         }
    });

    if (mySub) {
       renderComments(mySub, user, assignment);
    }
  }



  render();
}

async function renderComments(submission, user, assignment) {
  const container = document.getElementById('comments-list');
  if (!container) return;

  try {
    const comments = await db.comments.listBySubmission(submission.id);
    if (comments.length === 0) {
      container.innerHTML = `<p class="text-center text-xs text-muted py-4 italic">No messages yet. Start a discussion with your teacher.</p>`;
    } else {
      container.innerHTML = comments.map(c => `
        <div class="flex gap-3 ${c.user_id === user.id ? 'flex-row-reverse' : ''}">
           <div class="flex-shrink-0 w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center font-bold text-xs">
              ${c.profile?.full_name?.charAt(0) || '?'}
           </div>
           <div class="flex flex-col ${c.user_id === user.id ? 'items-end' : ''}">
              <div class="flex items-center gap-2 mb-1">
                 <span class="text-xxs font-bold">${c.profile?.full_name}</span>
                 <span class="text-xxxs text-muted">${new Date(c.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
              <div class="p-3 rounded-2xl text-sm ${c.user_id === user.id ? 'bg-blue-500 text-white rounded-tr-none' : 'bg-gray-100 text-gray-800 rounded-tl-none'}">
                ${escapeHtml(c.content)}
              </div>
           </div>
        </div>
      `).join('');
    }

    // Scroll to bottom
    const parent = container.parentElement;
    parent.scrollTop = parent.scrollHeight;

  } catch (err) {
    container.innerHTML = `<p class="text-center text-red-500 text-xs">${err.message}</p>`;
  }

  const sendBtn = document.getElementById('send-comment-btn');
  const input = document.getElementById('comment-input');

  const postComment = async () => {
    const text = input.value.trim();
    if (!text) return;

    input.value = '';
    try {
      await db.comments.create({
        submission_id: submission.id,
        user_id: user.id,
        content: text
      });

      // Notify the other party
      const isTeacher = user.role === 'teacher';
      const targetUserId = isTeacher ? submission.student_id : assignment.teacher_id;
      
      await db.notifications.create({
        user_id: targetUserId,
        title: `New message for ${assignment.title}`,
        body: `${user.full_name}: ${text.length > 140 ? text.slice(0, 140) + '...' : text}`
      });

      renderComments(submission, user, assignment);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  if (sendBtn) sendBtn.onclick = postComment;
  if (input) input.onkeypress = (e) => { if (e.key === 'Enter') postComment(); };
}

function renderFilesList(assignment) {
    if (!assignment) return '';
    let files = [];
    let audios = [];

    if (assignment.file_url) {
        if (assignment.file_url.startsWith('[') || assignment.file_url.startsWith('{')) {
            try { files = JSON.parse(assignment.file_url); } catch(e) { console.error(e); }
        } else {
            files = [{ url: assignment.file_url, name: 'Attached File' }];
        }
    }

    if (assignment.audio_url) {
        if (assignment.audio_url.startsWith('[') || assignment.audio_url.startsWith('{')) {
            try { audios = JSON.parse(assignment.audio_url); } catch(e) { console.error(e); }
        } else {
            audios = [{ url: assignment.audio_url, name: 'Attached Audio' }];
        }
    }

    if (files.length === 0 && audios.length === 0) return '';

    return `
           <h4 class="text-xs font-black text-slate-400 uppercase mb-3 tracking-wider">Attached Materials</h4>
           <div class="space-y-2">
              ${files.map(f => {
                  const isPdf = f.type?.includes('pdf') || f.name?.toLowerCase().endsWith('.pdf');
                  const isImage = f.type?.includes('image') || /\.(jpg|jpeg|png|gif|webp)$/i.test(f.name);
                  const icon = isPdf ? '📄' : isImage ? '🖼️' : '📁';
                  return `
                  <a href="${f.url}" target="_blank" class="flex items-center gap-2 p-3 bg-slate-50 hover:bg-slate-100 rounded-xl transition-all cursor-pointer no-underline text-slate-700 border border-slate-100">
                     <span class="text-xl">${icon}</span>
                     <div class="flex-1">
                        <div class="font-bold text-xs truncate max-w-[200px]">${escapeHtml(f.name || 'File')}</div>
                        <div class="text-xxs text-slate-400">Click to view/download</div>
                     </div>
                  </a>
                  `;
              }).join('')}
              ${audios.map(a => `
                  <div class="p-3 bg-slate-50 rounded-xl border border-slate-100">
                      <div class="text-xxs font-bold text-slate-600 mb-1 flex items-center gap-1">🔊 ${escapeHtml(a.name || 'Audio')}</div>
                      <audio src="${a.url}" controls class="w-full h-8 mt-1"></audio>
                  </div>
              `).join('')}
           </div>
    `;
}
