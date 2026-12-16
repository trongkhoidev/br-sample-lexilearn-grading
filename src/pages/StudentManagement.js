import { db, getCurrentUser } from '../utils/supabase.js';
import { escapeHtml } from '../utils/helpers.js';
import { showToast } from '../components/Toast.js';
import { showModal, showConfirmModal } from '../components/Modal.js';
import { navigateTo } from '../router.js';

/**
 * Student Management Page
 * Teachers can view all students across all their classes,
 * filter by class, search, and manage students.
 */
export async function renderStudentManagement(container) {
  const user = getCurrentUser();
  if (!user || user.role !== 'teacher') {
    container.innerHTML = `<div class="p-12 text-center text-muted">Teacher access only.</div>`;
    return;
  }

  container.innerHTML = `<div class="flex items-center justify-center p-12"><div class="spinner"></div></div>`;

  try {
    const classrooms = await db.classrooms.listByTeacher(user.id).catch(() => []);

    // Fetch all members for all classrooms
    const memberArrays = await Promise.all(
      classrooms.map(c => db.classroomMembers.listByClassroom(c.id).catch(() => []))
    );

    // Fetch all assignments for submission counting
    const assignmentArrays = await Promise.all(
      classrooms.map(c => db.assignments.listByClassroom(c.id).catch(() => []))
    );
    const allAssignments = assignmentArrays.flat();

    // Build student map (deduplicate across classes)
    const studentMap = new Map();
    classrooms.forEach((cls, idx) => {
      const members = memberArrays[idx] || [];
      members.forEach(m => {
        const sid = m.student_id;
        if (!studentMap.has(sid)) {
          studentMap.set(sid, {
            id: sid,
            name: m.profile?.full_name || 'Student',
            email: m.profile?.email || '',
            phone: m.profile?.phone || '',
            classes: [],
            memberships: [],
            status: 'active',
            tuition: 'unpaid'
          });
        }
        const entry = studentMap.get(sid);
        entry.classes.push({ id: cls.id, title: cls.title, membershipId: m.id, status: m.status, tuition: m.tuition_status });
        entry.memberships.push(m);
        if (m.status === 'active') entry.status = 'active';
        if (m.tuition_status === 'paid') entry.tuition = 'paid';
      });
    });

    const allStudents = Array.from(studentMap.values());

    // Fetch submissions for counting
    const submissionArrays = await Promise.all(
      allAssignments.map(a => db.submissions.listByAssignment(a.id).catch(() => []))
    );
    const allSubmissions = submissionArrays.flat();

    // Count submissions per student
    allStudents.forEach(s => {
      const subs = allSubmissions.filter(sub => sub.student_id === s.id);
      s.submittedCount = subs.length;
      s.totalAssignments = s.classes.reduce((sum, cls) => {
        return sum + allAssignments.filter(a => a.classroom_id === cls.id).length;
      }, 0);
      const gradedSubs = subs.filter(sub => sub.score_band_equivalent);
      s.avgBand = gradedSubs.length > 0
        ? (gradedSubs.reduce((a, b) => a + (parseFloat(b.score_band_equivalent) || 0), 0) / gradedSubs.length).toFixed(1)
        : '-';
      s.lastActive = subs.length > 0
        ? new Date(Math.max(...subs.map(sub => new Date(sub.created_at)))).toLocaleDateString()
        : 'N/A';
    });

    // State
    const state = { classFilter: 'all', search: '' };

    const applyFilters = () => {
      return allStudents.filter(s => {
        if (state.classFilter !== 'all') {
          if (!s.classes.some(c => `${c.id}` === `${state.classFilter}`)) return false;
        }
        if (state.search) {
          const q = state.search.toLowerCase();
          if (!s.name.toLowerCase().includes(q) && !s.email.toLowerCase().includes(q)) return false;
        }
        return true;
      });
    };

    const render = () => {
      const students = applyFilters();
      container.innerHTML = `
        <div class="animate-fade-in-up" style="max-width:1200px;margin:0 auto;padding-bottom:4rem;">
          <div class="page-header mb-8">
            <div class="flex items-center justify-between">
              <div>
                <h1 class="text-3xl font-bold">👥 Student Management</h1>
                <p class="text-muted text-sm">Manage all students across your classrooms.</p>
              </div>
              <div class="flex items-center gap-3">
                <span class="badge badge-outline">${allStudents.length} Total Students</span>
              </div>
            </div>
          </div>

          <!-- Filters -->
          <div class="card p-5 mb-6">
            <div class="grid grid-3 gap-4">
              <div class="input-group">
                <label class="form-label">Filter by Class</label>
                <select class="input" id="sm-class-filter">
                  <option value="all">All Classes</option>
                  ${classrooms.map(c => `<option value="${c.id}" ${state.classFilter === `${c.id}` ? 'selected' : ''}>${escapeHtml(c.title)}</option>`).join('')}
                </select>
              </div>
              <div class="input-group">
                <label class="form-label">Search</label>
                <input type="text" class="input" id="sm-search" placeholder="Search by name or email..." value="${escapeHtml(state.search)}">
              </div>
              <div class="input-group flex items-end">
                <button class="btn btn-ghost btn-sm" id="sm-reset-filters">Reset</button>
              </div>
            </div>
          </div>

          <!-- Table -->
          <div class="card p-0 overflow-hidden shadow-sm" style="border-radius:16px;">
            <table class="w-full text-left text-sm border-collapse">
              <thead class="bg-slate-50 text-[10px] font-black text-slate-400 uppercase tracking-wider border-b border-slate-100">
                <tr>
                  <th class="p-4">#</th>
                  <th class="p-4">Student</th>
                  <th class="p-4">Phone</th>
                  <th class="p-4">Classes</th>
                  <th class="p-4">Submissions</th>
                  <th class="p-4">Avg Band</th>
                  <th class="p-4">Last Active</th>
                  <th class="p-4">Status</th>
                  <th class="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-50 bg-white">
                ${students.length === 0 ? `
                  <tr><td colspan="9" class="p-20 text-center text-muted italic">No students found.</td></tr>
                ` : students.map((s, idx) => `
                  <tr class="hover:bg-slate-50/50 transition-colors">
                    <td class="p-4 text-xxs text-slate-400 font-bold">${idx + 1}</td>
                    <td class="p-4">
                      <div class="font-bold text-slate-800">${escapeHtml(s.name)}</div>
                      <div class="text-xxs text-slate-400">${escapeHtml(s.email)}</div>
                    </td>
                    <td class="p-4 text-xs text-slate-500">${escapeHtml(s.phone || '-')}</td>
                    <td class="p-4">
                      <div class="flex flex-wrap gap-1">
                        ${s.classes.map(c => `<span class="badge badge-outline text-xxs">${escapeHtml(c.title)}</span>`).join('')}
                      </div>
                    </td>
                    <td class="p-4">
                      <span class="font-bold ${s.submittedCount > 0 ? 'text-blue-600' : 'text-slate-400'}">${s.submittedCount}</span>
                      <span class="text-xxs text-slate-400">/ ${s.totalAssignments}</span>
                    </td>
                    <td class="p-4">
                      <span class="font-bold ${s.avgBand !== '-' ? 'text-indigo-600' : 'text-slate-400'}">${s.avgBand}</span>
                    </td>
                    <td class="p-4 text-xs text-slate-500">${s.lastActive}</td>
                    <td class="p-4">
                      <span class="badge ${s.status === 'active' ? 'badge-green' : 'badge-yellow'} text-xxs font-bold">${s.status}</span>
                    </td>
                    <td class="p-4 text-right">
                      <div class="flex items-center gap-2 justify-end">
                        <button class="btn btn-ghost btn-xs text-red-500 sm-remove-btn" data-student-id="${s.id}" data-name="${escapeHtml(s.name)}">Remove</button>
                      </div>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;

      // Event listeners
      document.getElementById('sm-class-filter')?.addEventListener('change', (e) => {
        state.classFilter = e.target.value;
        render();
      });

      document.getElementById('sm-search')?.addEventListener('input', (e) => {
        state.search = e.target.value;
        render();
      });

      document.getElementById('sm-reset-filters')?.addEventListener('click', () => {
        state.classFilter = 'all';
        state.search = '';
        render();
      });

      // Remove student
      container.querySelectorAll('.sm-remove-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const sid = btn.dataset.studentId;
          const name = btn.dataset.name;
          const student = studentMap.get(sid);
          if (!student) return;

          showConfirmModal({
            title: `Remove ${escapeHtml(name)}`,
            message: `This will deactivate ${escapeHtml(name)} from all your classes. Continue?`,
            onConfirm: async () => {
              try {
                await Promise.all(student.memberships.map(m =>
                  db.classroomMembers.updateStatus(m.id, 'inactive')
                ));
                showToast(`${name} removed from all classes`, 'success');
                renderStudentManagement(container);
              } catch (err) {
                showToast(err.message, 'error');
              }
            }
          });
        });
      });
    };

    render();
  } catch (err) {
    container.innerHTML = `<div class="p-12 text-center text-red-500">Error: ${err.message}</div>`;
  }
}
