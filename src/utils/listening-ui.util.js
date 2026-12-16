/**
 * LexiLearn — Listening UI Utilities
 * Extracted shared UI components to reduce duplication between Shadowing and Dictation modules.
 */

import { escapeHtml } from './helpers.js';

/**
 * Shared Browser CSS for Listening modules.
 */
export const BROWSER_STYLE = `
  <style>
    .browser-container { padding: 0; min-height: 70vh; }
    .content-card {
      background: white;
      border: 1px solid #e2e8f0;
      box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
      transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    }
    .content-card:hover {
      border-color: #3b82f6;
      transform: translateY(-6px);
      box-shadow: 0 20px 25px -5px rgba(59, 130, 246, 0.1), 0 10px 10px -5px rgba(59, 130, 246, 0.04);
    }
    .play-indicator {
      width: 32px; height: 32px;
      background: #f1f5f9;
      border-radius: 50%;
      display: flex; align-items: center; justify-content: center;
      color: #94a3b8;
      transition: all 0.3s;
    }
    .content-card:hover .play-indicator {
      background: #3b82f6;
      color: white;
      transform: scale(1.1);
    }
  </style>
`;

/**
 * Renders the filter header for the browser view.
 */
export function renderFilterHeader(title, subtitle, iconTag, state) {
  return `
    <div class="flex flex-col md:flex-row items-center justify-between mb-10 gap-6 bg-slate-50 p-6 rounded-3xl border border-slate-100">
      <div>
        <div class="flex items-center gap-2 mb-1">
          <h2 class="text-2xl font-black text-slate-800 tracking-tight">${title}</h2>
          ${iconTag}
        </div>
        <p class="text-slate-500 text-sm font-medium">${subtitle}</p>
      </div>
      
      <div class="flex items-center gap-2 p-1 bg-slate-50 rounded-2xl border border-slate-100">
        <!-- Band Filter -->
        <div class="relative group min-w-[160px]">
          <select id="filter-band" class="w-full appearance-none bg-white border border-slate-200 rounded-xl px-4 py-2.5 pr-10 font-bold text-slate-600 hover:border-blue-400 hover:text-blue-600 transition-all cursor-pointer text-[11px] outline-none shadow-sm focus:ring-2 focus:ring-blue-100">
            <option value="">Tất cả Band</option>
            <option value="Band 3.0-4.0" ${state.filters.band === 'Band 3.0-4.0' ? 'selected' : ''}>Band 3.0-4.0</option>
            <option value="Band 4.0-5.0" ${state.filters.band === 'Band 4.0-5.0' ? 'selected' : ''}>Band 4.0-5.0</option>
            <option value="Band 5.0-6.0" ${state.filters.band === 'Band 5.0-6.0' ? 'selected' : ''}>Band 5.0-6.0</option>
            <option value="Band 6.5-7.0" ${state.filters.band === 'Band 6.5-7.0' ? 'selected' : ''}>Band 6.5-7.0</option>
            <option value="Band 7.5-8.5" ${state.filters.band === 'Band 7.5-8.5' ? 'selected' : ''}>Band 7.5-8.5</option>
          </select>
          <div class="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400 group-hover:text-blue-500 transition-colors">
            <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>
          </div>
        </div>

        <!-- Topic Filter -->
        <div class="relative group min-w-[160px]">
          <select id="filter-topic" class="w-full appearance-none bg-white border border-slate-200 rounded-xl px-4 py-2.5 pr-10 font-bold text-slate-600 hover:border-blue-400 hover:text-blue-600 transition-all cursor-pointer text-[11px] outline-none shadow-sm focus:ring-2 focus:ring-blue-100">
            <option value="">Tất cả Chủ đề</option>
            ${state.topics.map(t => `<option value="${t}" ${state.filters.topic === t ? 'selected' : ''}>${t}</option>`).join('')}
          </select>
          <div class="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400 group-hover:text-blue-500 transition-colors">
            <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>
          </div>
        </div>
      </div>
    </div>
  `;
}

/**
 * Renders a grid of content cards.
 */
export function renderContentGrid(groupedBands, playIcon) {
  const sortedBands = Object.keys(groupedBands).sort();

  return sortedBands.map(band => `
    <div class="band-group">
      <h3 class="flex items-center gap-4 mb-8">
        <span class="text-slate-800 font-black text-sm tracking-tighter uppercase px-3 py-1 bg-slate-200/50 rounded-lg">${band}</span>
        <span class="flex-1 h-px bg-slate-200"></span>
        <span class="text-[10px] text-slate-400 font-bold uppercase tracking-widest">${groupedBands[band].length} bài tập</span>
      </h3>
      <div class="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-6">
        ${groupedBands[band].map(item => `
          <div class="cursor-pointer content-card rounded-2xl p-6 flex flex-col items-center justify-between text-center relative overflow-hidden" 
               data-id="${item.id}"
               style="min-height: 160px;">
            
            <div class="w-full">
              <h4 class="font-bold text-slate-800 text-[14px] mb-2 px-1 line-clamp-2 leading-snug tracking-tight group-hover:text-blue-600 transition-colors">
                ${escapeHtml(item.title.replace(/^(Shadowing:\s*|Dictation:\s*)/i, ''))}
              </h4>
              <p class="text-[10px] text-blue-500 font-black uppercase tracking-[0.1em] opacity-70">
                ${(item.transcript || []).length} CÂU
              </p>
            </div>

            <div class="play-indicator mt-4">
              <span class="text-[10px] ml-0.5">${playIcon}</span>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `).join('');
}
