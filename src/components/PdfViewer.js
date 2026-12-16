import { showToast } from './Toast.js';
import { escapeHtml } from '../utils/helpers.js';

export async function openPdfViewer(url, title = 'Document') {
  // Load PDF.js from CDN dynamically if not present
  if (!window.pdfjsLib) {
    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.min.js';
    document.head.appendChild(script);
    await new Promise(r => script.onload = r);
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.worker.min.js';
  }

  // Create Modal Overlay
  const overlay = document.createElement('div');
  overlay.className = 'fixed inset-0 bg-black/80 backdrop-blur-sm z-[9999] flex flex-col animate-fade-in';
  overlay.innerHTML = `
    <!-- Top Bar -->
    <div class="flex items-center justify-between p-4 bg-gray-900 text-white border-b border-gray-800">
      <div class="flex items-center gap-3">
        <span class="text-xl">📄</span>
        <h2 class="font-bold text-md truncate max-w-xl">${escapeHtml(title)}</h2>
      </div>
      <div class="flex items-center gap-4">
        <div class="text-xs text-gray-400">💡 Click any word to translate / add to deck</div>
        <button class="btn btn-ghost btn-sm text-white hover:bg-white/10" id="close-viewer-btn">Close ✕</button>
      </div>
    </div>

    <!-- Main Content -->
    <div class="flex-1 flex overflow-hidden">
      <!-- Sidebar Index -->
      <div class="w-48 bg-gray-900 border-r border-gray-800 p-3 overflow-y-auto space-y-2" id="pdf-sidebar-thumbnails">
         <!-- Thumbnails of pages -->
      </div>

      <!-- Center Viewport -->
      <div class="flex-1 flex items-start justify-center p-8 overflow-auto bg-gray-800" id="pdf-viewport">
         <div class="relative shadow-2xl bg-white rounded-lg overflow-hidden" style="max-width: fit-content;" id="pdf-page-container">
            <canvas id="pdf-canvas"></canvas>
            <!-- Text Layer for interactions -->
            <div id="pdf-text-layer" class="absolute inset-0 pointer-events-auto select-none" style="opacity:0; mix-blend-mode: multiply;"></div>
         </div>
      </div>
    </div>

    <!-- Tooltip Dictionary -->
    <div id="dict-tooltip" class="absolute hidden bg-white text-gray-800 rounded-xl shadow-2xl p-4 border w-56 z-[10000] animate-fade-in-up">
       <!-- Dynamic tool tip content -->
    </div>
  `;

  document.body.appendChild(overlay);

  // Styling for text layer selection overlays
  const style = document.createElement('style');
  style.id = 'pdf-text-layer-css';
  style.innerHTML = `
    #pdf-text-layer span {
      position: absolute;
      white-space: pre;
      cursor: pointer;
      pointer-events: auto;
    }
    #pdf-text-layer span:hover {
      background: yellow !important;
      opacity: 0.5;
    }
  `;
  document.head.appendChild(style);

  let pdfDoc = null;
  let currentPage = 1;

  try {
     showToast("Loading document...", "info");
     pdfDoc = await window.pdfjsLib.getDocument(url).promise;
     renderThumbnails();
     renderPage(1);
  } catch (err) {
     showToast(err.message, "error");
     overlay.remove();
     return;
  }

  async function renderThumbnails() {
     const sidebar = document.getElementById('pdf-sidebar-thumbnails');
     if (!sidebar) return;

     for (let i = 1; i <= pdfDoc.numPages; i++) {
        const div = document.createElement('div');
        div.className = `p-2 rounded-lg cursor-pointer text-center text-xs transition-all border ${i === 1 ? 'bg-blue-600 font-bold border-blue-500 text-white' : 'text-gray-400 hover:bg-gray-800 border-transparent'}`;
        div.innerText = `Page ${i}`;
        div.dataset.page = i;
        sidebar.appendChild(div);

        div.addEventListener('click', () => {
           sidebar.querySelectorAll('div').forEach(d => d.className = d.className.replace('bg-blue-600 font-bold border-blue-500 text-white', 'text-gray-400 hover:bg-gray-800 border-transparent'));
           div.className = 'p-2 rounded-lg cursor-pointer text-center text-xs transition-all border bg-blue-600 font-bold border-blue-500 text-white';
           renderPage(i);
        });
     }
  }

  async function renderPage(pageNum) {
     currentPage = pageNum;
     const page = await pdfDoc.getPage(pageNum);
     const viewport = page.getViewport({ scale: 1.5 }); // High res

     const canvas = document.getElementById('pdf-canvas');
     const context = canvas.getContext('2d');
     canvas.height = viewport.height;
     canvas.width = viewport.width;

     const container = document.getElementById('pdf-page-container');
     container.style.width = `${viewport.width}px`;
     container.style.height = `${viewport.height}px`;

     await page.render({ canvasContext: context, viewport: viewport }).promise;

     // Text Layer
     const textLayerDiv = document.getElementById('pdf-text-layer');
     textLayerDiv.innerHTML = '';
     textLayerDiv.style.width = `${viewport.width}px`;
     textLayerDiv.style.height = `${viewport.height}px`;

     const textContent = await page.getTextContent();
     textContent.items.forEach(item => {
        const tx = window.pdfjsLib.Util.transform(
           window.pdfjsLib.Util.transform(viewport.transform, item.transform),
           [1, 0, 0, -1, 0, 0]
        );

        const span = document.createElement('span');
        span.textContent = item.str;
        span.style.left = `${tx[4]}px`;
        span.style.top = `${tx[5] - item.height}px`;
        span.style.fontSize = `${item.height}px`;
        span.style.fontFamily = item.fontName;
        textLayerDiv.appendChild(span);

        span.addEventListener('click', (e) => {
           const word = span.textContent.trim().replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g,"");
           if (word.length > 1) {
              showDictionaryTooltip(e.clientX, e.clientY, word);
           }
        });
     });
  }

  function showDictionaryTooltip(x, y, word) {
     const tooltip = document.getElementById('dict-tooltip');
     if (!tooltip) return;

     tooltip.style.left = `${x + 10}px`;
     tooltip.style.top = `${y + 10}px`;
     tooltip.className = tooltip.className.replace('hidden', 'block');
     tooltip.innerHTML = `
        <div class="flex items-center justify-between border-b pb-2 mb-2">
           <span class="font-bold text-blue-600">${escapeHtml(word)}</span>
           <button class="btn btn-ghost btn-xs text-xs" id="close-tooltip">✕</button>
        </div>
        <p class="text-xxs text-muted mb-3">Click and save to Vocabulary deck.</p>
        <button class="btn btn-primary btn-xs w-full" id="save-word-btn" data-word="${escapeHtml(word)}">+ Add to Deck</button>
     `;

     document.getElementById('close-tooltip')?.addEventListener('click', () => tooltip.classList.add('hidden'));
     document.getElementById('save-word-btn')?.addEventListener('click', () => {
         showToast(`Added '${word}' to Vocabulary Decks!`, 'success');
         tooltip.classList.add('hidden');
     });
  }

  document.getElementById('close-viewer-btn')?.addEventListener('click', () => {
     overlay.remove();
     document.getElementById('pdf-text-layer-css')?.remove();
  });
}
