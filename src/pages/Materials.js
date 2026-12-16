import { db, getCurrentUser } from '../utils/supabase.js';
import { classroomService } from '../services/classroom.service.js';
import { showToast } from '../components/Toast.js';
import { openPdfViewer } from '../components/PdfViewer.js';
import { showModal } from '../components/Modal.js';
import { escapeHtml } from '../utils/helpers.js';

export async function renderMaterials(container) {
  const user = getCurrentUser();
  if (!user) {
    container.innerHTML = `<div class="card p-12 text-center">Please log in to view materials.</div>`;
    return;
  }

  const MATERIAL_CATEGORIES = [
    { id: 'vocabulary', label: '📖 Vocabulary' },
    { id: 'grammar', label: '✍️ Grammar' },
    { id: 'listening', label: '🎧 Listening' },
    { id: 'reading', label: '📄 Reading' },
    { id: 'writing', label: '📝 Writing' },
    { id: 'speaking', label: '🗣️ Speaking' }
  ];
  const catLabel = MATERIAL_CATEGORIES.reduce((acc, c) => { acc[c.id] = c.label; return acc; }, {});

  let state = {
     currentFolderId: null,
     breadcrumbs: [],
     rootFolders: [],
     activeFolders: [],
     activeMaterials: [],
     allowedMaterialIds: [], // New state to hold allowed material IDs
     progressDict: {}, // material_id -> status
     searchQuery: '',
     selectedBand: 'all',
     selectedCategory: 'all'
  };

  async function loadInitialData() {
     try {
        state.rootFolders = await db.materialFolders.listRootForTeacher(null).catch(() => []); 
        
        // Fetch materials this student has access to via their active classrooms
        state.allowedMaterialIds = await classroomService.materials.getStudentAllowedMaterials(user.id).catch(() => []);

        // Fetch user progress
        const progressList = await classroomService.materials.progress.listByStudent(user.id).catch(() => []);
        progressList.forEach(p => state.progressDict[p.material_id] = p.status);

        await navigateToFolder(null);
     } catch (err) {
        showToast(err.message, "error");
     }
  }

  async function navigateToFolder(folderId) {
     state.currentFolderId = folderId;
     try {
        const [folders, materials] = await Promise.all([
           folderId ? db.materialFolders.listChildren(folderId) : db.materialFolders.listRootForTeacher(null),
           db.materials.listByFolder(folderId)
        ]);

        state.activeFolders = folders;
        
        // Filter materials based on permissions
        state.activeMaterials = materials.filter(m => m.visibility_scope === 'public' || state.allowedMaterialIds.includes(m.id));
        
        render();
     } catch (err) {
        showToast(err.message, "error");
     }
  }

  function render() {
    container.innerHTML = `
      <div class="flex h-screen" style="margin:-var(--space-6);overflow:hidden;">
        <!-- Left Sidebar: Folder Tree -->
        <div class="w-64 bg-gray-50 border-r h-full overflow-y-auto p-4 flex flex-col">
          <h2 class="font-black text-xs text-muted uppercase tracking-widest mb-4">Material Library</h2>
          <div class="space-y-1" id="sidebar-tree">
             ${renderSidebarTree()}
          </div>
        </div>

        <!-- Main Content View -->
        <div class="flex-1 h-full overflow-y-auto p-8 bg-white flex flex-col">
          <!-- Top Bar -->
          <div class="flex items-center justify-between mb-6 pb-4 border-b">
             <div>
                <nav class="flex items-center gap-1 text-xxs text-muted mb-1">
                   <button class="hover:text-blue-600 breadcrumb-btn" data-id="null">Root</button>
                   ${state.breadcrumbs.map(b => `
                      <span>/</span>
                      <button class="hover:text-blue-600 breadcrumb-btn" data-id="${b.id}">${escapeHtml(b.name)}</button>
                   `).join('')}
                </nav>
                <h1 class="text-2xl font-bold">${state.currentFolderId ? state.breadcrumbs[state.breadcrumbs.length - 1]?.name : 'All Resources'}</h1>
             </div>

             <!-- Smart Filter -->
             <div class="flex gap-2">
                <input type="text" class="input input-sm w-48" id="search-input" placeholder="Search files..." value="${state.searchQuery}">
                <select id="category-filter" class="input input-sm">
                   <option value="all">All Categories</option>
                   ${Object.entries(catLabel).map(([k, v]) => `<option value="${k}" ${state.selectedCategory === k ? 'selected' : ''}>${v}</option>`).join('')}
                </select>
                <select id="band-filter" class="input input-sm">
                   <option value="all">All Bands</option>
                   <option value="6.0">Band 6.0</option>
                   <option value="6.5">Band 6.5</option>
                   <option value="7.0">Band 7.0</option>
                   <option value="7.5">Band 7.5</option>
                   <option value="8.0">Band 8.0+</option>
                </select>
             </div>
          </div>

          <!-- Content Grid -->
          <div class="flex-1">
             ${state.activeFolders.length === 0 && state.activeMaterials.length === 0 ? `
                <div class="p-20 text-center text-muted">
                   <div class="text-3xl mb-2">📂</div>
                   <p class="text-xs">No folders or items inside this directory.</p>
                </div>
             ` : `
                <div class="grid grid-3 gap-4">
                   <!-- Sub-Folders -->
                   ${state.activeFolders.filter(f => {
                      if (state.selectedCategory === 'all') return true;
                      const fCat = f.category || (f.tags || []).find(t => t.startsWith('category:'))?.split(':')[1];
                      return fCat === state.selectedCategory;
                   }).map(f => {
                      const fCat = f.category || (f.tags || []).find(t => t.startsWith('category:'))?.split(':')[1];
                      return `
                      <div class="card card-interactive p-4 border border-gray-100 folder-card flex items-center gap-3" data-id="${f.id}" data-name="${f.name}">
                         <div class="text-2xl">📁</div>
                         <div class="truncate">
                            <h4 class="font-bold text-sm truncate">${escapeHtml(f.name)}</h4>
                            <p class="text-xxs text-muted">${fCat ? `<span class="badge badge-sm badge-success">${escapeHtml(catLabel[fCat] || fCat)}</span>` : 'Sub-category'}</p>
                         </div>
                      </div>
                      `;
                   }).join('')}

                   <!-- Materials Items -->
                   ${state.activeMaterials.filter(m => {
                      const matchQuery = m.title.toLowerCase().includes(state.searchQuery.toLowerCase());
                      const matchBand = state.selectedBand === 'all' || m.target_band === state.selectedBand;
                      const mCategory = (m.tags || []).find(t => t.startsWith('category:'))?.split(':')[1] || m.category || '';
                      const matchCategory = state.selectedCategory === 'all' || mCategory === state.selectedCategory;
                      return matchQuery && matchBand && matchCategory;
                   }).map(m => {
                      const status = state.progressDict[m.id] || 'unread';
                      
                      const mCategory = (m.tags || []).find(t => t.startsWith('category:'))?.split(':')[1] || m.category || '';
                      const mSizeKbString = (m.tags || []).find(t => t.startsWith('size:'))?.split(':')[1]?.replace('KB', '');
                      const mSizeKb = mSizeKbString ? parseFloat(mSizeKbString) : m.file_size_kb || 0;
                      const mType = (m.tags || []).find(t => t.startsWith('type:'))?.split(':')[1] || m.attachment_type || 'link';

                      const icon = mType === 'pdf' ? '📄' : mType === 'video' ? '🎬' : mType === 'audio' ? '🎵' : mType === 'document' ? '📝' : mType === 'archive' ? '📦' : mType === 'image' ? '🖼️' : '🔗';

                      return `
                         <div class="card card-interactive p-4 border border-gray-100 flex flex-col justify-between material-card" data-id="${m.id}">
                            <div>
                               <div class="flex items-start justify-between mb-2">
                                  <div class="text-xl">${icon}</div>
                                  <div class="flex gap-1 flex-wrap justify-end">
                                     ${mCategory ? `<span class="badge badge-outline text-xxs capitalize">${mCategory.replace('_', ' ')}</span>` : ''}
                                     ${m.target_band ? `<span class="badge badge-accent text-xxs">Band ${m.target_band}</span>` : ''}
                                     <span class="badge ${status === 'completed' ? 'badge-green' : 'badge-outline'} text-xxs">${status}</span>
                                  </div>
                               </div>
                               <h4 class="font-bold text-sm mb-1 leading-snug">${escapeHtml(m.title)}</h4>
                               ${mSizeKb ? `<div class="text-xxs text-muted mt-1 font-medium">${(mSizeKb / 1024).toFixed(1)} MB</div>` : ''}
                            </div>
                            
                            <div class="flex justify-between items-center mt-4 pt-4 border-t border-slate-100">
                               <div class="flex gap-2">
                                 <button class="btn btn-primary btn-xs view-item-btn shadow-sm" data-id="${m.id}" data-url="${m.attachment_url}" data-title="${escapeHtml(m.title)}" data-type="${mType}" style="border-radius: 6px;">View</button>
                                 ${mType !== 'link' && mType !== 'video' ? `<a href="${m.attachment_url}" target="_blank" download class="btn btn-secondary btn-xs flex items-center justify-center p-0 w-8 shadow-sm" style="border-radius: 6px;" title="Download File"><svg class="w-3 h-3 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path></svg></a>` : ''}
                               </div>
                               <button class="btn btn-ghost ${status === 'completed' ? 'text-green-600 bg-green-50' : 'text-slate-400'} btn-xs mark-done-btn px-2 hover:bg-slate-100" style="border-radius:6px;" data-id="${m.id}">${status === 'completed' ? '✓ Done' : 'Mark Done'}</button>
                            </div>
                         </div>
                      `;
                   }).join('')}
                </div>
             `}
          </div>
        </div>
      </div>
    `;

    attachEvents();
  }

  function renderSidebarTree() {
     return state.rootFolders.map(f => `
        <button class="flex items-center gap-2 p-2 w-full text-left rounded-lg text-sm font-medium ${state.currentFolderId === f.id ? 'bg-blue-50 text-blue-600 font-bold' : 'hover:bg-gray-100 text-gray-700'} sidebar-node" data-id="${f.id}" data-name="${f.name}">
           <span>📁</span> 
           <span class="truncate">${escapeHtml(f.name)}</span>
        </button>
     `).join('');
  }

  function attachEvents() {
     // Sidebar click
     container.querySelectorAll('.sidebar-node').forEach(node => {
        node.addEventListener('click', () => {
           state.breadcrumbs = [{ id: node.dataset.id, name: node.dataset.name }];
           navigateToFolder(node.dataset.id);
        });
     });

     // Card Folder click
     container.querySelectorAll('.folder-card').forEach(card => {
        card.addEventListener('click', () => {
           state.breadcrumbs.push({ id: card.dataset.id, name: card.dataset.name });
           navigateToFolder(card.dataset.id);
        });
     });

     // Breadcrumb Click
     container.querySelectorAll('.breadcrumb-btn').forEach(btn => {
        btn.addEventListener('click', () => {
           const id = btn.dataset.id === 'null' ? null : btn.dataset.id;
           if (id === null) {
              state.breadcrumbs = [];
              navigateToFolder(null);
           } else {
              const idx = state.breadcrumbs.findIndex(b => b.id == id);
              state.breadcrumbs = state.breadcrumbs.slice(0, idx + 1);
              navigateToFolder(id);
           }
        });
     });

     // Filter triggers
     document.getElementById('search-input')?.addEventListener('input', (e) => {
        state.searchQuery = e.target.value;
        render(); // Local filter re-render
     });
     document.getElementById('band-filter')?.addEventListener('change', (e) => {
        state.selectedBand = e.target.value;
        render();
     });

     document.getElementById('category-filter')?.addEventListener('change', (e) => {
        state.selectedCategory = e.target.value;
        render();
     });

     // View Button Click
     container.querySelectorAll('.view-item-btn').forEach(btn => {
         btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const { url, title, type } = btn.dataset;
            handleView(url, title, type, btn.dataset.id);
         });
     });

     // Mark Done triggering
     container.querySelectorAll('.mark-done-btn').forEach(btn => {
         btn.addEventListener('click', async (e) => {
            e.stopPropagation();
            const id = btn.dataset.id;
            const currentStatus = state.progressDict[id] || 'unread';
            const newStatus = currentStatus === 'completed' ? 'reading' : 'completed';

            try {
               // Get existing progress item to fetch row ID if update has to run correctly,
               // but supabaseSave upserts by default if row is matched on student_id/material_id? No, usually by ID
               // Service: update(data) -> upsert(data, !!data.id)
               const existing = await classroomService.materials.progress.get(user.id, id);
               
               await classroomService.materials.progress.update({
                  id: existing?.id || undefined,
                  student_id: user.id,
                  material_id: id,
                  status: newStatus
               });

               state.progressDict[id] = newStatus;
               showToast(newStatus === 'completed' ? "Completed!" : "Status updated", "success");
               render();
            } catch (err) {
               showToast(err.message, "error");
            }
         });
     });
  }

  async function handleView(url, title, type, id) {
     if (type === 'pdf') {
        openPdfViewer(url, title);
     } else if (type === 'video') {
         showModal(title, `
             <div class="aspect-video">
                <iframe src="${url.replace('watch?v=', 'embed/')}" class="w-full h-full" frameborder="0" allowfullscreen></iframe>
             </div>
         `);
     } else if (type === 'document') {
         // Some documents might not have extensions in the URL directly, but we rely on attachment_type for UI.
         showModal(title, `
             <div class="w-full h-[80vh] bg-slate-50 flex flex-col">
                <div class="bg-blue-50 text-blue-800 p-3 text-sm flex justify-between items-center shrink-0 border-b border-blue-100">
                  <span class="font-medium">Using Microsoft Office Viewer</span>
                  <a href="${url}" target="_blank" download class="btn btn-primary btn-sm rounded-lg shadow-sm">Download Original File</a>
                </div>
                <!-- Important: The URL must be accessible publicly for Office Viewer to work -->
                <iframe src="https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(url)}" class="w-full flex-1" frameborder="0"></iframe>
             </div>
         `);
     } else if (type === 'archive') {
         showToast("This is an archive file (zip/rar). Please click the Download button to extract it on your computer.", "warning");
     } else if (type === 'image') {
         showModal(title, `
             <div class="flex items-center justify-center p-4 bg-gray-50 max-h-[80vh]">
                <img src="${url}" alt="Attachment" class="max-w-full max-h-full object-contain rounded-lg shadow-sm" />
             </div>
         `);
     } else {
        window.open(url, '_blank');
     }
  }

  await loadInitialData();
}
