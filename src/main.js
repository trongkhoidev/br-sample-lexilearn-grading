/* ============================================
   LexiLearn — Main Entry Point
   ============================================ */

import './styles/variables.css';
import './styles/base.css';
import './styles/components.css';
import './styles/layout.css';
import './styles/auth.css';
import './styles/listening.css';
import './styles/academic.css';
import { renderAcademic } from './pages/Academic.js';

import { getCurrentUser } from './utils/supabase.js';
import { registerRoute, startRouter } from './router.js';
import { renderSidebar } from './components/Sidebar.js';
import { renderDashboard } from './pages/dashboard/DashboardPage.js';
import { renderReadingPractice } from './pages/ReadingPractice.js';
import { renderListeningPractice } from './pages/ListeningPractice.js';
import { renderCambridgeTest } from './pages/CambridgeTest.js';
import { renderTestPlayer } from './pages/TestPlayer.js';
import { renderClassrooms } from './pages/Classrooms.js';
import { renderClassroomDetail } from './pages/ClassroomDetail.js';
import { renderNewClassroom } from './pages/NewClassroom.js';
import { renderMaterialsManager } from './pages/MaterialsManager.js';
import { renderMaterials } from './pages/Materials.js';
import { renderAssignmentDetail } from './pages/AssignmentDetail.js';
import { renderStudentAssignments } from './pages/StudentAssignments.js';

import { renderGradingHub } from './pages/GradingHub.js';

import { renderSettings } from './pages/Settings.js';
import { renderTopics } from './pages/Topics.js';
import { renderTopRightBar } from './components/TopRightBar.js';
import { renderExamBuilder, renderExamManagement } from './pages/ExamBuilder.js';
import { renderExamPlayer } from './pages/ExamPlayer.js';
import { renderExamResults } from './pages/ExamResults.js';
import { renderPerformanceAnalytics } from './pages/PerformanceAnalytics.js';
import { renderLogin } from './pages/Login.js';
import { renderPracticeMode } from './pages/PracticeMode.js';
import { renderCreateAssignment } from './pages/CreateAssignment.js';
import { renderStudentManagement } from './pages/StudentManagement.js';
import { renderSpeakingPractice } from './pages/speaking/Practice.js';


// Register routes
for (const path of ['/academic', '/academic/skill/:skill/:view', '/academic/room/:id', '/academic/results/:id', '/academic/speaking/repeat/:id/:part']) {
  registerRoute(path, renderAcademic, { role: 'student' });
}

registerRoute('/login', (main) => { renderLogin(main); });
registerRoute('/dashboard', (main) => { renderDashboard(main); });
registerRoute('/reading', (main) => { renderReadingPractice(main); }, { role: 'student' });
registerRoute('/academic/mock', main => renderAcademic(main, { page: 'mock' }), { role: 'student' });
registerRoute('/academic/mock/:id', (main, params) => renderAcademic(main, { ...params, page: 'mock' }), { role: 'student' });
registerRoute('/academic/progress', main => renderAcademic(main, { page: 'progress' }), { role: 'student' });
// Cambridge is now accessed via /exams route
registerRoute('/test/:id', renderTestPlayer);

// Teacher-only routes
registerRoute('/classes', (main) => { renderClassrooms(main); }, { role: 'teacher' });
registerRoute('/classes/new', (main) => { renderNewClassroom(main); }, { role: 'teacher' });
registerRoute('/class/:id', (main, params) => { renderClassroomDetail(main, params); }, { role: 'teacher' });
registerRoute('/create-assignment/:classId', (main, params) => { renderCreateAssignment(main, params); }, { role: 'teacher' });
registerRoute('/materials', (main) => {
  const user = getCurrentUser();
  if (user?.role === 'teacher') {
    renderMaterialsManager(main);
  } else {
    renderMaterials(main);
  }
});
registerRoute('/grading-hub', (main) => { renderGradingHub(main); }, { role: 'teacher' });
registerRoute('/exams', (main) => { renderCambridgeTest(main); }, { role: 'teacher' });
registerRoute('/student-management', (main) => { renderStudentManagement(main); }, { role: 'teacher' });
registerRoute('/exam/manage', renderExamManagement, { role: 'teacher' });
registerRoute('/exam/new', (main, params) => { renderExamBuilder(main, params); }, { role: 'teacher' });
registerRoute('/exam/builder/:id', (main, params) => { renderExamBuilder(main, params); }, { role: 'teacher' });
registerRoute('/practice-mode', (main) => { renderPracticeMode(main); }, { role: 'student' });
registerRoute('/listening', (main) => { renderListeningPractice(main); }, { role: 'student' });

// Student-only routes
registerRoute('/my-assignments', (main) => { renderStudentAssignments(main); }, { role: 'student' });

registerRoute('/topics', (main) => { renderTopics(main); }, { role: 'student' });
registerRoute('/exam/take/:id', renderExamPlayer, { role: 'student' });
registerRoute('/exam/take/:id/:assignmentId', renderExamPlayer, { role: 'student' });
registerRoute('/exam/results/:id', (main, params) => { renderExamResults(main, params); }, { role: 'student' });
registerRoute('/analytics', (main) => { renderPerformanceAnalytics(main); }, { role: 'student' });

registerRoute('/assignment/:id', (main, params) => { renderAssignmentDetail(main, params); });

registerRoute('/settings', (main) => { renderSettings(main); });

// Re-render sidebar on route change to update active states and counts
window.addEventListener('hashchange', () => {
  renderSidebar();
  renderTopRightBar();
});

// Initial render
renderSidebar();
renderTopRightBar();
startRouter();

// If no hash, go to dashboard
if (!window.location.hash) {
  window.location.hash = '/dashboard';
}
