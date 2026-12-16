import { exerciseService } from '../services/exercise.service.js';
/* ============================================
   LexiLearn — Student Assignments (Redesigned)
   Clear status, due date alerts, card layout
   ============================================ */

import { db, getCurrentUser } from '../utils/supabase.js';
import { navigateTo } from '../router.js';
import { showToast } from '../components/Toast.js';
import { escapeHtml, renderEmptyState } from '../utils/helpers.js';

export async function renderStudentAssignments(container) {
  const user = getCurrentUser();
  if (!user || user.role !== 'student') {
    container.innerHTML = `<div class="card p-12 text-center">Please log in as a student to see your assignments.</div>`;
    return;
  }

  container.innerHTML = `
    <div class="flex items-center justify-center p-12">
      <div class="spinner"></div>
    </div>
  `;

  try {
    const memberships = await db.classrooms.listForStudent(user.id);
    const classroomIds = memberships.map(m => m.classrooms?.id).filter(Boolean);

    if (classroomIds.length === 0) {
      container.innerHTML = `
        <div class="animate-fade-in-up" style="max-width:640px;margin:0 auto;">
          <div class="page-header mb-6">
            <h1 class="text-3xl font-bold">📝 My Assignments</h1>
            <p class="text-muted mt-1">Tasks and tests assigned to you by your teachers.</p>
          </div>
          <div class="card text-center p-16" style="border-radius:20px;border:2px dashed #e2e8f0;">
            <div class="text-5xl mb-4">🎓</div>
            <div class="font-bold text-lg text-slate-700 mb-2">Not enrolled in any class yet</div>
            <p class="text-sm text-muted mb-6">Ask your teacher to add you to a classroom using your student ID below.</p>
            <div class="inline-block p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs font-mono text-slate-600 select-all">${user.id}</div>
          </div>
        </div>
      `;
      return;
    }

    const allAssignments = await Promise.all(
      classroomIds.map(id => db.assignments.listByClassroom(id))
    );
    const assignments = [];
    allAssignments.forEach((list, idx) => {
      const classId = classroomIds[idx];
      const classObj = memberships.find(m => m.classrooms?.id === classId)?.classrooms;
      list.forEach(item => {
        assignments.push({
          ...item,
          classroom_id: classId,
          classroom_name: classObj?.title || classObj?.name || 'Unknown Class'
        });
      });
    });

    const [classroomSubmissions, examAttempts] = await Promise.all([
      db.submissions.listByStudent(user.id),
      assignments.some(assignment => assignment.source_type === 'exam') ?
        exerciseService.listStudentExamAttempts(user.id).catch(() => []) : []
    ]);
    const submissions = [...examAttempts.map(attempt => ({
      ...attempt, score_band_equivalent: attempt.teacher_band ?? attempt.score_band
    })), ...classroomSubmissions];
    const now = new Date();

    // Sort: pending first, then by due date
    assignments.sort((a, b) => {
      const subA = submissions.find(s => s.assignment_id === a.id);
      const subB = submissions.find(s => s.assignment_id === b.id);
      const doneA = subA?.status === 'submitted' || subA?.status === 'graded';
      const doneB = subB?.status === 'submitted' || subB?.status === 'graded';
      if (doneA !== doneB) return doneA ? 1 : -1;
      if (a.due_at && b.due_at) return new Date(a.due_at) - new Date(b.due_at);
      return 0;
    });

    const pendingCount = assignments.filter(a => {
      const sub = submissions.find(s => s.assignment_id === a.id);
      return !sub || (sub.status !== 'submitted' && sub.status !== 'graded');
    }).length;

    container.innerHTML = `
      <style>
        .assignment-card-v2 {
          background: white;
          border-radius: 18px;
          border: 1.5px solid #f1f5f9;
          padding: 1.25rem 1.5rem;
          display: flex;
          align-items: center;
          gap: 1rem;
          transition: all 0.2s ease;
          cursor: pointer;
          position: relative;
          overflow: hidden;
        }
        .assignment-card-v2:hover {
          border-color: #bfdbfe;
          box-shadow: 0 4px 16px rgba(59,130,246,0.08);
          transform: translateY(-2px);
        }
        .assignment-card-v2.is-done {
          opacity: 0.7;
          background: #fafafa;
        }
        .assignment-card-v2.is-overdue::before {
          content: '';
          position: absolute;
          left: 0; top: 0; bottom: 0;
          width: 4px;
          background: #ef4444;
          border-radius: 4px 0 0 4px;
        }
        .assignment-card-v2.is-due-soon::before {
          content: '';
          position: absolute;
          left: 0; top: 0; bottom: 0;
          width: 4px;
          background: #f59e0b;
          border-radius: 4px 0 0 4px;
        }
        .assignment-card-v2.is-done::before {
          content: '';
          position: absolute;
          left: 0; top: 0; bottom: 0;
          width: 4px;
          background: #22c55e;
          border-radius: 4px 0 0 4px;
        }
        .type-icon {
          width: 48px; height: 48px;
          border-radius: 14px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 1.4rem;
          flex-shrink: 0;
        }
        .filter-chip {
          padding: 6px 14px;
          border-radius: 999px;
          font-size: 0.7rem;
          font-weight: 700;
          border: 1.5px solid #e2e8f0;
          background: white;
          cursor: pointer;
          transition: all 0.15s;
          white-space: nowrap;
        }
        .filter-chip.active {
          background: #1e40af;
          color: white;
          border-color: #1e40af;
        }
      </style>

      <div class="animate-fade-in-up" style="max-width:860px;margin:0 auto;">
        <!-- Header -->
        <div class="flex items-start justify-between flex-wrap gap-4 mb-8">
          <div>
            <h1 class="text-3xl font-bold text-slate-900 mb-1">📝 My Assignments</h1>
            <p class="text-sm text-muted">Tasks and tests assigned by your teachers.</p>
          </div>
          <div class="flex items-center gap-2 flex-wrap">
            <div class="flex items-center gap-2 bg-blue-50 px-4 py-2 rounded-xl border border-blue-100">
              <span class="text-blue-700 font-bold text-sm">${pendingCount}</span>
              <span class="text-blue-600 text-xs font-medium">pending</span>
            </div>
            <select id="class-filter-select" class="input text-sm py-2 px-3" style="width:auto;border-radius:12px;">
              <option value="all">All Classes</option>
              ${memberships.map(m => `<option value="${m.classrooms.id}">${escapeHtml(m.classrooms.title || m.classrooms.name || 'Class')}</option>`).join('')}
            </select>
          </div>
        </div>

        <!-- Filter Chips -->
        <div class="flex items-center gap-2 mb-6 overflow-x-auto pb-1">
          <button class="filter-chip active" data-filter="all">All</button>
          <button class="filter-chip" data-filter="pending">🕐 Pending</button>
          <button class="filter-chip" data-filter="submitted">✅ Submitted</button>
          <button class="filter-chip" data-filter="graded">⭐ Graded</button>
        </div>

        <!-- Assignments List -->
        <div class="space-y-3" id="assignments-list">
          ${assignments.length === 0 
            ? renderEmptyState({ icon: '🎉', title: 'No assignments yet!', message: 'Your teachers haven\'t posted assignments yet. Check back soon.' })
            : assignments.map(a => {
                const submission = submissions.find(s => s.assignment_id === a.id);
                const isDone = submission?.status === 'submitted' || submission?.status === 'graded';
                const isGraded = submission?.status === 'graded';
                
                const dueDate = a.due_at ? new Date(a.due_at) : null;
                const isOverdue = dueDate && dueDate < now && !isDone;
                const isDueSoon = dueDate && !isOverdue && (dueDate - now) < 3 * 24 * 60 * 60 * 1000;
                
                const typeEmoji = {
                  'assignment_reading': '📖',
                  'assignment_speaking': '🎤',
                  'assignment_retelling': '🎥',
                  'cambridge_library': '📚',
                  'exam': '📝',
                }[a.source_type] || '📋';

                const typeBg = {
                  'assignment_reading': '#eff6ff',
                  'assignment_speaking': '#fdf4ff',
                  'cambridge_library': '#f0fdf4',
                  'exam': '#fff7ed',
                }[a.source_type] || '#f8fafc';

                const statusLabel = !submission ? 'Assigned' : (
                  submission.status === 'graded' ? 'Graded' :
                  submission.status === 'submitted' ? 'Submitted' :
                  submission.status === 'in_progress' ? 'In Progress' :
                  submission.status
                );

                const statusBadge = isGraded ? 'badge-green' : isDone ? 'badge-yellow' : submission ? 'badge-warn' : 'badge-outline';
                const cardClass = isDone ? 'is-done' : isOverdue ? 'is-overdue' : isDueSoon ? 'is-due-soon' : '';

                return `
                  <div class="assignment-card-v2 ${cardClass}" data-id="${a.id}" data-source-type="${a.source_type}" data-ref-id="${a.source_ref_id}" data-class-id="${a.classroom_id}" data-status="${submission?.status || 'assigned'}">
                    <div class="type-icon" style="background:${typeBg};">${typeEmoji}</div>
                    <div class="flex-1 min-w-0">
                      <div class="font-bold text-slate-800 text-sm mb-0.5 truncate">${escapeHtml(a.title)}</div>
                      <div class="flex items-center gap-2 flex-wrap">
                        <span class="text-[11px] text-slate-400 font-medium">${escapeHtml(a.classroom_name)}</span>
                        <span class="text-[11px] text-slate-300">•</span>
                        <span class="text-[11px] text-slate-400">${a.module || a.task_type || 'General'}</span>
                        ${dueDate ? `
                          <span class="text-[11px] text-slate-300">•</span>
                          <span class="text-[11px] font-bold ${isOverdue ? 'text-red-500' : isDueSoon ? 'text-amber-500' : 'text-slate-400'}">
                            ${isOverdue ? '⚠️ Overdue' : isDueSoon ? '⏰ Due ' + dueDate.toLocaleDateString() : '📅 ' + dueDate.toLocaleDateString()}
                          </span>
                        ` : ''}
                      </div>
                    </div>
                    <div class="flex items-center gap-3 flex-shrink-0">
                      ${submission?.score_band_equivalent != null ? `<span class="font-bold text-sm text-blue-600">Band ${submission.score_band_equivalent}</span>` : ''}
                      <span class="badge ${statusBadge} text-[10px] font-bold">${statusLabel}</span>
                      <button class="btn btn-sm font-bold take-assignment-btn" data-id="${a.id}"
                        style="border-radius:10px;padding:6px 14px;font-size:0.75rem;background:${isDone ? '#f8fafc' : '#1e40af'};color:${isDone ? '#64748b' : 'white'};border:1.5px solid ${isDone ? '#e2e8f0' : '#1e40af'};">
                        ${isGraded ? 'Review' : isDone ? 'Submitted' : submission ? 'Resume' : 'Start'}
                      </button>
                    </div>
                  </div>
                `;
              }).join('')
          }
        </div>
      </div>
    `;

    // Filter chips
    container.querySelectorAll('.filter-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        container.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        const filter = chip.dataset.filter;
        container.querySelectorAll('.assignment-card-v2').forEach(card => {
          const status = card.dataset.status;
          let show = filter === 'all';
          if (filter === 'pending') show = !['submitted', 'graded'].includes(status);
          if (filter === 'submitted') show = status === 'submitted';
          if (filter === 'graded') show = status === 'graded';
          card.style.display = show ? 'flex' : 'none';
        });
      });
    });

    // Class filter
    const select = container.querySelector('#class-filter-select');
    select?.addEventListener('change', (e) => {
      const classId = e.target.value;
      container.querySelectorAll('.assignment-card-v2').forEach(card => {
        card.style.display = (classId === 'all' || card.dataset.classId === classId) ? 'flex' : 'none';
      });
    });

    // Card click → navigate to detail
    container.querySelectorAll('.assignment-card-v2').forEach(card => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('.take-assignment-btn')) return;
        navigateTo(`/assignment/${card.dataset.id}`);
      });
    });

    // Start/Resume buttons
    container.querySelectorAll('.take-assignment-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const card = btn.closest('.assignment-card-v2');
        handleStart(card.dataset.id, card.dataset.sourceType, card.dataset.refId);
      });
    });

    function handleStart(assignmentId, sourceType, sourceRefId) {
      if (sourceType === 'cambridge_library') {
        navigateTo(`/test/${sourceRefId}?assignmentId=${assignmentId}`);
      } else if (sourceType === 'exam') {
        const attempt = examAttempts.find(item => item.assignment_id === assignmentId);
        navigateTo(attempt && ['submitted', 'graded'].includes(attempt.status) ?
          `/exam/results/${attempt.id}` : `/exam/take/${sourceRefId}/${assignmentId}`);
      } else {
        navigateTo(`/assignment/${assignmentId}`);
      }
    }

  } catch (err) {
    container.innerHTML = `<div class="card p-8 text-red-600">Error: ${escapeHtml(err.message)}</div>`;
  }
}
