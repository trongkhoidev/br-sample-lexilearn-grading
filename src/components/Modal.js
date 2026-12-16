/* ============================================
   LexiLearn — Modal Component
   ============================================ */

export function showModal(title, contentHtml, { onClose, width } = {}) {
  const root = document.getElementById('modal-root');
  if (!root) return;

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal-content" style="${width ? `max-width:${width}px` : ''}">
      <div class="modal-header">
        <h2>${title}</h2>
        <button class="modal-close" id="modal-close-btn">✕</button>
      </div>
      <div class="modal-body">${contentHtml}</div>
    </div>
  `;

  const close = () => {
    backdrop.remove();
    if (onClose) onClose();
  };

  backdrop.querySelector('#modal-close-btn').addEventListener('click', close);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  root.appendChild(backdrop);

  return { close, element: backdrop };
}

export function showConfirmModal({ title, message, onConfirm, onCancel, confirmText = 'OK', cancelText = 'Cancel' }) {
  const contentHtml = `
    <p class="modal-message" style="margin-bottom: var(--space-6); color: var(--color-text-secondary); line-height: 1.5;">${message}</p>
    <div class="modal-actions" style="display: flex; gap: var(--space-3); justify-content: flex-end;">
      <button class="btn btn-secondary" id="modal-cancel-btn" style="min-width: 80px;">${cancelText}</button>
      <button class="btn btn-primary" id="modal-confirm-btn" style="min-width: 80px;">${confirmText}</button>
    </div>
  `;
  
  const { close, element } = showModal(title, contentHtml, { width: 400 });
  
  element.querySelector('#modal-cancel-btn').addEventListener('click', () => {
    if (onCancel) onCancel();
    close();
  });
  
  element.querySelector('#modal-confirm-btn').addEventListener('click', () => {
    if (onConfirm) onConfirm();
    close();
  });
}

export function closeAllModals() {
  const root = document.getElementById('modal-root');
  if (root) root.innerHTML = '';
}
