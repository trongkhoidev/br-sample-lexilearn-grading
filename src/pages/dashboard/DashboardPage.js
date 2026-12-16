/* ============================================
   LexiLearn — Dashboard Page (Refactored)
   ============================================
*/

import { db, getCurrentUser } from '../../utils/supabase.js';
import { renderLogin } from '../Login.js';
import { renderSkeleton } from '../../utils/helpers.js';
import { navigateTo } from '../../router.js';

// Sub-components
import { renderTeacherDashboard } from './TeacherDashboard.js';

export async function renderDashboard(container) {
  const user = getCurrentUser();
  
  if (!user) {
    renderLogin(container);
    return;
  }

  // Open the Academic student dashboard
  if (user.role === 'student') {
    navigateTo('/academic');
    return;
  }

  // Initial skeleton state
  container.innerHTML = `
    <div class="dashboard-container animate-fade-in">
      <div class="skeleton" style="height: 180px; width: 100%; border-radius: var(--border-radius-xl); margin-bottom: var(--space-10);"></div>
      <div class="grid grid-2 gap-8 mb-10">
        <div class="skeleton" style="height: 250px;"></div>
        <div class="skeleton" style="height: 250px;"></div>
      </div>
      <div class="grid grid-4 gap-6 mb-10">
        ${renderSkeleton('card', 4)}
      </div>
    </div>
  `;

  try {
    const classes = await db.classrooms.listByTeacher(user.id);
    const allAssignments = await Promise.all(classes.map(c => db.assignments.listByClassroom(c.id)));
    const assignments = allAssignments.flat();
    
    // We fetch decks and words even for teachers if they need SRS data, 
    // but we can omit if not used, wait, TeacherDashboard doesn't use words/decks in its UI. It only uses classes and assignments.
    
    renderTeacherDashboard(container, user, { classes, assignments });

  } catch (err) {
    container.innerHTML = `
      <div class="p-12 text-center text-red-500 card m-8 shadow-xl">
        <div class="text-4xl mb-4">⚠️</div>
        <h2 class="font-bold mb-2">Failed to load Dashboard</h2>
        <p class="text-sm opacity-70 mb-6">${err.message}</p>
        <button class="btn btn-primary btn-sm" onclick="window.location.reload()">Try Again</button>
      </div>
    `;
  }
}
