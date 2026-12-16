/* ============================================
   LexiLearn — Login Page (Redesigned)
   Welcoming, branded, student + teacher friendly
   ============================================ */

import { signIn } from '../core/auth.js';
import { navigateTo } from '../router.js';

export function renderLogin(container) {
  document.body.classList.add('auth-view');

  container.innerHTML = `
    <style>
      .login-wrap {
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        background: linear-gradient(145deg, #0f172a 0%, #1e1b4b 40%, #1e3a8a 100%);
        padding: 1.5rem;
        position: relative;
        overflow: hidden;
      }
      .login-bg-blob {
        position: absolute;
        border-radius: 50%;
        filter: blur(80px);
        pointer-events: none;
      }
      .login-card {
        background: rgba(255, 255, 255, 0.97);
        border-radius: 28px;
        box-shadow: 0 32px 80px rgba(0,0,0,0.35), 0 0 0 1px rgba(255,255,255,0.05);
        width: 100%;
        max-width: 440px;
        overflow: hidden;
        position: relative;
        z-index: 1;
        animation: scale-in 0.4s cubic-bezier(0.34, 1.56, 0.64, 1);
      }
      @keyframes scale-in {
        from { opacity: 0; transform: scale(0.9) translateY(20px); }
        to { opacity: 1; transform: scale(1) translateY(0); }
      }
      .login-top {
        background: linear-gradient(135deg, #1e40af 0%, #3b82f6 100%);
        padding: 2.5rem 2.5rem 5rem;
        position: relative;
        overflow: hidden;
      }
      .login-top::after {
        content: '';
        position: absolute;
        bottom: -40px; left: -10%; right: -10%;
        height: 80px;
        background: rgba(255,255,255,0.97);
        border-radius: 50% / 0 0 100% 100%;
      }
      .login-bottom {
        padding: 0 2.5rem 2.5rem;
        position: relative;
        background: rgba(255,255,255,0.97);
      }
      .login-logo {
        width: 52px; height: 52px;
        border-radius: 16px;
        background: rgba(255,255,255,0.2);
        border: 2px solid rgba(255,255,255,0.3);
        display: flex; align-items: center; justify-content: center;
        font-size: 1.5rem; font-weight: 900; color: white;
        margin-bottom: 1rem;
        backdrop-filter: blur(10px);
      }
      .login-input {
        width: 100%;
        padding: 12px 16px;
        border-radius: 12px;
        border: 1.5px solid #e2e8f0;
        background: #f8fafc;
        font-size: 0.9rem;
        transition: all 0.2s;
        outline: none;
        box-sizing: border-box;
      }
      .login-input:focus {
        border-color: #3b82f6;
        background: white;
        box-shadow: 0 0 0 4px rgba(59, 130, 246, 0.1);
      }
      .login-input-wrap {
        position: relative;
      }
      .login-toggle-pass {
        position: absolute;
        right: 12px; top: 50%;
        transform: translateY(-50%);
        background: none; border: none; cursor: pointer;
        color: #94a3b8; padding: 4px;
        display: flex; align-items: center;
      }
      .login-submit {
        width: 100%;
        padding: 13px;
        border-radius: 12px;
        background: linear-gradient(135deg, #1e40af 0%, #3b82f6 100%);
        color: white;
        font-weight: 800;
        font-size: 0.95rem;
        border: none;
        cursor: pointer;
        transition: all 0.2s;
        display: flex; align-items: center; justify-content: center; gap: 8px;
      }
      .login-submit:hover {
        transform: translateY(-1px);
        box-shadow: 0 8px 20px rgba(59, 130, 246, 0.35);
      }
      .login-submit:disabled {
        opacity: 0.7; cursor: not-allowed; transform: none;
      }
      .login-error {
        display: flex;
        align-items: center;
        gap: 8px;
        background: #fef2f2;
        border: 1px solid #fecaca;
        border-radius: 10px;
        padding: 10px 12px;
        font-size: 0.8rem;
        color: #dc2626;
        margin-bottom: 1rem;
      }
      .login-label {
        display: block;
        font-size: 0.75rem;
        font-weight: 700;
        color: #374151;
        margin-bottom: 6px;
        letter-spacing: 0.02em;
      }
      .login-field { margin-bottom: 1rem; }
    </style>

    <div class="login-wrap">
      <!-- Background blobs -->
      <div class="login-bg-blob" style="width:400px;height:400px;background:rgba(99,102,241,0.15);top:-100px;right:-100px;"></div>
      <div class="login-bg-blob" style="width:300px;height:300px;background:rgba(59,130,246,0.1);bottom:-80px;left:-80px;"></div>

      <div class="login-card">
        <!-- Top branded section -->
        <div class="login-top">
          <div class="login-logo">L</div>
          <h1 class="text-2xl font-extrabold text-white mb-1">Welcome to LexiLearn</h1>
          <p class="text-blue-100 text-sm">Your IELTS preparation platform</p>
        </div>

        <!-- Form section -->
        <div class="login-bottom">
          <div class="pt-2 mb-6">
            <h2 class="text-lg font-bold text-slate-800">Sign in to continue</h2>
            <p class="text-xs text-slate-400 mt-1">Enter your credentials to access your account</p>
          </div>

          <form id="auth-form">
            <div class="login-field">
              <label class="login-label">Email Address</label>
              <input type="email" id="auth-email" class="login-input" placeholder="your@email.com" required autocomplete="email">
            </div>

            <div class="login-field">
              <label class="login-label">Password</label>
              <div class="login-input-wrap">
                <input type="password" id="auth-password" class="login-input" placeholder="••••••••" required autocomplete="current-password" style="padding-right:44px;">
                <button type="button" id="toggle-password" class="login-toggle-pass">
                  <svg id="eye-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                    <circle cx="12" cy="12" r="3"></circle>
                  </svg>
                </button>
              </div>
              <div class="flex justify-end mt-2">
                <button type="button" id="forgot-password-btn" class="text-xs font-semibold text-blue-600 hover:underline bg-transparent border-none p-0 cursor-pointer">
                  Forgot password?
                </button>
              </div>
            </div>

            <div id="auth-error" class="login-error" style="display:none;">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="12" y1="8" x2="12" y2="12"></line>
                <line x1="12" y1="16" x2="12.01" y2="16"></line>
              </svg>
              <span id="error-text">Invalid credentials</span>
            </div>

            <button type="submit" class="login-submit" id="auth-submit-btn">
              Sign In →
            </button>
          </form>

          <p class="text-center text-xs text-slate-400 mt-5">
            Account issues? Contact your <strong class="text-slate-600">class administrator</strong>.
          </p>
        </div>
      </div>
    </div>
  `;

  const form = container.querySelector('#auth-form');
  const submitBtn = container.querySelector('#auth-submit-btn');
  const errorEl = container.querySelector('#auth-error');
  const errorText = container.querySelector('#error-text');
  const emailInput = container.querySelector('#auth-email');
  const passInput = container.querySelector('#auth-password');
  const toggleBtn = container.querySelector('#toggle-password');
  const eyeIcon = container.querySelector('#eye-icon');

  const clearError = () => { errorEl.style.display = 'none'; };
  emailInput?.addEventListener('input', clearError);
  passInput?.addEventListener('input', clearError);

  toggleBtn?.addEventListener('click', () => {
    const isPassword = passInput.type === 'password';
    passInput.type = isPassword ? 'text' : 'password';
    eyeIcon.innerHTML = isPassword
      ? `<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line>`
      : `<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle>`;
  });

  container.querySelector('#forgot-password-btn')?.addEventListener('click', () => {
    import('../components/Modal.js').then(({ showModal }) => {
      showModal('Password Reset', `
        <div class="text-center p-4">
          <div class="text-5xl mb-4">🔑</div>
          <p class="font-bold text-slate-800 mb-2">Contact your Administrator</p>
          <p class="text-sm text-slate-500 leading-relaxed">Account credentials are managed by your academic administrator. Please reach out to them for a password reset.</p>
        </div>
      `, { width: 380 });
    });
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = emailInput.value.trim();
    const password = passInput.value.trim();
    if (!email || !password) return;

    errorEl.style.display = 'none';
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<div class="spinner-sm"></div> Signing in...';

    try {
      await signIn(email, password);
      document.body.classList.remove('auth-view');
      window.location.reload();
    } catch (err) {
      errorText.textContent = err.message || 'Authentication failed. Check your email and password.';
      errorEl.style.display = 'flex';
      submitBtn.disabled = false;
      submitBtn.innerHTML = 'Sign In →';
    }
  });
}
