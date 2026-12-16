import { db, getCurrentUser } from '../utils/supabase.js';
import { supabaseFetch } from '../core/db.js';
import { showToast } from '../components/Toast.js';
import { showModal } from '../components/Modal.js';
import { navigateTo } from '../router.js';
import { renderSkeleton, renderEmptyState, escapeHtml } from '../utils/helpers.js';

export async function renderClassrooms(container) {
  const user = getCurrentUser();
  const isTeacher = user?.role === 'teacher';

  // Initial skeleton state
  container.innerHTML = `
    <div class="animate-fade-in" style="max-width:960px;margin:0 auto;">
      <div class="page-header mb-8">
        <div class="skeleton skeleton-title" style="width: 200px;"></div>
        <div class="skeleton skeleton-text" style="width: 350px;"></div>
      </div>
      <div class="grid grid-2 gap-6">
        ${renderSkeleton('card', 4)}
      </div>
    </div>
  `;

  if (!user || !isTeacher) {
    container.innerHTML = renderEmptyState({
      icon: '🔒',
      title: 'Teacher Access Only',
      message: 'Please log in as a teacher to manage classrooms and students.',
      actionHtml: `<button class="btn btn-primary" onclick="navigateTo('/dashboard')">Go to Dashboard</button>`
    });
    return;
  }

  try {
    const classrooms = await db.classrooms.listByTeacher(user.id);
    const classIds = classrooms.map(c => c.id);

    let members = [];
    let assignments = [];
    let submissions = [];

    if (classIds.length > 0) {
       const classFilter = classIds.join(',');
       const [membersRes, assignmentsRes] = await Promise.all([
          supabaseFetch('classroom_members', { select: 'classroom_id, student_id, status', filters: { classroom_id: `in.(${classFilter})` } }),
          supabaseFetch('assignments', { select: 'id, classroom_id', filters: { classroom_id: `in.(${classFilter})` } })
       ]).catch(() => [[], []]);
       
       members = membersRes || [];
       assignments = assignmentsRes || [];

       const assignIds = assignments.map(a => a.id);
       if (assignIds.length > 0) {
          const assignFilter = assignIds.join(',');
          submissions = await supabaseFetch('submissions', {
             select: 'id, assignment_id, student_id, band_score, created_at',
             filters: { assignment_id: `in.(${assignFilter})` }
          }).catch(() => []);
       }
    }

    // MAP STATS PER CLASSROOM
    const classStats = classrooms.reduce((acc, cls) => {
       const classMembers = members.filter(m => m.classroom_id === cls.id && m.status === 'active');
       const studentCount = classMembers.length;
       const classAssignments = assignments.filter(a => a.classroom_id === cls.id);
       const assignCount = classAssignments.length;
       
       const assignIdsList = classAssignments.map(a => a.id);
       const classSubmissions = (submissions || []).filter(s => assignIdsList.includes(s.assignment_id));
       const subCount = classSubmissions.length;

       // Completion % = submissions / (assignments * students)
       const totalPossible = assignCount * studentCount;
       const completionRate = totalPossible > 0 ? (subCount / totalPossible) * 100 : 0;

       // Avg Band
       const validScores = classSubmissions.filter(s => s.band_score).map(s => parseFloat(s.band_score));
       const avgBand = validScores.length > 0 ? (validScores.reduce((a,b) => a+b, 0) / validScores.length) : 0;
       const bandRate = avgBand > 0 ? (avgBand / 9.0) * 100 : 0;

       // Activity (7 days)
       const sevenDaysAgo = new Date(); sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
       const recentSubs = classSubmissions.filter(s => new Date(s.created_at) >= sevenDaysAgo);
       const activeStudents = new Set(recentSubs.map(s => s.student_id)).size;
       const activityRate = studentCount > 0 ? (activeStudents / studentCount) * 100 : 0;

       // Overall = Average % assignment completion Rate
       const overallProgress = Math.round(completionRate);

       acc[cls.id] = {
          studentCount,
          assignCount,
          subCount,
          completionRate: Math.round(completionRate),
          avgBand: avgBand > 0 ? avgBand.toFixed(1) : '-',
          activityRate: Math.round(activityRate),
          overallProgress: Math.round(overallProgress)
       };
       return acc;
    }, {});

    const handleEdit = (cls) => {
       const content = `
         <form id="edit-class-form" class="premium-form space-y-5 p-2">
           <div class="input-group">
             <label>CLASSROOM NAME</label>
             <input type="text" name="title" class="input w-full" value="${escapeHtml(cls.title)}" required>
           </div>
           <div class="input-group">
             <label>DESCRIPTION (OPTIONAL)</label>
             <textarea name="description" class="textarea w-full" style="height: 120px; resize: none;">${escapeHtml(cls.description || '')}</textarea>
           </div>
           <div class="grid grid-2 gap-4">
              <div class="input-group">
                 <label>MIN BAND</label>
                 <input type="number" step="0.5" min="0" max="9" name="min_band" class="input w-full" value="${cls.level_band_min || '5.0'}" required>
              </div>
              <div class="input-group">
                 <label>MAX BAND</label>
                 <input type="number" step="0.5" min="0" max="9" name="max_band" class="input w-full" value="${cls.level_band_max || '7.5'}" required>
              </div>
           </div>
            <div class="grid grid-2 gap-4">
               <div class="input-group">
                  <label>START DATE</label>
                  <input type="date" name="start_date" id="edit-start-date" class="input w-full bg-slate-50 border-none rounded-xl" required>
               </div>
               <div class="input-group">
                  <label>END DATE</label>
                  <input type="date" name="end_date" id="edit-end-date" class="input w-full bg-slate-50 border-none rounded-xl" required>
               </div>
            </div>
            <div class="input-group">
              <label>DURATION (MONTHS)</label>
              <input type="range" min="1" max="12" value="${cls.duration_months || 6}" name="duration_months" class="range range-primary range-sm w-full" id="edit-duration-slider">
              <div class="flex justify-between text-[10px] font-black text-slate-400 mt-1 px-1">
                 <span>1m</span><span>3m</span><span>6m</span><span>9m</span><span>12m</span>
              </div>
              <div class="text-center mt-2 text-sm font-black text-sky-600 bg-sky-50 py-1 rounded-lg" id="edit-duration-preview">${cls.duration_months || 6} Months</div>
           </div>
           <div class="mt-8 flex justify-end gap-3 pt-5 border-t border-slate-100">
              <button type="button" class="btn btn-ghost modal-close-btn" style="border-radius: 12px;">Cancel</button>
              <button type="submit" class="btn btn-primary px-8 shadow-md" style="border-radius: 12px; background: linear-gradient(135deg, #0ea5e9 0%, #0284c7 100%);">Save Changes</button>
           </div>
         </form>
       `;

       const editModal = showModal('Edit Classroom', content, { width: 450 });

       const slider = editModal.element.querySelector('#edit-duration-slider');
       const preview = editModal.element.querySelector('#edit-duration-preview');
       const startInput = editModal.element.querySelector('#edit-start-date');
       const endInput = editModal.element.querySelector('#edit-end-date');

       // Set defaults from cls
       const classCreated = new Date(cls.created_at);
       startInput.value = classCreated.toISOString().split('T')[0];
       
       function updateEndDate() {
          const start = new Date(startInput.value);
          const months = parseInt(slider.value);
          const end = new Date(start);
          end.setMonth(end.getMonth() + months);
          endInput.value = end.toISOString().split('T')[0];
       }

       updateEndDate();

       startInput.addEventListener('change', updateEndDate);
       slider?.addEventListener('input', (e) => {
          preview.textContent = `${e.target.value} Months`;
          updateEndDate();
       });

       endInput.addEventListener('change', () => {
          const start = new Date(startInput.value);
          const end = new Date(endInput.value);
          if (end > start) {
             const diffMonths = Math.max(1, Math.round((end - start) / (1000 * 60 * 60 * 24 * 30.4375)));
             if (diffMonths <= 12) {
                slider.value = diffMonths;
                preview.textContent = `${diffMonths} Months`;
             }
          }
       });

       const form = editModal.element.querySelector('#edit-class-form');
       form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const data = new FormData(form);
          const btn = form.querySelector('button[type="submit"]');
          btn.disabled = true;

          try {
             const startDate = new Date(startInput.value);
             const endDate = new Date(endInput.value);
             const calculatedDuration = Math.max(1, Math.round((endDate - startDate) / (1000 * 60 * 60 * 24 * 30.4375)));

             await db.classrooms.update(cls.id, {
                title: data.get('title'),
                description: data.get('description'),
                level_band_min: parseFloat(data.get('min_band')),
                level_band_max: parseFloat(data.get('max_band')),
                duration_months: calculatedDuration,
                created_at: startDate.toISOString()
             });
             showToast('Classroom updated successfully!', 'success');
             editModal.close();
             renderClassrooms(container);
          } catch(err) { showToast(err.message, 'error'); btn.disabled = false; }
       });
    };

    const handleOptions = (classId) => {
       const cls = classrooms.find(c => c.id === classId);
       if (!cls) return;

       const content = `
          <div class="space-y-2 p-2">
             <button class="btn btn-block btn-ghost justify-start gap-3 h-12 text-slate-700 hover:bg-slate-50 font-bold text-sm" id="opt-edit" style="border-radius:12px;">
                <span>✏️</span> Edit Class Details
             </button>
             <button class="btn btn-block btn-ghost justify-start gap-3 h-12 text-amber-600 hover:bg-amber-50 font-bold text-sm" id="opt-archive" style="border-radius:12px;">
                <span>🗄️</span> ${cls.is_active ? 'Archive Class' : 'Unarchive Class'}
             </button>
             <button class="btn btn-block btn-ghost justify-start gap-3 h-12 text-red-600 hover:bg-red-50 font-bold text-sm" id="opt-delete" style="border-radius:12px;">
                <span>🗑️</span> Delete Permanently
             </button>
          </div>
       `;

       const modal = showModal('Class Options', content, { width: 320 });

       modal.element.querySelector('#opt-edit').addEventListener('click', () => {
          modal.close();
          handleEdit(cls);
       });

       modal.element.querySelector('#opt-archive').addEventListener('click', async () => {
          modal.close();
          try {
             await db.classrooms.update(classId, { is_active: !cls.is_active });
             showToast(`Class ${cls.is_active ? 'archived' : 'unarchived'} successfully!`, 'success');
             renderClassrooms(container);
          } catch (err) { showToast(err.message, 'error'); }
       });

       modal.element.querySelector('#opt-delete').addEventListener('click', async () => {
          modal.close();
          if (confirm(`Are you sure you want to PERMANENTLY delete "${cls.title}"?\nThis action cannot be undone and may fail if it contains items.`)) {
             try {
                // Low level delete
                const { SUPABASE_URL, SUPABASE_KEY, getSessionToken } = await import('../core/db.js');
                const token = getSessionToken();
                const res = await fetch(`${SUPABASE_URL}/rest/v1/classrooms?id=eq.${classId}`, {
                   method: 'DELETE',
                   headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${token}` }
                });
                if (!res.ok) throw new Error("Failed to delete. Make sure class is empty.");
                showToast('Classroom deleted permanently', 'success');
                renderClassrooms(container);
             } catch (err) { showToast(err.message, 'error'); }
          }
       });
    };

    let searchQuery = '';
    let filterStatus = 'all';

    container.innerHTML = `
      <style>
        .class-card {
          border-radius: 24px !important;
          background: #ffffff;
          transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        }
        .class-card:hover {
          box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.05), 0 10px 10px -5px rgba(0, 0, 0, 0.01) !important;
        }
        .search-container-box {
          display: flex;
          align-items: center;
          background-color: #f1f5f9; /* bg-slate-100 */
          border-radius: 12px;
          padding: 0 16px;
          height: 44px;
          width: 100%;
          max-width: 280px !important;
        }
        .search-input-field {
          background: transparent;
          border: none;
          outline: none;
          width: 100%;
          font-size: 14px;
          color: #334155;
        }
        /* Custom Responsive Grid fallback for JS DOM injection */
        @media (min-width: 768px) { #classrooms-grid-container { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
        @media (min-width: 1024px) { #classrooms-grid-container { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
        @media (min-width: 1280px) { #classrooms-grid-container { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
        @media (min-width: 1536px) { #classrooms-grid-container { grid-template-columns: repeat(5, minmax(0, 1fr)); } }
      </style>

      <div class="animate-fade-in-up" style="max-width: 1640px; margin: 0 auto; padding-bottom: 4rem; padding-left: 2rem; padding-right: 2rem;">
        <div class="page-header flex justify-between items-center flex-wrap gap-6 mb-12">
          <div>
            <h1 class="text-4xl font-black mb-2 tracking-tight bg-gradient-to-r from-slate-900 to-indigo-900 bg-clip-text text-transparent">🏫 My Classrooms</h1>
            <p class="text-slate-500 font-medium">Manage academic tracks, monitor student progress, and assign materials.</p>
          </div>
          <button class="btn btn-primary shadow-lg shadow-blue-500/10 hover:shadow-xl hover:shadow-blue-500/20 hover:-translate-y-0.5 transition-all px-8 py-4 h-auto text-base font-heavy flex items-center gap-2" id="create-class-btn" style="border-radius: 14px; background: linear-gradient(135deg, #0ea5e9 0%, #0284c7 100%);">
            <span>+</span> Create New Class
          </button>
        </div>

        ${classrooms.length === 0 ? renderEmptyState({
          icon: '🏫',
          title: 'Ready to build your first class?',
          message: 'Create a structured learning environment to start adding students and monitoring metrics.',
          actionHtml: `<button class="btn btn-primary px-10 py-4 shadow-lg font-bold" id="empty-create-btn">Get Started Now</button>`
        }) : `
          <!-- Filter Bar -->
          <div class="flex items-center justify-between mb-8 flex-wrap gap-4 bg-white p-4 rounded-2xl border border-slate-100 shadow-sm">
             <div class="search-container-box">
                <span class="text-slate-400 text-lg mr-2 leading-none">🔍</span>
                <input type="text" id="class-search-input" class="search-input-field" placeholder="Search classrooms by title or band...">
             </div>
             <div class="flex gap-2">
                <select id="class-filter-select" class="select select-bordered bg-white font-bold text-slate-700 h-11" style="border-radius: 12px;">
                   <option value="all">📁 All Classes</option>
                   <option value="active">🟢 Active Only</option>
                   <option value="archived">📁 Archived</option>
                   <option value="recent">⏱️ New (< 1 Month)</option>
                   <option value="ending_soon">🏁 Finishing (> 50%)</option>
                   <option value="high_band">📈 High Band (6.0+)</option>
                   <option value="foundation">📉 Foundation (< 6.0)</option>
                </select>
             </div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-6" id="classrooms-grid-container">
             <!-- Rendered dynamically -->
          </div>
        `}
      </div>
    `;

    function renderList() {
       const gridDiv = container.querySelector('#classrooms-grid-container');
       if (!gridDiv) return;

       const filtered = classrooms.filter(c => {
          // 1. Search Logic: Title + Band string
          const bandStr = `Band ${c.level_band_min || "5.0"} ${c.level_band_max || "7.5"}`;
          const matchesSearch = c.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
                               bandStr.toLowerCase().includes(searchQuery.toLowerCase());

          // 2. Filter Status Logic
          let matchesStatus = true;
          if (filterStatus === 'active') matchesStatus = c.is_active;
          else if (filterStatus === 'archived') matchesStatus = !c.is_active;
          else if (filterStatus === 'recent') {
             const created = new Date(c.created_at);
             const now = new Date();
             const timeDiff = now - created;
             matchesStatus = timeDiff < 30 * 24 * 60 * 60 * 1000; // < 1 month
          } else if (filterStatus === 'ending_soon') {
             const created = new Date(c.created_at);
             const duration = c.duration_months || 6;
             const endDate = new Date(created);
             endDate.setMonth(endDate.getMonth() + duration);
             const totalTime = endDate - created;
             const elapsedTime = new Date() - created;
             let timeProgress = totalTime > 0 ? (elapsedTime / totalTime) * 100 : 0;
             timeProgress = Math.max(0, Math.min(100, Math.round(timeProgress)));
             matchesStatus = timeProgress > 50;
          } else if (filterStatus === 'high_band') {
             matchesStatus = (c.level_band_max || 7.5) >= 6.0;
          } else if (filterStatus === 'foundation') {
             matchesStatus = (c.level_band_min || 5.0) < 6.0;
          }
          
          return matchesSearch && matchesStatus;
       });

       if (filtered.length === 0) {
          gridDiv.innerHTML = `<div class="p-12 text-center text-slate-400 font-medium col-span-3">No classrooms found matching filters.</div>`;
          return;
       }

       gridDiv.innerHTML = filtered.map(cls => {
          const stats = classStats[cls.id] || { overallProgress: 0, studentCount: 0, avgBand: '-', completionRate: 0, activityRate: 0 };
          const createdDate = new Date(cls.created_at);
          const duration = cls.duration_months || 6;
          const endDate = new Date(createdDate);
          endDate.setMonth(endDate.getMonth() + duration);
          const durationStr = `${createdDate.toLocaleDateString(undefined, { month: '2-digit', year: '2-digit' })} — ${endDate.toLocaleDateString(undefined, { month: '2-digit', year: '2-digit' })}`

          const now = new Date();
          const totalTime = endDate - createdDate;
          const elapsedTime = now - createdDate;
          let timeProgress = totalTime > 0 ? (elapsedTime / totalTime) * 100 : 0;
          timeProgress = Math.max(0, Math.min(100, Math.round(timeProgress)));

          return `
            <div class="class-card bg-white rounded-3xl border border-slate-100 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 flex flex-col group cursor-pointer overflow-hidden p-6" data-id="${cls.id}">
               <!-- 1. Header -->
               <div class="flex justify-between items-start mb-4">
                  <div>
                     <span class="badge badge-sm font-black text-[10px] tracking-wider mb-2" style="border-radius: 8px; border: none; ${cls.is_active ? 'background-color: #10B981; color: #ffffff;' : 'background-color: #e2e8f0; color: #64748b;'}">${cls.is_active ? 'ACTIVE' : 'ARCHIVED'}</span>
                     <h3 class="text-xl font-bold text-slate-800 group-hover:text-sky-600 transition-colors truncate mb-1">${escapeHtml(cls.title)}</h3>
                     <p class="text-sm font-black" style="color: #0EA5E9;">Band ${cls.level_band_min || '5.0'} – ${cls.level_band_max || '7.5'}</p>
                  </div>
                  <div class="flex items-center gap-2 flex-shrink-0">
                     <button class="rounded-xl hover:bg-slate-100 flex items-center justify-center text-slate-500 hover:text-slate-700 hover:scale-105 transition-all options-btn flex-shrink-0" style="width: 32px; height: 32px; min-width: 32px; min-height: 32px;" data-id="${cls.id}" title="Options">
                        <svg xmlns="http://www.w3.org/2000/svg" class="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                           <circle cx="12" cy="5" r="2" />
                           <circle cx="12" cy="12" r="2" />
                           <circle cx="12" cy="19" r="2" />
                        </svg>
                     </button>
                  </div>
               </div>

               <p class="text-slate-400 text-xs font-semibold mb-6 leading-relaxed line-clamp-1">${escapeHtml(cls.description || 'Elevating outcomes with IELTS preparation.')}</p>

               <!-- 2. Overall Progress -->
               <div class="mb-4 bg-slate-50/50 p-3 rounded-2xl border border-slate-100/50">
                  <div class="flex justify-between items-center mb-2">
                     <span class="text-xs font-black text-slate-500 tracking-wider">OVERALL PROGRESS</span>
                     <span class="text-lg font-black" style="color: #0EA5E9; font-size: 1.125rem;">${stats.overallProgress}%</span>
                  </div>
                  <div class="w-full h-3 bg-slate-200/70 rounded-full overflow-hidden p-[1px]">
                     <div class="h-full rounded-full transition-all duration-700" style="width: ${stats.overallProgress}%; background: linear-gradient(to right, #0EA5E9, #3B82F6);"></div>
                  </div>
               </div>

               <!-- 3. Metrics (2 Columns x 2 Rows) -->
               <div class="grid grid-cols-2 gap-x-4 gap-y-3 mb-6 p-1">
                  <!-- Students -->
                  <div class="flex items-center gap-2.5">
                     <div style="background-color: #e0e7ff; color: #6366f1; padding: 6px; border-radius: 8px; display: flex; align-items: center; justify-content: center;">
                        <svg style="width: 14px; height: 14px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
                     </div>
                     <span class="text-xs font-bold text-slate-700">${stats.studentCount || 0} Students</span>
                  </div>
                  
                  <!-- Avg Band -->
                  <div class="flex items-center gap-2.5">
                     <div style="background-color: #e0f2fe; color: #0284c7; padding: 6px; border-radius: 8px; display: flex; align-items: center; justify-content: center;">
                        <svg style="width: 14px; height: 14px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line></svg>
                     </div>
                     <span class="text-xs font-bold text-slate-700">Avg Band ${stats.avgBand}</span>
                  </div>
                  
                  <!-- Completion -->
                  <div class="flex items-center gap-2.5">
                     <div style="background-color: #d1fae5; color: #059669; padding: 6px; border-radius: 8px; display: flex; align-items: center; justify-content: center;">
                        <svg style="width: 14px; height: 14px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
                     </div>
                     <span class="text-xs font-bold text-slate-700">${stats.subCount} Done</span>
                  </div>
                  
                  <!-- Activity / Tasks -->
                  <div class="flex items-center gap-2.5">
                     <div style="background-color: #fef3c7; color: #d97706; padding: 6px; border-radius: 8px; display: flex; align-items: center; justify-content: center;">
                        <svg style="width: 14px; height: 14px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"></path><rect x="8" y="2" width="8" height="4" rx="1" ry="1"></rect><line x1="9" y1="12" x2="15" y2="12"></line><line x1="9" y1="16" x2="15" y2="16"></line><line x1="8" y1="8" x2="16" y2="8"></line></svg>
                     </div>
                     <span class="text-xs font-bold text-slate-700">${stats.assignCount} Tasks</span>
                  </div>
               </div>

               <!-- 4. Footer -->
               <div class="pt-2 mt-auto flex flex-col gap-4">
                  <!-- Timeline Progress (Flex Layout) -->
                  <div style="display: flex; align-items: center; gap: 8px;">
                     <span style="font-size: 10px; font-weight: 900; color: #94a3b8; flex-shrink: 0;">${createdDate.toLocaleDateString(undefined, { month: '2-digit', year: '2-digit' })}</span>
                     
                     <div style="flex: 1; height: 18px; background-color: #ffffff; border: 1px solid #cbd5e1; border-radius: 20px; position: relative; overflow: hidden; padding: 2px; display: flex; align-items: center; justify-content: center;">
                        <div style="position: absolute; left: 0; top: 0; bottom: 0; width: ${timeProgress}%; background: linear-gradient(to right, #0EA5E9, #3B82F6); border-radius: 20px; transition: all 0.7s;"></div>
                        <span style="position: relative; z-index: 10; font-size: 10px; font-weight: 900; color: #1e293b; display: flex; align-items: center; gap: 2px;">
                           ${timeProgress}% 🏁
                        </span>
                     </div>

                     <span style="font-size: 10px; font-weight: 900; color: #94a3b8; flex-shrink: 0;">${endDate.toLocaleDateString(undefined, { month: '2-digit', year: '2-digit' })}</span>
                  </div>
                  </div>

                  <div style="display: flex; justify-content: flex-end; align-items: center; margin-top: 12px;">
                     <button class="btn btn-sm px-4 font-black text-xs text-white rounded-xl shadow-sm flex items-center gap-1 group/btn" style="background-color: #0EA5E9; border: none; transition: background-color 0.2s;" onmouseover="this.style.backgroundColor='#0284c8'" onmouseout="this.style.backgroundColor='#0EA5E9'">
                        Enter Class <span class="group-hover/btn:translate-x-1 transition-transform">→</span>
                     </button>
                  </div>
               </div>
            </div>
          `;
       }).join('');

       gridDiv.querySelectorAll('.class-card').forEach(card => {
          card.addEventListener('click', () => navigateTo(`/class/${card.dataset.id}`));
       });

       gridDiv.querySelectorAll('.options-btn').forEach(btn => {
          btn.addEventListener('click', (e) => {
             e.stopPropagation();
             handleOptions(btn.dataset.id);
          });
       });
    }

    renderList();

    // Bind Search & Filters
    container.querySelector('#class-search-input')?.addEventListener('input', (e) => {
       searchQuery = e.target.value;
       renderList();
    });
    container.querySelector('#class-filter-select')?.addEventListener('change', (e) => {
       filterStatus = e.target.value;
       renderList();
    });

    const handleCreate = () => {
      const content = `
        <form id="create-class-form" class="premium-form space-y-5 p-2">
          <div class="input-group">
            <label>CLASSROOM NAME</label>
            <input type="text" name="title" class="input w-full" placeholder="e.g. IELTS Intense 6.5+" required>
          </div>
          <div class="input-group">
            <label>DESCRIPTION (OPTIONAL)</label>
            <textarea name="description" class="textarea w-full" style="height: 100px; resize: none;" placeholder="Describe the goal or schedule..."></textarea>
          </div>
          <div class="grid grid-2 gap-4">
             <div class="input-group">
                <label>MIN BAND</label>
                <input type="number" step="0.5" min="0" max="9" name="min_band" class="input w-full" value="5.0" required>
             </div>
             <div class="input-group">
                <label>MAX BAND</label>
                <input type="number" step="0.5" min="0" max="9" name="max_band" class="input w-full" value="7.5" required>
             </div>
          </div>
          <div class="grid grid-2 gap-4">
             <div class="input-group">
                <label>START DATE</label>
                <input type="date" name="start_date" id="create-start-date" class="input w-full bg-slate-50 border-none rounded-xl" required>
             </div>
             <div class="input-group">
                <label>END DATE</label>
                <input type="date" name="end_date" id="create-end-date" class="input w-full bg-slate-50 border-none rounded-xl" required>
             </div>
          </div>
          <div class="input-group">
             <label>DURATION (MONTHS)</label>
             <input type="range" min="1" max="12" value="6" name="duration_months" class="range range-primary range-sm w-full" id="duration-slider">
             <div class="flex justify-between text-[10px] font-black text-slate-400 mt-1 px-1">
                <span>1m</span><span>3m</span><span>6m</span><span>9m</span><span>12m</span>
             </div>
             <div class="text-center mt-2 text-sm font-black text-sky-600 bg-sky-50 py-1 rounded-lg" id="duration-preview">6 Months</div>
          </div>
          <div class="mt-8 flex justify-end gap-3 pt-5 border-t border-slate-100">
             <button type="button" class="btn btn-ghost hover:bg-slate-50 modal-close-btn" id="cancel-create" style="border-radius: 12px;">Cancel</button>
             <button type="submit" class="btn btn-primary px-8 shadow-md" style="border-radius: 12px; background: linear-gradient(135deg, #0ea5e9 0%, #0284c7 100%);">Create Classroom</button>
          </div>
        </form>
      `;

      const modal = showModal('Create Classroom', content, { width: 450 });

      const slider = modal.element.querySelector('#duration-slider');
      const preview = modal.element.querySelector('#duration-preview');
      const startInput = modal.element.querySelector('#create-start-date');
      const endInput = modal.element.querySelector('#create-end-date');

      // Set defaults
      const today = new Date();
      startInput.value = today.toISOString().split('T')[0];
      
      function updateEndDate() {
         const start = new Date(startInput.value);
         const months = parseInt(slider.value);
         const end = new Date(start);
         end.setMonth(end.getMonth() + months);
         endInput.value = end.toISOString().split('T')[0];
      }

      updateEndDate();

      startInput.addEventListener('change', updateEndDate);
      slider?.addEventListener('input', (e) => {
         preview.textContent = `${e.target.value} Months`;
         updateEndDate();
      });

      endInput.addEventListener('change', () => {
         const start = new Date(startInput.value);
         const end = new Date(endInput.value);
         if (end > start) {
            const diffMonths = Math.max(1, Math.round((end - start) / (1000 * 60 * 60 * 24 * 30.4375)));
            if (diffMonths <= 12) {
               slider.value = diffMonths;
               preview.textContent = `${diffMonths} Months`;
            }
         }
      });
      
      const form = modal.element.querySelector('#create-class-form');
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const data = new FormData(form);
        const btn = form.querySelector('button[type="submit"]');
        btn.disabled = true;
        btn.innerHTML = '<div class="spinner-xs"></div> Creating...';

        try {
          const startDate = new Date(startInput.value);
          const endDate = new Date(endInput.value);
          const calculatedDuration = Math.max(1, Math.round((endDate - startDate) / (1000 * 60 * 60 * 24 * 30.4375)));

          await db.classrooms.create({
            teacher_id: user.id,
            title: data.get('title'),
            description: data.get('description'),
            level_band_min: parseFloat(data.get('min_band')),
            level_band_max: parseFloat(data.get('max_band')),
            duration_months: calculatedDuration,
            is_active: true,
            created_at: startDate.toISOString()
          });
          showToast('Classroom created successfully!', 'success');
          modal.close();
          renderClassrooms(container);
        } catch (err) {
          showToast(err.message, 'error');
          btn.disabled = false;
          btn.textContent = 'Create Classroom';
        }
      });

      modal.element.querySelector('#cancel-create').addEventListener('click', () => modal.close());
    };

    container.querySelector('#create-class-btn')?.addEventListener('click', handleCreate);
    container.querySelector('#empty-create-btn')?.addEventListener('click', handleCreate);

    // Deleted duplicate card-interactive bindings as they are handled in renderList()

  } catch (err) {
    container.innerHTML = `<div class="p-8 text-red-500 card m-8 text-center shadow-lg">
      <h2 class="font-bold mb-2">Error loading classrooms</h2>
      <p class="text-sm opacity-70">${err.message}</p>
    </div>`;
  }
}


