/* ============================================
   LexiLearn — Sidebar Component
   ============================================ */

import { navigateTo, getCurrentRoute } from '../router.js';
import { db, getCurrentUser } from '../utils/supabase.js';
import { renderIcon } from '../utils/icons.js';

const NAV_ITEMS = [
  { label: 'HOME', role: 'teacher', items: [
    { icon: 'dashboard', text: 'Dashboard', route: '/dashboard' },
  ]},
  { label: 'TEACHER', role: 'teacher', items: [
    { icon: 'classrooms', text: 'Classrooms', route: '/classes' },
    { icon: 'test', text: 'Exam Library', route: '/exams' },
    { icon: 'test', text: 'Đề IELTS', route: '/exam/manage' },
    { icon: 'materials', text: 'Materials', route: '/materials' },
    { icon: 'grading', text: 'Grading Hub', route: '/grading-hub' },
    { icon: 'assignments', text: 'Student Management', route: '/student-management' },
  ]},
  { label: 'MY LEARNING', role: 'student', items: [
    { icon: 'dashboard', text: 'IELTS Academic', route: '/academic' },
    { icon: 'assignments', text: 'My Assignments', route: '/my-assignments' },
    { icon: 'reading', text: 'Class Materials', route: '/topics' },
    { icon: 'test', text: 'Practice Mode', route: '/practice-mode' },
  ]},
];

export async function renderSidebar() {
  const sidebar = document.getElementById('sidebar');
  if (!sidebar) return;

  const current = getCurrentRoute();
  
  // Initial render with loading or just base structure
  renderBase(sidebar, current, 0);

}

function renderBase(sidebar, current, dueCount) {
  sidebar.innerHTML = `
    <div class="sidebar-header">
      <div class="flex items-center gap-3">
        <div class="sidebar-logo">L</div>
        <span class="sidebar-brand">LexiLearn</span>
      </div>
      <button class="sidebar-toggle-btn" id="sidebar-toggle-btn" title="Toggle Sidebar">
        ${renderIcon('menu', 18)}
      </button>
    </div>
    <nav class="sidebar-nav">
      ${NAV_ITEMS
        .filter(section => !section.role || getCurrentUser()?.role === section.role)
        .map(section => `
        <div class="nav-section-label">${section.label}</div>
        ${section.items
          .filter(item => !item.role || getCurrentUser()?.role === item.role)
          .map(item => `
          <a class="nav-link ${current === item.route ? 'active' : ''}"
             data-route="${item.route}" href="#${item.route}" data-title="${item.text}">
            <span class="nav-icon">${renderIcon(item.icon, 20)}</span>
            <span>${item.text}</span>
            ${item.route === '/dashboard' && dueCount > 0 ? `<span class="badge badge-accent" style="margin-left:auto">${dueCount}</span>` : ''}
          </a>
        `).join('')}
      `).join('')}
    </nav>
    <div class="sidebar-footer">
      <div class="text-right">
        <div style="font-weight:600;color:var(--color-text-primary);">${getCurrentUser()?.full_name || 'User'}</div>
        <div style="font-size:0.6rem;text-transform:uppercase;letter-spacing:0.05em;">${getCurrentUser()?.role || ''}</div>
      </div>
      <div class="mt-4 pt-4 border-t border-gray-100 italic" style="font-size:0.6rem;">
        LexiLearn v1.0
      </div>
    </div>
  `;

  // Attach toggle collapse listener
  const toggleBtn = sidebar.querySelector('#sidebar-toggle-btn');
  if (toggleBtn) {
    toggleBtn.onclick = (e) => {
      e.stopPropagation();
      const isCollapsed = document.body.classList.toggle('sidebar-collapsed');
      if (isCollapsed) {
        document.documentElement.style.setProperty('--sidebar-width', '68px');
      } else {
        document.documentElement.style.setProperty('--sidebar-width', '260px');
      }
    };
  }

  // Notifications + user menu are rendered in TopRightBar now.

  // Mobile header logic
  setupMobileHeader();

  // Attach listeners
  sidebar.querySelectorAll('.nav-link').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const route = link.getAttribute('data-route');
      navigateTo(route);
      sidebar.classList.remove('open');
      document.querySelector('.sidebar-overlay')?.classList.remove('visible');
    });
  });
}

function setupMobileHeader() {
  let mobileHeader = document.querySelector('.mobile-header');
  if (!mobileHeader) {
    mobileHeader = document.createElement('div');
    mobileHeader.className = 'mobile-header';
    mobileHeader.innerHTML = `
      <div class="flex items-center gap-3">
        <div class="sidebar-logo" style="width:32px;height:32px;font-size:0.9rem;">L</div>
        <span class="sidebar-brand" style="font-size:1rem;">LexiLearn</span>
      </div>
      <button class="hamburger" id="hamburger-btn">☰</button>
    `;
    document.body.appendChild(mobileHeader);
  }

  let overlay = document.querySelector('.sidebar-overlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.className = 'sidebar-overlay';
    document.body.appendChild(overlay);
  }

  document.getElementById('hamburger-btn')?.addEventListener('click', () => {
    document.getElementById('sidebar')?.classList.toggle('open');
    overlay.classList.toggle('visible');
  });

  overlay.addEventListener('click', () => {
    document.getElementById('sidebar')?.classList.remove('open');
    overlay.classList.remove('visible');
  });
}
