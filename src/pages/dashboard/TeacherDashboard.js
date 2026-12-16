/* ============================================
   LexiLearn — Teacher Dashboard (Redesigned)
   Professional, data-driven, information-rich
   ============================================ */

import { escapeHtml, renderEmptyState } from '../../utils/helpers.js';
import { navigateTo } from '../../router.js';
import { signOut } from '../../utils/supabase.js';
import { renderIcon } from '../../utils/icons.js';

export function renderTeacherDashboard(container, user, data) {
  const { classes, assignments } = data;
  const totalStudents = classes.reduce((acc, c) => acc + (c.student_count || 0), 0);
  const activeClasses = classes.filter(c => c.is_active).length;

  container.innerHTML = `
    <style>
      .teacher-hero {
        background: linear-gradient(135deg, #0f172a 0%, #1e1b4b 60%, #312e81 100%);
        border-radius: 24px;
        padding: 2rem 2.5rem;
        color: white;
        position: relative;
        overflow: hidden;
        margin-bottom: 2rem;
      }
      .teacher-hero::before {
        content: '';
        position: absolute; top: -50%; right: -10%;
        width: 350px; height: 350px;
        background: radial-gradient(circle, rgba(99,102,241,0.2) 0%, transparent 65%);
        border-radius: 50%;
      }
      .metric-card {
        background: white;
        border-radius: 18px;
        padding: 1.25rem 1.5rem;
        border: 1.5px solid #f1f5f9;
        position: relative;
        overflow: hidden;
        transition: transform 0.2s, box-shadow 0.2s;
      }
      .metric-card:hover {
        transform: translateY(-3px);
        box-shadow: 0 8px 24px rgba(0,0,0,0.06);
      }
      .metric-card::after {
        content: '';
        position: absolute;
        bottom: 0; left: 0; right: 0;
        height: 3px;
        border-radius: 0 0 18px 18px;
      }
      .metric-card.blue::after { background: #3b82f6; }
      .metric-card.green::after { background: #22c55e; }
      .metric-card.amber::after { background: #f59e0b; }
      .metric-card.pink::after { background: #ec4899; }
      .class-row {
        display: flex;
        align-items: center;
        padding: 0.875rem 1rem;
        border-radius: 14px;
        border: 1.5px solid #f1f5f9;
        transition: all 0.2s;
        cursor: pointer;
        gap: 1rem;
      }
      .class-row:hover {
        border-color: #c7d2fe;
        background: #fafbff;
      }
      .class-avatar {
        width: 44px; height: 44px;
        border-radius: 12px;
        display: flex; align-items: center; justify-content: center;
        font-size: 1.2rem;
        flex-shrink: 0;
      }
      .tool-btn {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 0.875rem 1rem;
        border-radius: 14px;
        border: 1.5px solid #f1f5f9;
        background: white;
        cursor: pointer;
        transition: all 0.2s;
        text-align: left;
        width: 100%;
      }
      .tool-btn:hover {
        transform: translateX(4px);
        box-shadow: 0 4px 12px rgba(0,0,0,0.05);
      }
      .tool-btn .tool-icon {
        width: 40px; height: 40px;
        border-radius: 10px;
        display: flex; align-items: center; justify-content: center;
        flex-shrink: 0;
      }
    </style>

    <div class="animate-fade-in-up">
      <!-- Hero -->
      <div class="teacher-hero">
        <div class="relative z-10 flex items-center justify-between flex-wrap gap-4">
          <div>
            <div class="text-[10px] font-black text-indigo-300 uppercase tracking-widest mb-2">Educator Dashboard</div>
            <h1 class="text-3xl font-extrabold text-white mb-2">Welcome, ${user.full_name?.split(' ').slice(-1)[0]} 👋</h1>
            <p class="text-indigo-200 text-sm" style="max-width:480px;">
              Monitor class performance, manage materials, and grade submissions from your hub.
            </p>
          </div>
          <div class="flex gap-2 flex-shrink-0">
            <button class="btn font-bold px-5 py-2.5" id="dash-new-class-btn"
              style="background:white;color:#1e1b4b;border-radius:12px;font-size:0.85rem;">
              + New Class
            </button>
            <button class="btn font-semibold text-indigo-200 hover:text-white" id="dash-logout-btn"
              style="background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.15);border-radius:12px;font-size:0.85rem;">
              Sign Out
            </button>
          </div>
        </div>
      </div>

      <!-- Metrics Bar -->
      <div class="grid grid-cols-4 gap-4 mb-6">
        <div class="metric-card blue">
          <div class="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-2">Active Classes</div>
          <div class="text-3xl font-extrabold text-blue-600 mb-1">${activeClasses}</div>
          <div class="text-xs text-slate-400">${classes.length} total classrooms</div>
        </div>
        <div class="metric-card green">
          <div class="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-2">Total Students</div>
          <div class="text-3xl font-extrabold text-green-600 mb-1">${totalStudents}</div>
          <div class="text-xs text-slate-400">Enrolled learners</div>
        </div>
        <div class="metric-card amber">
          <div class="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-2">Assignments</div>
          <div class="text-3xl font-extrabold text-amber-600 mb-1">${assignments.length}</div>
          <div class="text-xs text-slate-400">Across all classes</div>
        </div>
        <div class="metric-card pink">
          <div class="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-2">AI Grading</div>
          <div class="text-lg font-extrabold text-pink-600 mb-1">● Online</div>
          <div class="text-xs text-slate-400">Gemini AI ready</div>
        </div>
      </div>

      <!-- Main Content: Classes + Tools -->
      <div class="grid grid-cols-2 gap-6">
        <!-- Recent Classrooms -->
        <div class="card shadow-sm" style="border-radius:20px;">
          <div class="flex items-center justify-between mb-5">
            <h3 class="font-bold text-base text-slate-800">🏫 Your Classrooms</h3>
            <button class="text-xs font-bold text-indigo-600 bg-transparent border-none cursor-pointer hover:underline p-0" id="dash-view-classes-btn">View All →</button>
          </div>
          <div class="space-y-2">
            ${classes.length === 0 
              ? renderEmptyState({ icon: '🏫', title: 'No classrooms yet', message: 'Create your first classroom to get started.' })
              : classes.slice(0, 4).map((c, i) => {
                  const colors = ['#eff6ff', '#f0fdf4', '#fdf4ff', '#fff7ed'];
                  const icons = ['🎓', '📚', '🧪', '✏️'];
                  return `
                  <div class="class-row class-item" data-id="${c.id}">
                    <div class="class-avatar" style="background:${colors[i % 4]};">${icons[i % 4]}</div>
                    <div class="flex-1 min-w-0">
                      <div class="font-bold text-sm text-slate-800 truncate">${escapeHtml(c.title)}</div>
                      <div class="text-[11px] text-slate-400 mt-0.5">Band ${c.level_band_min || '—'} – ${c.level_band_max || '—'}</div>
                    </div>
                    <div class="flex items-center gap-2 flex-shrink-0">
                      <span class="badge ${c.is_active ? 'badge-green' : 'badge-outline'} text-[10px] font-bold">${c.is_active ? 'Active' : 'Archived'}</span>
                      <span class="text-[11px] font-bold text-slate-500">${c.student_count || 0} 👥</span>
                    </div>
                  </div>
                  `;
                }).join('')
            }
          </div>
          ${classes.length > 4 ? `
            <div class="mt-4 pt-4 border-t border-slate-100 text-center">
              <button class="text-xs font-bold text-indigo-600 hover:underline bg-transparent border-none cursor-pointer" id="dash-view-classes-btn2">View all ${classes.length} classrooms →</button>
            </div>
          ` : ''}
        </div>

        <!-- Educator Toolbox -->
        <div class="card shadow-sm" style="border-radius:20px;">
          <h3 class="font-bold text-base text-slate-800 mb-5">🛠️ Educator Toolbox</h3>
          <div class="space-y-2">
            <button class="tool-btn" onclick="navigateTo('/classes')">
              <div class="tool-icon" style="background:#eff6ff;color:#2563eb;">${renderIcon('classrooms', 20)}</div>
              <div>
                <div class="text-sm font-bold text-slate-800">Classrooms</div>
                <div class="text-[11px] text-slate-400">Manage students & assignments</div>
              </div>
              <span class="ml-auto text-slate-300">→</span>
            </button>
            <button class="tool-btn" onclick="navigateTo('/grading-hub')">
              <div class="tool-icon" style="background:#fdf4ff;color:#a21caf;">${renderIcon('grading', 20)}</div>
              <div>
                <div class="text-sm font-bold text-slate-800">Grading Hub</div>
                <div class="text-[11px] text-slate-400">Review & grade submissions</div>
              </div>
              <span class="ml-auto text-slate-300">→</span>
            </button>
            <button class="tool-btn" onclick="navigateTo('/materials')">
              <div class="tool-icon" style="background:#f0fdf4;color:#16a34a;">${renderIcon('materials', 20)}</div>
              <div>
                <div class="text-sm font-bold text-slate-800">Materials</div>
                <div class="text-[11px] text-slate-400">Resources + Cambridge Library</div>
              </div>
              <span class="ml-auto text-slate-300">→</span>
            </button>
            <button class="tool-btn" onclick="navigateTo('/exams')">
              <div class="tool-icon" style="background:#fff7ed;color:#ea580c;">${renderIcon('test', 20)}</div>
              <div>
                <div class="text-sm font-bold text-slate-800">Exam Builder</div>
                <div class="text-[11px] text-slate-400">Create custom exams</div>
              </div>
              <span class="ml-auto text-slate-300">→</span>
            </button>
            <button class="tool-btn" onclick="navigateTo('/settings')">
              <div class="tool-icon" style="background:#f8fafc;color:#64748b;">${renderIcon('settings', 20)}</div>
              <div>
                <div class="text-sm font-bold text-slate-800">AI Config</div>
                <div class="text-[11px] text-slate-400">API keys & settings</div>
              </div>
              <span class="ml-auto text-slate-300">→</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  `;

  container.querySelector('#dash-logout-btn')?.addEventListener('click', async () => {
    await signOut();
    window.location.reload();
  });

  container.querySelector('#dash-new-class-btn')?.addEventListener('click', () => navigateTo('/classes'));
  container.querySelector('#dash-view-classes-btn')?.addEventListener('click', () => navigateTo('/classes'));
  container.querySelector('#dash-view-classes-btn2')?.addEventListener('click', () => navigateTo('/classes'));

  container.querySelectorAll('.class-item').forEach(item => {
    item.addEventListener('click', () => navigateTo(`/class/${item.dataset.id}`));
  });

  window.navigateTo = navigateTo;
}
