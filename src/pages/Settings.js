/* ============================================
   LexiLearn — Settings Page
   ============================================
   Manage the user profile.
*/

import { db, getCurrentUser } from '../utils/supabase.js';
import { showToast } from '../components/Toast.js';
import { escapeHtml } from '../utils/helpers.js';

export function renderSettings(container) {
  const user = getCurrentUser();

  container.innerHTML = `
    <div class="animate-fade-in-up" style="max-width:720px;margin:0 auto;">
      <div class="page-header" style="margin-bottom:var(--space-8);">
        <h1 style="font-size:1.75rem;font-weight:700;">👤 Profile</h1>
        <p class="text-muted" style="max-width:560px;">
          View and update your account details, classrooms, and learning progress.
        </p>
      </div>

      ${user ? `
        <div class="card" style="padding:var(--space-6);margin-bottom:var(--space-6);">
          <h2 style="font-size:1.1rem;font-weight:600;margin-bottom:var(--space-4);">Profile</h2>
          <div class="grid grid-2 gap-4">
            <div class="input-group">
              <label class="form-label">Full name</label>
              <input id="profile-full-name" class="input" value="${escapeHtml(user.full_name || '')}" placeholder="Your name" />
            </div>
            <div class="input-group">
              <label class="form-label">Email</label>
              <input class="input" value="${escapeHtml(user.email || '')}" disabled />
            </div>
          </div>
          <div class="flex items-center gap-3" style="margin-top:var(--space-4);">
            <button class="btn btn-primary" id="save-profile-btn">Save Profile</button>
          </div>
          <div class="text-xxs text-muted mt-2">Profile changes are saved to the database (profiles table).</div>
        </div>

        <div class="card" style="padding:var(--space-6);margin-bottom:var(--space-6);">
          <div class="flex-between mb-4">
            <h2 style="font-size:1.1rem;font-weight:600;">My Learning</h2>
            <span class="badge badge-outline text-xxs">${escapeHtml(user.role || '')}</span>
          </div>
          <div id="profile-stats" class="grid grid-3 gap-4">
            <div class="p-4 bg-gray-50 rounded-xl">
              <div class="text-xxs font-black text-muted uppercase tracking-widest mb-1">Classrooms</div>
              <div class="text-2xl font-black" id="stat-classes">–</div>
            </div>
            <div class="p-4 bg-gray-50 rounded-xl">
              <div class="text-xxs font-black text-muted uppercase tracking-widest mb-1">Submissions</div>
              <div class="text-2xl font-black" id="stat-submissions">–</div>
            </div>
            <div class="p-4 bg-gray-50 rounded-xl">
              <div class="text-xxs font-black text-muted uppercase tracking-widest mb-1">Topics done</div>
              <div class="text-2xl font-black" id="stat-topics-done">–</div>
            </div>
          </div>
          <div class="mt-5">
            <div class="font-bold mb-2">My Classrooms</div>
            <div id="profile-class-list" class="space-y-2 text-sm text-muted">Loading…</div>
          </div>
        </div>
      ` : `
        <div class="card" style="padding:var(--space-6);margin-bottom:var(--space-6);">
          <div class="text-sm text-muted">Sign in to edit your profile settings.</div>
        </div>
      `}

    </div>
  `;

  document.getElementById('save-profile-btn')?.addEventListener('click', async () => {
    if (!user) return;
    const fullName = document.getElementById('profile-full-name')?.value?.trim();
    if (!fullName) return showToast('Full name is required', 'error');
    try {
      await db.profiles.update(user.id, { full_name: fullName });
      const nextUser = { ...user, full_name: fullName };
      localStorage.setItem('lexilearn_user', JSON.stringify(nextUser));
      showToast('Profile updated', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Load richer profile context (non-blocking)
  if (user) {
    loadProfileContext(user);
  }
}

async function loadProfileContext(user) {
  try {
    let classrooms = [];
    if (user.role === 'student') {
      const memberships = await db.classrooms.listForStudent(user.id).catch(() => []);
      classrooms = memberships.map(m => m.classrooms).filter(Boolean);
    } else if (user.role === 'teacher') {
      classrooms = await db.classrooms.listByTeacher(user.id).catch(() => []);
    }

    const submissions = user.role === 'student'
      ? await db.submissions.listByStudent(user.id).catch(() => [])
      : [];

    const topicProgress = user.role === 'student'
      ? await db.sharedDesks?.progress?.listByStudent?.(user.id).catch(() => [])
      : [];

    const doneCount = (topicProgress || []).filter(p => p.done_at).length;

    document.getElementById('stat-classes')?.replaceChildren(document.createTextNode(String(classrooms.length)));
    document.getElementById('stat-submissions')?.replaceChildren(document.createTextNode(String(submissions.length)));
    document.getElementById('stat-topics-done')?.replaceChildren(document.createTextNode(String(doneCount)));

    const list = document.getElementById('profile-class-list');
    if (list) {
      if (classrooms.length === 0) {
        list.innerHTML = `<div class="text-sm text-muted italic">No classrooms yet.</div>`;
      } else {
        list.innerHTML = classrooms.slice(0, 12).map(c => `
          <div class="p-3 bg-gray-50 rounded-xl flex-between">
            <div>
              <div class="font-bold text-sm">${escapeHtml(c.title || 'Classroom')}</div>
              ${c.level_band_min !== undefined ? `<div class="text-xxs text-muted">Band ${c.level_band_min}-${c.level_band_max}</div>` : ''}
            </div>
          </div>
        `).join('');
      }
    }
  } catch (e) {
    // fail silently; settings page should still work
  }
}
