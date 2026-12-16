import { el, escapeHtml } from '../utils/helpers.js';
import { renderIcon } from '../utils/icons.js';
import { navigateTo } from '../router.js';
import { getCurrentUser } from '../utils/supabase.js';
import { renderPracticeTestMode } from './listening/PracticeTest.js';
import { renderShadowingMode } from './listening/Shadowing.js';
import { renderDictationMode } from './listening/Dictation.js';
import { listeningService } from '../services/listening.service.js';
import { showToast } from '../components/Toast.js';
export async function renderListeningPractice(container) {
  const state = {
    view: 'selection', // 'selection' or 'mode'
    activeTab: null,   // 'practice_test', 'shadowing', 'dictation'
  };

  const render = () => {
    container.innerHTML = `
      <style>
        .listening-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
          gap: 24px;
          margin-top: 24px;
        }
        .mode-card {
          background: white;
          border: 1.5px solid #e2e8f0;
          border-radius: 32px;
          padding: 32px 24px;
          text-align: center;
          transition: all 0.4s cubic-bezier(0.4, 0, 0.2, 1);
          cursor: pointer;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 16px;
          position: relative;
          overflow: hidden;
          min-height: 420px;
        }
        .mode-card:hover {
          border-color: #3b82f6;
          transform: translateY(-12px);
          box-shadow: 0 25px 50px -12px rgba(59, 130, 246, 0.15);
        }
        .mode-card::before {
          content: '';
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          height: 6px;
          background: transparent;
          transition: background 0.3s;
        }
        .mode-card:hover::before {
          background: #3b82f6;
        }
        .mode-img-container {
          width: 100%;
          height: 180px;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: all 0.4s cubic-bezier(0.4, 0, 0.2, 1);
          margin-bottom: 8px;
        }
        .mode-img {
          max-width: 90%;
          max-height: 160px;
          object-fit: contain;
          border-radius: 12px;
        }
        .mode-card:hover .mode-img-container {
          transform: scale(1.08);
        }
        .mode-title {
          font-size: 1.4rem;
          font-weight: 800;
          color: #1e293b;
          margin: 0;
          letter-spacing: -0.02em;
          line-height: 1.2;
        }
        .mode-desc {
          color: #64748b;
          font-size: 0.9rem;
          line-height: 1.5;
          margin: 0;
          flex-grow: 1;
        }
        .mode-badge {
          padding: 6px 14px;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          color: #64748b;
          border-radius: 100px;
          font-size: 0.7rem;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 0.08em;
          margin-bottom: 8px;
        }
        .listening-full-content {
          background: white;
          border-radius: 32px;
          border: 1.5px solid #e2e8f0;
          padding: 32px;
          min-height: 75vh;
          position: relative;
          box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.05);
        }
        .btn-back-selection {
          margin-bottom: 24px;
          display: inline-flex;
          align-items: center;
          gap: 8px;
          font-weight: 700;
          color: #3b82f6;
          transition: transform 0.2s;
        }
        .btn-back-selection:hover {
          transform: translateX(-4px);
        }
      </style>

      <div class="animate-fade-in-up" style="max-width:1100px;margin:0 auto;padding-bottom:100px;">
        <div class="flex items-center mb-2 mt-2">
           <button class="btn btn-ghost btn-sm font-bold text-slate-500 hover:text-slate-800" id="btn-exit-listening" style="padding: 4px 8px; border-radius: 8px;">← Quay lại menu</button>
        </div>
        
        <div class="page-header" style="margin-bottom:var(--space-8);">
          <h1 class="flex items-center gap-3">
             <span style="color: var(--color-accent);">${renderIcon('headphones', 32)}</span>
             <span>Listening Practice</span>
          </h1>
          <p class="text-muted mt-1">Luyện tập phát âm, nghe chép chính tả và làm đề thi IELTS Listening.</p>
        </div>

        ${state.view === 'selection' ? `
          <div class="listening-grid">
            <div class="mode-card animate-scale-in" data-mode="practice_test" style="animation-delay: 0.1s;">
              <div class="mode-badge">Standard Test</div>
              <div class="mode-img-container">
                <img src="/images/listening/test.png" alt="Test" class="mode-img" />
              </div>
              <h3 class="mode-title">Làm Đề (Test)</h3>
              <p class="mode-desc">Làm đề thi Listening mô phỏng IELTS với đầy đủ 4 Sections và giới hạn thời gian.</p>
            </div>

            <div class="mode-card animate-scale-in" data-mode="shadowing" style="animation-delay: 0.2s;">
              <div class="mode-badge">Pronunciation</div>
              <div class="mode-img-container">
                <img src="/images/listening/shadowing.png" alt="Shadowing" class="mode-img" />
              </div>
              <h3 class="mode-title">Shadowing</h3>
              <p class="mode-desc">Nghe và nhại lại giọng người bản xứ để luyện ngữ điệu, trọng âm và phát âm chuẩn.</p>
            </div>

            <div class="mode-card animate-scale-in" data-mode="dictation" style="animation-delay: 0.3s;">
              <div class="mode-badge">Accuracy</div>
              <div class="mode-img-container">
                <img src="/images/listening/dictation.png" alt="Dictation" class="mode-img" />
              </div>
              <h3 class="mode-title">Dictation</h3>
              <p class="mode-desc">Nghe chép chính tả từng câu để tăng khả năng bắt từ và nhận diện âm tiết khó.</p>
            </div>
          </div>
        ` : `
          <div class="mode-view-container animate-fade-in ${state.activeTab}">
            <button class="btn-back-selection btn btn-ghost btn-sm" id="btn-back-to-selection">
               ${renderIcon('assignments', 18)} Quay lại tùy chọn Listening
            </button>
            <div class="listening-full-content shadow-sm" id="listening-mode-content">
              <!-- Mode content injected here -->
            </div>
          </div>
        `}
      </div>
    `;

    attachEvents();
    if (state.view === 'mode') renderModeContent();
  };

  const attachEvents = () => {
    // Exit to dashboard
    const exitBtn = document.getElementById('btn-exit-listening');
    if (exitBtn) exitBtn.onclick = () => window.dispatchEvent(new Event('hashchange'));

    // Select mode cards
    container.querySelectorAll('.mode-card').forEach(card => {
      card.onclick = () => {
        state.view = 'mode';
        state.activeTab = card.dataset.mode;
        render();
      };
    });

    // Back to selection
    const backBtn = document.getElementById('btn-back-to-selection');
    if (backBtn) {
      backBtn.onclick = () => {
        state.view = 'selection';
        state.activeTab = null;
        render();
      };
    }
  };

  const renderModeContent = async () => {
    const contentArea = '#listening-mode-content';
    const tabContent = document.getElementById('listening-mode-content');
    if (!tabContent) return;

    switch (state.activeTab) {
      case 'practice_test':
        tabContent.innerHTML = `<div id="practice-test-container" class="animate-fade-in"></div>`;
        renderPracticeTestMode('#practice-test-container');
        break;
      case 'shadowing':
        tabContent.innerHTML = `<div id="shadowing-container" class="animate-fade-in"></div>`;
        renderShadowingMode('#shadowing-container');
        break;
      case 'dictation':
        tabContent.innerHTML = `<div id="dictation-container" class="animate-fade-in"></div>`;
        renderDictationMode('#dictation-container');
        break;
    }
  };

  render();
}
