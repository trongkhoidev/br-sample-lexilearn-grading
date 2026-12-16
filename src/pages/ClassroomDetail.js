import { exerciseService } from '../services/exercise.service.js';
import { db, getCurrentUser } from '../utils/supabase.js';
import { showToast } from '../components/Toast.js';
import { navigateTo } from '../router.js';
import { showModal, showConfirmModal } from '../components/Modal.js';
import { debounce, escapeHtml } from '../utils/helpers.js';
import { classroomService } from '../services/classroom.service.js';
import { signUp } from '../core/auth.js';
import { supabaseUpload, supabaseSave, SUPABASE_URL } from '../core/db.js';
import { supabaseStorage } from '../utils/supabase.js';

export async function renderClassroomDetail(container, params) {
  const classroomId = params.id;
  const user = getCurrentUser();
  const isTeacher = user?.role === 'teacher';
  let activeTab = 'dashboard';

  const getPublicUrl = (bucket, path) => `${SUPABASE_URL}/storage/v1/object/public/${bucket}/${path}`;

  const renderDashboard = () => `
    <div class="grid grid-2 gap-6 mb-12">
      <div class="card card-interactive cursor-pointer flex items-center p-8 border-none hover:shadow-xl transition-all duration-300" data-tab="assignments" style="background: linear-gradient(135deg, #1e3a8a 0%, #1e40af 100%); color: white; border-radius: 20px;">
        <div class="w-16 h-16 rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center text-3xl shadow-sm mr-6">📖</div>
        <div>
          <h3 class="text-xl font-black text-white mb-1">Assignments</h3>
          <p class="text-indigo-100 text-xs font-medium">Post exams, homework, and track submissions.</p>
        </div>
      </div>

      <div class="card card-interactive cursor-pointer flex items-center p-8 border-none hover:shadow-xl transition-all duration-300" data-tab="materials" style="background: linear-gradient(135deg, #020617 0%, #0f172a 100%); color: white; border-radius: 20px;">
        <div class="w-16 h-16 rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center text-3xl shadow-sm mr-6">📂</div>
        <div>
          <h3 class="text-xl font-black text-white mb-1">Documentation</h3>
          <p class="text-slate-300 text-xs font-medium">Resources, folder tree, and course files.</p>
        </div>
      </div>

      ${isTeacher ? `
      <div class="card card-interactive cursor-pointer flex items-center p-8 border-none hover:shadow-xl transition-all duration-300" data-tab="students" style="background: linear-gradient(135deg, #4c1d95 0%, #5b21b6 100%); color: white; border-radius: 20px;">
        <div class="w-16 h-16 rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center text-3xl shadow-sm mr-6">👥</div>
        <div>
          <h3 class="text-xl font-black text-white mb-1">Academic Roster</h3>
          <p class="text-purple-100 text-xs font-medium">Profiles, tuition tracking, homework review.</p>
        </div>
      </div>
      ` : `
      <div class="card card-interactive cursor-pointer flex items-center p-8 border-none hover:shadow-xl transition-all duration-300" data-tab="progress" style="background: linear-gradient(135deg, #047857 0%, #065f46 100%); color: white; border-radius: 20px;">
        <div class="w-16 h-16 rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center text-3xl shadow-sm mr-6">📊</div>
        <div>
          <h3 class="text-xl font-black text-white mb-1">My Progress</h3>
          <p class="text-emerald-100 text-xs font-medium">Personal score charts & band estimation.</p>
        </div>
      </div>
      `}

      <div class="card card-interactive cursor-pointer flex items-center p-8 border-none hover:shadow-xl transition-all duration-300" data-tab="announcements" style="background: linear-gradient(135deg, #78350f 0%, #92400e 100%); color: white; border-radius: 20px;">
        <div class="w-16 h-16 rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center text-3xl shadow-sm mr-6">📢</div>
        <div>
          <h3 class="text-xl font-black text-white mb-1">Broadcasts</h3>
          <p class="text-amber-100 text-xs font-medium">Class announcements and pinboards.</p>
        </div>
      </div>
    </div>
  `;

  const render = async () => {
    container.innerHTML = `<div class="flex items-center justify-center p-12"><div class="spinner"></div></div>`;

    try {
      const classroom = await db.classrooms.get(classroomId);
      if (!classroom) {
        container.innerHTML = `<div class="card p-8 text-center text-red-600">Classroom not found.</div>`;
        return;
      }

      const [members, assignments, submissions, announcements, folders] = await Promise.all([
        db.classroomMembers.listByClassroom(classroomId),
        db.assignments.listByClassroom(classroomId),
        !isTeacher ? db.submissions.listByStudent(user.id) : Promise.resolve([]),
        db.announcements.listByClassroom(classroomId),
        isTeacher ? classroomService.materials.folders.listRootForTeacher(user.id, classroomId) : Promise.resolve([])
      ]);

      // For teacher: fetch submission counts per assignment
      let assignmentSubCounts = {};
      if (isTeacher && assignments.length > 0) {
        const subArrays = await Promise.all(
          assignments.map(a => (a.source_type === 'exam' ? exerciseService.listAssignmentSubmissions(a.id) :
            db.submissions.listByAssignment(a.id)).catch(() => []))
        );
        assignments.forEach((a, i) => {
          assignmentSubCounts[a.id] = subArrays[i] || [];
        });
      }

      container.innerHTML = `
        <div class="animate-fade-in-up" style="max-width:1080px;margin:0 auto; padding-bottom: 4rem;">
          <style>
             #back-container .back-btn:hover .back-text { text-decoration: underline !important; color: #4f46e5 !important; }
             #back-container .back-btn:hover .back-icon { transform: translateX(-4px) !important; }
          </style>
          <div class="mb-5 flex items-center" id="back-container">
             <button class="flex items-center gap-1.5 text-slate-600 hover:text-indigo-600 font-bold bg-transparent p-0 cursor-pointer back-btn" style="border: none !important; background: transparent !important; box-shadow: none !important; outline: none !important; padding: 0 !important;" id="${activeTab === 'dashboard' ? 'back-to-classes' : 'back-to-dashboard'}">
                <svg viewBox="0 0 24 24" fill="none" style="width: 15px !important; height: 15px !important; flex-shrink: 0; transition: transform 0.2s ease !important;" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" class="back-icon">
                   <path d="M9 14L4 9l5-5"></path>
                   <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"></path>
                </svg>
                <span class="text-xxs font-black tracking-widest uppercase back-text" style="transition: color 0.2s ease !important; padding-bottom: 2px !important;">${activeTab === 'dashboard' ? 'Classrooms' : 'Dashboard'}</span>
             </button>
          </div>

          <div class="page-header mb-8 bg-slate-50 p-6 rounded-3xl border border-slate-100 flex justify-between items-center">
            <div>
               <h1 class="text-4xl font-extra-bold tracking-tight text-slate-900">${escapeHtml(classroom.title)}</h1>
               <p class="text-muted text-sm font-medium mt-1">${escapeHtml(classroom.description || 'Classroom Overview')}</p>
            </div>
            <div class="flex items-center gap-2">
               <span class="badge badge-outline text-indigo-600 font-heavy px-3 py-1.5" style="border-radius:10px;">BAND ${classroom.level_band_min} - ${classroom.level_band_max}</span>
               <span class="badge bg-indigo-100 text-indigo-700 font-black px-3 py-1.5" style="border-radius:10px;">${members.length} STUDENTS</span>
            </div>
          </div>

          <div id="tab-content" class="animate-fade-in">
            ${activeTab === 'dashboard' ? renderDashboard() : ''}
            ${activeTab === 'students' ? renderStudentsTab(members, assignments, assignmentSubCounts) : ''}
            ${activeTab === 'assignments' ? renderAssignmentsTab(assignments, submissions, members, assignmentSubCounts) : ''}
            ${activeTab === 'materials' ? renderMaterialsTab(folders) : ''}
            ${activeTab === 'announcements' ? renderAnnouncementsTab(announcements, members) : ''}
            ${activeTab === 'progress' ? renderProgressTab(assignments, submissions, classroom) : ''}
          </div>
        </div>
      `;

      setupEvents(container, classroom, members, assignments, assignmentSubCounts);
    } catch (err) {
      container.innerHTML = `<div class="card p-8 text-red-600">Error: ${err.message}</div>`;
    }
  };

  // ─── ASSIGNMENTS TAB ───
  const renderAssignmentsTab = (assignments, submissions, members, subCounts) => {
    const activeMembers = members.filter(m => m.status === 'active');
    return `
    <div class="space-y-6">
      ${isTeacher ? `
        <div class="flex items-center justify-between">
          <h2 class="font-black text-xl text-slate-900">📋 Assignments</h2>
          <a class="btn btn-secondary btn-sm" href="#/create-assignment/${classroomId}">Giao đề IELTS</a>
          <button class="btn btn-primary btn-sm shadow-sm font-heavy" id="upload-assignment-btn" style="border-radius:10px;">+ Upload Assignment</button>
        </div>
      ` : '<h2 class="font-black text-xl text-slate-900">📋 Assignments</h2>'}

      ${assignments.length === 0 ? `
        <div class="card p-20 text-center text-muted italic bg-gray-50 border-2 border-dashed">
          <div class="text-3xl mb-4">📝</div>
          <p>No assignments yet.</p>
        </div>
      ` : `
        <div class="space-y-4">
          ${assignments.sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).map(a => {
            const subs = subCounts[a.id] || [];
            const submittedCount = subs.length;
            const totalStudents = activeMembers.length;
            const studentSub = submissions.find(s => s.assignment_id === a.id);
            const isDone = studentSub?.status === 'submitted' || studentSub?.status === 'graded';
            return `
            <div class="card p-5 hover:shadow-md transition-all assignment-card" data-id="${a.id}" style="border-left: 5px solid ${isDone ? '#10b981' : '#3b82f6'}; border-radius: 16px; cursor: pointer;">
              <div class="flex items-start justify-between">
                <div class="flex-1">
                  <div class="flex items-center gap-2 mb-2">
                    <span class="text-xxs font-black text-blue-500 uppercase tracking-widest">${escapeHtml(a.module || 'General')}</span>
                    ${a.task_type ? `<span class="badge badge-outline text-xxs">${escapeHtml(a.task_type)}</span>` : ''}
                  </div>
                  <h3 class="font-bold text-lg text-slate-900 mb-2">${escapeHtml(a.title)}</h3>
                  <div class="flex items-center gap-4 text-xxs text-slate-400">
                    <span>Created: ${new Date(a.created_at).toLocaleDateString()}</span>
                    ${a.due_at ? `<span class="font-bold ${new Date(a.due_at) < new Date() ? 'text-red-500' : 'text-amber-500'}">⏰ Due: ${new Date(a.due_at).toLocaleDateString()}</span>` : ''}
                  </div>
                </div>
                <div class="flex flex-col items-end gap-2 ml-4">
                  ${isTeacher ? `
                    <div class="flex items-center gap-1.5 bg-slate-50 px-3 py-1.5 rounded-xl">
                      <span class="text-sm font-black ${submittedCount > 0 ? 'text-blue-600' : 'text-slate-400'}">${submittedCount}</span>
                      <span class="text-xxs text-slate-400">/ ${totalStudents} submitted</span>
                    </div>
                    <button class="btn btn-secondary btn-xs view-subs-btn" data-id="${a.id}">View Submissions</button>
                  ` : `
                    <span class="badge ${studentSub?.status === 'graded' ? 'badge-green' : isDone ? 'badge-yellow' : 'badge-outline'} text-xxs">${studentSub?.status || 'Assigned'}</span>
                    ${studentSub?.score_band_equivalent ? `<span class="text-xxs font-bold text-blue-600">Band ${studentSub.score_band_equivalent}</span>` : ''}
                  `}
                </div>
              </div>
            </div>`;
          }).join('')}
        </div>
      `}
    </div>`;
  };

  // ─── DOCUMENTATION TAB ───
  const DOC_CATEGORIES = [
    { id: 'vocabulary', icon: '📖', title: 'Vocabulary', desc: 'Word lists by topic' },
    { id: 'grammar', icon: '📝', title: 'Grammar', desc: 'Grammar rules & exercises' },
    { id: 'sentence_structures', icon: '🔤', title: 'Sentence Structures', desc: 'Patterns & templates' },
    { id: 'listening', icon: '🎧', title: 'Listening Resources', desc: 'Audio materials & transcripts' },
    { id: 'reading', icon: '📖', title: 'Reading Resources', desc: 'Passages & practice' },
    { id: 'speaking', icon: '💬', title: 'Speaking Resources', desc: 'Topics & model answers' },
    { id: 'writing', icon: '✍️', title: 'Writing Resources', desc: 'Essays & task samples' },
    { id: 'other', icon: '📦', title: 'Other Materials', desc: 'Miscellaneous resources' },
  ];

  const renderMaterialsTab = (folders) => `
    <div class="space-y-6">
      <div class="flex items-center justify-between">
        <h2 class="font-black text-xl text-slate-900">📂 Documentation</h2>
        ${isTeacher ? `<button class="btn btn-primary btn-sm shadow-sm font-heavy" id="upload-doc-btn" style="border-radius:10px;">+ Upload Document</button>` : ''}
      </div>

      <div class="grid grid-2 gap-4">
        ${DOC_CATEGORIES.map(cat => {
          const catFolders = folders.filter(f => (f.category || 'other') === cat.id);
          return `
          <div class="card p-5 hover:shadow-md transition-all cursor-pointer doc-category-card" data-category="${cat.id}" style="border-left: 4px solid #3b82f6; border-radius: 16px;">
            <div class="flex items-center gap-4">
              <div class="text-3xl">${cat.icon}</div>
              <div class="flex-1">
                <h3 class="font-bold text-slate-900">${cat.title}</h3>
                <p class="text-xxs text-slate-400">${cat.desc}</p>
              </div>
              <span class="badge badge-outline text-xxs">${catFolders.length} files</span>
            </div>
          </div>`;
        }).join('')}
      </div>

      ${isTeacher ? `
        <div class="text-center mt-4">
          <button class="btn btn-ghost btn-sm" id="dash-materials-manager-btn">Manage All Materials →</button>
        </div>
      ` : ''}
    </div>
  `;

  // ─── ACADEMIC ROSTER TAB ───
  const renderStudentsTab = (members, assignments, subCounts) => {
    const activeMembers = members.filter(m => m.status === 'active');
    return `
    <div class="card p-0 overflow-hidden shadow-sm border border-slate-200" style="border-radius: 16px;">
      <div class="flex items-center justify-between p-6 border-b border-slate-200 bg-white">
         <div>
            <h2 class="font-black text-xl text-slate-900">Academic Roster</h2>
            <p class="text-xxs text-slate-400 font-medium mt-0.5">Manage students, tuition, notes, and enrollment.</p>
         </div>
         ${isTeacher ? `<button class="btn btn-primary shadow-sm font-heavy btn-sm flex items-center gap-1" id="add-student-btn" style="border-radius:10px;">+ Enroll Account</button>` : ''}
      </div>
      <table class="w-full text-left text-sm border-collapse">
        <thead class="bg-slate-50 text-[10px] font-black text-slate-400 uppercase tracking-wider border-b border-slate-200">
          <tr>
            <th class="p-4 border-r border-b border-slate-300">#</th>
            <th class="p-4 border-r border-b border-slate-300">Student</th>
            <th class="p-4 border-r border-b border-slate-300">Phone</th>
            <th class="p-4 border-r border-b border-slate-300">Tuition</th>
            <th class="p-4 border-r border-b border-slate-300">Assignments</th>
            <th class="p-4 border-r border-b border-slate-300">Status</th>
            ${isTeacher ? `<th class="p-4 border-r border-b border-slate-300">Notes</th><th class="p-4 text-right border-b border-slate-300">Actions</th>` : ''}
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-200 bg-white">
          ${members.map((m, idx) => {
            // Count submitted assignments for this student
            const studentSubCount = Object.values(subCounts).filter(subs =>
              subs.some(s => s.student_id === m.student_id)
            ).length;
            return `
            <tr class="hover:bg-slate-50/50 transition-colors">
              <td class="p-4 border-r border-b border-slate-300 text-xxs text-slate-400 font-bold">${idx + 1}</td>
              <td class="p-4 border-r border-b border-slate-300">
                <div class="font-bold text-slate-800">${escapeHtml(m.profile?.full_name || 'Student')}</div>
                <div class="text-xxs text-slate-400">${escapeHtml(m.profile?.email || '')}</div>
              </td>
              <td class="p-4 border-r border-b border-slate-300 text-xs text-slate-500">${escapeHtml(m.profile?.phone || '-')}</td>
              <td class="p-4 border-r border-b border-slate-300">
                <span class="badge ${m.tuition_status === 'paid' ? 'bg-green-50 text-green-600' : m.tuition_status === 'pending' ? 'bg-yellow-50 text-yellow-600' : 'bg-red-50 text-red-600'} text-[10px] font-black uppercase update-tuition-trigger cursor-pointer" data-id="${m.id}" data-current="${m.tuition_status || 'unpaid'}" style="border-radius:6px;">
                  ${m.tuition_status || 'Unpaid'}
                </span>
              </td>
              <td class="p-4 border-r border-b border-slate-300">
                <span class="font-bold ${studentSubCount > 0 ? 'text-blue-600' : 'text-slate-400'}">${studentSubCount}</span>
                <span class="text-xxs text-slate-400">/ ${assignments.length}</span>
              </td>
              <td class="p-4 border-r border-b border-slate-300">
                <span class="badge ${m.status === 'active' ? 'badge-green' : 'badge-yellow'} text-xxs font-bold">${m.status}</span>
              </td>
              ${isTeacher ? `
                <td class="p-4 border-r border-b border-slate-300">
                  <div class="text-xxs text-slate-400 max-w-[120px] truncate" title="${escapeHtml(m.admin_notes || '')}">${m.admin_notes ? escapeHtml(m.admin_notes) : '-'}</div>
                </td>
                <td class="p-4 border-b border-slate-300">
                  <div class="flex items-center gap-2 justify-end">
                    <button class="btn btn-primary btn-xs update-notes-btn" data-id="${m.id}" data-notes="${escapeHtml(m.admin_notes || '')}" style="border-radius:6px;">Notes</button>
                    ${m.status === 'active'
                      ? `<button class="btn btn-secondary btn-xs deactivate-student-btn" data-membership-id="${m.id}" data-name="${escapeHtml(m.profile?.full_name || 'Student')}">Deactivate</button>`
                      : `<button class="btn btn-ghost btn-xs text-green-600 reactivate-student-btn" data-membership-id="${m.id}" data-name="${escapeHtml(m.profile?.full_name || 'Student')}">Re-activate</button>`
                    }
                    <button class="btn btn-danger btn-xs remove-student-btn" data-membership-id="${m.id}" data-name="${escapeHtml(m.profile?.full_name || 'Student')}">Remove</button>
                  </div>
                </td>
              ` : ''}
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>`;
  };

  // ─── BROADCASTS TAB ───
  const renderAnnouncementsTab = (announcements, members) => {
    const activeStudents = members.filter(m => m.status === 'active');
    return `
    <div class="space-y-6">
      ${isTeacher ? `
        <div class="card p-6 border-2 border-blue-50" style="border-radius: 16px;">
           <h3 class="font-bold mb-4">📢 Post Broadcast</h3>
           <textarea id="ann-content" class="input w-full p-4 h-24 mb-4" placeholder="Write a message to your students..."></textarea>

           <div class="mb-4">
             <div class="text-xxs font-black text-slate-400 uppercase tracking-widest mb-3">Target Audience</div>
             <div class="flex items-center gap-4 mb-3">
               <label class="flex items-center gap-2 cursor-pointer">
                 <input type="radio" name="broadcast-target" value="all" checked class="broadcast-target-radio"> 
                 <span class="text-sm font-bold">🔊 All Students (${activeStudents.length})</span>
               </label>
               <label class="flex items-center gap-2 cursor-pointer">
                 <input type="radio" name="broadcast-target" value="specific" class="broadcast-target-radio"> 
                 <span class="text-sm font-bold">👤 Select Specific Students</span>
               </label>
             </div>
             <div id="specific-students-container" class="hidden bg-slate-50 p-4 rounded-xl max-h-48 overflow-y-auto space-y-2">
               ${activeStudents.map(m => `
                 <label class="flex items-center gap-2 cursor-pointer p-2 hover:bg-white rounded-lg transition-colors">
                   <input type="checkbox" class="specific-student-cb" value="${m.student_id}">
                   <span class="text-sm font-medium">${escapeHtml(m.profile?.full_name || 'Student')}</span>
                   <span class="text-xxs text-slate-400 ml-auto">${escapeHtml(m.profile?.email || '')}</span>
                 </label>
               `).join('')}
             </div>
           </div>

           <div class="flex justify-end">
              <button class="btn btn-primary btn-sm" id="post-ann-btn">Post Broadcast</button>
           </div>
        </div>
      ` : ''}
      
      ${announcements.length === 0 ? `
        <div class="p-20 text-center text-muted italic bg-gray-50 rounded-xl">No announcements yet.</div>
      ` : announcements.map(a => {
        const targetIds = a.target_student_ids;
        const isTargeted = targetIds && Array.isArray(targetIds) && targetIds.length > 0;
        return `
        <div class="card p-6" style="border-radius: 16px;">
           <div class="flex items-center justify-between mb-3 text-xxs">
              <div class="flex items-center gap-2">
                <span class="font-black text-blue-500 uppercase tracking-widest">Broadcast</span>
                <span class="badge ${isTargeted ? 'bg-amber-50 text-amber-600' : 'bg-blue-50 text-blue-600'} text-[10px] font-bold">${isTargeted ? `👤 ${targetIds.length} students` : '🔊 All'}</span>
              </div>
              <span class="text-muted">${new Date(a.created_at).toLocaleString()}</span>
           </div>
           <p class="text-sm leading-relaxed">${escapeHtml(a.content)}</p>
        </div>`;
      }).join('')}
    </div>`;
  };

  // ─── PROGRESS TAB (student) ───
  const renderProgressTab = (assignments, submissions, classroom) => {
    const completed = assignments.filter(a => submissions.some(s => s.assignment_id === a.id && (s.status === 'submitted' || s.status === 'graded'))).length;
    const total = assignments.length || 1;
    const percent = Math.round((completed / total) * 100);

    return `
      <div class="grid grid-2-1 gap-6">
        <div class="card p-6">
           <h3 class="font-bold mb-4">Class Performance</h3>
           <div class="space-y-6">
              <div>
                 <div class="flex justify-between text-xs mb-2"><span>Completion Rate</span><b>${percent}%</b></div>
                 <div class="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div class="h-full bg-blue-500 transition-all duration-1000" style="width:${percent}%"></div>
                 </div>
              </div>
              <div class="grid grid-2 gap-4">
                 <div class="bg-gray-50 p-4 rounded-xl text-center">
                    <div class="text-2xl font-bold text-blue-600">${completed}</div>
                    <div class="text-xxs text-muted uppercase">Finished</div>
                 </div>
                 <div class="bg-gray-50 p-4 rounded-xl text-center">
                    <div class="text-2xl font-bold text-muted">${assignments.length - completed}</div>
                    <div class="text-xxs text-muted uppercase">To Do</div>
                 </div>
              </div>
           </div>
        </div>
        <div class="card p-6 bg-blue-600 text-white">
           <h3 class="font-bold mb-2">Current Goal</h3>
           <p class="text-xs text-blue-100 mb-6">Complete all assigned tasks to reach your target band.</p>
           <div class="text-4xl font-black mb-1">Band ${classroom.level_band_max}</div>
           <div class="text-xxs uppercase tracking-widest font-bold text-blue-200">Class Target</div>
        </div>
      </div>
    `;
  };

  // ─── EVENTS ───
  const setupEvents = (container, classroom, members, assignments, subCounts) => {
    container.querySelectorAll('[data-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.tab;
        render();
      });
    });

    document.getElementById('back-to-dashboard')?.addEventListener('click', () => { activeTab = 'dashboard'; render(); });
    document.getElementById('back-to-classes')?.addEventListener('click', () => navigateTo('/classes'));
    document.getElementById('dash-materials-manager-btn')?.addEventListener('click', () => navigateTo('/materials'));

    // Assignment card click
    container.querySelectorAll('.assignment-card').forEach(item => {
      item.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        navigateTo(`/assignment/${item.dataset.id}`);
      });
    });

    // View submissions button (teacher)
    container.querySelectorAll('.view-subs-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        showSubmissionsModal(btn.dataset.id, assignments, subCounts, members);
      });
    });

    // Upload assignment (teacher)
    document.getElementById('upload-assignment-btn')?.addEventListener('click', () => {
      showUploadAssignmentModal(classroom);
    });

    // Upload document (teacher)
    document.getElementById('upload-doc-btn')?.addEventListener('click', () => {
      showUploadMaterialModal(classroom);
    });

    // Announcements / Broadcasts
    setupBroadcastEvents(container, classroom, members);

    if (isTeacher) {
      setupTeacherRosterEvents(container, classroom, members);
    }
  };

  const MATERIAL_CATEGORIES = [
    { id: 'vocabulary', label: 'Vocabulary' },
    { id: 'grammar', label: 'Grammar' },
    { id: 'sentence_structures', label: 'Sentence Structures' },
    { id: 'listening', label: 'Listening Resource' },
    { id: 'reading', label: 'Reading Resource' },
    { id: 'speaking', label: 'Speaking Resource' },
    { id: 'writing', label: 'Writing Resource' },
    { id: 'other', label: 'Other/Misc' }
  ];

  // ─── UPLOAD MATERIAL MODAL ───
  const showUploadMaterialModal = (classroom) => {
    const modal = showModal('Upload Document to ' + escapeHtml(classroom.title), `
      <form id="upload-doc-form" class="space-y-4">
        <div class="input-group">
          <label class="form-label">Method</label>
          <select class="input" id="mat-upload-method">
            <option value="file">Upload File (PDF, Docs, Zip, etc.)</option>
            <option value="link">External Link / Video URL</option>
          </select>
        </div>

        <div class="input-group" id="file-input-group">
          <label class="form-label">Select File *</label>
          <input type="file" class="input p-1" id="mat-file" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.rar,.png,.jpg,.jpeg,.mp3,.wav" />
          <div class="text-xs text-muted mt-1">Videos not allowed to be uploaded. Max size: 50MB.</div>
        </div>

        <div class="input-group hidden" id="url-input-group" style="display:none;">
          <label class="form-label">External URL *</label>
          <input type="url" class="input" id="mat-url" placeholder="https://..." />
        </div>

        <div class="grid grid-2 gap-4">
          <div class="input-group">
            <label class="form-label">Category *</label>
            <select class="input" id="mat-category" required>
              <option value="">-- Choose --</option>
              ${MATERIAL_CATEGORIES.map(c => `<option value="${c.id}">${c.label}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="flex justify-end gap-2 pt-2 mt-4">
          <button type="button" class="btn btn-ghost" id="mat-cancel">Cancel</button>
          <button type="submit" class="btn btn-primary" id="mat-submit">Upload to Classroom</button>
        </div>
      </form>
    `);

    // Toggle URL vs File UI
    document.getElementById('mat-upload-method')?.addEventListener('change', (e) => {
      const isUrl = e.target.value === 'link';
      document.getElementById('file-input-group').style.display = isUrl ? 'none' : 'block';
      document.getElementById('url-input-group').style.display = isUrl ? 'block' : 'none';
      
      const fileIn = document.getElementById('mat-file');
      const urlIn = document.getElementById('mat-url');
      if (isUrl) {
        urlIn.required = true;
        if(fileIn) fileIn.required = false;
      } else {
        urlIn.required = false;
        if(fileIn) fileIn.required = true;
      }
    });

    document.getElementById('mat-upload-method')?.dispatchEvent(new Event('change'));
    document.getElementById('mat-cancel')?.addEventListener('click', () => modal.close());
    
    document.getElementById('upload-doc-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      
      const method = document.getElementById('mat-upload-method')?.value;
      const category = document.getElementById('mat-category')?.value;
      
      let title = 'Material';
      let attachment_url = '';
      let attachment_type = 'link';
      let file_size_kb = null;

      const btn = document.getElementById('mat-submit');
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'Uploading...';
      }

      try {
        if (method === 'link') {
          attachment_url = document.getElementById('mat-url')?.value?.trim();
          if(!attachment_url) throw new Error("URL is required");
          
          try {
             title = new URL(attachment_url).hostname || 'External Link';
          } catch(e) { title = 'External Link'; }
        } else {
          const fileInput = document.getElementById('mat-file');
          if (!fileInput.files || fileInput.files.length === 0) throw new Error("Please select a file to upload.");
          
          const file = fileInput.files[0];
          title = file.name.split('.').slice(0, -1).join('.') || file.name;
          file_size_kb = Math.round(file.size / 1024); // KB

          if (file.type.startsWith('video/')) {
             throw new Error("Uploading videos is not permitted (too large). Please select 'External Link' and provide a YouTube/Drive link instead.");
          }

          const ext = file.name.split('.').pop().toLowerCase();
          if (ext === 'pdf') attachment_type = 'pdf';
          else if (['doc','docx','xls','xlsx','ppt','pptx'].includes(ext)) attachment_type = 'document';
          else if (['mp3','wav','ogg'].includes(ext)) attachment_type = 'audio';
          else if (['zip','rar'].includes(ext)) attachment_type = 'archive';
          else if (['png','jpg','jpeg'].includes(ext)) attachment_type = 'image';

          const filePath = `materials/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9.\-]/g, '_')}`;
          await supabaseStorage.uploadFile('materials', filePath, file);
          attachment_url = supabaseStorage.getPublicUrl('materials', filePath);
        }

        const tags = [];
        if (category) tags.push(`category:${category}`);
        if (file_size_kb) tags.push(`size:${file_size_kb}KB`);
        if (attachment_type) tags.push(`type:${attachment_type}`);

        // ENUM Safework
        const db_attachment_type = ['pdf', 'audio', 'video'].includes(attachment_type) ? attachment_type : 'link';

        const created = await db.materials.create({
          folder_id: null,
          teacher_id: user.id,
          title,
          attachment_url,
          attachment_type: db_attachment_type,
          visibility_scope: 'classroom',
          skill: 'mixed',
          tags: tags.length > 0 ? tags : undefined
        });

        const material = Array.isArray(created) ? created[0] : created;
        // Set to current classroom
        if (material?.id) {
           await db.materialClassrooms.setForMaterial(material.id, [classroom.id]);
        }
        
        showToast('Material uploaded successfully!', 'success');
        modal.close();
        render(); // refresh tab
      } catch (err) {
        showToast('Error: ' + err.message, 'error');
        if (btn) {
          btn.disabled = false;
          btn.textContent = 'Upload to Classroom';
        }
      }
    });
  };

  // ─── UPLOAD ASSIGNMENT MODAL ───
  const showUploadAssignmentModal = (classroom) => {
    let selectedFiles = [];
    let selectedAudios = [];

    const modal = showModal('Upload Assignment', `
      <div class="space-y-4">
        <div class="input-group">
          <label class="form-label">Title *</label>
          <input type="text" id="ua-title" class="input" placeholder="e.g. Homework Week 3 - Reading">
        </div>
        <div class="input-group">
          <label class="form-label">Description</label>
          <textarea id="ua-desc" class="input w-full p-3 h-20" placeholder="Instructions for students..."></textarea>
        </div>
        <div class="grid grid-2 gap-4">
          <div class="input-group">
            <label class="form-label">Assignment Files (Image/PDF) *</label>
            <input type="file" id="ua-file" class="input" accept="image/*,application/pdf" multiple style="display: none;">
            <label for="ua-file" class="btn btn-secondary btn-sm w-full flex items-center justify-center gap-2" style="border-radius: 10px; cursor: pointer; background: #fff; border: 2px dashed #cbd5e1; color: #64748b;">
               <span>📂 Choose Files</span>
            </label>
            <div id="ua-file-list" class="mt-2 space-y-1"></div>
          </div>
          <div class="input-group">
            <label class="form-label">Audio (Optional)</label>
            <input type="file" id="ua-audio" class="input" accept="audio/*,.mp3,.wav,.m4a" multiple style="display: none;">
            <label for="ua-audio" class="btn btn-secondary btn-sm w-full flex items-center justify-center gap-2" style="border-radius: 10px; cursor: pointer; background: #fff; border: 2px dashed #cbd5e1; color: #64748b;">
               <span>🔊 Choose Audios</span>
            </label>
            <div id="ua-audio-list" class="mt-2 space-y-1"></div>
          </div>
        </div>
        <div class="grid grid-2 gap-4">
          <div class="input-group">
            <label class="form-label">Module</label>
            <select id="ua-module" class="input">
              <option value="general">General</option>
              <option value="reading">Reading</option>
              <option value="listening">Listening</option>
              <option value="writing">Writing</option>
              <option value="speaking">Speaking</option>
            </select>
          </div>
          <div class="input-group">
            <label class="form-label">Due Date (Optional)</label>
            <input type="date" id="ua-due" class="input">
          </div>
        </div>
        <div class="flex justify-end gap-2 pt-2">
          <button class="btn btn-ghost" id="ua-cancel">Cancel</button>
          <button class="btn btn-primary" id="ua-submit">Upload & Create</button>
        </div>
      </div>
    `);

    const renderFileList = (files, listId) => {
      const list = document.getElementById(listId);
      if (!list) return;
      list.innerHTML = files.map((f, i) => `
        <div class="flex items-center justify-between bg-slate-50 p-1.5 rounded-lg border border-slate-100 text-xxs">
           <span class="truncate max-w-[120px] font-medium text-slate-700">${escapeHtml(f.name)}</span>
           <button class="btn btn-ghost btn-xs text-red-500 p-1 remove-file-btn" data-list="${listId}" data-index="${i}" style="min-width:auto; height:auto; padding:0 4px;">✕</button>
        </div>
      `).join('');

      list.querySelectorAll('.remove-file-btn').forEach(btn => {
         btn.addEventListener('click', () => {
            const idx = parseInt(btn.dataset.index);
            if (btn.dataset.list === 'ua-file-list') {
               selectedFiles.splice(idx, 1);
               renderFileList(selectedFiles, 'ua-file-list');
            } else {
               selectedAudios.splice(idx, 1);
               renderFileList(selectedAudios, 'ua-audio-list');
            }
         });
      });
    };

    document.getElementById('ua-file')?.addEventListener('change', (e) => {
       const files = Array.from(e.target.files);
       selectedFiles = [...selectedFiles, ...files];
       renderFileList(selectedFiles, 'ua-file-list');
    });

    document.getElementById('ua-audio')?.addEventListener('change', (e) => {
       const files = Array.from(e.target.files);
       selectedAudios = [...selectedAudios, ...files];
       renderFileList(selectedAudios, 'ua-audio-list');
    });

    document.getElementById('ua-cancel')?.addEventListener('click', () => modal.close());
    document.getElementById('ua-submit')?.addEventListener('click', async () => {
      const title = document.getElementById('ua-title').value.trim();
      const desc = document.getElementById('ua-desc').value.trim();
      const module = document.getElementById('ua-module').value;
      const dueAt = document.getElementById('ua-due').value;

      if (!title) { showToast('Title is required', 'error'); return; }
      if (selectedFiles.length === 0) { showToast('Please select at least one assignment file', 'error'); return; }

      const submitBtn = document.getElementById('ua-submit');
      submitBtn.disabled = true;
      submitBtn.textContent = 'Uploading...';

      try {
        let fileUrls = [];
        let audioUrls = [];

        // Upload files
        for (const file of selectedFiles) {
          const filePath = `assignments/${classroomId}/${Date.now()}_${file.name.replace(/[^a-z0-9._-]/gi, '-')}`;
          await supabaseUpload('exam-pdfs', filePath, file);
          const url = getPublicUrl('exam-pdfs', filePath);
          fileUrls.push({ url, name: file.name, type: file.type });
        }

        // Upload audios
        for (const audio of selectedAudios) {
          const audioPath = `assignments/${classroomId}/${Date.now()}_${audio.name.replace(/[^a-z0-9._-]/gi, '-')}`;
          await supabaseUpload('exam-pdfs', audioPath, audio);
          const url = getPublicUrl('exam-pdfs', audioPath);
          audioUrls.push({ url, name: audio.name });
        }

        // Create assignment record
        await db.assignments.create({
          classroom_id: classroomId,
          teacher_id: user.id,
          title,
          description: desc,
          module,
          task_type: 'assignment_upload',
          due_at: dueAt || null,
          file_url: fileUrls.length > 0 ? JSON.stringify(fileUrls) : null,
          audio_url: audioUrls.length > 0 ? JSON.stringify(audioUrls) : null,
          status: 'published'
        });

        showToast('Assignment created!', 'success');
        modal.close();
        render();
      } catch (err) {
        showToast('Failed: ' + err.message, 'error');
        submitBtn.disabled = false;
        submitBtn.textContent = 'Upload & Create';
      }
    });
  };

  // ─── SUBMISSIONS MODAL ───
  const showSubmissionsModal = (assignmentId, assignments, subCounts, members) => {
    const assignment = assignments.find(a => a.id === assignmentId);
    const subs = subCounts[assignmentId] || [];

    const modal = showModal(`Submissions — ${escapeHtml(assignment?.title || 'Assignment')}`, `
      <div class="space-y-3" style="max-height: 60vh; overflow-y: auto;">
        ${subs.length === 0 ? `<p class="text-center text-muted italic py-8">No submissions yet.</p>` :
          subs.map(s => {
            const member = members.find(m => m.student_id === s.student_id);
            return `
            <div class="flex items-center justify-between p-4 bg-slate-50 rounded-xl hover:bg-slate-100 transition-colors">
              <div>
                <div class="font-bold text-sm">${escapeHtml(member?.profile?.full_name || s.student_id?.substring(0, 8))}</div>
                <div class="text-xxs text-slate-400">Submitted: ${new Date(s.created_at).toLocaleString()}</div>
              </div>
              <div class="flex items-center gap-3">
                <span class="badge ${s.status === 'graded' ? 'badge-green' : 'badge-yellow'} text-xxs">${s.status}</span>
                ${s.score_band_equivalent ? `<span class="font-bold text-blue-600">Band ${s.score_band_equivalent}</span>` : ''}
                <button class="btn btn-secondary btn-xs" onclick="window.location.hash='/assignment/${assignmentId}'">View</button>
              </div>
            </div>`;
          }).join('')}
      </div>
    `);
  };

  // ─── BROADCAST EVENTS ───
  const setupBroadcastEvents = (container, classroom, members) => {
    // Toggle specific students list
    container.querySelectorAll('.broadcast-target-radio').forEach(radio => {
      radio.addEventListener('change', () => {
        const specificContainer = document.getElementById('specific-students-container');
        if (radio.value === 'specific' && radio.checked) {
          specificContainer?.classList.remove('hidden');
        } else {
          specificContainer?.classList.add('hidden');
        }
      });
    });

    // Post broadcast
    document.getElementById('post-ann-btn')?.addEventListener('click', async () => {
      const content = document.getElementById('ann-content').value.trim();
      if (!content) { showToast('Please write a message', 'error'); return; }

      const targetType = document.querySelector('input[name="broadcast-target"]:checked')?.value || 'all';
      let targetStudentIds = null;

      if (targetType === 'specific') {
        const checked = [...container.querySelectorAll('.specific-student-cb:checked')].map(cb => cb.value);
        if (checked.length === 0) { showToast('Please select at least one student', 'error'); return; }
        targetStudentIds = checked;
      }

      try {
        await db.announcements.create({
          classroom_id: classroomId,
          teacher_id: user.id,
          content,
          target_student_ids: targetStudentIds
        });

        // Send notifications
        const targetMembers = targetStudentIds
          ? members.filter(m => targetStudentIds.includes(m.student_id) && m.status === 'active')
          : members.filter(m => m.status === 'active');

        await Promise.all(targetMembers.map(s => db.notifications.create({
          user_id: s.student_id,
          title: `New Announcement in ${classroom.title}`,
          body: content.length > 140 ? content.slice(0, 140) + '...' : content
        })));

        showToast(`Broadcast sent to ${targetMembers.length} students`, 'success');
        render();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  };

  // ─── TEACHER ROSTER EVENTS ───
  const setupTeacherRosterEvents = (container, classroom, members) => {
    // Enroll Account — Create new student account
    document.getElementById('add-student-btn')?.addEventListener('click', async () => {
      // Fetch all teacher's classrooms for dropdown
      let teacherClassrooms = [];
      try {
        teacherClassrooms = await db.classrooms.listByTeacher(user.id);
      } catch (e) { teacherClassrooms = [{ id: classroomId, title: classroom.title }]; }

      const modal = showModal('Enroll New Student Account', `
        <div class="space-y-4">
          <div class="bg-blue-50 p-4 rounded-xl text-xs text-blue-700 mb-2">
            <strong>Note:</strong> This creates a new student account with Supabase Auth. The student can log in immediately with the credentials below.
          </div>
          <div class="input-group">
            <label class="form-label">Full Name *</label>
            <input type="text" id="enroll-name" class="input" placeholder="e.g. Nguyễn Văn A" autofocus>
          </div>
          <div class="input-group">
            <label class="form-label">Email *</label>
            <input type="email" id="enroll-email" class="input" placeholder="e.g. student@example.com">
          </div>
          <div class="grid grid-2 gap-4">
            <div class="input-group">
              <label class="form-label">Password *</label>
              <input type="text" id="enroll-password" class="input" value="${generatePassword()}" placeholder="Min 6 characters">
            </div>
            <div class="input-group">
              <label class="form-label">Phone</label>
              <input type="text" id="enroll-phone" class="input" placeholder="Optional">
            </div>
          </div>
          <div class="input-group">
            <label class="form-label">Assign to Classroom</label>
            <select id="enroll-classroom" class="input">
              ${teacherClassrooms.map(c => `<option value="${c.id}" ${c.id === classroomId ? 'selected' : ''}>${escapeHtml(c.title)}</option>`).join('')}
            </select>
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button class="btn btn-ghost" id="enroll-cancel">Cancel</button>
            <button class="btn btn-primary" id="enroll-submit">Create Account</button>
          </div>

          <div id="enroll-result" class="hidden bg-green-50 p-4 rounded-xl border border-green-100 mt-4">
          </div>
        </div>
      `);

      document.getElementById('enroll-cancel')?.addEventListener('click', () => modal.close());
      document.getElementById('enroll-submit')?.addEventListener('click', async () => {
        const name = document.getElementById('enroll-name').value.trim();
        const email = document.getElementById('enroll-email').value.trim();
        const password = document.getElementById('enroll-password').value.trim();
        const phone = document.getElementById('enroll-phone').value.trim();
        const targetClassId = document.getElementById('enroll-classroom').value;

        if (!name || !email || !password) { showToast('Name, email, and password are required', 'error'); return; }
        if (password.length < 6) { showToast('Password must be at least 6 characters', 'error'); return; }

        const submitBtn = document.getElementById('enroll-submit');
        submitBtn.disabled = true;
        submitBtn.textContent = 'Creating...';

        try {
          // 1. Create Supabase Auth account
          const result = await signUp(email, password, name, 'student', phone);
          const newUserId = result?.user?.id || result?.id;

          if (!newUserId) {
            // Account might already exist or need email confirmation
            showToast('Account created but may need email confirmation. Check Supabase dashboard.', 'warning');
            submitBtn.disabled = false;
            submitBtn.textContent = 'Create Account';
            return;
          }

          // 2. Create profile with phone
          // 2. Add to classroom (Profile will be created automatically by DB trigger)
          await db.classroomMembers.addStudent({
            classroom_id: targetClassId,
            student_id: newUserId
          });

          // Automatically close modal and refresh
          modal.close();
          await render();
          showToast(`Account created for ${name}`, 'success');

        } catch (err) {
          showToast('Error: ' + err.message, 'error');
          submitBtn.disabled = false;
          submitBtn.textContent = 'Create Account';
        }
      });
    });

    // Tuition toggle
    container.querySelectorAll('.update-tuition-trigger').forEach(el => {
      el.addEventListener('click', async () => {
        const id = el.dataset.id;
        const current = el.dataset.current;
        const nextStatus = current === 'paid' ? 'unpaid' : current === 'unpaid' ? 'pending' : 'paid';
        try {
          await supabaseSave('classroom_members', { id, classroom_id: classroomId, tuition_status: nextStatus }, true);
          showToast(`Tuition updated to ${nextStatus}`, 'success');
          render();
        } catch (err) { showToast(err.message, 'error'); }
      });
    });

    // Deactivate/Reactivate
    container.querySelectorAll('.deactivate-student-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const name = btn.dataset.name;
        const membershipId = btn.dataset.membershipId;
        
        const confirmModal = showModal('Confirm Deactivation', `
          <div class="space-y-4">
            <p class="text-sm text-slate-600">Are you sure you want to deactivate <b>${escapeHtml(name)}</b>?</p>
            <div class="flex justify-end gap-3 mt-4">
              <button class="btn btn-ghost" id="confirm-cancel">Cancel</button>
              <button class="btn btn-danger" id="confirm-deactivate">Deactivate</button>
            </div>
          </div>
        `);
        
        document.getElementById('confirm-cancel')?.addEventListener('click', () => confirmModal.close());
        document.getElementById('confirm-deactivate')?.addEventListener('click', async () => {
          try {
            await db.classroomMembers.updateStatus(membershipId, 'inactive');
            showToast('Student deactivated', 'success');
            confirmModal.close();
            render();
          } catch (err) { showToast(err.message, 'error'); }
        });
      });
    });

    container.querySelectorAll('.remove-student-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const name = btn.dataset.name;
        const membershipId = btn.dataset.membershipId;
        
        const confirmModal = showModal('Remove Student', `
          <div class="space-y-4">
            <p class="text-sm text-slate-600">Are you sure you want to <b>REMOVE</b> <b>${escapeHtml(name)}</b> from this classroom?</p>
            <p class="text-xxs text-red-500 font-bold">⚠️ This action is permanent and cannot be undone.</p>
            <div class="flex justify-end gap-3 mt-4">
              <button class="btn btn-ghost" id="remove-cancel">Cancel</button>
              <button class="btn btn-danger" id="remove-confirm">Remove</button>
            </div>
          </div>
        `);
        
        document.getElementById('remove-cancel')?.addEventListener('click', () => confirmModal.close());
        document.getElementById('remove-confirm')?.addEventListener('click', async () => {
          try {
            await classroomService.members.removeStudent(membershipId);
            showToast('Student removed from classroom', 'success');
            confirmModal.close();
            render();
          } catch (err) { showToast(err.message, 'error'); }
        });
      });
    });

    container.querySelectorAll('.reactivate-student-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        try {
          await db.classroomMembers.updateStatus(btn.dataset.membershipId, 'active');
          showToast('Student re-activated', 'success');
          render();
        } catch (err) { showToast(err.message, 'error'); }
      });
    });

    // Notes edit
    container.querySelectorAll('.update-notes-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        const currentNotes = btn.dataset.notes;
        const notesModal = showModal('Edit Notes', `
          <div class="space-y-4">
            <textarea id="edit-notes-area" class="input w-full p-4 h-28 border-2 border-slate-100 rounded-xl" placeholder="Enter notes...">${currentNotes}</textarea>
            <div class="flex justify-end gap-2">
              <button class="btn btn-ghost" id="notes-cancel">Cancel</button>
              <button class="btn btn-primary" id="notes-save">Save</button>
            </div>
          </div>
        `);

        document.getElementById('notes-cancel')?.addEventListener('click', () => notesModal.close());
        document.getElementById('notes-save')?.addEventListener('click', async () => {
          const notes = document.getElementById('edit-notes-area')?.value?.trim();
          try {
            await supabaseSave('classroom_members', { id, classroom_id: classroomId, admin_notes: notes }, true);
            showToast('Notes saved', 'success');
            notesModal.close();
            render();
          } catch (err) { showToast(err.message, 'error'); }
        });
      });
    });
  };

  // ─── HELPERS ───
  function generatePassword() {
    const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
    let pw = '';
    for (let i = 0; i < 8; i++) pw += chars[Math.floor(Math.random() * chars.length)];
    return pw;
  }

  render();
}
