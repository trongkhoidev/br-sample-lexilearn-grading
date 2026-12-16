import { db, getCurrentUser, supabaseStorage } from '../utils/supabase.js';
import { showToast } from '../components/Toast.js';
import { showModal } from '../components/Modal.js';
import { escapeHtml } from '../utils/helpers.js';

export async function renderMaterialsManager(container) {
  const user = getCurrentUser();
  if (!user || user.role !== 'teacher') {
    container.innerHTML = `<div class="card p-12 text-center">Please log in as a teacher.</div>`;
    return;
  }

  let currentFolderId = null;
  let breadcrumbs = [];
  let teacherClasses = [];
  let selectedCategory = 'all';

  const MATERIAL_CATEGORIES = [
    { id: 'vocabulary', label: '📖 Vocabulary' },
    { id: 'grammar', label: '📝 Grammar' },
    { id: 'structures', label: '🔤 Sentence Structures' },
    { id: 'listening', label: '🎧 Listening' },
    { id: 'reading', label: '📖 Reading' },
    { id: 'speaking', label: '💬 Speaking' },
    { id: 'writing', label: '✍️ Writing' },
    { id: 'other', label: '📦 Other' }
  ];

  async function refresh() {
    container.innerHTML = `
      <div class="flex items-center justify-center p-12">
        <div class="spinner"></div>
      </div>
    `;

    try {
      teacherClasses = await db.classrooms.listByTeacher(user.id).catch(() => []);
      const [folders, materials] = await Promise.all([
        currentFolderId ? db.materialFolders.listChildren(currentFolderId) : db.materialFolders.listRootForTeacher(user.id),
        currentFolderId ? db.materials.listByFolder(currentFolderId) : db.materials.listRootForTeacher(user.id)
      ]);

      let filteredFolders = folders;
      if (selectedCategory !== 'all') {
        filteredFolders = folders.filter(f => {
          const fCat = f.category || (f.tags || []).find(t => t.startsWith('category:'))?.split(':')[1];
          return fCat === selectedCategory;
        });
      }

      renderUI(filteredFolders, materials);
    } catch (err) {
      container.innerHTML = `<div class="card p-8 text-red-600">Error: ${err.message}</div>`;
    }
  }

  function renderUI(folders, materials) {
    const catLabel = MATERIAL_CATEGORIES.reduce((acc, c) => { acc[c.id] = c.label; return acc; }, {});

    container.innerHTML = `
      <div class="animate-fade-in-up" style="max-width:1040px;margin:0 auto;">
        <div class="page-header">
          <h1>📂 Material Manager</h1>
          <p>Organize your teaching resources into folders and shared materials.</p>
        </div>

        <nav class="flex items-center gap-2 mb-6 text-sm">
          <button class="breadcrumb-item" data-id="null">Root</button>
          ${breadcrumbs.map(b => `
            <span class="text-muted">/</span>
            <button class="breadcrumb-item" data-id="${b.id}">${b.name}</button>
          `).join('')}
        </nav>

        <div class="flex items-center justify-between mb-6 flex-wrap gap-4">
          <div class="flex gap-2">
            <button class="btn btn-secondary btn-sm" id="new-folder-btn">+ New Folder</button>
            <button class="btn btn-primary btn-sm" id="new-material-btn">+ Add Material</button>
          </div>

          <!-- Category Filter -->
          <div class="flex items-center gap-2">
            <span class="text-xs font-bold text-slate-500">Category:</span>
            <select class="input input-sm bg-white" id="category-filter-select" style="width: auto;">
              <option value="all">📁 All Categories</option>
              ${MATERIAL_CATEGORIES.map(c => `<option value="${c.id}" ${selectedCategory === c.id ? 'selected' : ''}>${c.label}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="grid grid-3 gap-4">
          <!-- Folders -->
          ${folders.map(f => {
            const fCat = f.category || (f.tags || []).find(t => t.startsWith('category:'))?.split(':')[1];
            return `
            <div class="card card-interactive material-folder-card" data-id="${f.id}" data-name="${f.name}">
              <div class="flex items-center gap-3">
                <span class="text-2xl">📁</span>
                <div class="flex-1 truncate">
                  <h3 class="font-bold text-sm truncate">${f.name}</h3>
                  <p class="text-xxs text-muted">${fCat ? `<span class="badge badge-sm badge-success">${escapeHtml(catLabel[fCat] || fCat)}</span>` : 'Folder'}</p>
                </div>
              </div>
            </div>
            `;
          }).join('')}

          <!-- Materials -->
          ${materials.map(m => `
            <div class="card card-interactive material-item-card" data-id="${m.id}">
              <div class="flex items-center gap-3">
                <span class="text-2xl">${m.attachment_type === 'link' ? '🔗' : '📄'}</span>
                <div class="flex-1 truncate">
                  <h3 class="font-bold text-sm truncate">${m.title}</h3>
                  <p class="text-xxs text-muted">${m.attachment_type} · ${new Date(m.created_at).toLocaleDateString()}</p>
                </div>
              </div>
            </div>
          `).join('')}
        </div>

        ${folders.length === 0 && materials.length === 0 ? `
          <div class="py-12 text-center text-muted">
            <p>This folder is empty.</p>
          </div>
        ` : ''}
      </div>
    `;

    // Events
    container.querySelector('#category-filter-select')?.addEventListener('change', (e) => {
      selectedCategory = e.target.value;
      refresh();
    });

    container.querySelectorAll('.breadcrumb-item').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id === 'null' ? null : btn.dataset.id;
        if (id === currentFolderId) return;
        
        if (id === null) {
          currentFolderId = null;
          breadcrumbs = [];
        } else {
          const idx = breadcrumbs.findIndex(b => b.id === id);
          if (idx !== -1) {
            breadcrumbs = breadcrumbs.slice(0, idx + 1);
            currentFolderId = id;
          }
        }
        refresh();
      });
    });

    container.querySelectorAll('.material-folder-card').forEach(card => {
      card.addEventListener('click', () => {
        currentFolderId = card.dataset.id;
        breadcrumbs.push({ id: currentFolderId, name: card.dataset.name });
        refresh();
      });
    });

    container.querySelector('#new-folder-btn')?.addEventListener('click', async () => {
      const modal = showModal('New Folder', `
        <form id="new-folder-form" class="space-y-4">
          <div class="input-group">
            <label class="form-label">Folder Name *</label>
            <input class="input" id="folder-name" placeholder="e.g. Vocabulary Set 1" required autofocus />
          </div>
          <div class="input-group">
            <label class="form-label">Category</label>
            <select class="input" id="folder-category">
               <option value="">None / General</option>
               ${MATERIAL_CATEGORIES.map(c => `<option value="${c.id}" ${selectedCategory === c.id ? 'selected' : ''}>${c.label}</option>`).join('')}
            </select>
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button type="button" class="btn btn-ghost" id="folder-cancel">Cancel</button>
            <button type="submit" class="btn btn-primary">Create</button>
          </div>
        </form>
      `);

      document.getElementById('folder-cancel')?.addEventListener('click', () => modal.close());
      document.getElementById('new-folder-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = document.getElementById('folder-name')?.value?.trim();
        const category = document.getElementById('folder-category')?.value || null;
        if (!name) return;

        try {
          await db.materialFolders.create({
            teacher_id: user.id,
            parent_id: currentFolderId,
            name,
            tags: category ? [`category:${category}`] : undefined
          });
          showToast('Folder created', 'success');
          modal.close();
          refresh();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });

    container.querySelector('#new-material-btn')?.addEventListener('click', async () => {
      const modal = showModal('Add Material', `
        <form id="add-material-form" class="space-y-4">
          <div class="input-group">
            <label class="form-label">Method</label>
            <select class="input" id="mat-upload-method">
              <option value="file">Upload File (PDF, Docs, Zip, etc.)</option>
              <option value="link">External Link / Video URL</option>
            </select>
          </div>

          <div class="input-group" id="file-input-group">
            <label class="form-label">Select File *</label>
            <input type="file" class="input p-1" id="mat-file" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.rar,.png,.jpg,.jpeg,.mp3,.wav" />
            <div class="text-xs text-muted mt-1">Videos not allowed to be uploaded.</div>
          </div>

          <div class="input-group hidden" id="url-input-group" style="display:none;">
            <label class="form-label">External URL *</label>
            <input type="url" class="input" id="mat-url" placeholder="https://..." />
          </div>

          <div class="grid grid-2 gap-4">
            <div class="input-group">
              <label class="form-label">Category *</label>
              <select class="input" id="mat-category" required>
                <option value="">-- Choose --</option>
                ${MATERIAL_CATEGORIES.map(c => `<option value="${c.id}">${c.label}</option>`).join('')}
              </select>
            </div>
            <div class="input-group">
              <label class="form-label">Skill Category</label>
              <select class="input" id="mat-skill">
                <option value="mixed">Mixed Skills</option>
                <option value="listening">Listening</option>
                <option value="reading">Reading</option>
                <option value="writing">Writing</option>
                <option value="speaking">Speaking</option>
              </select>
            </div>
          </div>
          
          <div class="grid grid-2 gap-4">
            <div class="input-group">
               <label class="form-label">Target Band</label>
               <select class="input" id="mat-band">
                  <option value="">None</option>
                  <option value="6.0">6.0</option>
                  <option value="6.5">6.5</option>
                  <option value="7.0">7.0</option>
                  <option value="7.5">7.5</option>
                  <option value="8.0">8.0+</option>
               </select>
            </div>
            <div class="input-group">
               <label class="form-label">Tags (comma separated)</label>
               <input class="input" id="mat-tags" placeholder="e.g. tenses, theme" />
            </div>
          </div>
          <div class="input-group">
            <label class="form-label text-slate-700 font-bold mb-2 block">Share to Classrooms</label>
            <div class="space-y-1 max-h-48 overflow-auto p-4 bg-slate-50 rounded-xl border border-slate-200">
              ${teacherClasses.map(c => `
                <label class="flex items-center gap-3 p-2 hover:bg-white rounded-lg transition-colors cursor-pointer border border-transparent hover:border-slate-200">
                  <input type="checkbox" class="mat-class w-4 h-4 rounded text-blue-600 focus:ring-blue-500" value="${c.id}">
                  <div class="flex flex-col">
                    <span class="text-sm font-bold text-slate-800">${escapeHtml(c.title)}</span>
                    <span class="text-xxs text-slate-500">Band: ${escapeHtml(c.level_band_min || 'All')}</span>
                  </div>
                </label>
              `).join('')}
              ${teacherClasses.length === 0 ? '<p class="text-xs text-muted p-2">No active classrooms found.</p>' : ''}
            </div>
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button type="button" class="btn btn-ghost" id="mat-cancel">Cancel</button>
            <button type="submit" class="btn btn-primary">Save</button>
          </div>
        </form>
      `);

      // Toggle URL vs File UI
      document.getElementById('mat-upload-method')?.addEventListener('change', (e) => {
        const isUrl = e.target.value === 'link';
        document.getElementById('file-input-group').style.display = isUrl ? 'none' : 'block';
        document.getElementById('url-input-group').style.display = isUrl ? 'block' : 'none';
        
        // Disable require attr appropriately
        const fileIn = document.getElementById('mat-file');
        const urlIn = document.getElementById('mat-url');
        if (isUrl) {
          urlIn.required = true;
          if(fileIn) fileIn.required = false;
        } else {
          urlIn.required = false;
          if(fileIn) fileIn.required = true;
        }
      });
      // trigger change event initially to setup requires
      document.getElementById('mat-upload-method')?.dispatchEvent(new Event('change'));

      document.getElementById('mat-cancel')?.addEventListener('click', () => modal.close());
      document.getElementById('add-material-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const method = document.getElementById('mat-upload-method')?.value;
        const category = document.getElementById('mat-category')?.value;
        const skill = document.getElementById('mat-skill')?.value || 'mixed';
        const target_band = document.getElementById('mat-band')?.value || null;
        const tags_raw = document.getElementById('mat-tags')?.value?.trim() || '';
        const tags = tags_raw ? tags_raw.split(',').map(t => t.trim()) : [];
        if (category) tags.push(`category:${category}`);
        
        const classroomIds = [...document.querySelectorAll('.mat-class:checked')].map(x => x.value);
        
        let title = 'Material';
        let attachment_url = '';
        let attachment_type = 'link';
        let file_size_kb = null;

        const btn = document.querySelector('#add-material-form button[type="submit"]');
        if (btn) {
          btn.disabled = true;
          btn.textContent = 'Uploading...';
        }

        try {
          if (method === 'link') {
            attachment_url = document.getElementById('mat-url')?.value?.trim();
            if(!attachment_url) throw new Error("URL is required");
            try {
               title = new URL(attachment_url).hostname || 'External Link';
            } catch(e) { title = 'External Link'; }
          } else {
            const fileInput = document.getElementById('mat-file');
            if (!fileInput.files || fileInput.files.length === 0) throw new Error("Please select a file to upload.");
            
            const file = fileInput.files[0];
            title = file.name.split('.').slice(0, -1).join('.') || file.name;
            file_size_kb = Math.round(file.size / 1024); // KB

            // Check if it's a video based on MIME
            if (file.type.startsWith('video/')) {
               throw new Error("Uploading videos is not permitted (too large). Please select 'External Link' and provide a YouTube/Drive link instead.");
            }

            // Map extension to attachment_type if not manually forced
            const ext = file.name.split('.').pop().toLowerCase();
            if (ext === 'pdf') attachment_type = 'pdf';
            else if (['doc','docx','xls','xlsx','ppt','pptx'].includes(ext)) attachment_type = 'document';
            else if (['mp3','wav','ogg'].includes(ext)) attachment_type = 'audio';
            else if (['zip','rar'].includes(ext)) attachment_type = 'archive';
            else if (['png','jpg','jpeg'].includes(ext)) attachment_type = 'image';

            const filePath = `materials/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9.\-]/g, '_')}`;
            await supabaseStorage.uploadFile('materials', filePath, file);
            attachment_url = supabaseStorage.getPublicUrl('materials', filePath);
          }

          if (file_size_kb) tags.push(`size:${file_size_kb}KB`);
          if (attachment_type) tags.push(`type:${attachment_type}`);

          // ENUM Safework: Only send allowed values to DB: 'pdf', 'audio', 'video', 'link'
          const db_attachment_type = ['pdf', 'audio', 'video'].includes(attachment_type) ? attachment_type : 'link';

          const created = await db.materials.create({
            folder_id: currentFolderId || null,
            teacher_id: user.id,
            title,
            attachment_url,
            attachment_type: db_attachment_type,
            visibility_scope: classroomIds.length > 0 ? 'classroom' : 'private',
            skill,
            tags: tags.length > 0 ? tags : undefined
          });

          const material = Array.isArray(created) ? created[0] : created;
          if (material?.id && classroomIds.length > 0) {
            await db.materialClassrooms.setForMaterial(material.id, classroomIds);
          }
          showToast('Material added', 'success');
          modal.close();
          refresh();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });
  }

  refresh();
}
