'use strict';

const state = {
    section: 'command',
    view: 'overview',
    data: null,
    csrf: '',
    selectedNoteId: null,
    aiCaptureResult: null,
    aiPlanResult: null,
    listSearch: '', listDate: '',
    listStatus: 'active',
    listKind: 'all',
    summaryPeriod: 'today',
    assetSearch: '',
    assetType: 'all',
    assetStatus: 'ready',
    toolSearch: '',
    globalSearch: '',
    noteMode: 'notes',
    noteEditingId: null,
    listActivityType: 'all',
    deferredExpanded: false,
    timer: JSON.parse(localStorage.getItem('paralife_focus_timer') || 'null') || {
        running: false,
        startedAt: null,
        elapsed: 0,
        type: '',
        id: null
    },
};

const QUADS = {
    Q1: {
        label: 'Kerjakan',
        sub: 'Penting & mendesak'
    },
    Q2: {
        label: 'Jadwalkan',
        sub: 'Penting, tidak mendesak'
    },
    Q3: {
        label: 'Delegasikan',
        sub: 'Mendesak, kurang penting'
    },
    Q4: {
        label: 'Minimalkan',
        sub: 'Tidak penting & tidak mendesak'
    },
};
const ACTIVITY_TYPES = {
    unknown_task: 'Unknown Task',
    general_task: 'General Task',
    product_update: 'Product Update',
    internal_meeting: 'Internal Meeting',
    principal_meeting: 'Principal Meeting',
    customer_meeting: 'Customer Meeting',
    event: 'Event',
    training: 'Training',
    sizing: 'Sizing',
    poc: 'POC',
    administration: 'Administration',
    other: 'Other'
};
const STATUS = {
    todo: 'Belum',
    doing: 'Berjalan',
    pending: 'Pending',
    done: 'Selesai',
    active: 'Aktif',
    archived: 'Arsip'
};
const DAY_OPTIONS = [
    ['1', 'Sen'],
    ['2', 'Sel'],
    ['3', 'Rab'],
    ['4', 'Kam'],
    ['5', 'Jum'],
    ['6', 'Sab'],
    ['0', 'Min']
];

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const esc = (value = '') => String(value).replace(/[&<>'"]/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    "'": '&#39;',
    '"': '&quot;'
} [c]));
const dateISO = date => {
    const d = new Date(date);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 10);
};
const today = () => dateISO(new Date());
const fmtDate = value => value ? new Date(`${value}T00:00:00`).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
}) : '-';
const fmtBytes = value => value < 1024 ? `${value} B` : value < 1048576 ? `${(value/1024).toFixed(1)} KB` : `${(value/1048576).toFixed(1)} MB`;
const fmtMinutes = value => !value ? '-' : value < 60 ? `${value}m` : `${Math.floor(value/60)}j${value%60 ? ` ${value%60}m`:''}`;
const timeRangeLabel = item => item?.timebox_start ? `${item.timebox_start}${item.timebox_end ? ` - ${item.timebox_end}` : ''}` : '--:--';
const toLocalDate = value => new Date(`${value}T00:00:00`);
const addDateDays = (value, days) => {
    const d = toLocalDate(value);
    d.setDate(d.getDate() + days);
    return dateISO(d);
};

async function api(url, options = {}) {
    const opts = {
        ...options,
        headers: {
            ...(options.headers || {})
        }
    };
    const method = (opts.method || 'GET').toUpperCase();
    if (!['GET', 'HEAD'].includes(method)) opts.headers['X-CSRF-Token'] = state.csrf;
    if (opts.body && !(opts.body instanceof FormData) && typeof opts.body !== 'string') {
        opts.headers['Content-Type'] = 'application/json';
        opts.body = JSON.stringify(opts.body);
    }
    const response = await fetch(url, opts);
    if (response.status === 401) {
        location.href = '/login';
        throw new Error('Sesi berakhir');
    }
    const type = response.headers.get('content-type') || '';
    const payload = type.includes('application/json') ? await response.json() : await response.text();
    if (!response.ok) throw new Error(payload.detail || payload || `HTTP ${response.status}`);
    return payload;
}

function toast(message, type = 'ok') {
    const item = document.createElement('div');
    item.className = `toast ${type==='error'?'error':''}`;
    item.textContent = message;
    $('#toastWrap').appendChild(item);
    setTimeout(() => item.remove(), 3200);
}

function modal(title, html) {
    $('#modalTitle').textContent = title;
    $('#modalBody').innerHTML = html;
    initCustomSelects($('#modalBody'));
    
    // Inject Premium Flatpickr
    if (typeof flatpickr !== 'undefined') {
        flatpickr($('#modalBody').querySelectorAll('input[type="time"]'), {
            enableTime: true,
            noCalendar: true,
            dateFormat: "H:i",
            time_24hr: true,
            disableMobile: true
        });
        flatpickr($('#modalBody').querySelectorAll('input[type="date"]'), {
            dateFormat: "Y-m-d",
            disableMobile: true
        });
    }
    
    $('#modalRoot').classList.add('open');
    $('#modalRoot').setAttribute('aria-hidden', 'false');
}

function closeModal() {
    $('#modalRoot').classList.remove('open');
    $('#modalRoot').setAttribute('aria-hidden', 'true');
    $('#modalBody').innerHTML = '';
}

async function reload() {

    const savedMode = localStorage.getItem('paralife_mode') || 'light';
    document.documentElement.setAttribute('data-mode', savedMode);
    state.data = await api('/api/bootstrap');
    state.csrf = state.data.csrf_token;
    if (!state.selectedNoteId && state.data.notes.length) state.selectedNoteId = state.data.notes[0].id;
    if (!state._landed && window.matchMedia('(max-width: 760px)').matches) state.section = 'search';
    state._landed = true;
    render();
}

function moduleProjects(module) {
    return state.data.projects.filter(p => p.module === module);
}

function moduleActivities(module) {
    return state.data.activities.filter(a => a.module === module);
}

function projectById(id) {
    return state.data.projects.find(p => p.id === Number(id));
}

function categoryName(id) {
    return state.data.categories.find(c => c.id === id)?.name || 'Tanpa kategori';
}

function categoryColor(id) {
    return state.data.categories.find(c => c.id === id)?.color || 'var(--accent-soft)';
}

function categoryBadge(id) {
    if (!id) return '';
    return `<span class="category-badge entity-category-badge"><i></i>${esc(categoryName(id))}</span>`;
}

function projectName(id) {
    return state.data.projects.find(p => p.id === id)?.name || 'Project';
}

function allItems(module) {
    const tasks = [];
    moduleProjects(module).forEach(project => project.tasks.forEach(task => tasks.push({
        ...task,
        entity_type: 'task',
        project_name: project.name,
        module,
        category_id: project.category_id
    })));
    const activities = moduleActivities(module).map(item => ({
        ...item,
        entity_type: 'activity',
        project_name: null
    }));
    return [...tasks, ...activities];
}

function activeItems(module) {
    return allItems(module).filter(item => !['done', 'archived'].includes(item.status));
}

function projectProgress(project) {
    if (!project.tasks.length) return 0;
    return Math.round(project.tasks.reduce((sum, t) => sum + (t.status === 'done' ? 100 : Number(t.progress || 0)), 0) / project.tasks.length);
}

function statusChip(value) {
    return `<span class="status-chip ${value==='archived'?'archived':value==='done'?'done':''}">${STATUS[value]||value}</span>`;
}

function entityLabel(type) {
    return type === 'project' ? 'Project' : type === 'task' ? 'Task' : type === 'activity' ? 'Activity' : 'Category';
}

function itemSearchText(item) {
    const dateText = value => value ? [value, fmtDate(value), value.replaceAll('-', '/'), value.split('-').reverse().join('/')].join(' ') : '';
    return [item.title, item.name, item.notes, item.outcome, item.project_name, categoryName(item.category_id), item.status, item.entity_type, dateText(item.timebox_date), dateText(item.deadline)].filter(Boolean).join(' ').toLowerCase();
}

function itemVisibleInList(item) {
    const query = state.listSearch.trim().toLowerCase();
    const status = state.listStatus;
    const kind = state.listKind;
    const activityType = state.listActivityType || 'all';
    const date = state.listDate;
    
    const statusOk = status === 'all' || (status === 'active' ? item.status !== 'done' && item.status !== 'archived' : item.status === status);
    const kindOk = kind === 'all' || item.entity_type === kind;
    const activityOk = activityType === 'all' || item.activity_type === activityType;
    const dateOk = !date || item.timebox_date === date || (item.entity_type === 'project' && item.deadline === date);
    
    return statusOk && kindOk && activityOk && dateOk && (!query || itemSearchText(item).includes(query));
}

function projectVisibleInList(project) {
    const query = state.listSearch.trim().toLowerCase();
    const status = state.listStatus;
    const kind = state.listKind;
    const own = {
        ...project,
        entity_type: 'project',
        title: project.name
    };
    const taskMatches = project.tasks.some(t => itemVisibleInList({
        ...t,
        entity_type: 'task',
        project_name: project.name,
        module: project.module,
        category_id: project.category_id
    }));
    const statusOk = status === 'all' || (status === 'active' ? project.status !== 'done' && project.status !== 'archived' : project.status === status);
    const kindOk = kind === 'all' || kind === 'project' || taskMatches;
    return (statusOk && kindOk && (!query || itemSearchText(own).includes(query))) || taskMatches;
}

function minutesBetween(start, end) {
    if (!start || !end || end <= start) return 0;
    const [sh, sm] = start.split(':').map(Number), [eh, em] = end.split(':').map(Number);
    return Math.max(0, (eh * 60 + em) - (sh * 60 + sm));
}

function periodRange(period) {
    const now = new Date(),
        start = new Date(now),
        end = new Date(now);
    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);
    if (period === 'week') {
        const day = (start.getDay() + 6) % 7;
        start.setDate(start.getDate() - day);
        end.setTime(start.getTime());
        end.setDate(start.getDate() + 6);
        end.setHours(23, 59, 59, 999);
    }
    if (period === 'month') {
        start.setDate(1);
        end.setMonth(start.getMonth() + 1, 0);
        end.setHours(23, 59, 59, 999);
    }
    return {
        start: dateISO(start),
        end: dateISO(end)
    };
}

function productiveTotals(module, period = state.summaryPeriod) {
    const range = periodRange(period);
    const items = allItems(module).filter(i => i.timebox_date && i.timebox_date >= range.start && i.timebox_date <= range.end && i.status !== 'archived');
    return {
        estimate: items.reduce((sum, i) => sum + Number(i.estimate_minutes || minutesBetween(i.timebox_start, i.timebox_end) || 0), 0),
        actual: items.filter(i => ['doing', 'done'].includes(i.status)).reduce((sum, i) => sum + Number(i.actual_minutes || 0), 0),
        scheduled: items.length,
        done: items.filter(i => i.status === 'done').length,
    };
}

function render() {
    document.documentElement.dataset.theme = ['workspace', 'worknowledge', 'tools', 'command', 'focus', 'search', 'capture'].includes(state.section) ? 'workspace' : ['ardspace', 'areas'].includes(state.section) ? 'ardspace' : state.section === 'ardnotes' ? 'ardnotes' : 'ai';
    $$('.side-link').forEach(btn => btn.classList.toggle('active', btn.dataset.section === state.section));
    $$('.mobile-nav button').forEach(btn => btn.classList.toggle('active', btn.dataset.mobileSection === state.section));
    const titles = {
        search: ['Search', 'Cari cepat lintas work, personal, knowledge, notes, dan archive.'],
        capture: ['Capture', 'Input cepat dari teks, file markdown, atau voice.'],
        command: ['Command Day', 'Jadwal harian, load, routine, dan keputusan eksekusi.'],
        focus: ['Focus Timer', 'Timer kerja untuk timebox dan realisasi per sesi.'],
        areas: ['Area, Playbook & Routine', 'Workspace standard dan personal routine.'],
        workspace: ['Workspace', 'Pekerjaan profesional, project, activity, dan timebox.'],
        worknowledge: ['Worknowledge', 'Deck, datasheet, dan file kerja harian yang bisa dicari.'],
        ardspace: ['Ardspace', 'Aktivitas personal, kuliah, lab, dan routine.'],
        ardnotes: ['Ardnotes', 'Notes dan Blog draft internal.'],
        tools: ['Tools', 'Shortcut pribadi untuk akses cepat.'],
        ai: ['AI Agent', 'Konfigurasi DeepSeek direct agent.'],
        backup: ['Backup', 'Cadangkan SQLite, uploads, dan data JSON.'],
        settings: ['Settings', 'Konfigurasi aplikasi, AI, dan preferensi tema.']
    };
    $('#pageTitle').textContent = titles[state.section][0];
    $('#pageSubtitle').textContent = titles[state.section][1];
    document.title = titles[state.section][0] + ' - Paralife AI';
    renderTabs();
    renderTopActions();
    renderContent();
}

function renderTabs() {
    const tabs = $('#tabs');
    if (['workspace', 'ardspace'].includes(state.section)) {
        const items = [
            ['overview', 'Ringkasan'],
            ['list', 'Daftar'],
            ['matrix', 'Eisenhower'],
            ['timebox', 'Timebox']
        ];
        // report tab removed
        tabs.innerHTML = items.map(([id, label]) => `<button class="tab ${state.view===id?'active':''}" data-view="${id}">${label}</button>`).join('');
    } else tabs.innerHTML = '';
}

function renderTopActions() {
    const root = $('#topActions');
    const plan = '<button class="btn" data-action="open-ai-plan">Plan Day</button>';
    let html = '';
    if (state.section === 'command') html = `${plan}<button class="btn primary" data-section="focus">Focus Timer</button>`;
    else if (state.section === 'focus') html = '<button class="btn" data-action="reset-focus">Reset Timer</button><button class="btn primary" data-action="complete-focus">Done</button>';
    else if (state.section === 'areas') html = '<button class="btn" data-action="new-area">Area</button><button class="btn primary" data-action="new-playbook">Playbook</button><button class="btn primary" data-action="new-routine">Routine</button>';
    else if (state.section === 'workspace') html = `${plan}<button class="btn" data-action="new-category">Kategori</button><button class="btn primary" data-action="new-project">Project</button><button class="btn primary" data-action="new-activity">Activity</button>`;
    else if (state.section === 'ardspace') html = `${plan}<button class="btn primary" data-action="new-project">Project</button><button class="btn primary" data-action="new-activity">Activity</button>`;
    else if (state.section === 'ardnotes') html = `${plan}<button class="btn" data-action="new-note">Note</button><button class="btn primary" data-action="new-blog-note">Blog</button>`;
    else if (state.section === 'worknowledge') html = `${plan}<button class="btn primary" data-action="new-asset">Asset</button>`;
    else if (state.section === 'tools') html = `${plan}<button class="btn primary" data-action="new-tool">Tool</button>`;
    else if (state.section === 'backup') html = plan;
    
    root.innerHTML = html;
    root.classList.remove('show'); // reset dropdown state

    const toggleBtn = $('#mobileActionsToggle');
    if (toggleBtn) {
        if (html === '') toggleBtn.style.display = 'none';
        else toggleBtn.style.display = 'flex';
    }
}

function addDays(value, days) {
    const d = new Date(`${value}T00:00:00`);
    d.setDate(d.getDate() + days);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 10);
}

function isOverdue(item) {
    return item.timebox_date && item.timebox_date < today() && !['done', 'archived'].includes(item.status);
}

function renderContent() {
    if (!state.data) return;
    if (['workspace', 'ardspace'].includes(state.section)) {
        if (state.view === 'overview') renderOverview();
        else if (state.view === 'list') renderList();
        else if (state.view === 'matrix') renderMatrix();
        else if (state.view === 'report' && state.section === 'workspace') renderReporting();
        else renderTimebox();
    } else if (state.section === 'search') renderGlobalSearch();
    else if (state.section === 'capture') renderQuickCapture();
    else if (state.section === 'ardnotes') renderNotes();
    else if (state.section === 'worknowledge') renderWorknowledge();
    else if (state.section === 'settings') renderSettings();
    else if (state.section === 'command') renderCommandDay();
    else if (state.section === 'focus') renderFocusTimer();
    else if (state.section === 'areas') renderAreas();
    else if (state.section === 'tools') renderTools();
    else if (state.section === 'ai') renderAI();
    else renderBackup();
}

function globalSearchText(result) {
    const item = result.item;
    if (result.kind === 'asset') return assetSearchText(item);
    if (result.kind === 'note') return [item.title, item.content, item.keywords, item.entry_type, item.status, fmtDate(item.note_date), item.note_date].filter(Boolean).join(' ').toLowerCase();
    return itemSearchText(item);
}

function collectSearchResults() {
    const work = [...moduleProjects('workspace').map(p => ({
        group: 'Work',
        kind: 'project',
        item: p
    })), ...allItems('workspace').map(i => ({
        group: String(categoryName(i.category_id)).toLowerCase() === 'notion archive' ? 'Archive' : 'Work',
        kind: i.entity_type,
        item: i
    }))];
    const personal = [...moduleProjects('ardspace').map(p => ({
        group: 'Personal',
        kind: 'project',
        item: p
    })), ...allItems('ardspace').map(i => ({
        group: 'Personal',
        kind: i.entity_type,
        item: i
    }))];
    const knowledge = (state.data.work_assets || []).map(item => ({
        group: 'Knowledge',
        kind: 'asset',
        item
    }));
    const notes = (state.data.notes || []).map(item => ({
        group: 'Notes',
        kind: 'note',
        item
    }));
    const q = state.globalSearch.trim().toLowerCase();
    return [...work, ...personal, ...knowledge, ...notes].filter(r => !q || globalSearchText(r).includes(q));
}

function searchCard(result) {
    const item = result.item;
    const title = item.title || item.name;
    const date = item.timebox_date || item.deadline || item.note_date || item.created_at?.slice?.(0, 10) || '';
    const meta = result.kind === 'asset' ?
        `${esc(ASSET_TYPES[item.asset_type]||item.asset_type)} - ${esc(item.status)}` :
        result.kind === 'note' ?
        `${item.entry_type==='draft_blog'?'Blog':'Note'} - ${esc(item.status)}` :
        `${entityLabel(result.kind)} - ${esc(item.module||item.status||'')}`;
    return `<button class="search-card" data-action="open-detail" data-kind="${result.kind}" data-id="${item.id}"><strong>${esc(title)}</strong><span>${meta}</span><small>${date?fmtDate(date):esc(result.group)}</small></button>`;
}

function renderGlobalSearch() {
    const results = collectSearchResults();
    const groups = ['Work', 'Personal', 'Knowledge', 'Notes', 'Archive'];
    $('#content').innerHTML = `<section class="mobile-search-shell"><div class="field search-hero"><label>Global Search</label><input id="globalSearch" value="${esc(state.globalSearch)}" placeholder="Cari task, tanggal, notes, deck, datasheet, archive..."></div>${groups.map(group=>{const items=results.filter(r=>r.group===group);return `<section class="search-group"><div class="section-head"><h3>${group}</h3><span class="status-chip">${items.length}</span></div>${items.length?`<div class="search-grid">${items.slice(0,50).map(searchCard).join('')}</div>`:'<div class="empty">Tidak ada hasil.</div>'}</section>`}).join('')}</section>`;
}

function detailMeta(result) {
    const item = result.item;
    if (result.kind === 'asset') return `<div class="meta"><span>${esc(ASSET_TYPES[item.asset_type]||item.asset_type)}</span><span>${esc(item.status)}</span>${item.tags?`<span>${esc(item.tags)}</span>`:''}</div>`;
    if (result.kind === 'note') return `<div class="meta"><span>${item.entry_type==='draft_blog'?'Blog':'Note'}</span><span>${esc(item.status)}</span><span>${fmtDate(item.note_date)}</span></div>`;
    return `<div class="meta"><span>${entityLabel(result.kind)}</span>${item.category_id?`<span>${esc(categoryName(item.category_id))}</span>`:''}${item.project_name?`<span>${esc(item.project_name)}</span>`:''}${item.timebox_date?`<span>${fmtDate(item.timebox_date)} ${esc(item.timebox_start||'')}</span>`:''}<span>${esc(STATUS[item.status]||item.status)}</span></div>`;
}
async function openReadDetail(kind, id) {
    const result = collectSearchResults().find(r => r.kind === kind && Number(r.item.id) === Number(id));
    if (!result) {
        toast('Item tidak ditemukan', 'error');
        return
    }
    const item = result.item,
        title = item.title || item.name;
    modal(title, `<div class="mobile-detail"><div class="detail-title"><h2>${esc(title)}</h2>${detailMeta(result)}</div><div class="loading">Memuat detail...</div></div>`);
    try {
        let body = '';
        if (kind === 'activity') {
            const preview = await api(`/api/activities/${id}/preview`);
            body = `<div class="activity-preview">${preview.notes_html||'<div class="empty">Tidak ada notes.</div>'}${preview.outcome_html?`<h3>Outcome</h3>${preview.outcome_html}`:''}</div>`;
        } else if (kind === 'note') {
            const preview = await api(`/api/notes/${id}/preview`);
            body = `<div class="activity-preview">${preview.content_html||'<div class="empty">Tidak ada content.</div>'}</div>`;
        } else if (kind === 'asset') {
            body = `<p class="muted">${esc(item.description||'Tidak ada deskripsi.')}</p><div class="actions">${item.previewable?`<a class="btn" href="${item.preview_url}" target="_blank">Preview</a>`:''}<a class="btn" href="${item.download_url}">Download</a><button class="btn" data-action="edit-asset" data-id="${item.id}">Edit</button></div>`;
        } else if (kind === 'project') {
            body = `<p class="muted">${esc(item.description||'Tidak ada deskripsi.')}</p><div class="list">${(item.tasks||[]).slice(0,10).map(t=>workRow({...t,entity_type:'task',project_name:item.name,module:item.module,category_id:item.category_id})).join('')}</div>`;
        } else {
            body = `<p class="muted">${esc(item.notes||'Tidak ada catatan.')}</p><div class="actions"><button class="btn" data-action="edit-${kind}" data-id="${item.id}">Edit</button><button class="btn" data-action="files" data-type="${kind}" data-id="${item.id}" data-title="${esc(title)}">Files</button></div>`;
        }
        $('#modalBody').innerHTML = `<div class="mobile-detail"><div class="detail-title"><h2>${esc(title)}</h2>${detailMeta(result)}</div>${body}</div>`;
    } catch (err) {
        $('#modalBody').innerHTML = `<div class="alert error">${esc(err.message)}</div>`
    }
}

function guessCaptureModule(text, target) {
    if (target === 'workspace' || target === 'ardspace') return target;
    const low = text.toLowerCase();
    return /(kuliah|mandarin|belajar|lab|routine|personal|gym|daily)/.test(low) ? 'ardspace' : 'workspace';
}
async function quickNote(text) {
    const title = text.split(/\n/).find(Boolean)?.slice(0, 70) || 'Quick Note';
    const note = await api('/api/notes', {
        method: 'POST',
        body: {
            category_id: null,
            entry_type: 'journal',
            title,
            slug: '',
            content: text,
            keywords: '',
            status: 'draft',
            visibility: 'internal',
            note_date: today()
        }
    });
    state.noteMode = 'notes';
    state.selectedNoteId = note.id;
    return note;
}

function renderQuickCapture() {
    const canVoice = Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
    $('#content').innerHTML = `<section class="card quick-capture-card"><form id="quickCaptureForm" class="form-grid"><div class="field span2"><label>Capture text</label><textarea name="text" class="quick-capture-text" placeholder="Tulis cepat: follow up customer besok, catatan meeting, ide blog, atau brain dump..."></textarea></div><div class="field"><label>Target</label><select name="target"><option value="auto">Auto</option><option value="workspace">Workspace</option><option value="ardspace">Ardspace</option><option value="notes">Notes</option></select></div><div class="field"><label>Import .txt / .md</label><input type="file" id="quickCaptureFile" accept=".txt,.md,text/plain,text/markdown"></div><div class="field span2"><div class="actions"><button class="btn primary">AI Capture</button><button type="button" class="btn" data-action="quick-voice" ${canVoice?'':'disabled'}>Voice</button></div></div></form><div id="quickCaptureOutput" class="quick-capture-output"><div class="empty">Hasil capture akan muncul di sini sebelum commit.</div></div></section>`;
    bindQuickCapture();
}

function bindQuickCapture() {
    const form = $('#quickCaptureForm'),
        file = $('#quickCaptureFile');
    if (file) file.onchange = async e => {
        const chosen = e.target.files?.[0];
        if (chosen) form.elements.text.value = await chosen.text()
    };
    form.onsubmit = async e => {
        e.preventDefault();
        const f = new FormData(form),
            text = String(f.get('text') || '').trim(),
            target = f.get('target');
        if (!text) {
            toast('Capture text masih kosong', 'error');
            return
        }
        $('#quickCaptureOutput').innerHTML = '<div class="loading">Memproses capture...</div>';
        try {
            if (target === 'notes') {
                await quickNote(text);
                toast('Note cepat dibuat');
                await reload();
                state.section = 'ardnotes';
                state.noteMode = 'notes';
                state.selectedNoteId = null;
                state.noteEditingId = null;
                render();
                return
            }
            const module = guessCaptureModule(text, target);
            state.aiCaptureResult = await api('/api/ai/capture', {
                method: 'POST',
                body: {
                    text,
                    module
                }
            });
            $('#quickCaptureOutput').innerHTML = renderAIResult(state.aiCaptureResult, 'capture')
        } catch (err) {
            $('#quickCaptureOutput').innerHTML = `<div class="alert error">${esc(err.message)}</div>`
        }
    };
}

function renderOverview() {
    const module = state.section,
        items = allItems(module),
        projects = moduleProjects(module),
        day = today();
    const scheduled = items.filter(i => i.timebox_date === day && i.status !== 'done').sort((a, b) => (a.timebox_start || '').localeCompare(b.timebox_start || ''));
    const open = items.filter(i => !['done', 'archived'].includes(i.status));
    const doing = open.filter(i => i.status === 'doing');
    const done = items.filter(i => i.status === 'done');
    $('#content').innerHTML = `<div class="stats"><div class="stat"><b>${open.length}</b><span>Open item</span></div><div class="stat"><b>${doing.length}</b><span>Sedang berjalan</span></div><div class="stat"><b>${scheduled.length}</b><span>Timebox hari ini</span></div><div class="stat"><b>${done.length}</b><span>Selesai</span></div></div>
  <div class="grid2"><div class="card"><div class="section-head"><h3>Fokus hari ini</h3><button class="btn small" data-action="go-timebox">Buka Timebox</button></div>${scheduled.length?`<div class="list">${scheduled.slice(0,8).map(workRow).join('')}</div>`:'<div class="empty">Belum ada timebox hari ini.</div>'}</div>
  <div class="card"><h3>Project aktif</h3>${projects.filter(p=>p.status==='active').length?projects.filter(p=>p.status==='active').slice(0,8).map(p=>`<div class="row-card"><div class="grow"><strong>${esc(p.name)}</strong><div class="meta">${p.tasks.length} task - ${projectProgress(p)}%</div></div><div class="progress"><i style="width:${projectProgress(p)}%"></i></div></div>`).join(''):'<div class="empty">Belum ada project aktif.</div>'}</div></div>`;
}

function workRow(item) {
    const kind = item.entity_type === 'task' ? `TASK - ${esc(item.project_name)}` : `${esc(ACTIVITY_TYPES[item.activity_type]||'ACTIVITY')}`;
    return `<div class="row-card"><span class="badge ${item.quadrant.toLowerCase()}">${item.quadrant}</span><div class="grow"><strong>${esc(item.title)}</strong><div class="meta"><span>${kind}</span>${item.timebox_date?`<span>${fmtDate(item.timebox_date)} ${esc(item.timebox_start||'')}</span>`:''}<span>${STATUS[item.status]||item.status}</span></div></div><div class="actions"><button class="btn small" data-action="edit-${item.entity_type}" data-id="${item.id}">Edit</button><button class="btn small" data-action="files" data-type="${item.entity_type}" data-id="${item.id}" data-title="${esc(item.title)}">Files</button><button class="btn small danger" data-action="delete-${item.entity_type}" data-id="${item.id}">Hapus</button></div></div>`;
}


function listToolbar() {
    return `<div class="toolbar list-toolbar" style="display:flex; flex-wrap:wrap; gap:10px; align-items:center; background:var(--surface); padding:10px; border-radius:var(--radius); border:1px solid var(--border); margin-bottom:15px;">
        <div class="search-pill" style="flex:1; min-width:200px; display:flex; align-items:center; gap:8px; background:var(--surface2); padding:4px 12px; border-radius:30px;">
            <span style="opacity:0.5; font-size:14px;">🔍</span>
            <input id="listSearch" value="${esc(state.listSearch)}" placeholder="Search..." style="border:none; background:transparent; outline:none; flex:1; font-size:14px; color:var(--text);">
        </div>
        <input type="date" id="listDate" value="${state.listDate || ''}" class="btn small" style="background:var(--surface2); border:none; border-radius:20px; padding:6px 14px;">
        <select id="listStatus" class="btn small" style="background:var(--surface2); border:none; border-radius:20px; padding:6px 14px;">
            <option value="active" ${state.listStatus==='active'?'selected':''}>Aktif</option>
            <option value="done" ${state.listStatus==='done'?'selected':''}>Selesai/Histori</option>
            <option value="archived" ${state.listStatus==='archived'?'selected':''}>Arsip</option>
            <option value="all" ${state.listStatus==='all'?'selected':''}>Semua Status</option>
        </select>
        <select id="listKind" class="btn small" style="background:var(--surface2); border:none; border-radius:20px; padding:6px 14px;">
            <option value="all" ${state.listKind==='all'?'selected':''}>Semua Tipe</option>
            <option value="project" ${state.listKind==='project'?'selected':''}>Project</option>
            <option value="task" ${state.listKind==='task'?'selected':''}>Task</option>
            <option value="activity" ${state.listKind==='activity'?'selected':''}>Activity</option>
        </select>
        <select id="listActivityType" class="btn small" style="background:var(--surface2); border:none; border-radius:20px; padding:6px 14px;">
            <option value="all" ${state.listActivityType==='all'?'selected':''}>Semua Activity</option>
            ${Object.entries(ACTIVITY_TYPES).map(([id,label])=>`<option value="${id}" ${state.listActivityType===id?'selected':''}>${label}</option>`).join('')}
        </select>
    </div>`;
}

function renderList() {
    const module = state.section,
        projects = moduleProjects(module),
        activities = moduleActivities(module);

    let html = listToolbar();

    // Advanced search logic preserving hierarchy
    const filteredProjects = projects.map(p => {
        const matchingTasks = p.tasks.map(t => ({...t, entity_type: 'task', project_name: p.name, module: p.module, category_id: p.category_id})).filter(itemVisibleInList);
        const own = { ...p, entity_type: 'project', title: p.name };
        const projectMatches = itemSearchText(own).includes(state.listSearch.trim().toLowerCase()) && (state.listKind === 'all' || state.listKind === 'project') && (state.listStatus === 'all' || (state.listStatus === 'active' ? p.status !== 'done' && p.status !== 'archived' : p.status === state.listStatus)) && (!state.listDate || p.deadline === state.listDate);
        if (projectMatches || matchingTasks.length > 0) {
            return { ...p, filteredTasks: matchingTasks, projectMatches };
        }
        return null;
    }).filter(Boolean);

    const filteredActivities = activities.map(a => ({...a, entity_type: 'activity'})).filter(itemVisibleInList);

    if (filteredProjects.length === 0 && filteredActivities.length === 0) {
        html += '<div class="empty">Tidak ada data yang cocok dengan pencarian / filter saat ini.</div>';
    } else {
        html += `<div style="display:flex; flex-direction:column; gap:20px;">`;
        if (filteredProjects.length) {
            html += `<section class="card"><h3 class="subsection-title">Projects</h3>${renderProjects(filteredProjects)}</section>`;
        }
        if (filteredActivities.length) {
            html += `<section class="card"><h3 class="subsection-title">Standalone Activities</h3><div class="list">${filteredActivities.map(workRow).join('')}</div></section>`;
        }
        html += `</div>`;
    }

    $('#content').innerHTML = html;
}

function renderProjects(projects) {
    if (!projects.length) return '<div class="empty">Belum ada project.</div>';
    return projects.map(p => `<div class="project"><div class="project-head"><div class="grow"><strong>${esc(p.name)}</strong><div class="meta"><span>${STATUS[p.status]||p.status}</span><span>${p.deadline?`Due ${fmtDate(p.deadline)}`:'Tanpa deadline'}</span><span>${p.tasks.length} task</span></div></div><div class="progress"><i style="width:${projectProgress(p)}%"></i></div><div class="actions"><button class="btn small" data-action="new-task" data-project="${p.id}">+ Task</button><button class="btn small" data-action="edit-project" data-id="${p.id}">Edit</button><button class="btn small" data-action="files" data-type="project" data-id="${p.id}" data-title="${esc(p.name)}">Files</button><button class="btn small danger" data-action="delete-project" data-id="${p.id}">Hapus</button></div></div><div class="project-body">${p.tasks.length?`<div class="list">${p.tasks.map(t=>workRow({...t,entity_type:'task',project_name:p.name})).join('')}</div>`:'<div class="empty">Belum ada task.</div>'}</div></div>`).join('');
}

function renderMatrix() {
    const items = activeItems(state.section);
    const filter = state.matrixFilter || 'today';
    const t = today();
    
    let filteredItems = items;
    if (filter === 'today') {
        filteredItems = items.filter(i => i.timebox_date === t || isOverdue(i));
    } else if (filter === 'week') {
        const d = new Date();
        const day = d.getDay() || 7; 
        const d2 = new Date(d);
        d2.setDate(d.getDate() + (7 - day));
        const endOfWeek = dateISO(d2);
        filteredItems = items.filter(i => (i.timebox_date && i.timebox_date <= endOfWeek) || isOverdue(i));
    } else if (filter === 'month') {
        const d = new Date();
        const d2 = new Date(d.getFullYear(), d.getMonth() + 1, 0);
        const endOfMonth = dateISO(d2);
        filteredItems = items.filter(i => (i.timebox_date && i.timebox_date <= endOfMonth) || isOverdue(i));
    }

    const filterHtml = `<div class="matrix-filter" style="display:flex; justify-content:flex-end; margin-bottom:12px;">
        <select onchange="state.matrixFilter=this.value; renderMatrix()" class="btn small" style="padding:4px 10px; font-weight:600; cursor:pointer; background:var(--surface2);">
            <option value="today" ${filter==='today'?'selected':''}>Hari ini (Default)</option>
            <option value="week" ${filter==='week'?'selected':''}>Minggu ini</option>
            <option value="month" ${filter==='month'?'selected':''}>Bulan ini</option>
            <option value="all" ${filter==='all'?'selected':''}>Semua Jadwal</option>
        </select>
    </div>`;

    $('#content').innerHTML = filterHtml + `<div class="matrix">${Object.entries(QUADS).map(([id,q])=>{const list=filteredItems.filter(i=>i.quadrant===id);return `<section class="quad" style="--qc:${id==='Q1'?'#e5484d':id==='Q2'?'#2da8a0':id==='Q3'?'#d89a3c':'#8b93a6'}"><div class="section-head"><div><h3>${q.label}</h3><small>${q.sub}</small></div><b>${list.length}</b></div><div class="list matrix-list">${list.length?list.map(matrixRow).join(''):'<div class="empty">Kosong</div>'}</div></section>`}).join('')}</div>`;
}

function matrixRow(item) {
    const isTask = item.entity_type === 'task';
    const overdue = isOverdue(item);
    const title = esc(item.title);
    const kind = isTask ? 'Task' : esc(ACTIVITY_TYPES[item.activity_type] || 'Activity');
    const project = isTask && item.project_name ? `<span>${esc(item.project_name)}</span>` : '';
    const date = item.timebox_date ? `<span>${fmtDate(item.timebox_date)}${item.timebox_start?` ${esc(item.timebox_start)}`:''}</span>` : '';
    const statusStr = item.status ? `<span style="border:1px solid currentColor; padding:0 4px; border-radius:4px; opacity:0.8; font-weight:600; font-size:0.75rem;">${STATUS[item.status] || item.status}</span>` : '';
    return `<div class="matrix-item ${overdue?'overdue':''}"><div class="matrix-main"><strong>${title}</strong><div class="meta">${statusStr}<span class="entity-mini ${item.entity_type}">${kind}</span>${project}${date}${overdue?'<span class="status-chip overdue-chip">Overdue</span>':''}</div></div><div class="actions"><button class="btn small" data-action="edit-${item.entity_type}" data-id="${item.id}">Edit</button></div></div>`;
}

function renderTimebox() {
    const dateValue = state.timeboxDate || today();
    state.timeboxDate = dateValue;
    const items = activeItems(state.section).filter(i => i.timebox_date === dateValue).sort((a, b) => (a.timebox_start || '').localeCompare(b.timebox_start || ''));
    $('#content').innerHTML = `<div class="section-head"><div class="field" style="max-width:210px"><label>Tanggal</label><input type="date" id="timeboxDate" value="${dateValue}"></div><button class="btn" data-action="today">Hari ini</button></div><div class="timeline">${items.length?items.map(i=>`<div class="time-row"><div class="time">${esc(i.timebox_start||'--:--')}<br>${esc(i.timebox_end||'')}</div>${workRow(i)}</div>`).join(''):'<div class="empty">Tidak ada jadwal pada tanggal ini.</div>'}</div>`;
}

function categoryOptions(selected = '') {
    return state.data.categories.filter(c => c.module === 'workspace').map(c => `<option value="${c.id}" ${Number(selected)===c.id?'selected':''}>${esc(c.name)}</option>`).join('');
}

function projectOptions(module, selected = '') {
    return moduleProjects(module).map(p => `<option value="${p.id}" ${Number(selected)===p.id?'selected':''}>${esc(p.name)}</option>`).join('');
}

function quadrantOptions(selected = 'Q2') {
    return Object.entries(QUADS).map(([id, q]) => `<option value="${id}" ${selected===id?'selected':''}>${id} - ${q.label}</option>`).join('');
}

function statusOptions(selected = 'todo') {
    return [
        ['todo', 'Belum'],
        ['doing', 'Berjalan'],
        ['pending', 'Pending'],
        ['done', 'Selesai'],
        ['archived', 'Arsip']
    ].map(([id, label]) => `<option value="${id}" ${selected===id?'selected':''}>${label}</option>`).join('');
}

function categoryForm(item = null) {
    modal(item ? 'Edit kategori' : 'Kategori baru', `<form id="entityForm"><div class="form-grid"><div class="field span2"><label>Nama</label><input name="name" required value="${esc(item?.name||'')}"></div><div class="field"><label>Warna kategori</label><input type="color" name="color" value="${esc(item?.color||'#6C9CFF')}"></div><div class="field"><label>Preview</label><div class="category-preview" id="categoryColorPreview" style="--cat:${esc(item?.color||'#6C9CFF')}"><i></i><span>${esc(item?.name||'Kategori')}</span></div></div></div><div class="modal-actions"><button type="button" class="btn" data-close-modal>Batal</button><button class="btn primary">Simpan</button></div></form>`);
    $('#entityForm [name="color"]').oninput = e => $('#categoryColorPreview').style.setProperty('--cat', e.target.value);
    $('#entityForm [name="name"]').oninput = e => $('#categoryColorPreview span').textContent = e.target.value || 'Kategori';
    
    const notesField = $('#activityNotesField');
    if (notesField) {
        notesField.onpaste = async e => {
            const items = [...(e.clipboardData?.items || [])];
            const image = items.find(i => i.kind === 'file' && i.type.startsWith('image/'));
            if (!image) return;
            e.preventDefault();
            const blob = image.getAsFile();
            if (!blob) return;
            const ext = (blob.type.split('/')[1] || 'png').replace('jpeg', 'jpg');
            const stamp = new Date().toISOString().replace(/[:.]/g, '-');
            const file = new File([blob], `screenshot-${stamp}.${ext}`, { type: blob.type || 'image/png' });
            
            const form = new FormData();
            form.append('entity_type', 'work_item');
            form.append('entity_id', item?.id || '');
            form.append('file', file);
            
            try {
                toast('Mengupload screenshot...');
                const att = await api('/api/attachments', { method: 'POST', body: form });
                insertMarkdownAtCursor(notesField, `![${att.original_name}](${att.preview_url})`);
                toast('Screenshot berhasil disisipkan');
            } catch (err) {
                toast(err.message, 'error');
            }
        };
    }

    $('#entityForm').onsubmit = async e => {
        e.preventDefault();
        const f = new FormData(e.target),
            body = {
                module: 'workspace',
                name: f.get('name'),
                color: f.get('color')
            };
        try {
            await api(item ? `/api/categories/${item.id}` : '/api/categories', {
                method: item ? 'PUT' : 'POST',
                body
            });
            closeModal();
            toast('Kategori tersimpan');
            await reload()
        } catch (err) {
            toast(err.message, 'error')
        }
    };
}

function projectForm(item = null) {
    const module = state.section,
        isWs = module === 'workspace';
    modal(item ? 'Edit project' : 'Project baru', `<form id="entityForm"><div class="form-grid"><div class="field span2"><label>Nama project</label><input name="name" required value="${esc(item?.name||'')}"></div>${isWs?`<div class="field"><label>Kategori</label><select name="category_id" required><option value="">Pilih kategori</option>${categoryOptions(item?.category_id)}</select></div>`:''}<div class="field"><label>Status</label><select name="status"><option value="active" ${item?.status==='active'?'selected':''}>Aktif</option><option value="done" ${item?.status==='done'?'selected':''}>Selesai</option><option value="archived" ${item?.status==='archived'?'selected':''}>Arsip</option></select></div><div class="field"><label>Deadline</label><input type="date" name="deadline" value="${item?.deadline||''}"></div><div class="field span2"><label>Deskripsi</label><textarea name="description">${esc(item?.description||'')}</textarea></div></div><div class="modal-actions"><button type="button" class="btn" data-close-modal>Batal</button><button class="btn primary">Simpan</button></div></form>`);
    
    const notesField = $('#activityNotesField');
    if (notesField) {
        notesField.onpaste = async e => {
            const items = [...(e.clipboardData?.items || [])];
            const image = items.find(i => i.kind === 'file' && i.type.startsWith('image/'));
            if (!image) return;
            e.preventDefault();
            const blob = image.getAsFile();
            if (!blob) return;
            const ext = (blob.type.split('/')[1] || 'png').replace('jpeg', 'jpg');
            const stamp = new Date().toISOString().replace(/[:.]/g, '-');
            const file = new File([blob], `screenshot-${stamp}.${ext}`, { type: blob.type || 'image/png' });
            
            const form = new FormData();
            form.append('entity_type', 'work_item');
            form.append('entity_id', item?.id || '');
            form.append('file', file);
            
            try {
                toast('Mengupload screenshot...');
                const att = await api('/api/attachments', { method: 'POST', body: form });
                insertMarkdownAtCursor(notesField, `![${att.original_name}](${att.preview_url})`);
                toast('Screenshot berhasil disisipkan');
            } catch (err) {
                toast(err.message, 'error');
            }
        };
    }

    $('#entityForm').onsubmit = async e => {
        e.preventDefault();
        const f = new FormData(e.target),
            body = {
                module,
                category_id: isWs ? Number(f.get('category_id')) : null,
                name: f.get('name'),
                description: f.get('description'),
                deadline: f.get('deadline') || null,
                status: f.get('status')
            };
        try {
            await api(item ? `/api/projects/${item.id}` : '/api/projects', {
                method: item ? 'PUT' : 'POST',
                body
            });
            closeModal();
            toast('Project tersimpan');
            await reload()
        } catch (err) {
            toast(err.message, 'error')
        }
    };
}

function taskForm(item = null, projectId = null) {
    const selectedProject = item?.project_id || projectId || '';
    const selectedProjectRow = projectById(selectedProject);
    const module = item?.module || selectedProjectRow?.module || (['workspace', 'ardspace'].includes(state.section) ? state.section : 'workspace');
    modal(item ? 'Edit task' : 'Task baru', `<form id="entityForm"><div class="form-grid"><div class="field span2"><label>Judul</label><input name="title" required value="${esc(item?.title||'')}"></div><div class="field"><label>Activity Type</label><select name="activity_type">${Object.entries(ACTIVITY_TYPES).map(([k,v])=>`<option value="${k}" ${item?.activity_type===k||(!item&&k==='unknown_task')?'selected':''}>${v}</option>`).join('')}</select></div><div class="field"><label>Project</label><select name="project_id" required>${projectOptions(module,selectedProject)}</select></div><div class="field"><label>Kuadran</label><select name="quadrant">${quadrantOptions(item?.quadrant)}</select></div><div class="field"><label>Status</label><select name="status">${statusOptions(item?.status)}</select></div><div class="field"><label>Progress %</label><input type="number" min="0" max="100" name="progress" value="${item?.progress||0}"></div><div class="field"><label>Tanggal timebox</label><input type="date" name="timebox_date" value="${item?.timebox_date||''}"></div><div class="field"><label>Jam mulai</label><input type="time" name="timebox_start" value="${item?.timebox_start||''}"></div><div class="field"><label>Jam selesai</label><input type="time" name="timebox_end" value="${item?.timebox_end||''}"></div><div class="field"><label>Estimasi menit</label><input type="number" min="0" name="estimate_minutes" value="${item?.estimate_minutes||0}"></div><div class="field"><label>Aktual menit</label><input type="number" min="0" name="actual_minutes" value="${item?.actual_minutes||0}"></div><div class="field span2"><label>Catatan</label><textarea name="notes">${esc(item?.notes||'')}</textarea></div></div><div class="modal-actions"><button type="button" class="btn" data-close-modal>Batal</button><button class="btn primary">Simpan</button></div></form>`);
    
    const notesField = $('#activityNotesField');
    if (notesField) {
        notesField.onpaste = async e => {
            const items = [...(e.clipboardData?.items || [])];
            const image = items.find(i => i.kind === 'file' && i.type.startsWith('image/'));
            if (!image) return;
            e.preventDefault();
            const blob = image.getAsFile();
            if (!blob) return;
            const ext = (blob.type.split('/')[1] || 'png').replace('jpeg', 'jpg');
            const stamp = new Date().toISOString().replace(/[:.]/g, '-');
            const file = new File([blob], `screenshot-${stamp}.${ext}`, { type: blob.type || 'image/png' });
            
            const form = new FormData();
            form.append('entity_type', 'work_item');
            form.append('entity_id', item?.id || '');
            form.append('file', file);
            
            try {
                toast('Mengupload screenshot...');
                const att = await api('/api/attachments', { method: 'POST', body: form });
                insertMarkdownAtCursor(notesField, `![${att.original_name}](${att.preview_url})`);
                toast('Screenshot berhasil disisipkan');
            } catch (err) {
                toast(err.message, 'error');
            }
        };
    }

    $('#entityForm').onsubmit = async e => {
        e.preventDefault();
        const f = new FormData(e.target),
            body = {
                project_id: Number(f.get('project_id')),
                title: f.get('title'),
                notes: f.get('notes'),
                quadrant: f.get('quadrant'),
                status: f.get('status'),
                progress: Number(f.get('progress') || 0),
                timebox_date: f.get('timebox_date') || null,
                timebox_start: f.get('timebox_start') || null,
                timebox_end: f.get('timebox_end') || null,
                estimate_minutes: Number(f.get('estimate_minutes') || 0),
                actual_minutes: Number(f.get('actual_minutes') || 0)
            };
        try {
            await api(item ? `/api/tasks/${item.id}` : '/api/tasks', {
                method: item ? 'PUT' : 'POST',
                body
            });
            closeModal();
            toast('Task tersimpan');
            await reload()
        } catch (err) {
            toast(err.message, 'error')
        }
    };
}

function activityForm(item = null) {
    const module = item?.module || (['workspace', 'ardspace'].includes(state.section) ? state.section : 'workspace'),
        isWs = module === 'workspace';
    modal(item ? 'Edit activity' : 'Activity baru', `<form id="entityForm"><div class="form-grid"><div class="field span2"><label>Judul</label><input name="title" required value="${esc(item?.title||'')}"></div><div class="field"><label>Tipe activity</label><select name="activity_type">${Object.entries(ACTIVITY_TYPES).map(([id,label])=>`<option value="${id}" ${item?.activity_type===id?'selected':''}>${label}</option>`).join('')}</select></div>${isWs?`<div class="field"><label>Kategori</label><select name="category_id" required><option value="">Pilih kategori</option>${categoryOptions(item?.category_id)}</select></div>`:''}<div class="field"><label>Kuadran</label><select name="quadrant">${quadrantOptions(item?.quadrant)}</select></div><div class="field"><label>Status</label><select name="status">${statusOptions(item?.status)}</select></div><div class="field"><label>Tanggal timebox</label><input type="date" name="timebox_date" value="${item?.timebox_date||''}"></div><div class="field"><label>Jam mulai</label><input type="time" name="timebox_start" value="${item?.timebox_start||''}"></div><div class="field"><label>Jam selesai</label><input type="time" name="timebox_end" value="${item?.timebox_end||''}"></div><div class="field"><label>Estimasi menit</label><input type="number" min="0" name="estimate_minutes" value="${item?.estimate_minutes||0}"></div><div class="field"><label>Aktual menit</label><input type="number" min="0" name="actual_minutes" value="${item?.actual_minutes||0}"></div><div class="field span2"><label>Catatan / agenda</label><textarea name="notes">${esc(item?.notes||'')}</textarea></div><div class="field span2"><label>Outcome / decision</label><textarea name="outcome">${esc(item?.outcome||'')}</textarea></div></div><div class="modal-actions"><button type="button" class="btn" data-close-modal>Batal</button><button class="btn primary">Simpan</button></div></form>`);
    
    const notesField = $('#activityNotesField');
    if (notesField) {
        notesField.onpaste = async e => {
            const items = [...(e.clipboardData?.items || [])];
            const image = items.find(i => i.kind === 'file' && i.type.startsWith('image/'));
            if (!image) return;
            e.preventDefault();
            const blob = image.getAsFile();
            if (!blob) return;
            const ext = (blob.type.split('/')[1] || 'png').replace('jpeg', 'jpg');
            const stamp = new Date().toISOString().replace(/[:.]/g, '-');
            const file = new File([blob], `screenshot-${stamp}.${ext}`, { type: blob.type || 'image/png' });
            
            const form = new FormData();
            form.append('entity_type', 'work_item');
            form.append('entity_id', item?.id || '');
            form.append('file', file);
            
            try {
                toast('Mengupload screenshot...');
                const att = await api('/api/attachments', { method: 'POST', body: form });
                insertMarkdownAtCursor(notesField, `![${att.original_name}](${att.preview_url})`);
                toast('Screenshot berhasil disisipkan');
            } catch (err) {
                toast(err.message, 'error');
            }
        };
    }

    $('#entityForm').onsubmit = async e => {
        e.preventDefault();
        const f = new FormData(e.target),
            body = {
                module,
                category_id: isWs ? Number(f.get('category_id')) : null,
                activity_type: f.get('activity_type'),
                title: f.get('title'),
                notes: f.get('notes'),
                outcome: f.get('outcome'),
                quadrant: f.get('quadrant'),
                status: f.get('status'),
                timebox_date: f.get('timebox_date') || null,
                timebox_start: f.get('timebox_start') || null,
                timebox_end: f.get('timebox_end') || null,
                estimate_minutes: Number(f.get('estimate_minutes') || 0),
                actual_minutes: Number(f.get('actual_minutes') || 0)
            };
        try {
            await api(item ? `/api/activities/${item.id}` : '/api/activities', {
                method: item ? 'PUT' : 'POST',
                body
            });
            closeModal();
            toast('Activity tersimpan');
            await reload()
        } catch (err) {
            toast(err.message, 'error')
        }
    };
}

async function filesModal(type, id, title) {
    modal(`Files - ${title}`, `<form id="uploadForm" class="card" style="margin-bottom:12px"><div class="field"><label>Pilih file (gambar, PDF, text, DOCX, XLSX, PPTX)</label><div class="file-input-wrapper"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg><span>Pilih File...</span><input type="file" name="file" required onchange="this.previousElementSibling.textContent = this.files[0] ? this.files[0].name : 'Pilih File...'"></div></div><div class="modal-actions"><button class="btn primary">Upload</button></div></form><div id="fileList"><div class="loading">Memuat file...</div></div>`);
    const renderFiles = async () => {
        try {
            const items = await api(`/api/attachments?entity_type=${encodeURIComponent(type)}&entity_id=${id}`);
            $('#fileList').innerHTML = attachmentCards(items, type)
        } catch (err) {
            $('#fileList').innerHTML = `<div class="alert error">${esc(err.message)}</div>`
        }
    };
    $('#uploadForm').onsubmit = async e => {
        e.preventDefault();
        const form = new FormData(e.target);
        form.append('entity_type', type);
        form.append('entity_id', id);
        try {
            await api('/api/attachments', {
                method: 'POST',
                body: form
            });
            e.target.reset();
            toast('File berhasil diupload');
            await renderFiles()
        } catch (err) {
            toast(err.message, 'error')
        }
    };
    $('#fileList').onclick = async e => {
        const btn = e.target.closest('[data-delete-file]');
        if (!btn) return;
        if (!confirm('Hapus file ini?')) return;
        try {
            await api(`/api/attachments/${btn.dataset.deleteFile}`, {
                method: 'DELETE'
            });
            toast('File dihapus');
            await renderFiles()
        } catch (err) {
            toast(err.message, 'error')
        }
    };
    await renderFiles();
}

function attachmentCards(items, type, insert = false) {
    if (!items.length) return '<div class="empty">Belum ada file.</div>';
    return `<div class="attachment-grid">${items.map(a=>`<div class="attachment"><div class="attachment-preview">${a.mime_type.startsWith('image/')?`<img src="${a.preview_url}" alt="">`:`<span>${a.mime_type==='application/pdf'?'PDF':'FILE'}</span>`}</div><div class="attachment-name" title="${esc(a.original_name)}">${esc(a.original_name)}</div><div class="meta">${fmtBytes(a.file_size)}</div><div class="actions" style="margin-top:7px">${a.previewable?`<a class="btn small" href="${a.preview_url}" target="_blank">View</a>`:''}<a class="btn small" href="${a.download_url}">Download</a>${insert&&a.mime_type.startsWith('image/')?`<button class="btn small" data-insert-file="${a.id}" data-file-name="${esc(a.original_name)}">Insert</button>`:''}<button class="btn small danger" data-delete-file="${a.id}">Hapus</button></div></div>`).join('')}</div>`;
}

function insertMarkdownAtCursor(textarea, markdown) {
    const start = textarea.selectionStart,
        end = textarea.selectionEnd;
    textarea.value = textarea.value.slice(0, start) + markdown + textarea.value.slice(end);
    textarea.focus();
    textarea.selectionStart = textarea.selectionEnd = start + markdown.length;
}

function renderNotes() {
    const isBlogNote = n => ['draft_blog', 'public_blog'].includes(n.entry_type);
    const notes = state.data.notes.filter(n => state.noteMode === 'blog' ? isBlogNote(n) : !isBlogNote(n));
    const selected = notes.find(n => n.id === state.selectedNoteId) || notes[0] || null;
    if (selected) state.selectedNoteId = selected.id;
    $('#content').innerHTML = `<div class="tabs note-mode-tabs"><button class="tab ${state.noteMode==='notes'?'active':''}" data-note-mode="notes">Notes</button><button class="tab ${state.noteMode==='blog'?'active':''}" data-note-mode="blog">Blog</button></div><div class="note-layout"><aside class="note-list"><div class="section-head"><h3>${state.noteMode==='blog'?'Blog Draft':'Notes'}</h3><span>${notes.length}</span></div>${notes.length?notes.map(n=>`<div class="note-item ${selected?.id===n.id?'active':''}" data-select-note="${n.id}"><b>${esc(n.title)}</b><span>${fmtDate(n.note_date)}${state.noteMode==='blog'?` - ${esc(n.status||'ready')}`:''}</span></div>`).join(''):'<div class="empty">Belum ada tulisan.</div>'}</aside><section class="editor" id="noteEditor">${noteEditor(selected)}</section></div>`;
    bindNoteEditor(selected);
}

function noteEditor(note) {
    if (!note) return '<div class="empty">Pilih tulisan atau buat tulisan baru.</div>';
    const isBlog = ['draft_blog', 'public_blog'].includes(note.entry_type);
    if (state.noteEditingId !== note.id) {
        const publishButton = isBlog ? (note.status === 'published' ? `<button class="btn" data-action="unpublish-note" data-id="${note.id}">Unpublish</button>` : `<button class="btn primary" data-action="publish-note" data-id="${note.id}">Publish</button>`) : '';
        return `<div class="note-read"><div class="section-head"><div><h2>${esc(note.title)}</h2><div class="meta"><span>${fmtDate(note.note_date)}${isBlog?` - ${esc(note.status||'ready')}`:''}</span></div></div><div class="actions"><button class="btn" data-action="edit-note-mode" data-id="${note.id}">Edit</button>${publishButton}<button class="btn danger" data-action="delete-note" data-id="${note.id}">Hapus</button></div></div><div id="notePreview" class="activity-preview"><div class="loading">Merender Markdown...</div></div></div>`;
    }
    const hiddenStatus = note.status === 'published' ? 'published' : 'ready';
    const formFields = isBlog ?
        `<input type="hidden" name="entry_type" value="${esc(note.entry_type)}"><input type="hidden" name="visibility" value="${esc(note.visibility||'internal')}"><div class="field span2"><label>Judul</label><input name="title" required value="${esc(note.title)}"></div><div class="field"><label>Tanggal</label><input type="date" name="note_date" value="${note.note_date}"></div><div class="field"><label>Status</label><select name="status">${['ready','published','archived'].map(id=>`<option value="${id}" ${note.status===id?'selected':''}>${id}</option>`).join('')}</select></div><div class="field"><label>Slug</label><input name="slug" value="${esc(note.slug)}"></div><div class="field"><label>Category</label><select name="category_id"><option value="">Tanpa category</option>${state.data.note_categories.map(c=>`<option value="${c.id}" ${note.category_id===c.id?'selected':''}>${esc(c.name)}</option>`).join('')}</select></div><div class="field span2"><label>Keyword</label><input name="keywords" value="${esc(note.keywords)}"></div><div class="field span2"><label>Content (Markdown)</label><textarea class="editor-content" name="content" id="noteContent">${esc(note.content)}</textarea></div>` :
        `<input type="hidden" name="entry_type" value="${esc(note.entry_type)}"><input type="hidden" name="category_id" value="${esc(note.category_id||'')}"><input type="hidden" name="slug" value="${esc(note.slug)}"><input type="hidden" name="keywords" value="${esc(note.keywords)}"><input type="hidden" name="visibility" value="${esc(note.visibility||'internal')}"><input type="hidden" name="status" value="${hiddenStatus}"><div class="field span2"><label>Judul</label><input name="title" required value="${esc(note.title)}"></div><div class="field"><label>Tanggal</label><input type="date" name="note_date" value="${note.note_date}"></div><div class="field span2"><label>Content (Markdown)</label><textarea class="editor-content" name="content" id="noteContent">${esc(note.content)}</textarea></div>`;
    return `<form id="noteForm"><div class="form-grid">${formFields}</div><div class="modal-actions"><button type="button" class="btn" data-action="cancel-note-edit">Batal</button><button type="button" class="btn danger" data-action="delete-note" data-id="${note.id}">Hapus</button><button class="btn primary">Simpan tulisan</button></div></form><hr style="border-color:var(--border);border-style:solid;border-width:1px 0 0;margin:22px 0"><div class="section-head"><div><h3>Gambar & file</h3><div class="muted" style="font-size:11px">Upload gambar, tekan Insert, atau paste screenshot langsung ke editor Markdown.</div></div></div><form id="noteUploadForm"><div class="field"><div class="file-input-wrapper"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg><span>Pilih File...</span><input type="file" name="file" required onchange="this.previousElementSibling.textContent = this.files[0] ? this.files[0].name : 'Pilih File...'"></div></div><div style="margin:8px 0"><button class="btn">Upload file</button></div></form><div id="noteAttachments"><div class="loading">Memuat file...</div></div>`;
}

function bindNoteEditor(note) {
    if (!note) return;
    const loadFiles = async () => {
        try {
            const items = await api(`/api/attachments?entity_type=note&entity_id=${note.id}`);
            if ($('#noteAttachments')) {
                $('#noteAttachments').innerHTML = attachmentCards(items, 'note', Boolean($('#noteContent')));
            }
        } catch (err) {
            if ($('#noteAttachments')) {
                $('#noteAttachments').innerHTML = `<div class="alert error">${esc(err.message)}</div>`;
            }
        }
    };
    const preview = $('#notePreview');
    if (preview) {
        api(`/api/notes/${note.id}/preview`).then(item => {
            preview.innerHTML = item.content_html || '<div class="empty">Tidak ada content.</div>'
        }).catch(err => {
            preview.innerHTML = `<div class="alert error">${esc(err.message)}</div>`
        });
        loadFiles();
        return;
    }
    const noteForm = $('#noteForm');
    if (noteForm) {
        noteForm.onsubmit = async e => {
        e.preventDefault();
        const f = new FormData(e.target),
            body = {
                category_id: f.get('category_id') ? Number(f.get('category_id')) : null,
                entry_type: f.get('entry_type'),
                title: f.get('title'),
                slug: f.get('slug'),
                content: f.get('content'),
                keywords: f.get('keywords'),
                status: f.get('status'),
                visibility: f.get('visibility'),
                note_date: f.get('note_date')
            };
        try {
            await api(`/api/notes/${note.id}`, {
                method: 'PUT',
                body
            });
            state.noteEditingId = null;
            toast('Tulisan tersimpan');
            await reload()
        } catch (err) {
            toast(err.message, 'error')
        }
    };
    } // end noteForm check
    const uploadNoteImage = async (file, textarea) => {
        const form = new FormData();
        form.append('entity_type', 'note');
        form.append('entity_id', note.id);
        form.append('file', file);
        const item = await api('/api/attachments', {
            method: 'POST',
            body: form
        });
        insertMarkdownAtCursor(textarea, `![${item.original_name}](${item.preview_url})`);
        await loadFiles();
        toast('Screenshot masuk ke Markdown');
    };
    const noteContent = $('#noteContent');
    if (noteContent) {
        noteContent.onpaste = async e => {
        const items = [...(e.clipboardData?.items || [])];
        const image = items.find(item => item.kind === 'file' && item.type.startsWith('image/'));
        if (!image) return;
        e.preventDefault();
        const blob = image.getAsFile();
        if (!blob) return;
        const ext = (blob.type.split('/')[1] || 'png').replace('jpeg', 'jpg');
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        const file = new File([blob], `screenshot-${stamp}.${ext}`, {
            type: blob.type || 'image/png'
        });
        try {
            toast('Mengupload screenshot...');
            await uploadNoteImage(file, e.target)
        } catch (err) {
            toast(err.message, 'error')
        }
    };
    } // end noteContent check
    const noteUploadForm = $('#noteUploadForm');
    if (noteUploadForm) {
        noteUploadForm.onsubmit = async e => {
        e.preventDefault();
        const form = new FormData(e.target);
        form.append('entity_type', 'note');
        form.append('entity_id', note.id);
        try {
            const item = await api('/api/attachments', {
                method: 'POST',
                body: form
            });
            e.target.reset();
            if (item.mime_type?.startsWith('image/')) insertMarkdownAtCursor($('#noteContent'), `![${item.original_name}](${item.preview_url})`);
            toast(item.mime_type?.startsWith('image/') ? 'Gambar diupload dan masuk Markdown' : 'File diupload');
            await loadFiles()
        } catch (err) {
            toast(err.message, 'error')
        }
    };
    } // end noteUploadForm check
    const noteAttachments = $('#noteAttachments');
    if (noteAttachments) {
        noteAttachments.onclick = async e => {
        const insert = e.target.closest('[data-insert-file]');
        if (insert) {
            const textarea = $('#noteContent');
            const markdown = `![${insert.dataset.fileName}](/api/attachments/${insert.dataset.insertFile}/preview)`;
            insertMarkdownAtCursor(textarea, markdown);
            toast('Markdown gambar dimasukkan');
            return
        }
        const del = e.target.closest('[data-delete-file]');
        if (del && confirm('Hapus file?')) {
            try {
                await api(`/api/attachments/${del.dataset.deleteFile}`, {
                    method: 'DELETE'
                });
                await loadFiles();
                toast('File dihapus')
            } catch (err) {
                toast(err.message, 'error')
            }
        }
    };
    } // end noteAttachments check
    loadFiles();
}
async function newNote() {
    try {
        const note = await api('/api/notes', {
            method: 'POST',
            body: {
                category_id: null,
                entry_type: 'journal',
                title: 'Untitled Note',
                slug: '',
                content: '',
                keywords: '',
                status: 'ready',
                visibility: 'internal',
                note_date: today()
            }
        });
        state.noteMode = 'notes';
        state.selectedNoteId = note.id;
        state.noteEditingId = note.id;
        toast('Tulisan baru dibuat');
        await reload()
    } catch (err) {
        toast(err.message, 'error')
    }
}
async function newBlogNote() {
    try {
        const note = await api('/api/notes', {
            method: 'POST',
            body: {
                category_id: null,
                entry_type: 'draft_blog',
                title: 'Untitled Blog Draft',
                slug: '',
                content: '',
                keywords: '',
                status: 'ready',
                visibility: 'internal',
                note_date: today()
            }
        });
        state.noteMode = 'blog';
        state.selectedNoteId = note.id;
        state.noteEditingId = note.id;
        toast('Draft blog dibuat');
        await reload()
    } catch (err) {
        toast(err.message, 'error')
    }
}

function findWorkItem(type, id) {
    if (type === 'activity') return state.data.activities.find(x => x.id === id);
    let found = null;
    state.data.projects.forEach(p => {
        const t = p.tasks.find(x => x.id === id);
        if (t) found = {
            ...t,
            module: p.module,
            project_name: p.name,
            category_id: p.category_id
        }
    });
    return found;
}
async function saveWorkItemDate(type, id, dateValue) {
    const item = findWorkItem(type, id);
    if (!item) {
        toast('Item tidak ditemukan', 'error');
        return;
    }
    if (type === 'task') {
        const body = {
            project_id: item.project_id,
            title: item.title,
            notes: item.notes,
            quadrant: item.quadrant,
            status: item.status,
            progress: item.progress,
            timebox_date: dateValue,
            timebox_start: item.timebox_start,
            timebox_end: item.timebox_end,
            estimate_minutes: item.estimate_minutes,
            actual_minutes: item.actual_minutes
        };
        await api(`/api/tasks/${id}`, {
            method: 'PUT',
            body
        });
    } else {
        const body = {
            module: item.module,
            category_id: item.category_id,
            activity_type: item.activity_type,
            title: item.title,
            notes: item.notes,
            outcome: item.outcome,
            quadrant: item.quadrant,
            status: item.status,
            timebox_date: dateValue,
            timebox_start: item.timebox_start,
            timebox_end: item.timebox_end,
            estimate_minutes: item.estimate_minutes,
            actual_minutes: item.actual_minutes
        };
        await api(`/api/activities/${id}`, {
            method: 'PUT',
            body
        });
    }
}

function rescheduleForm(type, id) {
    const item = findWorkItem(type, id);
    if (!item) return;
    modal('Reschedule item', `<form id="rescheduleForm"><div class="field"><label>Tanggal baru</label><input type="date" name="date" required value="${esc(item.timebox_date||today())}"></div><div class="modal-actions"><button type="button" class="btn" data-close-modal>Batal</button><button class="btn primary">Simpan tanggal</button></div></form>`);
    $('#rescheduleForm').onsubmit = async e => {
        e.preventDefault();
        const dateValue = new FormData(e.target).get('date');
        try {
            await saveWorkItemDate(type, id, dateValue);
            closeModal();
            toast('Tanggal diperbarui');
            await reload()
        } catch (err) {
            toast(err.message, 'error')
        }
    };
}

const ASSET_TYPES = {
    deck: 'Deck',
    datasheet: 'Datasheet',
    document: 'Document',
    image: 'Image',
    link: 'Link',
    other: 'Other'
};

function assetSearchText(asset) {
    return [asset.title, asset.asset_type, asset.category, asset.tags, asset.description, asset.original_name, projectName(asset.related_project_id), asset.status].filter(Boolean).join(' ').toLowerCase();
}

function filteredAssets() {
    const query = state.assetSearch.trim().toLowerCase();
    return (state.data.work_assets || []).filter(asset => {
        const typeOk = state.assetType === 'all' || asset.asset_type === state.assetType;
        const statusOk = state.assetStatus === 'all' || asset.status === state.assetStatus;
        return typeOk && statusOk && (!query || assetSearchText(asset).includes(query));
    });
}

function renderWorknowledge() {
    const assets = filteredAssets();
    $('#content').innerHTML = `<div class="toolbar asset-toolbar"><div class="field"><label>Search metadata</label><input id="assetSearch" value="${esc(state.assetSearch)}" placeholder="Cari deck, datasheet, tag, project, file..."></div><div class="field"><label>Tipe</label><select id="assetType"><option value="all" ${state.assetType==='all'?'selected':''}>Semua</option>${Object.entries(ASSET_TYPES).map(([id,label])=>`<option value="${id}" ${state.assetType===id?'selected':''}>${label}</option>`).join('')}</select></div><div class="field"><label>Status</label><select id="assetStatus"><option value="ready" ${state.assetStatus==='ready'?'selected':''}>Ready</option><option value="draft" ${state.assetStatus==='draft'?'selected':''}>Draft</option><option value="archived" ${state.assetStatus==='archived'?'selected':''}>Arsip</option><option value="all" ${state.assetStatus==='all'?'selected':''}>Semua</option></select></div></div>
  <div class="asset-grid">${assets.length?assets.map(assetCard).join(''):'<div class="empty">Belum ada asset yang cocok.</div>'}</div>`;
}

function assetCard(asset) {
    const related = asset.related_project_id ? `<span>${esc(projectName(asset.related_project_id))}</span>` : '';
    return `<article class="asset-card"><div class="asset-icon">${asset.asset_type==='deck'?'PPT':asset.asset_type==='datasheet'?'PDF':asset.asset_type==='image'?'IMG':'DOC'}</div><div class="grow"><div class="section-head"><h3>${esc(asset.title)}</h3><span class="status-chip ${asset.status==='archived'?'archived':asset.status==='ready'?'done':''}">${esc(asset.status)}</span></div><div class="meta"><span>${esc(ASSET_TYPES[asset.asset_type]||asset.asset_type)}</span>${asset.category?`<span>${esc(asset.category)}</span>`:''}${related}<span>${fmtBytes(asset.file_size)}</span></div>${asset.description?`<p class="asset-desc">${esc(asset.description)}</p>`:''}${asset.tags?`<div class="pill-row">${asset.tags.split(',').map(t=>`<span class="badge">${esc(t.trim())}</span>`).join('')}</div>`:''}<div class="actions asset-actions">${asset.previewable?`<a class="btn small" href="${asset.preview_url}" target="_blank">Preview</a>`:''}<a class="btn small" href="${asset.download_url}">Download</a><button class="btn small" data-action="edit-asset" data-id="${asset.id}">Edit</button><button class="btn small danger" data-action="delete-asset" data-id="${asset.id}">Hapus</button></div></div></article>`;
}

function assetForm(item = null) {
    modal(item ? 'Edit Worknowledge asset' : 'Asset Worknowledge baru', `<form id="assetForm"><div class="form-grid"><div class="field span2"><label>Judul</label><input name="title" required value="${esc(item?.title||'')}"></div><div class="field"><label>Tipe</label><select name="asset_type">${Object.entries(ASSET_TYPES).map(([id,label])=>`<option value="${id}" ${item?.asset_type===id?'selected':''}>${label}</option>`).join('')}</select></div><div class="field"><label>Status</label><select name="status">${['ready','draft','archived'].map(id=>`<option value="${id}" ${item?.status===id?'selected':''}>${id}</option>`).join('')}</select></div><div class="field"><label>Kategori</label><input name="category" value="${esc(item?.category||'')}" placeholder="Sales, teknis, principal..."></div><div class="field"><label>Project terkait</label><select name="related_project_id"><option value="">Tidak terkait</option>${state.data.projects.map(p=>`<option value="${p.id}" ${item?.related_project_id===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></div><div class="field span2"><label>Tags</label><input name="tags" value="${esc(item?.tags||'')}" placeholder="firewall, datasheet, customer"></div><div class="field span2"><label>Deskripsi</label><textarea name="description">${esc(item?.description||'')}</textarea></div>${item?'':`<div class="field span2"><label>File</label><div class="file-input-wrapper"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg><span>Pilih File...</span><input type="file" name="file" required onchange="this.previousElementSibling.textContent = this.files[0] ? this.files[0].name : 'Pilih File...'"></div></div>`}</div><div class="modal-actions"><button type="button" class="btn" data-close-modal>Batal</button><button class="btn primary">Simpan</button></div></form>`);
    $('#assetForm').onsubmit = async e => {
        e.preventDefault();
        const f = new FormData(e.target);
        const projectId = f.get('related_project_id');
        const relatedProject = projectId ? state.data.projects.find(p => p.id === Number(projectId)) : null;
        if (item) {
            const body = {
                title: f.get('title'),
                asset_type: f.get('asset_type'),
                category: f.get('category'),
                tags: f.get('tags'),
                description: f.get('description'),
                related_module: relatedProject?.module || '',
                related_project_id: projectId ? Number(projectId) : null,
                status: f.get('status')
            };
            try {
                await api(`/api/work-assets/${item.id}`, {
                    method: 'PUT',
                    body
                });
                closeModal();
                toast('Asset tersimpan');
                await reload()
            } catch (err) {
                toast(err.message, 'error')
            }
        } else {
            f.set('related_module', relatedProject?.module || '');
            if (!projectId) f.delete('related_project_id');
            try {
                await api('/api/work-assets', {
                    method: 'POST',
                    body: f
                });
                closeModal();
                toast('Asset diupload');
                await reload()
            } catch (err) {
                toast(err.message, 'error')
            }
        }
    };
}

function filteredTools() {
    const q = state.toolSearch.trim().toLowerCase();
    return (state.data.tools || []).filter(t => !q || [t.title, t.icon, t.url].join(' ').toLowerCase().includes(q));
}

function renderTools() {
    const tools = filteredTools();
    $('#content').innerHTML = `<div class="toolbar tool-toolbar"><div class="field"><label>Search tools</label><input id="toolSearch" value="${esc(state.toolSearch)}" placeholder="Cari shortcut..."></div></div><div class="tool-grid">${tools.length?tools.map(toolCard).join(''):'<div class="empty">Belum ada shortcut. Klik tombol Tool di kanan atas untuk menambah.</div>'}</div>`;
}

function toolCard(tool) {
    const href = tool.url || '#';
    return `<article class="tool-card"><a href="${esc(href)}" target="_blank" rel="noreferrer"><div class="tool-icon">${esc(tool.icon||tool.title.slice(0,2).toUpperCase())}</div><strong>${esc(tool.title)}</strong><span>${esc(tool.url||'Belum ada link')}</span></a><div class="actions"><button class="btn small" data-action="edit-tool" data-id="${tool.id}">Edit</button><button class="btn small danger" data-action="delete-tool" data-id="${tool.id}">Hapus</button></div></article>`;
}

function toolForm(item) {
    modal(item ? 'Edit shortcut' : 'Shortcut baru', `<form id="toolForm"><div class="form-grid"><div class="field"><label>Title</label><input name="title" required value="${esc(item?.title||'')}"></div><div class="field"><label>Icon</label><input name="icon" value="${esc(item?.icon||'')}"></div><div class="field span2"><label>Link</label><input name="url" value="${esc(item?.url||'')}"></div></div><div class="modal-actions"><button type="button" class="btn" data-close-modal>Batal</button><button class="btn primary">Simpan</button></div></form>`);
    $('#toolForm').onsubmit = async e => {
        e.preventDefault();
        const f = new FormData(e.target);
        try {
            await api(item ? `/api/tools/${item.id}` : '/api/tools', {
                method: item ? 'PUT' : 'POST',
                body: {
                    title: f.get('title'),
                    icon: f.get('icon'),
                    url: f.get('url'),
                    sort_order: item?.sort_order || 0
                }
            });
            closeModal();
            toast('Shortcut tersimpan');
            await reload()
        } catch (err) {
            toast(err.message, 'error')
        }
    };
}

function commandItems() {
    return ['workspace', 'ardspace'].flatMap(module => allItems(module)).filter(item => !['done', 'archived'].includes(item.status));
}

function todayItems() {
    return commandItems().filter(item => item.timebox_date === today()).sort((a, b) => (a.timebox_start || '99:99').localeCompare(b.timebox_start || '99:99'));
}

function deferredItems() {
    return commandItems()
        .filter(item => item.timebox_date && item.timebox_date > today())
        .sort((a, b) => (a.timebox_date || '9999-99-99').localeCompare(b.timebox_date || '9999-99-99') || (a.timebox_start || '99:99').localeCompare(b.timebox_start || '99:99'));
}

function needPlanningItems() {
    return commandItems()
        .filter(item => !item.timebox_date || isOverdue(item))
        .sort((a, b) => (a.timebox_date || '0000-00-00').localeCompare(b.timebox_date || '0000-00-00') || (a.timebox_start || '99:99').localeCompare(b.timebox_start || '99:99'));
}

function activeRoutines(module = 'all') {
    return (state.data.routines || []).filter(r => r.status === 'active' && (module === 'all' || r.module === module));
}

function routineDays(routine) {
    if (routine.cadence === 'daily') return ['0', '1', '2', '3', '4', '5', '6'];
    if (routine.cadence === 'weekday') return ['1', '2', '3', '4', '5'];
    return String(routine.days || '').split(',').map(x => x.trim()).filter(Boolean);
}

function routineDueOn(routine, dateValue) {
    if (routine.status !== 'active') return false;
    const day = String(toLocalDate(dateValue).getDay());
    return routineDays(routine).includes(day);
}

function routineDoneOn(routine, dateValue) {
    return (state.data.routine_logs || []).some(log => Number(log.routine_id) === Number(routine.id) && log.done_date === dateValue);
}

function routineDueToday(routine) {
    return routineDueOn(routine, today()) && !routineDoneOn(routine, today());
}

function routineWindowDates(daysBack = 6, end = today()) {
    return Array.from({
        length: daysBack + 1
    }, (_, i) => addDateDays(end, -daysBack + i));
}

function routineScore(routines = activeRoutines(), dates = routineWindowDates()) {
    const due = [];
    routines.forEach(routine => dates.forEach(dateValue => {
        if (routineDueOn(routine, dateValue)) due.push({
            routine,
            dateValue,
            done: routineDoneOn(routine, dateValue)
        })
    }));
    const done = due.filter(x => x.done).length;
    return {
        due: due.length,
        done,
        missed: due.length - done,
        score: due.length ? Math.round(done / due.length * 100) : 100
    };
}

function routineMonitorCard(module = 'all') {
    const routines = activeRoutines(module),
        todayDue = routines.filter(r => routineDueOn(r, today())),
        todayDone = todayDue.filter(r => routineDoneOn(r, today()));
    const week = routineScore(routines);
    const todayScore = todayDue.length ? Math.round(todayDone.length / todayDue.length * 100) : 100;
    return `<section class="card routine-monitor"><div class="section-head"><div><h3>Routine Monitor</h3><div class="muted">Dinamis dari routine aktif dan completion log.</div></div></div><div class="stats compact" style="grid-template-columns: 1fr 1fr;"><div class="stat"><b>${todayDone.length}/${todayDue.length}</b><span>Hari ini</span></div><div class="stat"><b>${todayScore}%</b><span>Daily score</span></div><div class="stat"><b>${week.done}/${week.due}</b><span>7 hari</span></div><div class="stat"><b>${week.score}%</b><span>Minggu ini</span></div><div class="stat" style="grid-column: 1 / -1;"><b>${week.missed}</b><span>Missed</span></div></div></section>`;
}

function renderCommandDay() {
    const items = todayItems(),
        deferred = deferredItems(),
        needPlanning = needPlanningItems(),
        overdue = commandItems().filter(isOverdue),
        routines = activeRoutines().filter(routineDueToday);
    
    const estimate = items.reduce((sum, i) => sum + Number(i.estimate_minutes || minutesBetween(i.timebox_start, i.timebox_end) || 0), 0);
    const actual = items.reduce((sum, i) => sum + Number(i.actual_minutes || 0), 0);
    const load = estimate >= 420 ? 'Berat' : estimate >= 240 ? 'Cukup padat' : estimate >= 90 ? 'Aman' : 'Ringan';
    
    const quotes = [
        "Konsistensi hari ini adalah fondasi kesuksesan hari esok.",
        "Fokus pada satu tugas, selesaikan dengan tuntas.",
        "Produktivitas bukan tentang melakukan segalanya, tapi melakukan yang paling penting.",
        "Langkah kecil yang dilakukan setiap hari mengalahkan lompatan besar yang hanya wacana.",
        "Disiplin adalah jembatan antara tujuan dan pencapaian.",
        "Jangan menunggu motivasi, mulailah dan motivasi akan mengikuti.",
        "Waktu yang dihabiskan untuk merencanakan adalah waktu yang dihemat saat mengeksekusi.",
        "Istirahatlah jika lelah, bukan berhenti.",
        "Tugas yang paling sulit adalah tugas yang tidak pernah dimulai.",
        "Kesempurnaan adalah musuh dari kemajuan. Selesaikan dulu, sempurnakan nanti.",
        "Tidak ada perubahan besar tanpa rutinitas kecil yang konsisten.",
        "Satu jam fokus penuh lebih baik dari tiga jam kerja dengan distraksi."
    ];
    const todayQuote = quotes[new Date().getDate() % quotes.length];

    let aiComment = "";
    if (actual === 0 && items.length > 0) {
        aiComment = "Belum ada timebox yang diselesaikan. Mulailah dari tugas yang paling ringan untuk membangun momentum awal.";
    } else if (actual >= estimate && estimate > 0) {
        aiComment = "Luar biasa! Anda telah menyelesaikan semua target estimasi. Gunakan waktu tersisa untuk review atau memulihkan energi.";
    } else if (actual > 0) {
        aiComment = `Progress yang bagus. Anda sudah fokus selama ${fmtMinutes(actual)} hari ini. Pertahankan ritme untuk sisa estimasi ${fmtMinutes(Math.max(0, estimate - actual))}.`;
    } else {
        aiComment = "Hari yang terlihat luang! Manfaatkan kesempatan ini untuk evaluasi mingguan atau merencanakan strategi ke depan.";
    }

    $('#content').innerHTML = `
  <div style="margin-bottom: 18px;">
    <section class="card" style="min-height: auto; text-align: left; padding: 16px 20px; background: linear-gradient(135deg, var(--surface), var(--surface2));">
        <h3 style="margin: 0 0 6px 0; color: var(--accent); font-size: 12px; letter-spacing: 1px; text-transform: uppercase;">Daily Spark</h3>
        <p style="margin: 0; font-size: 14.5px; font-weight: 500; font-style: italic; color: var(--text);">"${todayQuote}"</p>
    </section>
  </div>
  <div class="grid-asym">
    <!-- Kolom 1 (Kiri - Lebar): Today Work, Deferred, Need Planning -->
    <div style="display:flex; flex-direction:column; gap:18px; min-width:0; width:100%;">
        <section class="card command-card">
            <div class="section-head">
                <div><h3>Today Schedule & Workload</h3><div class="muted">Timebox dan ringkasan hari ini.</div></div>
                <button class="btn small primary" data-section="focus">Focus Mode</button>
            </div>
            <div class="stats compact" style="margin-bottom:15px; border-bottom: 1px solid var(--border); padding-bottom: 15px;">
                <div class="stat"><b>${items.length}</b><span>Timebox</span></div>
                <div class="stat"><b>${fmtMinutes(estimate)}</b><span>Estimasi</span></div>
                <div class="stat"><b>${fmtMinutes(actual)}</b><span>Realisasi</span></div>
                <div class="stat"><b style="font-size: 20px; line-height: 1.2; ${load === 'Berat' ? 'color: var(--danger);' : ''}">${load}</b><span>Status</span></div>
            </div>
            ${items.length?`<div class="list">${items.map(commandRow).join('')}</div>`:'<div class="empty">Belum ada timebox hari ini.</div>'}
        </section>
        
        <section class="card command-card">
            <div class="section-head"><div><h3>Deferred / Next</h3><div class="muted">Item aktif yang ditunda ke hari lain.</div></div><span class="badge">${deferred.length}</span></div>
            ${deferred.length?`<div class="list">${deferred.map(commandRow).join('')}</div>`:'<div class="empty">Belum ada item yang ditunda.</div>'}
        </section>

        <section class="card command-card">
            <div class="section-head"><div><h3>Need Planning</h3><div class="muted">Belum bertanggal atau overdue.</div></div><span class="badge">${needPlanning.length}</span></div>
            ${needPlanning.length?`<div class="list">${needPlanning.slice(0,12).map(commandRow).join('')}</div>`:'<div class="empty">Tidak ada item yang perlu dijadwalkan ulang.</div>'}
        </section>
    </div>
    
    <!-- Kolom 2 (Kanan - Sempit): Routine & AI Information -->
    <div style="display:flex; flex-direction:column; gap:18px; min-width:0; width:100%;">
        ${routineMonitorCard()}
        
        <section class="card">
            <div class="section-head"><div><h3>Area & Routine Hari Ini</h3></div><button class="btn small" data-section="areas">Kelola</button></div>
            ${routines.length?`<div class="routine-grid list" style="width: 100%; display: flex; flex-direction: column; align-items: stretch;">${routines.map(r => routineCard(r, 'command_day')).join('')}</div>`:'<div class="empty">Tidak ada routine aktif yang due hari ini.</div>'}
        </section>

        <section class="card command-card" style="flex: 1; display: flex; flex-direction: column;">
            <div class="section-head">
                <div>
                    <h3 style="display:flex; align-items:center; gap:6px;">AI Information</h3>
                    <div class="muted">Analisis informasi hari ini.</div>
                </div>
            </div>
            <div style="flex: 1; padding: 18px; background: var(--surface2); border-radius: 8px; font-size: 13.5px; line-height: 1.6; color: var(--text);">
                <p style="margin-top: 0; margin-bottom: 15px;"><b>Insight:</b> ${aiComment}</p>
                <p style="margin-bottom: 0; color: var(--dim); border-left: 3px solid var(--accent-soft); padding-left: 10px;"><i>"Sistem mendeteksi pola kerja Anda. Tetap konsisten dan hindari burnout."</i></p>
            </div>
        </section>
    </div>
  </div>`;
}


function commandRow(item) {
    const module = item.module === 'workspace' ? 'Workspace' : 'Ardspace';
    const entity = item.entity_type === 'task' ? esc(item.project_name) : esc(ACTIVITY_TYPES[item.activity_type] || 'Activity');
    const unscheduled = !item.timebox_start;
    return `<div class="row-card work-item ${unscheduled?'unscheduled':''}"><span class="badge">${esc(module)}</span><div class="grow"><strong>${esc(item.title)}</strong><div class="meta"><span>${esc(timeRangeLabel(item))}</span><span>${entity}</span><span>Est ${fmtMinutes(Number(item.estimate_minutes||0))}</span><span>Real ${fmtMinutes(Number(item.actual_minutes||0))}</span></div></div><div class="actions"><button class="btn small" data-action="focus-item" data-type="${item.entity_type}" data-id="${item.id}">Focus</button><button class="btn small" data-action="edit-${item.entity_type}" data-id="${item.id}">Edit</button></div></div>`;
}

function timerSeconds() {
    return Math.floor((state.timer.elapsed || 0) + ((state.timer.running && state.timer.startedAt) ? (Date.now() - state.timer.startedAt) / 1000 : 0));
}

function timerText(seconds = timerSeconds()) {
    const h = String(Math.floor(seconds / 3600)).padStart(2, '0'),
        m = String(Math.floor(seconds % 3600 / 60)).padStart(2, '0'),
        s = String(seconds % 60).padStart(2, '0');
    return `${h}:${m}:${s}`;
}

function saveTimer() {
    localStorage.setItem('paralife_focus_timer', JSON.stringify(state.timer));
}

function focusOptions() {
    const items = todayItems();
    return items.map(item => `<option value="${item.entity_type}:${item.id}" ${state.timer.type===item.entity_type&&Number(state.timer.id)===item.id?'selected':''}>${esc(item.timebox_start||'--:--')} - ${esc(item.title)} (${item.module==='workspace'?'Work':'Personal'})</option>`).join('');
}

function currentFocusItem() {
    return state.timer.type && state.timer.id ? findWorkItem(state.timer.type, Number(state.timer.id)) : null;
}

function renderFocusTimer() {
    const item = currentFocusItem();
    if (state.focusFullscreen) {
        renderFocusFullscreen();
        return;
    }
    const runningClass = state.timer.running ? 'running' : '';
    $('#content').innerHTML = `<section class="focus-shell" style="display: flex; min-height: calc(100vh - 120px); width: 100%; align-items: stretch;">
    <div class="focus-panel" style="flex: 1; max-width: none; width: 100%; display: flex; flex-direction: column; justify-content: center; align-items: center; box-sizing: border-box; padding: clamp(30px, 5vw, 60px);">
    
    <div class="field focus-field" style="text-align:center; margin:0 auto 30px; width:100%; max-width:600px;"><label style="display:block; margin-bottom:8px; font-weight:600;">Pilih timebox hari ini</label><select id="focusSelect" style="font-size: 16px; padding: 12px; width: 100%;"><option value="">Pilih task/activity</option>${focusOptions()}</select></div>
    <div class="focus-time ${runningClass}" style="font-size: clamp(64px, 15vw, 160px); margin-bottom: 10px;">${timerText()}</div>
    <div class="focus-title" style="font-size: 24px; margin-bottom: 8px;">${item?esc(item.title):'Belum ada fokus dipilih'}</div>
    <div class="muted" style="font-size: 15px; margin-bottom: 40px;">${item?`Est ${fmtMinutes(Number(item.estimate_minutes||0))} &mdash; Real ${fmtMinutes(Number(item.actual_minutes||0))}`:'Pilih item dari timebox hari ini untuk mulai.'}</div>
    
    <div class="focus-actions" style="display: flex; flex-direction: column; gap: 15px; width: 100%; align-items: center; box-sizing: border-box;">
      <div style="display: flex; gap: 12px; justify-content: center; width: 100%; max-width: 400px;">
        <button class="btn primary" data-action="start-focus" style="flex: 1; padding: 12px 0; font-size: 16px;">Start</button>
        <button class="btn" data-action="pause-focus" style="flex: 1; padding: 12px 0; font-size: 16px;">Pause</button>
        <button class="btn primary" data-action="complete-focus" style="flex: 1; padding: 12px 0; font-size: 16px;">Done</button>
      </div>
      <button class="btn" data-action="focus-fullscreen" style="padding: 10px 24px;">Fullscreen Mode</button>
    </div>
  </div></section>`;
}

function renderFocusFullscreen() {
    const item = currentFocusItem();
    const secs = timerSeconds();
    const estimate = item ? Number(item.estimate_minutes || 0) * 60 : 0;
    const progress = estimate > 0 ? Math.min(100, Math.round((secs / estimate) * 100)) : 0;
    const runningClass = state.timer.running ? 'running' : '';
    const h = Math.floor(secs / 3600),
        m = Math.floor((secs % 3600) / 60),
        s = secs % 60;
    const pad = n => String(n).padStart(2, '0');
    const timeHtml = h > 0 ?
        `<span class="fs-accent">${pad(h)}</span><span class="fs-colon">:</span>${pad(m)}<span class="fs-colon">:</span>${pad(s)}` :
        `<span class="fs-accent">${pad(m)}</span><span class="fs-colon">:</span>${pad(s)}`;
    const progressBar = estimate > 0 ? `<div class="fs-progress-bar" style="width:${progress}%"></div>` : '';
    const metaText = item ? `Est ${fmtMinutes(Number(item.estimate_minutes||0))} \u2014 Real ${fmtMinutes(Number(item.actual_minutes||0))}${estimate>0?' \u2014 '+progress+'%':''}` : null;
    let overlay = document.getElementById('focusFullscreenOverlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'focusFullscreenOverlay';
        document.body.appendChild(overlay);
    }
    overlay.className = 'focus-fullscreen active';
    overlay.innerHTML = `
    <button class="fs-exit-btn" data-action="focus-exit-fs" title="Keluar fullscreen">&times;</button>
    <div class="fs-status-dot ${runningClass}"></div>
    <div class="fs-time ${runningClass}">${timeHtml}</div>
    <div class="fs-title">${item?esc(item.title):'Belum ada fokus dipilih'}</div>
    ${metaText?`<div class="fs-meta">${esc(metaText)}</div>`:''}
    <div class="fs-actions" style="display: flex; flex-direction: column; gap: 24px; width: 100%; align-items: center; box-sizing: border-box; padding: 0 16px; margin-top: 20px;">
        <div style="display: flex; gap: 16px; justify-content: center; width: 100%; max-width: 520px; flex-wrap: wrap;">
            <button class="fs-btn fs-primary" data-action="start-focus" style="flex: 1; min-width: 140px;">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg> Start
            </button>
            <button class="fs-btn fs-secondary" data-action="pause-focus" style="flex: 1; min-width: 140px;">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg> Pause
            </button>
            <button class="fs-btn fs-danger" data-action="complete-focus" style="flex: 1; min-width: 140px;">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"></path></svg> Done
            </button>
        </div>
        <button class="fs-btn fs-outline" data-action="focus-exit-fs" style="margin-top: 10px;">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3"></path></svg> Exit Fullscreen
        </button>
    </div>
    ${progressBar}
  `;
}

function workPayload(type, item, overrides = {}) {
    if (type === 'task') return {
        ...{
            project_id: item.project_id,
            activity_type: item.activity_type,
            title: item.title,
            notes: item.notes,
            quadrant: item.quadrant,
            status: item.status,
            progress: item.progress,
            timebox_date: item.timebox_date,
            timebox_start: item.timebox_start,
            timebox_end: item.timebox_end,
            estimate_minutes: item.estimate_minutes,
            actual_minutes: item.actual_minutes
        },
        ...overrides
    };
    return {
        ...{
            module: item.module,
            category_id: item.category_id,
            activity_type: item.activity_type,
            title: item.title,
            notes: item.notes,
            outcome: item.outcome,
            quadrant: item.quadrant,
            status: item.status,
            timebox_date: item.timebox_date,
            timebox_start: item.timebox_start,
            timebox_end: item.timebox_end,
            estimate_minutes: item.estimate_minutes,
            actual_minutes: item.actual_minutes
        },
        ...overrides
    };
}
async function saveFocusSession(markDone = false) {
    const item = currentFocusItem();
    if (!item) {
        toast('Pilih fokus dulu', 'error');
        return
    }
    const minutes = Math.max(1, Math.round(timerSeconds() / 60));
    const actual = Number(item.actual_minutes || 0) + minutes;
    const overrides = {
        actual_minutes: actual
    };
    if (markDone) {
        overrides.status = 'done';
        if (state.timer.type === 'task') overrides.progress = 100
    }
    await api(`/api/${state.timer.type==='task'?'tasks':'activities'}/${item.id}`, {
        method: 'PUT',
        body: workPayload(state.timer.type, item, overrides)
    });
    state.timer = {
        running: false,
        startedAt: null,
        elapsed: 0,
        type: state.timer.type,
        id: state.timer.id
    };
    saveTimer();
    toast(markDone ? 'Sesi disimpan dan item selesai' : 'Sesi fokus disimpan');
    await reload();
}

function renderAreas() {
    const areas = state.data.areas || [],
        routines = state.data.routines || [],
        playbooks = state.data.playbooks || [];
    const workspaceAreas = areas.filter(a => a.module === 'workspace' && a.status !== 'archived');
    const personalAreas = areas.filter(a => a.module === 'ardspace' && a.status !== 'archived');
    const workspaceLegacy = routines.filter(r => r.module === 'workspace' && r.status !== 'archived');
    $('#content').innerHTML = `<div class="grid2" style="margin-top:15px;">
        <section class="card area-board" style="align-self: stretch;">
            <div class="section-head">
                <div><h3>Workspace Area & Playbook</h3><div class="muted">Standar kerja, SOP, trigger, output, dan pattern task untuk AI.</div></div>
                <button class="icon-btn info-dot" title="Contoh SOP Presales Engineer" data-action="show-sop-examples">i</button>
            </div>
            ${workspaceAreas.map(area=>areaBlock(area,playbooks.filter(p=>p.area_id===area.id&&p.status!=='archived'),'playbook')).join('')||'<div class="empty">Belum ada workspace area.</div>'}
            ${workspaceLegacy.length?`<details class="legacy-routines"><summary>${workspaceLegacy.length} workspace recurring lama</summary><div class="routine-grid">${workspaceLegacy.map(routineCard).join('')}</div></details>`:''}
        </section>
        <section class="card area-board" style="align-self: stretch;">
            <div class="section-head">
                <div><h3>Personal Area & Routine</h3><div class="muted">Habit, belajar, lab, dan life maintenance.</div></div>
            </div>
            ${personalAreas.map(area=>areaBlock(area,routines.filter(r=>r.area_id===area.id&&r.status!=='archived'),'routine')).join('')||'<div class="empty">Belum ada personal area.</div>'}
        </section>
</div>`;
}

function sopExamplesModal() {
    modal('Contoh SOP Presales Engineer', `<div class="muted" style="margin-bottom:12px">Referensi untuk mendefinisikan playbook Workspace yang dipakai AI saat generate work.</div><div class="sop-grid">${presalesSopExamples().map(sopExampleCard).join('')}</div>`);
}

function presalesSopExamples() {
    return [{
        area: 'Opportunity Qualification',
        purpose: 'Menjaga kualitas peluang sebelum masuk effort teknis besar.',
        routines: ['Daily: cek opportunity baru dan next action 15m', 'Weekly: review stage, blocker, owner, deadline', 'Checklist: pain point, budget signal, decision maker, timeline']
    }, {
        area: 'Technical Discovery',
        purpose: 'Standar menggali kebutuhan customer dan constraint environment.',
        routines: ['Before meeting: siapkan discovery questions 20m', 'After meeting: tulis requirement, risk, assumption', 'Checklist: topology, capacity, security, integration, success criteria']
    }, {
        area: 'Solution Design & Sizing',
        purpose: 'Menjamin sizing dan desain bisa dipertanggungjawabkan.',
        routines: ['Per request: hitung sizing dan opsi BOM', 'Peer check: validasi assumption/pricing sebelum share', 'Checklist: workload, HA, license, support, migration impact']
    }, {
        area: 'Demo / POC Readiness',
        purpose: 'Menjaga demo dan POC siap tanpa firefighting mendadak.',
        routines: ['Weekly: cek lab image, license, credential', 'Before POC: validate scenario dan acceptance criteria', 'Checklist: script, rollback, data sample, success metric']
    }, {
        area: 'Principal & Product Knowledge',
        purpose: 'Membuat knowledge product tetap update dan siap dipakai sales.',
        routines: ['Weekly: baca release note/datasheet 45m', 'Monthly: update deck/datasheet penting di Worknowledge', 'Checklist: differentiator, limitation, competitor note, FAQ']
    }, ];
}

function sopExampleCard(item) {
    return `<article class="sop-card"><strong>${esc(item.area)}</strong><p>${esc(item.purpose)}</p><ul>${item.routines.map(r=>`<li>${esc(r)}</li>`).join('')}</ul></article>`;
}

function playbookCard(item) {
    const area = (state.data.areas || []).find(a => a.id === item.area_id);
    return `<article class="playbook-card"><div><strong>${esc(item.title)}</strong><div class="meta"><span>${esc(area?.name||'Tanpa area')}</span><span>v${Number(item.version||1)}</span><span>${esc(item.status)}</span></div>${item.purpose?`<p>${esc(item.purpose)}</p>`:''}${item.trigger_context?`<div class="playbook-mini"><b>Trigger</b><span>${esc(item.trigger_context)}</span></div>`:''}${item.expected_output?`<div class="playbook-mini"><b>Output</b><span>${esc(item.expected_output)}</span></div>`:''}</div><div class="actions"><button class="btn small" data-action="edit-playbook" data-id="${item.id}">Edit</button><button class="btn small danger" data-action="delete-playbook" data-id="${item.id}">Hapus</button></div></article>`;
}

function areaBlock(area, items, mode = 'routine') {
    const body = mode === 'playbook' ?
        (items.length ? `<div class="playbook-grid">${items.map(playbookCard).join('')}</div>` : '<div class="empty">Belum ada playbook.</div>') :
        (items.length ? `<div class="routine-grid">${items.map(routineCard).join('')}</div>` : '<div class="empty">Belum ada routine.</div>');
    return `<article class="area-card" style="--cat:${esc(area.color)}"><div class="section-head"><div><h3>${esc(area.name)}</h3><div class="muted">${esc(area.purpose||'Tanpa purpose')}</div></div><div class="actions"><button class="btn small" data-action="${mode==='playbook'?'new-playbook':'new-routine'}" data-area="${area.id}">${mode==='playbook'?'Playbook':'Routine'}</button><button class="btn small" data-action="edit-area" data-id="${area.id}">Edit</button><button class="btn small danger" data-action="delete-area" data-id="${area.id}">Hapus</button></div></div>${body}</article>`;
}

function routineCard(routine, mode = 'default') {
    const area = (state.data.areas || []).find(a => a.id === routine.area_id);
    const due = routineDueToday(routine);
    const doneToday = routineDoneOn(routine, today());
    const cadence = routine.cadence === 'custom' || routine.cadence === 'weekly' ? `${routine.cadence}: ${routineDays(routine).map(d=>DAY_OPTIONS.find(x=>x[0]===d)?.[1]||d).join(', ')}` : routine.cadence;
    
    if (mode === 'command_day') {
        return `<article class="routine-card simple ${due?'due':''} ${doneToday?'done':''}" style="display:block; width:100%; padding:14px 16px; background:var(--surface); border:1px solid var(--border); border-radius:8px; box-sizing:border-box; margin-bottom:10px;">
            <div style="margin-bottom: 12px;">
                <strong style="font-size:14.5px; font-weight:600; display:block; white-space:normal; line-height:1.4; color:var(--text);">${esc(routine.title)}</strong>
                <div class="meta" style="margin-top:6px; font-size:12px; display:flex; flex-wrap:wrap; gap:10px; color:var(--dim);">
                    <span><svg viewBox="0 0 24 24" width="12" height="12" stroke="currentColor" stroke-width="2" fill="none" style="vertical-align:-2px; margin-right:4px;"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>${esc(routine.time_window||'Tanpa window')}</span>
                    <span><svg viewBox="0 0 24 24" width="12" height="12" stroke="currentColor" stroke-width="2" fill="none" style="vertical-align:-2px; margin-right:4px;"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="16"></line><line x1="8" y1="12" x2="16" y2="12"></line></svg>${fmtMinutes(Number(routine.estimate_minutes||0))}</span>
                </div>
            </div>
            <div class="actions" style="display:flex; gap:8px;">
                <button class="btn small primary" style="flex:1; justify-content:center;" data-action="complete-routine" data-id="${routine.id}">Selesai</button>
                <button class="btn small danger" style="flex:1; justify-content:center;" data-action="delete-routine" data-id="${routine.id}">Batal</button>
            </div>
        </article>`;
    }

    return `<article class="routine-card ${due?'due':''} ${doneToday?'done':''}"><div><strong>${esc(routine.title)}</strong><div class="meta"><span>${esc(area?.name||'Tanpa area')}</span><span>${esc(cadence)}</span><span>${esc(routine.time_window||'Tanpa window')}</span><span>${fmtMinutes(Number(routine.estimate_minutes||0))}</span>${doneToday?'<span class="status-chip done">Done today</span>':''}</div>${routine.description?`<p>${esc(routine.description)}</p>`:''}</div><div class="actions"><button class="btn small primary" data-action="complete-routine" data-id="${routine.id}">${doneToday?'Update done':'Done'}</button><button class="btn small" data-action="edit-routine" data-id="${routine.id}">Edit</button><button class="btn small danger" data-action="delete-routine" data-id="${routine.id}">Hapus</button></div></article>`;
}

function areaOptions(module, selected = '') {
    return (state.data.areas || []).filter(a => a.module === module && a.status !== 'archived').map(a => `<option value="${a.id}" ${Number(selected)===a.id?'selected':''}>${esc(a.name)}</option>`).join('');
}

function playbookForm(item = null, areaId = null) {
    const selectedArea = item?.area_id || areaId || '';
    modal(item ? 'Edit playbook' : 'Playbook baru', `<form id="playbookForm"><div class="form-grid"><div class="field"><label>Area Workspace</label><select name="area_id"><option value="">Tanpa area</option>${areaOptions('workspace',selectedArea)}</select></div><div class="field"><label>Status</label><select name="status"><option value="active" ${item?.status==='active'?'selected':''}>Active</option><option value="paused" ${item?.status==='paused'?'selected':''}>Paused</option><option value="archived" ${item?.status==='archived'?'selected':''}>Archived</option></select></div><div class="field span2"><label>Nama playbook</label><input name="title" required value="${esc(item?.title||'')}"></div><div class="field span2"><label>Purpose</label><textarea name="purpose" placeholder="Tujuan standar ini dipakai.">${esc(item?.purpose||'')}</textarea></div><div class="field span2"><label>Trigger / konteks pemakaian</label><textarea name="trigger_context" placeholder="Kapan AI harus memakai playbook ini?">${esc(item?.trigger_context||'')}</textarea></div><div class="field span2"><label>Checklist / SOP</label><textarea name="checklist" placeholder="- Requirement\n- Constraint\n- Risiko\n- Output">${esc(item?.checklist||'')}</textarea></div><div class="field span2"><label>Expected output</label><textarea name="expected_output" placeholder="Output yang harus muncul di notes/task.">${esc(item?.expected_output||'')}</textarea></div><div class="field span2"><label>Default task pattern</label><textarea name="default_task_pattern" placeholder="Pola task yang biasanya dibuat AI dari playbook ini.">${esc(item?.default_task_pattern||'')}</textarea></div><div class="field span2"><label>Change note ${item?`(v${Number(item.version||1)} -> v${Number(item.version||1)+1})`:''}</label><input name="change_note" value="${esc(item?.change_note||'')}" placeholder="Ringkas perubahan standar."></div></div><div class="modal-actions"><button type="button" class="btn" data-close-modal>Batal</button><button class="btn primary">Simpan</button></div></form>`);
    $('#playbookForm').onsubmit = async e => {
        e.preventDefault();
        const f = new FormData(e.target);
        try {
            await api(item ? `/api/playbooks/${item.id}` : '/api/playbooks', {
                method: item ? 'PUT' : 'POST',
                body: {
                    module: 'workspace',
                    area_id: f.get('area_id') ? Number(f.get('area_id')) : null,
                    title: f.get('title'),
                    purpose: f.get('purpose'),
                    trigger_context: f.get('trigger_context'),
                    checklist: f.get('checklist'),
                    expected_output: f.get('expected_output'),
                    default_task_pattern: f.get('default_task_pattern'),
                    status: f.get('status'),
                    change_note: f.get('change_note'),
                    sort_order: item?.sort_order || 0
                }
            });
            closeModal();
            toast(item ? 'Playbook tersimpan, versi naik' : 'Playbook dibuat');
            await reload()
        } catch (err) {
            toast(err.message, 'error')
        }
    };
}

function dayCheckboxes(selected = '') {
    const set = new Set(String(selected || '').split(',').map(x => x.trim()).filter(Boolean));
    return `<div class="day-picker">${DAY_OPTIONS.map(([id,label])=>`<label><input type="checkbox" name="days" value="${id}" ${set.has(id)?'checked':''}>${label}</label>`).join('')}</div>`;
}

function updateRoutineDayPicker() {
    const cadence = $('#routineForm [name="cadence"]')?.value;
    const wrap = $('#routineDaysWrap');
    if (!wrap) return;
    wrap.style.display = ['weekly', 'custom'].includes(cadence) ? 'flex' : 'none';
    $('#routineDaysHelp').textContent = cadence === 'weekly' ? 'Pilih hari due mingguan.' : 'Pilih hari apa saja routine ini due.';
}

function areaForm(item = null) {
    const module = item?.module || 'ardspace';
    modal(item ? 'Edit area' : 'Area baru', `<form id="areaForm"><div class="form-grid"><div class="field"><label>Module</label><select name="module"><option value="ardspace" ${module==='ardspace'?'selected':''}>Ardspace</option><option value="workspace" ${module==='workspace'?'selected':''}>Workspace</option></select></div><div class="field"><label>Status</label><select name="status"><option value="active" ${item?.status==='active'?'selected':''}>Active</option><option value="paused" ${item?.status==='paused'?'selected':''}>Paused</option><option value="archived" ${item?.status==='archived'?'selected':''}>Archived</option></select></div><div class="field span2"><label>Nama area</label><input name="name" required value="${esc(item?.name||'')}"></div><div class="field"><label>Warna</label><input type="color" name="color" value="${esc(item?.color||'#48BB78')}"></div><div class="field span2"><label>Purpose / SOP ringkas</label><textarea name="purpose">${esc(item?.purpose||'')}</textarea></div></div><div class="modal-actions"><button type="button" class="btn" data-close-modal>Batal</button><button class="btn primary">Simpan</button></div></form>`);
    $('#areaForm').onsubmit = async e => {
        e.preventDefault();
        const f = new FormData(e.target);
        try {
            await api(item ? `/api/areas/${item.id}` : '/api/areas', {
                method: item ? 'PUT' : 'POST',
                body: {
                    module: f.get('module'),
                    name: f.get('name'),
                    purpose: f.get('purpose'),
                    color: f.get('color'),
                    status: f.get('status'),
                    sort_order: item?.sort_order || 0
                }
            });
            closeModal();
            toast('Area tersimpan');
            await reload()
        } catch (err) {
            toast(err.message, 'error')
        }
    };
}

function routineForm(item = null) {
    const module = item?.module || 'ardspace';
    modal(item ? 'Edit routine' : 'Routine baru', `<form id="routineForm"><div class="form-grid"><div class="field"><label>Module</label><select name="module" id="routineModule"><option value="ardspace" ${module==='ardspace'?'selected':''}>Ardspace</option><option value="workspace" ${module==='workspace'?'selected':''}>Workspace</option></select></div><div class="field"><label>Area</label><select name="area_id" id="routineArea"><option value="">Tanpa area</option>${areaOptions(module,item?.area_id)}</select></div><div class="field span2"><label>Judul routine</label><input name="title" required value="${esc(item?.title||'')}"></div><div class="field"><label>Cadence</label><select name="cadence">${[['daily','Daily'],['weekday','Weekday'],['weekly','Weekly'],['custom','Custom days']].map(([id,label])=>`<option value="${id}" ${item?.cadence===id?'selected':''}>${label}</option>`).join('')}</select></div><div class="field" id="routineDaysWrap"><label>Hari due</label>${dayCheckboxes(item?.days)}<small id="routineDaysHelp" class="muted"></small></div><div class="field"><label>Time window</label><input name="time_window" placeholder="07:00-08:00" value="${esc(item?.time_window||'')}"></div><div class="field"><label>Estimasi menit</label><input type="number" min="0" name="estimate_minutes" value="${Number(item?.estimate_minutes||0)}"></div><div class="field"><label>Status</label><select name="status"><option value="active" ${item?.status==='active'?'selected':''}>Active</option><option value="paused" ${item?.status==='paused'?'selected':''}>Paused</option><option value="archived" ${item?.status==='archived'?'selected':''}>Archived</option></select></div><div class="field span2"><label>Deskripsi</label><textarea name="description">${esc(item?.description||'')}</textarea></div><div class="field span2"><label>Checklist</label><textarea name="checklist">${esc(item?.checklist||'')}</textarea></div></div><div class="modal-actions"><button type="button" class="btn" data-close-modal>Batal</button><button class="btn primary">Simpan</button></div></form>`);
    $('#routineModule').onchange = e => {
        $('#routineArea').innerHTML = `<option value="">Tanpa area</option>${areaOptions(e.target.value,item?.area_id)}`
    };
    $('#routineForm [name="cadence"]').onchange = updateRoutineDayPicker;
    updateRoutineDayPicker();
    $('#routineForm').onsubmit = async e => {
        e.preventDefault();
        const f = new FormData(e.target);
        const cadence = f.get('cadence');
        const days = ['weekly', 'custom'].includes(cadence) ? f.getAll('days').join(',') : '';
        try {
            await api(item ? `/api/routines/${item.id}` : '/api/routines', {
                method: item ? 'PUT' : 'POST',
                body: {
                    module: f.get('module'),
                    area_id: f.get('area_id') ? Number(f.get('area_id')) : null,
                    title: f.get('title'),
                    description: f.get('description'),
                    cadence,
                    days,
                    time_window: f.get('time_window'),
                    estimate_minutes: Number(f.get('estimate_minutes') || 0),
                    checklist: f.get('checklist'),
                    status: f.get('status'),
                    sort_order: item?.sort_order || 0
                }
            });
            closeModal();
            toast('Routine tersimpan');
            await reload()
        } catch (err) {
            toast(err.message, 'error')
        }
    };
}

function aiItemLabel(item) {
    return item.entity_type === 'project' ? 'Project' : item.entity_type === 'task' ? 'Task' : item.entity_type === 'note' ? 'Note' : 'Activity';
}

function aiReviewCard(item, index) {
    const title = item.title || item.name || '';
    const notes = item.notes || item.description || item.content || '';
    return `<article class="ai-item-card" data-ai-index="${index}" data-entity-type="${esc(item.entity_type||'activity')}"><div class="section-head"><h3>${aiItemLabel(item)} ${index+1}</h3><span class="badge">${esc(item.entity_type||'activity')}</span></div><div class="form-grid"><div class="field span2"><label>Judul</label><input data-ai-field="title" value="${esc(title)}"></div><div class="field"><label>Tipe</label><select data-ai-field="entity_type"><option value="activity" ${item.entity_type==='activity'?'selected':''}>Activity</option><option value="project" ${item.entity_type==='project'?'selected':''}>Project</option><option value="task" ${item.entity_type==='task'?'selected':''}>Task</option><option value="note" ${item.entity_type==='note'?'selected':''}>Note</option></select></div><div class="field"><label>Kuadran</label><select data-ai-field="quadrant">${quadrantOptions(item.quadrant||'Q2')}</select></div><div class="field"><label>Tanggal</label><input type="date" data-ai-field="timebox_date" value="${esc(item.timebox_date||item.deadline||item.note_date||'')}"></div><div class="field"><label>Estimasi menit</label><input type="number" min="0" data-ai-field="estimate_minutes" value="${Number(item.estimate_minutes||0)}"></div><div class="field"><label>Jam mulai</label><input type="time" data-ai-field="timebox_start" value="${esc(item.timebox_start||'')}"></div><div class="field"><label>Jam selesai</label><input type="time" data-ai-field="timebox_end" value="${esc(item.timebox_end||'')}"></div><div class="field span2"><label>Catatan</label><textarea data-ai-field="notes">${esc(notes)}</textarea></div></div></article>`;
}

function syncAIReviewEdits() {
    if (!state.aiCaptureResult?.items) return;
    $$('.ai-item-card').forEach(card => {
        const index = Number(card.dataset.aiIndex);
        const original = state.aiCaptureResult.items[index] || {};
        const entityType = $('[data-ai-field="entity_type"]', card)?.value || original.entity_type || 'activity';
        const title = $('[data-ai-field="title"]', card)?.value.trim() || 'Untitled';
        const notes = $('[data-ai-field="notes"]', card)?.value || '';
        const dateValue = $('[data-ai-field="timebox_date"]', card)?.value || null;
        const updated = {
            ...original,
            entity_type: entityType,
            title,
            notes,
            quadrant: $('[data-ai-field="quadrant"]', card)?.value || 'Q2',
            timebox_date: dateValue,
            timebox_start: $('[data-ai-field="timebox_start"]', card)?.value || null,
            timebox_end: $('[data-ai-field="timebox_end"]', card)?.value || null,
            estimate_minutes: Number($('[data-ai-field="estimate_minutes"]', card)?.value || 0)
        };
        if (entityType === 'project') {
            updated.name = title;
            updated.description = notes;
            updated.deadline = dateValue;
            delete updated.timebox_date
        }
        if (entityType === 'note') {
            updated.content = notes || title;
            updated.note_date = dateValue || today();
            updated.status = updated.status === 'ready' ? 'ready' : 'draft'
        }
        state.aiCaptureResult.items[index] = updated;
    });
}

function renderAIResult(result, type) {
    if (!result) return '<div class="empty">Belum ada hasil.</div>';
    const canApply = type === 'capture' && Array.isArray(result.items);
    const canPlan = type === 'plan' && Array.isArray(result.updates);
    if (canApply) {
        return `<div class="ai-result-head"><strong>${esc(result.capture_title||'Draft Automation Capture')}</strong><span>${esc(result.confidence||'medium')}</span></div>${result.summary?`<p class="muted ai-summary">${esc(result.summary)}</p>`:''}<div class="ai-review-list">${result.items.length?result.items.map(aiReviewCard).join(''):'<div class="empty">AI belum menghasilkan item.</div>'}</div><div class="form-grid ai-review"><div class="field span2"><label>Revisi draft dengan AI</label><textarea id="aiRevisionText" placeholder="Contoh: pecah item pertama jadi 3 task, pindahkan ke Ardspace, estimasi total 90 menit"></textarea></div><div class="field span2"><div class="actions"><button class="btn" data-action="revise-ai">Revisi draft</button><button class="btn primary" data-action="apply-ai">Commit item</button></div></div></div>`;
    }
    if (type === 'plan' && Array.isArray(result.actions)) {
        const title = result.plan_title || result.title || 'Draft Command Day';
        const summary = result.summary || 'Review draft actions sebelum diterapkan.';
        const warnings = [...(result.warnings || []), ...(result.questions || []).map(q => `Pertanyaan AI: ${q}`)];
        const warningHtml = warnings.length ? `<div class="alert warn">${warnings.map(esc).join('<br>')}</div>` : '';
        const dropped = result.dropped_actions?.length ? `<details class="ai-diagnostics"><summary>${result.dropped_actions.length} action tidak siap diterapkan</summary><div class="codebox">${esc(JSON.stringify(result.dropped_actions,null,2))}</div></details>` : '';
        const scheduleActions = result.actions.map((item, index) => ({
            ...item,
            _actionIndex: index
        })).filter(item => item.action === 'update_timebox');
        const createActions = result.actions.map((item, index) => ({
            ...item,
            _actionIndex: index
        })).filter(item => item.action !== 'update_timebox');
        const scheduleHtml = scheduleActions.length ? `<div class="schedule-review"><h3>Today Schedule Draft</h3>${scheduleActions.filter(x=>!x.deferred).sort((a,b)=>(a.timebox_start||'99:99').localeCompare(b.timebox_start||'99:99')).map(scheduleActionCard).join('')}${scheduleActions.some(x=>x.deferred)?`<h3>Ditunda / Next</h3>${scheduleActions.filter(x=>x.deferred).map(scheduleActionCard).join('')}`:''}</div>` : '';
        const createHtml = createActions.length ? `<div class="ai-review-list">${createActions.map(item=>planActionCard(item,item._actionIndex)).join('')}</div>` : '';
        const emptyHtml = !scheduleActions.length && !createActions.length ? '<div class="empty">AI belum menghasilkan schedule/action siap apply.</div>' : '';
        return `<div class="ai-result-head"><strong>${esc(title)}</strong><span>${esc(result.load_status||result.confidence||'draft')}</span></div><p class="muted ai-summary">${esc(summary)}</p>${warningHtml}${scheduleHtml}${createHtml}${emptyHtml}${dropped}<div class="form-grid ai-review"><div class="field span2"><label>Revisi draft dengan AI</label><textarea id="aiPlanRevisionText" placeholder="Contoh: geser semua personal ke malam, meeting jangan bentrok, task Maipu pecah jadi 2 sesi"></textarea></div><div class="field span2"><div class="actions"><button class="btn" data-action="revise-plan">Revisi plan</button><button class="btn primary" data-action="apply-plan">Apply plan</button></div></div></div>`;
    }
    if (canPlan) {
        const title = result.plan_title || result.title || 'Draft Daily Plan';
        const summary = result.summary || result.notes || 'Review jadwal sebelum diterapkan ke timebox.';
        return `<div class="ai-result-head"><strong>${esc(title)}</strong><span>${esc(result.confidence||'draft')}</span></div><p class="muted ai-summary">${esc(summary)}</p><div class="ai-review-list">${result.updates.map((u,index)=>`<article class="ai-item-card"><div class="section-head"><h3>Plan ${index+1}</h3><span class="badge">${esc(u.entity_type||'item')}</span></div><div class="meta"><span>ID ${esc(String(u.id||'-'))}</span><span>${esc(u.timebox_date||'Tanpa tanggal')}</span><span>${esc(u.timebox_start||'--:--')} - ${esc(u.timebox_end||'--:--')}</span></div>${u.reason?`<p class="muted ai-summary">${esc(u.reason)}</p>`:''}</article>`).join('')}</div><button class="btn primary" style="margin-top:10px" data-action="apply-plan">Terapkan timebox</button>`;
    }
    return `<div class="codebox">${esc(JSON.stringify(result,null,2))}</div>${canPlan?'<button class="btn primary" style="margin-top:8px" data-action="apply-plan">Terapkan timebox</button>':''}`;
}

function planActionCard(action, index) {
    const type = action.action || 'action';
    const module = action.module || 'workspace';
    const title = action.name || action.title || `${type} ${index+1}`;
    const isCreate = type.startsWith('create_');
    return `<article class="ai-item-card plan-action-card" data-plan-index="${index}"><div class="section-head"><h3>${esc(type.replaceAll('_',' '))}</h3><span class="badge">${esc(module)}</span></div><div class="form-grid"><div class="field"><label>Action</label><select data-plan-field="action"><option value="create_project" ${type==='create_project'?'selected':''}>Create project</option><option value="create_task" ${type==='create_task'?'selected':''}>Create task</option><option value="create_activity" ${type==='create_activity'?'selected':''}>Create activity</option><option value="update_timebox" ${type==='update_timebox'?'selected':''}>Update timebox</option><option value="suggest_routine" ${type==='suggest_routine'?'selected':''}>Suggest routine</option></select></div><div class="field"><label>Module</label><select data-plan-field="module"><option value="workspace" ${module==='workspace'?'selected':''}>Workspace</option><option value="ardspace" ${module==='ardspace'?'selected':''}>Ardspace</option></select></div><div class="field span2"><label>Judul / nama</label><input data-plan-field="title" value="${esc(title)}"></div>${type==='create_project'?`<div class="field"><label>Temp ref</label><input data-plan-field="temp_ref" value="${esc(action.temp_ref||'')}"></div><div class="field"><label>Category ID</label><input type="number" data-plan-field="category_id" value="${esc(action.category_id||'')}"></div>`:''}${type==='create_task'?`<div class="field"><label>Project ID</label><input type="number" data-plan-field="project_id" value="${esc(action.project_id||'')}"></div><div class="field"><label>Project ref</label><input data-plan-field="project_ref" value="${esc(action.project_ref||'')}"></div>`:''}${type==='update_timebox'?`<div class="field"><label>Entity type</label><select data-plan-field="entity_type"><option value="task" ${action.entity_type==='task'?'selected':''}>Task</option><option value="activity" ${action.entity_type==='activity'?'selected':''}>Activity</option></select></div><div class="field"><label>ID</label><input type="number" data-plan-field="id" value="${esc(action.id||'')}"></div>`:''}${isCreate||type==='update_timebox'?`<div class="field"><label>Tanggal</label><input type="date" data-plan-field="timebox_date" value="${esc(action.timebox_date||action.deadline||'')}"></div><div class="field"><label>Mulai</label><input type="time" data-plan-field="timebox_start" value="${esc(action.timebox_start||'')}"></div><div class="field"><label>Selesai</label><input type="time" data-plan-field="timebox_end" value="${esc(action.timebox_end||'')}"></div><div class="field"><label>Estimasi menit</label><input type="number" min="0" data-plan-field="estimate_minutes" value="${Number(action.estimate_minutes||0)}"></div>`:''}<div class="field span2"><label>Catatan / reason</label><textarea data-plan-field="notes">${esc(action.notes||action.description||action.reason||'')}</textarea></div></div></article>`;
}

function scheduleActionCard(action) {
    const index = action._actionIndex;
    const deferred = !!action.deferred;
    return `<article class="schedule-slot ${deferred?'deferred':''}" data-schedule-index="${index}"><div class="schedule-time"><input type="date" data-schedule-field="timebox_date" value="${esc(action.timebox_date||today())}"><div><input type="time" data-schedule-field="timebox_start" value="${esc(action.timebox_start||'')}"><span>-</span><input type="time" data-schedule-field="timebox_end" value="${esc(action.timebox_end||'')}"></div></div><div class="grow"><strong>${esc(action.title||`${action.entity_type} #${action.id}`)}</strong><div class="meta"><span>${esc(action.entity_type||'item')} #${esc(action.id||'')}</span><span>${deferred?'Deferred':'Scheduled'}</span><span>Est <input class="inline-number" type="number" min="0" data-schedule-field="estimate_minutes" value="${Number(action.estimate_minutes||0)}"> menit</span></div><textarea data-schedule-field="reason" placeholder="Reason">${esc(action.reason||'')}</textarea></div></article>`;
}

function syncPlanActionEdits() {
    if (!state.aiPlanResult?.actions) return;
    $$('.schedule-slot').forEach(card => {
        const index = Number(card.dataset.scheduleIndex);
        const original = state.aiPlanResult.actions[index] || {};
        state.aiPlanResult.actions[index] = {
            ...original,
            action: 'update_timebox',
            timebox_date: $('[data-schedule-field="timebox_date"]', card)?.value || today(),
            timebox_start: $('[data-schedule-field="timebox_start"]', card)?.value || null,
            timebox_end: $('[data-schedule-field="timebox_end"]', card)?.value || null,
            estimate_minutes: Number($('[data-schedule-field="estimate_minutes"]', card)?.value || 0),
            reason: $('[data-schedule-field="reason"]', card)?.value || ''
        };
    });
    $$('.plan-action-card').forEach(card => {
        const index = Number(card.dataset.planIndex);
        const original = state.aiPlanResult.actions[index] || {};
        const get = name => $(`[data-plan-field="${name}"]`, card)?.value;
        const action = get('action') || original.action;
        const updated = {
            ...original,
            action,
            module: get('module') || original.module || 'workspace'
        };
        const title = get('title') || 'Untitled';
        if (action === 'create_project') {
            updated.name = title;
            updated.description = get('notes') || '';
            updated.temp_ref = get('temp_ref') || '';
            updated.category_id = get('category_id') ? Number(get('category_id')) : null;
            updated.deadline = get('timebox_date') || null
        } else if (action === 'create_task') {
            updated.title = title;
            updated.notes = get('notes') || '';
            updated.project_id = get('project_id') ? Number(get('project_id')) : null;
            updated.project_ref = get('project_ref') || ''
        } else if (action === 'create_activity' || action === 'suggest_routine') {
            updated.title = title;
            updated.notes = get('notes') || '';
            updated.reason = get('notes') || ''
        } else if (action === 'update_timebox') {
            updated.entity_type = get('entity_type') || original.entity_type;
            updated.id = get('id') ? Number(get('id')) : original.id;
            updated.reason = get('notes') || ''
        }
        if (['create_task', 'create_activity', 'update_timebox'].includes(action)) {
            updated.timebox_date = get('timebox_date') || null;
            updated.timebox_start = get('timebox_start') || null;
            updated.timebox_end = get('timebox_end') || null;
            updated.estimate_minutes = Number(get('estimate_minutes') || 0)
        }
        state.aiPlanResult.actions[index] = updated;
    });
}

function renderBackup() {
    $('#content').innerHTML = `<div class="grid2"><section class="card"><h3>Full Backup</h3><p class="muted">Berisi snapshot SQLite, seluruh uploads, dan manifest.</p><a class="btn primary" href="/api/backup/full">Download Full Backup ZIP</a></section><section class="card"><h3>JSON Export</h3><p class="muted">Ekspor data terstruktur untuk audit atau migrasi.</p><a class="btn" href="/api/backup/json">Download JSON</a></section></div>`;
}

function renderOverview() {
    const module = state.section,
        items = allItems(module),
        projects = moduleProjects(module),
        day = today();
    const scheduled = items.filter(i => i.timebox_date === day && !['done', 'archived'].includes(i.status)).sort((a, b) => (a.timebox_start || '').localeCompare(b.timebox_start || ''));
    const range = periodRange(state.summaryPeriod);
    const periodItems = items.filter(i => i.timebox_date && i.timebox_date >= range.start && i.timebox_date <= range.end);
    const open = periodItems.filter(i => !['done', 'archived'].includes(i.status)),
        doing = open.filter(i => i.status === 'doing'),
        done = periodItems.filter(i => i.status === 'done');
    const totals = productiveTotals(module);
    $('#content').innerHTML = `<div class="section-head"><div><h3>Ringkasan produktivitas</h3><div class="muted">Estimasi dan realisasi dihitung dari item bertanggal timebox.</div></div><div class="period-select" style="display:flex; gap:16px; align-items:flex-end;"><div class="field"><label>Periode</label><select id="summaryPeriod"><option value="today" ${state.summaryPeriod==='today'?'selected':''}>Hari ini</option><option value="week" ${state.summaryPeriod==='week'?'selected':''}>Minggu ini</option><option value="month" ${state.summaryPeriod==='month'?'selected':''}>Bulan ini</option></select></div><button class="btn" data-action="go-report" style="height:42px;">Done Report</button></div></div>
  <div class="stats"><div class="stat"><b>${open.length}</b><span>Open item</span></div><div class="stat"><b>${doing.length}</b><span>Sedang berjalan</span></div><div class="stat"><b>${scheduled.length}</b><span>Timebox hari ini</span></div><div class="stat"><b>${totals.done}</b><span>Selesai di periode</span></div></div>
  <div class="stats"><div class="stat time-stat"><b>${fmtMinutes(totals.estimate)}</b><span>Estimasi produktif</span></div><div class="stat time-stat"><b>${fmtMinutes(totals.actual)}</b><span>Realisasi produktif</span></div><div class="stat time-stat"><b>${totals.scheduled}</b><span>Item terjadwal</span></div><div class="stat time-stat"><b>${totals.done}</b><span>Selesai di periode</span></div></div>
  <div class="grid2"><div class="card"><div class="section-head"><h3>Today Schedule</h3><button class="btn small" data-action="go-timebox">Buka Timebox</button></div>${scheduled.length?`<div class="list">${scheduled.slice(0,8).map(workRow).join('')}</div>`:'<div class="empty">Belum ada timebox hari ini.</div>'}</div>
  ${pulseNewsCard(module, scheduled, projects, items, totals)}</div>`;
}

function pulseNewsCard(module, scheduled, projects, items, totals) {
    const overdue = items.filter(isOverdue);
    const next = scheduled.find(i => i.timebox_start) || scheduled[0];
    const activeProjects = projects.filter(p => p.status === 'active');
    const load = totals.estimate >= 360 ? 'Padat' : totals.estimate >= 180 ? 'Cukup' : 'Ringan';
    const news = [
        next ? `Next: ${esc(next.timebox_start||'--:--')} - ${esc(next.title)}` : 'Belum ada jadwal berikutnya.',
        overdue.length ? `${overdue.length} item overdue perlu dipindah.` : 'Tidak ada overdue aktif.',
        `${activeProjects.length} project aktif, ${scheduled.length} item timebox hari ini.`,
        `Load ${load.toLowerCase()}: estimasi ${fmtMinutes(totals.estimate)}, realisasi ${fmtMinutes(totals.actual)}.`
    ];
    return `<div class="card pulse-card"><div class="section-head"><div><h3>Pulse News</h3><div class="muted">Sinyal singkat untuk bantu ambil keputusan hari ini.</div></div><button class="btn small" data-action="go-timebox">Timebox</button></div><div class="pulse-list">${news.map((item,index)=>`<div class="pulse-item ${index===1&&overdue.length?'warn':''}"><span>${index+1}</span><p>${item}</p></div>`).join('')}</div></div>`;
}

function workRow(item) {
    const kind = item.entity_type === 'task' ? `TASK - ${esc(item.project_name)}` : esc(ACTIVITY_TYPES[item.activity_type] || 'ACTIVITY');
    const time = item.timebox_date ? `<span>${fmtDate(item.timebox_date)} ${esc(item.timebox_start||'')}</span>` : '';
    const estimate = Number(item.estimate_minutes || minutesBetween(item.timebox_start, item.timebox_end) || 0);
    const actual = Number(item.actual_minutes || 0);
    const effort = `<span>Est ${fmtMinutes(estimate)}</span><span>Real ${fmtMinutes(actual)}</span>`;
    const overdue = isOverdue(item);
    const reschedule = overdue ? `<button class="btn small warn" data-action="move-tomorrow" data-type="${item.entity_type}" data-id="${item.id}">Besok</button><button class="btn small" data-action="reschedule" data-type="${item.entity_type}" data-id="${item.id}">Tanggal</button>` : '';
    const preview = (item.entity_type === 'activity' || item.entity_type === 'task') ? `<button class="btn small" data-action="preview-${item.entity_type}" data-id="${item.id}">Preview</button>` : '';
    return `<div class="row-card work-item entity-row entity-${item.entity_type} ${overdue?'overdue':''}"><span class="entity-mark">${entityLabel(item.entity_type)}</span><span class="badge ${item.quadrant.toLowerCase()}">${item.quadrant}</span><div class="grow"><strong>${esc(item.title)}</strong><div class="meta">${categoryBadge(item.category_id)}<span>${kind}</span>${time}${effort}${overdue?'<span class="status-chip overdue-chip">Overdue</span>':''}${statusChip(item.status)}</div></div><div class="actions">${reschedule}${preview}<button class="btn small" data-action="edit-${item.entity_type}" data-id="${item.id}">Edit</button><button class="btn small" data-action="files" data-type="${item.entity_type}" data-id="${item.id}" data-title="${esc(item.title)}">Files</button><button class="btn small danger" data-action="delete-${item.entity_type}" data-id="${item.id}">Hapus</button></div></div>`;
}


async function previewTask(id) {
    modal('Task preview', '<div class="loading">Merender Markdown...</div>');
    try {
        const item = await api(`/api/tasks/${id}/preview`);
        $('#modalTitle').textContent = item.title || 'Task preview';
        $('#modalBody').innerHTML = `<div class="activity-preview"><h3>Notes</h3>${item.notes_html||'<div class="empty">Tidak ada notes.</div>'}</div>`;
    } catch (e) {
        $('#modalBody').innerHTML = `<div class="alert error">${e.message}</div>`;
    }
}

async function previewActivity(id) {
    modal('Activity preview', '<div class="loading">Merender Markdown...</div>');
    try {
        const item = await api(`/api/activities/${id}/preview`);
        $('#modalTitle').textContent = item.title || 'Activity preview';
        $('#modalBody').innerHTML = `<div class="activity-preview"><h3>Notes</h3>${item.notes_html||'<div class="empty">Tidak ada notes.</div>'}${item.outcome_html?`<h3>Outcome</h3>${item.outcome_html}`:''}</div>`;
    } catch (err) {
        $('#modalBody').innerHTML = `<div class="alert error">${esc(err.message)}</div>`;
    }
}


function listToolbar() {
    return `<div class="toolbar list-toolbar" style="display:flex; flex-wrap:wrap; gap:10px; align-items:center; background:var(--surface); padding:10px; border-radius:var(--radius); border:1px solid var(--border); margin-bottom:15px;">
        <div class="search-pill" style="flex:1; min-width:200px; display:flex; align-items:center; gap:8px; background:var(--surface2); padding:4px 12px; border-radius:30px;">
            <span style="opacity:0.5; font-size:14px;">🔍</span>
            <input id="listSearch" value="${esc(state.listSearch)}" placeholder="Search..." style="border:none; background:transparent; outline:none; flex:1; font-size:14px; color:var(--text);">
        </div>
        <input type="date" id="listDate" value="${state.listDate || ''}" class="btn small" style="background:var(--surface2); border:none; border-radius:20px; padding:6px 14px;">
        <select id="listStatus" class="btn small" style="background:var(--surface2); border:none; border-radius:20px; padding:6px 14px;">
            <option value="active" ${state.listStatus==='active'?'selected':''}>Aktif</option>
            <option value="done" ${state.listStatus==='done'?'selected':''}>Selesai/Histori</option>
            <option value="archived" ${state.listStatus==='archived'?'selected':''}>Arsip</option>
            <option value="all" ${state.listStatus==='all'?'selected':''}>Semua Status</option>
        </select>
        <select id="listKind" class="btn small" style="background:var(--surface2); border:none; border-radius:20px; padding:6px 14px;">
            <option value="all" ${state.listKind==='all'?'selected':''}>Semua Tipe</option>
            <option value="project" ${state.listKind==='project'?'selected':''}>Project</option>
            <option value="task" ${state.listKind==='task'?'selected':''}>Task</option>
            <option value="activity" ${state.listKind==='activity'?'selected':''}>Activity</option>
        </select>
        <select id="listActivityType" class="btn small" style="background:var(--surface2); border:none; border-radius:20px; padding:6px 14px;">
            <option value="all" ${state.listActivityType==='all'?'selected':''}>Semua Activity</option>
            ${Object.entries(ACTIVITY_TYPES).map(([id,label])=>`<option value="${id}" ${state.listActivityType===id?'selected':''}>${label}</option>`).join('')}
        </select>
    </div>`;
}

function renderList() {
    const module = state.section,
        projects = moduleProjects(module),
        activities = moduleActivities(module);

    let html = listToolbar();

    // Advanced search logic preserving hierarchy
    const filteredProjects = projects.map(p => {
        const matchingTasks = p.tasks.map(t => ({...t, entity_type: 'task', project_name: p.name, module: p.module, category_id: p.category_id})).filter(itemVisibleInList);
        const own = { ...p, entity_type: 'project', title: p.name };
        const projectMatches = itemSearchText(own).includes(state.listSearch.trim().toLowerCase()) && (state.listKind === 'all' || state.listKind === 'project') && (state.listStatus === 'all' || (state.listStatus === 'active' ? p.status !== 'done' && p.status !== 'archived' : p.status === state.listStatus)) && (!state.listDate || p.deadline === state.listDate);
        if (projectMatches || matchingTasks.length > 0) {
            return { ...p, filteredTasks: matchingTasks, projectMatches };
        }
        return null;
    }).filter(Boolean);

    const filteredActivities = activities.map(a => ({...a, entity_type: 'activity'})).filter(itemVisibleInList);

    if (filteredProjects.length === 0 && filteredActivities.length === 0) {
        html += '<div class="empty">Tidak ada data yang cocok dengan pencarian / filter saat ini.</div>';
    } else {
        html += `<div style="display:flex; flex-direction:column; gap:20px;">`;
        if (filteredProjects.length) {
            html += `<section class="card"><h3 class="subsection-title">Projects</h3>${renderProjects(filteredProjects)}</section>`;
        }
        if (filteredActivities.length) {
            html += `<section class="card"><h3 class="subsection-title">Standalone Activities</h3><div class="list">${filteredActivities.map(workRow).join('')}</div></section>`;
        }
        html += `</div>`;
    }

    $('#content').innerHTML = html;
}

function renderProjects(projects) {
    if (!projects.length) return '<div class="empty">Belum ada project untuk filter ini.</div>';
    const kind = state.listKind;
    return projects.map(p => {
        const tasks = p.filteredTasks || p.tasks.map(t => ({
            ...t,
            entity_type: 'task',
            project_name: p.name,
            module: p.module,
            category_id: p.category_id
        })).filter(itemVisibleInList);
        const showTasks = kind !== 'project';
        return `<div class="project entity-project"><div class="project-head"><span class="entity-mark">Project</span><div class="grow"><strong>${esc(p.name)}</strong><div class="meta">${categoryBadge(p.category_id)}${statusChip(p.status)}<span>${p.deadline?`Due ${fmtDate(p.deadline)}`:'Tanpa deadline'}</span><span>${p.tasks.length} task</span></div></div><div class="project-tools"><div class="progress"><i style="width:${projectProgress(p)}%"></i></div><div class="actions"><button class="btn small" data-action="new-task" data-project="${p.id}">Task</button><button class="btn small" data-action="edit-project" data-id="${p.id}">Edit</button><button class="btn small" data-action="files" data-type="project" data-id="${p.id}" data-title="${esc(p.name)}">Files</button><button class="btn small danger" data-action="delete-project" data-id="${p.id}">Hapus</button></div></div></div>${showTasks?`<div class="project-body">${tasks.length?`<div class="list">${tasks.map(workRow).join('')}</div>`:'<div class="empty">Tidak ada task yang cocok.</div>'}</div>`:''}</div>`;
    }).join('');
}

function renderTimebox() {
    const dateValue = state.timeboxDate || today();
    state.timeboxDate = dateValue;
    const items = activeItems(state.section).filter(i => i.timebox_date === dateValue).sort((a, b) => (a.timebox_start || '').localeCompare(b.timebox_start || ''));
    const estimate = items.reduce((sum, i) => sum + Number(i.estimate_minutes || minutesBetween(i.timebox_start, i.timebox_end) || 0), 0);
    const actual = items.reduce((sum, i) => sum + Number(i.actual_minutes || 0), 0);
    $('#content').innerHTML = `<div class="section-head"><div class="field" style="max-width:210px"><label>Tanggal</label><input type="date" id="timeboxDate" value="${dateValue}"></div><button class="btn" data-action="today">Hari ini</button></div><div class="stats"><div class="stat time-stat"><b>${fmtMinutes(estimate)}</b><span>Total estimasi</span></div><div class="stat time-stat"><b>${fmtMinutes(actual)}</b><span>Total realisasi</span></div><div class="stat time-stat"><b>${items.length}</b><span>Item aktif</span></div><div class="stat time-stat"><b>${fmtMinutes(Math.max(0,estimate-actual))}</b><span>Sisa estimasi</span></div></div><div class="timeline">${items.length?items.map(i=>`<div class="time-row"><div class="time">${esc(i.timebox_start||'--:--')}<br>${esc(i.timebox_end||'')}</div>${workRow(i)}</div>`).join(''):'<div class="empty">Tidak ada jadwal pada tanggal ini.</div>'}</div>`;
}

function bindDashboardCapture() {
    const form = $('#dashboardCaptureForm');
    if (!form) return;
    const file = $('#captureFile');
    if (file) file.onchange = async e => {
        const chosen = e.target.files?.[0];
        if (!chosen) return;
        try {
            form.elements.text.value = await chosen.text()
        } catch (err) {
            toast('File tidak bisa dibaca', 'error')
        }
    };
    form.onsubmit = async e => {
        e.preventDefault();
        const f = new FormData(e.target),
            text = String(f.get('text') || '').trim();
        if (!text) {
            toast('Capture text masih kosong', 'error');
            return
        }
        $('#dashboardCaptureOutput').innerHTML = '<div class="loading">Menyusun draft AI...</div>';
        try {
            state.aiCaptureResult = await api('/api/ai/capture', {
                method: 'POST',
                body: {
                    text,
                    module: f.get('module')
                }
            });
            renderOverview()
        } catch (err) {
            toast(err.message, 'error');
            $('#dashboardCaptureOutput').innerHTML = `<div class="alert error">${esc(err.message)}</div>`
        }
    };
}

function aiPlanProjectOptions(module = 'mixed') {
    const projects = (state.data.projects || []).filter(p => module === 'mixed' || p.module === module);
    return `<option value="">AI pilih / tidak ada</option>${projects.map(p=>`<option value="${p.id}">${esc(p.name)} (${esc(p.module)})</option>`).join('')}`;
}

function aiPlanCategoryOptions() {
    return `<option value="">Default Workspace</option>${(state.data.categories||[]).map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join('')}`;
}

function updatePlanIntentFields() {
    const form = $('#aiPlanModalForm');
    if (!form) return;
    const intent = form.elements.intent.value;
    const target = form.elements.target_type.value;
    $$('[data-intent-panel]', form).forEach(el => {
        const modes = (el.dataset.intentPanel || '').split(',');
        el.style.display = modes.includes(intent) ? 'flex' : 'none';
    });
    const projectWrap = $('[data-plan-project-wrap]', form);
    const categoryWrap = $('[data-plan-category-wrap]', form);
    const createWrap = $('[data-plan-create-wrap]', form);
    if (projectWrap) projectWrap.style.display = ['single_item', 'bulk_tasks'].includes(intent) && target !== 'activity' ? 'flex' : 'none';
    if (categoryWrap) categoryWrap.style.display = ['single_item', 'bulk_tasks', 'project_breakdown'].includes(intent) ? 'flex' : 'none';
    if (createWrap) createWrap.style.display = ['single_item', 'bulk_tasks'].includes(intent) && target !== 'activity' ? 'flex' : 'none';
}

function aiPlanModal() {
    const current = state.section === 'command' ? 'mixed' : (['workspace', 'ardspace'].includes(state.section) ? state.section : 'mixed');
    modal('Plan Day', `<form id="aiPlanModalForm" class="form-grid ai-plan-form"><div class="field"><label>Tanggal</label><input type="date" name="date" value="${today()}"></div><div class="field"><label>Konteks</label><select name="module"><option value="mixed" ${current==='mixed'?'selected':''}>Mixed Day</option><option value="workspace" ${current==='workspace'?'selected':''}>Workspace</option><option value="ardspace" ${current==='ardspace'?'selected':''}>Ardspace</option></select></div><div class="field span2"><label>Jalur Plan Day</label><select name="intent"><option value="schedule_day">Schedule / Arrange Day - atur jam item existing</option><option value="reschedule">Schedule / Reschedule - pindahkan overdue/sisa</option><option value="single_item">Capture / Create - tambah single task/activity</option><option value="bulk_tasks">Capture / Create - tambah banyak task</option><option value="project_breakdown">Capture / Create - buat project + task</option></select></div><div class="field"><label>Tipe target</label><select name="target_type"><option value="auto">AI pilih</option><option value="task">Task dalam project</option><option value="activity">Activity one-off</option><option value="project">Project</option></select></div><div class="field" data-plan-project-wrap><label>Project target</label><select name="project_id">${aiPlanProjectOptions(current)}</select></div><div class="field" data-plan-category-wrap><label>Kategori Workspace</label><select name="category_id">${aiPlanCategoryOptions()}</select></div><label class="toggle" data-plan-create-wrap><span>Boleh buat project baru<small>Hanya untuk jalur Capture / Create.</small></span><input type="checkbox" name="create_project"><span class="toggle-ui"></span></label><div class="field" data-intent-panel="bulk_tasks,project_breakdown"><label>Maks item/task</label><input type="number" name="max_items" min="1" max="20" value="8"></div><div class="field" data-intent-panel="schedule_day,reschedule,single_item,bulk_tasks"><label>Mulai preferensi</label><input type="time" name="preferred_start"></div><div class="field" data-intent-panel="schedule_day,reschedule,single_item,bulk_tasks"><label>Selesai preferensi</label><input type="time" name="preferred_end"></div><div class="field span2"><label>Instruksi</label><textarea name="note" placeholder="Schedule: susun item existing dari jam 13:00-17:00, fokus video Ahnlab dulu, yang tidak muat pindah besok. Capture: buat task review datasheet Maipu 45 menit."></textarea></div><div class="field span2"><div class="actions"><button class="btn primary">Generate plan</button><button type="button" class="btn" data-close-modal>Tutup</button></div></div></form><div id="aiPlanModalOutput" style="margin-top:12px">${renderAIResult(state.aiPlanResult,'plan')}</div>`);
    const form = $('#aiPlanModalForm');
    form.onchange = e => {
        if (['intent', 'target_type', 'module'].includes(e.target.name)) {
            if (e.target.name === 'module') form.elements.project_id.innerHTML = aiPlanProjectOptions(e.target.value);
            updatePlanIntentFields()
        }
    };
    updatePlanIntentFields();
    form.onsubmit = async e => {
        e.preventDefault();
        const f = new FormData(e.target);
        $('#aiPlanModalOutput').innerHTML = '<div class="loading">Menyusun proposal jadwal...</div>';
        try {
            state.aiPlanResult = await api('/api/ai/plan-day', {
                method: 'POST',
                body: {
                    date: f.get('date'),
                    module: f.get('module'),
                    intent: f.get('intent'),
                    target_type: f.get('target_type'),
                    project_id: f.get('project_id') ? Number(f.get('project_id')) : null,
                    category_id: f.get('category_id') ? Number(f.get('category_id')) : null,
                    create_project: f.get('create_project') === 'on',
                    max_items: Number(f.get('max_items') || 8),
                    preferred_start: f.get('preferred_start') || '',
                    preferred_end: f.get('preferred_end') || '',
                    note: f.get('note')
                }
            });
            $('#aiPlanModalOutput').innerHTML = renderAIResult(state.aiPlanResult, 'plan')
        } catch (err) {
            toast(err.message, 'error');
            $('#aiPlanModalOutput').innerHTML = `<div class="alert error">${esc(err.message)}</div>`
        }
    };
}

function renderAI() {
    const ai = state.data.ai;
    $('#content').innerHTML = `<div class="grid2"><section class="card"><h3>DeepSeek Agent</h3><form id="aiSettingsForm" class="form-grid"><input type="hidden" name="ai_capture_mode" value="direct"><div class="field span2"><label>DeepSeek API Key ${ai.deepseek_configured?'(sudah tersimpan - kosongkan untuk mempertahankan)':''}</label><input type="password" name="deepseek_api_key" autocomplete="new-password" placeholder="sk-..."></div><div class="field span2"><label>Blog Publish Webhook URL</label><input name="publish_content_webhook_url" value="${esc(ai.publish_content_webhook_url||'https://n8n.alindra.my.id/webhook/publish-blog')}" placeholder="https://n8n.alindra.my.id/webhook/publish-blog"></div><div class="toggle-row"><label class="toggle"><span>Hapus DeepSeek key<small>Kosongkan API key DeepSeek terenkripsi saat disimpan.</small></span><input type="checkbox" name="clear_deepseek_key"><span class="toggle-ui"></span></label></div><div class="field span2"><div class="actions"><button class="btn primary">Simpan konfigurasi</button><button type="button" class="btn" data-action="test-ai">Test Connection</button></div></div></form></section><section class="card"><h3>Status DeepSeek Agent</h3><div class="row-card"><div class="grow"><strong>Direct AI</strong><div class="meta">Model ${esc(ai.deepseek_model||'deepseek-chat')}</div></div><span class="badge">${ai.deepseek_configured?'READY':'OFF'}</span></div><div class="row-card"><div class="grow"><strong>Blog Publish</strong><div class="meta">Endpoint PDF: image multipart via query type=image, lalu JSON action publish/unpublish.</div></div><span class="badge">${ai.publish_content_webhook_url?'READY':'SET'}</span></div></section></div>`;
    $('#aiSettingsForm').onsubmit = async e => {
        e.preventDefault();
        const f = new FormData(e.target);
        try {
            await api('/api/ai/settings', {
                method: 'PUT',
                body: {
                    capture_webhook_url: '',
                    plan_webhook_url: '',
                    publish_content_webhook_url: f.get('publish_content_webhook_url'),
                    publish_image_webhook_url: '',
                    bearer_token: '',
                    deepseek_api_key: f.get('deepseek_api_key'),
                    ai_capture_mode: 'direct',
                    calendar_enabled: false,
                    clear_token: true,
                    clear_deepseek_key: f.get('clear_deepseek_key') === 'on'
                }
            });
            toast('Konfigurasi AI Agent tersimpan');
            await reload()
        } catch (err) {
            toast(err.message, 'error')
        }
    };
}


function legacyNoteEditor(note) {
    if (!note) return '<div class="empty">Pilih tulisan atau buat tulisan baru.</div>';
    return `<form id="noteForm"><div class="form-grid"><div class="field span2"><label>Judul</label><input name="title" required value="${esc(note.title)}"></div><div class="field"><label>Tipe</label><select name="entry_type">${[['diary','Diary'],['journal','Journal'],['insight','Insight'],['technical','Technical Note'],['draft_blog','Draft Internal']].map(([id,l])=>`<option value="${id}" ${note.entry_type===id?'selected':''}>${l}</option>`).join('')}</select></div><div class="field"><label>Kategori</label><select name="category_id"><option value="">Tanpa kategori</option>${state.data.note_categories.map(c=>`<option value="${c.id}" ${note.category_id===c.id?'selected':''}>${esc(c.name)}</option>`).join('')}</select></div><div class="field"><label>Tanggal</label><input type="date" name="note_date" value="${note.note_date}"></div><div class="field"><label>Slug internal</label><input name="slug" value="${esc(note.slug)}"></div><div class="field"><label>Status</label><select name="status">${['draft','ready','archived'].map(id=>`<option ${note.status===id?'selected':''}>${id}</option>`).join('')}</select></div><input type="hidden" name="visibility" value="internal"><div class="field span2"><label>Keywords</label><input name="keywords" value="${esc(note.keywords)}"></div><div class="field span2"><label>Content (Markdown)</label><textarea class="editor-content" name="content" id="noteContent">${esc(note.content)}</textarea></div></div><div class="modal-actions"><button type="button" class="btn danger" data-action="delete-note" data-id="${note.id}">Hapus</button><button class="btn primary">Simpan tulisan</button></div></form><hr style="border-color:var(--border);border-style:solid;border-width:1px 0 0;margin:22px 0"><div class="section-head"><div><h3>Gambar & file</h3><div class="muted" style="font-size:11px">Upload gambar, tekan Insert, atau paste screenshot langsung ke editor Markdown.</div></div></div><form id="noteUploadForm"><div class="field"><div class="file-input-wrapper"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg><span>Pilih File...</span><input type="file" name="file" required onchange="this.previousElementSibling.textContent = this.files[0] ? this.files[0].name : 'Pilih File...'"></div></div><div style="margin:8px 0"><button class="btn">Upload file</button></div></form><div id="noteAttachments"><div class="loading">Memuat file...</div></div>`;
}

async function deleteEntity(type, id) {
    if (!confirm(`Hapus ${type} ini?`)) return;
    try {
        await api(`/api/${type==='category'?'categories':type==='project'?'projects':type==='task'?'tasks':type==='activity'?'activities':'notes'}/${id}`, {
            method: 'DELETE'
        });
        toast('Data dihapus');
        if (type === 'note') state.selectedNoteId = null;
        await reload()
    } catch (err) {
        toast(err.message, 'error')
    }
}

// Global events
document.addEventListener('change', e => {
    if (e.target.id === 'timeboxDate') {
        state.timeboxDate = e.target.value;
        renderTimebox();
    }
});


document.addEventListener('click', async e => {
    // Add logic to toggle actions dropdown
    const actionToggle = e.target.closest('#mobileActionsToggle');
    if (actionToggle) {
        $('#topActions').classList.toggle('show');
        return;
    }
    // Also close dropdown if click outside
    if ($('#topActions') && $('#topActions').classList.contains('show') && !e.target.closest('.top-actions') && !e.target.closest('#mobileActionsToggle')) {
        $('#topActions').classList.remove('show');
    }

    const close = e.target.closest('[data-close-modal]');
    if (close) {
        closeModal();
        return
    }
    const mobile = e.target.closest('[data-mobile-section]');
    if (mobile) {
        state.section = mobile.dataset.mobileSection;
        state.view = 'overview';
        if (state.section === 'ardnotes') {
            state.noteMode = 'notes';
            state.selectedNoteId = null;
            state.noteEditingId = null;
        }
        render();
        return
    }
    const more = e.target.closest('[data-mobile-more]');
    if (more) {
        $('#sidebar').classList.add('open');
        $('#scrim').classList.add('show');
        return
    }
    const side = e.target.closest('[data-section]');
    if (side) {
        state.section = side.dataset.section;
        state.view = 'overview';
        if (state.section === 'ardnotes') {
            state.noteMode = 'notes';
            state.selectedNoteId = null;
            state.noteEditingId = null;
        }
        $('#sidebar').classList.remove('open');
        $('#scrim').classList.remove('show');
        render();
        return
    }
    const tab = e.target.closest('[data-view]');
    if (tab) {
        state.view = tab.dataset.view;
        render();
        return
    }
    const noteMode = e.target.closest('[data-note-mode]');
    if (noteMode) {
        state.noteMode = noteMode.dataset.noteMode;
        state.selectedNoteId = null;
        state.noteEditingId = null;
        renderNotes();
        return
    }
    const note = e.target.closest('[data-select-note]');
    if (note) {
        state.selectedNoteId = Number(note.dataset.selectNote);
        state.noteEditingId = null;
        renderNotes();
        return
    }
    const action = e.target.closest('[data-action]');
    if (!action) return;
    const id = Number(action.dataset.id || 0);
    if (action.dataset.action === 'new-category') categoryForm();
    else if (action.dataset.action === 'edit-category') categoryForm(state.data.categories.find(x => x.id === id));
    else if (action.dataset.action === 'delete-category') deleteEntity('category', id);
    else if (action.dataset.action === 'new-project') projectForm();
    else if (action.dataset.action === 'edit-project') projectForm(state.data.projects.find(x => x.id === id));
    else if (action.dataset.action === 'delete-project') deleteEntity('project', id);
    else if (action.dataset.action === 'new-task') taskForm(null, Number(action.dataset.project));
    else if (action.dataset.action === 'edit-task') taskForm(findWorkItem('task', id));
    else if (action.dataset.action === 'delete-task') deleteEntity('task', id);
    else if (action.dataset.action === 'new-activity') activityForm();
    else if (action.dataset.action === 'edit-activity') activityForm(findWorkItem('activity', id));
    else if (action.dataset.action === 'delete-activity') deleteEntity('activity', id);
    else if (action.dataset.action === 'preview-activity') previewActivity(id);
    else if (action.dataset.action === 'preview-task') previewTask(id);
    else if (action.dataset.action === 'move-tomorrow') {
        try {
            await saveWorkItemDate(action.dataset.type, id, addDays(today(), 1));
            toast('Dipindah ke besok');
            await reload()
        } catch (err) {
            toast(err.message, 'error')
        }
    } else if (action.dataset.action === 'reschedule') rescheduleForm(action.dataset.type, id);
    else if (action.dataset.action === 'files') filesModal(action.dataset.type, Number(action.dataset.id), action.dataset.title);
    else if (action.dataset.action === 'toggle-deferred') {
        state.deferredExpanded = !state.deferredExpanded;
        renderCommandDay()
    } else if (action.dataset.action === 'new-note') newNote();
    else if (action.dataset.action === 'new-blog-note') newBlogNote();
    else if (action.dataset.action === 'edit-note-mode') {
        state.noteEditingId = id;
        renderNotes()
    } else if (action.dataset.action === 'cancel-note-edit') {
        state.noteEditingId = null;
        renderNotes()
    } else if (action.dataset.action === 'publish-note') {
        try {
            toast('Publish: upload gambar lalu konten...');
            await api(`/api/notes/${id}/publish`, {
                method: 'POST',
                body: {}
            });
            state.noteEditingId = null;
            toast('Blog dipublish');
            await reload()
        } catch (err) {
            toast(err.message, 'error')
        }
    } else if (action.dataset.action === 'unpublish-note') {
        if (confirm('Unpublish blog ini dari notes.alindra.my.id?')) {
            try {
                toast('Mengirim unpublish ke n8n...');
                await api(`/api/notes/${id}/unpublish`, {
                    method: 'POST',
                    body: {}
                });
                state.noteEditingId = null;
                toast('Blog di-unpublish');
                await reload()
            } catch (err) {
                toast(err.message, 'error')
            }
        }
    } else if (action.dataset.action === 'delete-note') deleteEntity('note', id);
    else if (action.dataset.action === 'open-detail') openReadDetail(action.dataset.kind, id);
    else if (action.dataset.action === 'new-asset') assetForm();
    else if (action.dataset.action === 'edit-asset') assetForm((state.data.work_assets || []).find(x => x.id === id));
    else if (action.dataset.action === 'delete-asset') {
        if (confirm('Hapus asset ini?')) {
            try {
                await api(`/api/work-assets/${id}`, {
                    method: 'DELETE'
                });
                toast('Asset dihapus');
                await reload()
            } catch (err) {
                toast(err.message, 'error')
            }
        }
    } else if (action.dataset.action === 'new-tool') toolForm(null);
    else if (action.dataset.action === 'edit-tool') toolForm((state.data.tools || []).find(x => x.id === id));
    else if (action.dataset.action === 'delete-tool') {
        if (confirm('Hapus shortcut ini?')) {
            try {
                await api(`/api/tools/${id}`, {
                    method: 'DELETE'
                });
                toast('Shortcut dihapus');
                await reload()
            } catch (err) {
                toast(err.message, 'error')
            }
        }
    } else if (action.dataset.action === 'new-area') areaForm();
    else if (action.dataset.action === 'edit-area') areaForm((state.data.areas || []).find(x => x.id === id));
    else if (action.dataset.action === 'delete-area') {
        if (confirm('Hapus area ini? Routine di dalamnya ikut terhapus.')) {
            try {
                await api(`/api/areas/${id}`, {
                    method: 'DELETE'
                });
                toast('Area dihapus');
                await reload()
            } catch (err) {
                toast(err.message, 'error')
            }
        }
    } else if (action.dataset.action === 'new-playbook') playbookForm(null, Number(action.dataset.area || 0) || null);
    else if (action.dataset.action === 'edit-playbook') playbookForm((state.data.playbooks || []).find(x => x.id === id));
    else if (action.dataset.action === 'delete-playbook') {
        if (confirm('Hapus playbook ini?')) {
            try {
                await api(`/api/playbooks/${id}`, {
                    method: 'DELETE'
                });
                toast('Playbook dihapus');
                await reload()
            } catch (err) {
                toast(err.message, 'error')
            }
        }
    } else if (action.dataset.action === 'show-sop-examples') sopExamplesModal();
    else if (action.dataset.action === 'new-routine') routineForm();
    else if (action.dataset.action === 'edit-routine') routineForm((state.data.routines || []).find(x => x.id === id));
    else if (action.dataset.action === 'delete-routine') {
        if (confirm('Hapus routine ini?')) {
            try {
                await api(`/api/routines/${id}`, {
                    method: 'DELETE'
                });
                toast('Routine dihapus');
                await reload()
            } catch (err) {
                toast(err.message, 'error')
            }
        }
    } else if (action.dataset.action === 'complete-routine') {
        try {
            await api(`/api/routines/${id}/complete`, {
                method: 'POST',
                body: {
                    done_date: today(),
                    notes: ''
                }
            });
            toast('Routine selesai hari ini');
            await reload()
        } catch (err) {
            toast(err.message, 'error')
        }
    } else if (action.dataset.action === 'focus-item') {
        state.timer = {
            running: false,
            startedAt: null,
            elapsed: 0,
            type: action.dataset.type,
            id: Number(action.dataset.id)
        };
        saveTimer();
        state.section = 'focus';
        render()
    } else if (action.dataset.action === 'start-focus') {
        if (!state.timer.type) {
            toast('Pilih item fokus dulu', 'error');
            return
        }
        if (!state.timer.running) {
            document.querySelector('.focus-fullscreen')?.classList.add('minimal');
            state.timer.running = true;
            state.timer.startedAt = Date.now();
            saveTimer();
            renderFocusTimer()
        }
    } else if (action.dataset.action === 'pause-focus') {
        if (state.timer.running) {
            state.timer.elapsed = timerSeconds();
            state.timer.running = false;
            document.querySelector('.focus-fullscreen')?.classList.remove('minimal');
            state.timer.startedAt = null;
            saveTimer();
            renderFocusTimer()
        }
    } else if (action.dataset.action === 'reset-focus') {
        state.timer = {
            running: false,
            startedAt: null,
            elapsed: 0,
            type: state.timer.type,
            id: state.timer.id
        };
        saveTimer();
        renderFocusTimer()
    } else if (action.dataset.action === 'stop-focus') {
        try {
            await saveFocusSession(false)
        } catch (err) {
            toast(err.message, 'error')
        }
    } else if (action.dataset.action === 'complete-focus') {
        try {
            await saveFocusSession(true)
        } catch (err) {
            toast(err.message, 'error')
        }
    } else if (action.dataset.action === 'open-ai-plan') aiPlanModal();
    else if (e.target.id === 'timeboxDate') {
        state.timeboxDate = e.target.value;
        renderTimebox();
    }

    if (action.dataset.action === 'go-timebox') {
        state.view = 'timebox';
        render()
    } else if (action.dataset.action === 'today') {
        state.timeboxDate = today();
        renderTimebox()
    } else if (action.dataset.action === 'focus-fullscreen') {
        state.focusFullscreen = true;
        renderFocusFullscreen();
    } else if (action.dataset.action === 'focus-exit-fs') {
        state.focusFullscreen = false;
        const overlay = document.getElementById('focusFullscreenOverlay');
        if (overlay) overlay.remove();
        renderFocusTimer();
    } else if (action.dataset.action === 'voice-capture') {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRecognition) {
            toast('Voice capture belum didukung browser ini', 'error');
            return
        }
        const recognition = new SpeechRecognition();
        recognition.lang = 'id-ID';
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;
        recognition.onresult = e => {
            const text = e.results[0][0].transcript;
            const input = $('#dashboardCaptureForm textarea[name="text"]');
            if (input) input.value = `${input.value ? `${input.value}\n` : ''}${text}`;
            toast('Voice masuk ke capture text')
        };
        recognition.onerror = e => toast(`Voice capture gagal: ${e.error||'browser menolak microphone'}`, 'error');
        recognition.onstart = () => toast('Listening...');
        recognition.start();
    } else if (action.dataset.action === 'quick-voice') {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRecognition) {
            toast('Voice belum didukung browser ini', 'error');
            return
        }
        const recognition = new SpeechRecognition();
        recognition.lang = 'id-ID';
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;
        recognition.onresult = e => {
            const text = e.results[0][0].transcript;
            const input = $('#quickCaptureForm textarea[name="text"]');
            if (input) input.value = `${input.value ? `${input.value}\n` : ''}${text}`;
            toast('Voice masuk ke capture')
        };
        recognition.onerror = e => toast(`Voice gagal: ${e.error||'browser menolak microphone'}`, 'error');
        recognition.onstart = () => toast('Listening...');
        recognition.start();
    } else if (action.dataset.action === 'test-ai') {
        try {
            const r = await api('/api/ai/test', {
                method: 'POST',
                body: {}
            });
            toast(`Connection OK: ${JSON.stringify(r.response).slice(0,120)}`)
        } catch (err) {
            toast(err.message, 'error')
        }
    } else if (action.dataset.action === 'revise-ai') {
        syncAIReviewEdits();
        const revision = String($('#aiRevisionText')?.value || '').trim();
        if (!revision) {
            toast('Instruksi revisi masih kosong', 'error');
            return
        }
        try {
            const module = state.aiCaptureResult?.items?.[0]?.module || state.section || 'workspace';
            toast('Merevisi draft AI...');
            // Tunjukkan loading di output yang aktif (mobile: quickCaptureOutput, desktop: dashboardCaptureOutput)
            const outEl = $('#quickCaptureOutput') || $('#dashboardCaptureOutput');
            if (outEl) outEl.innerHTML = '<div class="loading">Merevisi draft...</div>';
            state.aiCaptureResult = await api('/api/ai/capture', {
                method: 'POST',
                body: {
                    text: state.aiCaptureResult?.summary || 'Revisi draft',
                    module: ['workspace', 'ardspace'].includes(module) ? module : 'workspace',
                    revision,
                    draft: state.aiCaptureResult
                }
            });
            // Fix: jika ada output container (mobile quick capture), update di sana — jangan render() penuh
            // yang akan mereset halaman dan menghilangkan hasil revisi
            const rendered = renderAIResult(state.aiCaptureResult, 'capture');
            if ($('#quickCaptureOutput')) {
                $('#quickCaptureOutput').innerHTML = rendered
            } else if ($('#dashboardCaptureOutput')) {
                $('#dashboardCaptureOutput').innerHTML = rendered
            } else {
                render()
            }
        } catch (err) {
            toast(err.message, 'error');
            const outEl = $('#quickCaptureOutput') || $('#dashboardCaptureOutput');
            if (outEl) outEl.innerHTML = `<div class="alert error">${esc(err.message)}</div>`
        }
    } else if (action.dataset.action === 'apply-ai') {
        syncAIReviewEdits();
        try {
            await api('/api/ai/apply', {
                method: 'POST',
                body: {
                    items: state.aiCaptureResult.items
                }
            });
            state.aiCaptureResult = null;
            toast('Item AI diterapkan');
            await reload()
        } catch (err) {
            toast(err.message, 'error')
        }
    } else if (action.dataset.action === 'revise-plan') {
        syncPlanActionEdits();
        const revision = String($('#aiPlanRevisionText')?.value || '').trim();
        if (!revision) {
            toast('Instruksi revisi masih kosong', 'error');
            return
        }
        try {
            toast('Merevisi plan...');
            state.aiPlanResult = await api('/api/ai/plan-day', {
                method: 'POST',
                body: {
                    date: today(),
                    module: 'mixed',
                    note: state.aiPlanResult?.summary || '',
                    revision,
                    draft: state.aiPlanResult
                }
            });
            const out = $('#aiPlanModalOutput');
            if (out) out.innerHTML = renderAIResult(state.aiPlanResult, 'plan');
            else render()
        } catch (err) {
            toast(err.message, 'error')
        }
    } else if (action.dataset.action === 'apply-plan') {
        syncPlanActionEdits();
        try {
            const actions = state.aiPlanResult.actions || [];
            await api('/api/ai/apply-plan', {
                method: 'POST',
                body: {
                    updates: actions.length ? [] : (state.aiPlanResult.updates || []),
                    actions
                }
            });
            state.aiPlanResult = null;
            toast('Plan diterapkan');
            closeModal();
            await reload()
        } catch (err) {
            toast(err.message, 'error')
        }
    }
});

document.addEventListener('input', e => {
    if (e.target.id === 'listSearch') {
        state.listSearch = e.target.value;
        renderList();
        const input = $('#listSearch');
        if (input) {
            input.focus();
            input.setSelectionRange(input.value.length, input.value.length)
        }
    } else if (e.target.id === 'globalSearch') {
        state.globalSearch = e.target.value;
        renderGlobalSearch();
        const input = $('#globalSearch');
        if (input) {
            input.focus();
            input.setSelectionRange(input.value.length, input.value.length)
        }
    } else if (e.target.id === 'assetSearch') {
        state.assetSearch = e.target.value;
        renderWorknowledge();
        const input = $('#assetSearch');
        if (input) {
            input.focus();
            input.setSelectionRange(input.value.length, input.value.length)
        }
    } else if (e.target.id === 'toolSearch') {
        state.toolSearch = e.target.value;
        renderTools();
        const input = $('#toolSearch');
        if (input) {
            input.focus();
            input.setSelectionRange(input.value.length, input.value.length)
        }
    }
});
document.addEventListener('change', e => {
    if (e.target.id === 'timeboxDate') {
        state.timeboxDate = e.target.value;
        renderTimebox()
    } else if (e.target.id === 'summaryPeriod') {
        state.summaryPeriod = e.target.value;
        renderOverview()
    } else if (e.target.id === 'listStatus') {
        state.listStatus = e.target.value;
        renderList()
    } else if (e.target.id === 'listKind') {
        state.listKind = e.target.value;
        renderList()
    } else if (e.target.id === 'listActivityType') {
        state.listActivityType = e.target.value;
        renderList()
    } else if (e.target.id === 'assetType') {
        state.assetType = e.target.value;
        renderWorknowledge()
    } else if (e.target.id === 'assetStatus') {
        state.assetStatus = e.target.value;
        renderWorknowledge()
    } else if (e.target.id === 'focusSelect') {
        const [type, id] = (e.target.value || ':').split(':');
        state.timer = {
            running: false,
            startedAt: null,
            elapsed: 0,
            type,
            id: id ? Number(id) : null
        };
        saveTimer();
        renderFocusTimer()
    }
});

    if ($('#mobileMenuBtn')) $('#mobileMenuBtn').onclick = () => {
        $('#sidebar').classList.add('open');
        $('#scrim').classList.add('show');
    };

$('#scrim').onclick = () => {
    $('#sidebar').classList.remove('open');
    $('#scrim').classList.remove('show')
};
setInterval(() => {
    if (state.section === 'focus' && state.timer.running) {
        if (state.focusFullscreen) renderFocusFullscreen();
        else renderFocusTimer();
    }
}, 1000);

reload().catch(err => {
    $('#content').innerHTML = `<div class="alert error">Gagal memuat: ${esc(err.message)}</div>`
});




window.setAppMode = function(mode) {
    localStorage.setItem('paralife_mode', mode);
    document.documentElement.setAttribute('data-mode', mode);
    renderSettings();
};

function renderSettings() {
    const mode = localStorage.getItem('paralife_mode') || 'dark';
    $('#content').innerHTML = `
    <div class="grid2">
      
      


      <div class="card" style="grid-column:1/-1">
        <h3>AI Agent Configuration</h3>
        <p class="muted" style="margin-top:-5px;margin-bottom:15px">Konfigurasi Universal AI Gateway (DeepSeek, Gemini, ChatGPT, Custom).</p>
        <form id="aiConfigForm" class="form-stack">
          <div><label>AI Provider Utama</label>
             <select name="ai_capture_mode" onchange="document.querySelectorAll('.ai-provider-fields').forEach(e=>e.style.display='none'); document.getElementById('provider_fields_'+this.value).style.display='block';">
                <option value="deepseek" ${state.data.ai?.ai_capture_mode === 'deepseek' || !state.data.ai?.ai_capture_mode ? 'selected' : ''}>DeepSeek (Direct)</option>
                <option value="gemini" ${state.data.ai?.ai_capture_mode === 'gemini' ? 'selected' : ''}>Gemini (Google AI)</option>
                <option value="chatgpt" ${state.data.ai?.ai_capture_mode === 'chatgpt' ? 'selected' : ''}>ChatGPT (OpenAI)</option>
                <option value="custom" ${state.data.ai?.ai_capture_mode === 'custom' ? 'selected' : ''}>Custom (Sumopod / OpenAI Compatible)</option>
             </select>
          </div>
          
          <div id="provider_fields_deepseek" class="ai-provider-fields" style="display: ${state.data.ai?.ai_capture_mode === 'deepseek' || !state.data.ai?.ai_capture_mode ? 'block' : 'none'}; padding:15px; border:1px solid var(--border); border-radius:5px; margin-top:5px; background: rgba(0,0,0,0.02)">
             <div><label>DeepSeek API Key</label><input name="deepseek_api_key" type="password" placeholder="${state.data.ai?.masked_deepseek_key ? 'Tersimpan: ' + state.data.ai.masked_deepseek_key : 'sk-...'}" autocomplete="off"></div>
             <div class="toggle"><label>Hapus DeepSeek key<small>Centang untuk menghapus key dari server.</small></label><input type="checkbox" name="clear_deepseek_key"><div class="toggle-ui"></div></div>
          </div>

          <div id="provider_fields_gemini" class="ai-provider-fields" style="display: ${state.data.ai?.ai_capture_mode === 'gemini' ? 'block' : 'none'}; padding:15px; border:1px solid var(--border); border-radius:5px; margin-top:5px; background: rgba(0,0,0,0.02)">
             <div><label>Gemini API Key</label><input name="gemini_api_key" type="password" placeholder="${state.data.ai?.masked_gemini_key ? 'Tersimpan: ' + state.data.ai.masked_gemini_key : 'AIza...'}" autocomplete="off"></div>
             <div class="toggle"><label>Hapus Gemini key</label><input type="checkbox" name="clear_gemini_key"><div class="toggle-ui"></div></div>
          </div>

          <div id="provider_fields_chatgpt" class="ai-provider-fields" style="display: ${state.data.ai?.ai_capture_mode === 'chatgpt' ? 'block' : 'none'}; padding:15px; border:1px solid var(--border); border-radius:5px; margin-top:5px; background: rgba(0,0,0,0.02)">
             <div><label>ChatGPT API Key</label><input name="chatgpt_api_key" type="password" placeholder="${state.data.ai?.masked_chatgpt_key ? 'Tersimpan: ' + state.data.ai.masked_chatgpt_key : 'sk-...'}" autocomplete="off"></div>
             <div class="toggle"><label>Hapus ChatGPT key</label><input type="checkbox" name="clear_chatgpt_key"><div class="toggle-ui"></div></div>
          </div>
          
          <div id="provider_fields_custom" class="ai-provider-fields" style="display: ${state.data.ai?.ai_capture_mode === 'custom' ? 'block' : 'none'}; padding:15px; border:1px solid var(--border); border-radius:5px; margin-top:5px; background: rgba(0,0,0,0.02)">
             <div><label>Custom API URL</label><input name="custom_api_url" type="url" placeholder="https://..." value="${state.data.ai?.custom_api_url || ''}"></div>
             <div><label>Custom API Key</label><input name="custom_api_key" type="password" placeholder="${state.data.ai?.masked_custom_key ? 'Tersimpan: ' + state.data.ai.masked_custom_key : 'sk-...'}" autocomplete="off"></div>
             <div class="toggle"><label>Hapus Custom key</label><input type="checkbox" name="clear_custom_key"><div class="toggle-ui"></div></div>
          </div>

          <div style="height: 1px; background: var(--border); margin: 20px 0;"></div>

          <div><label>Ardnotes Blog Webhook URL</label><input name="ardnotes_blog_webhook_url" type="url" value="${state.data.ai?.ardnotes_blog_webhook_url || ''}"></div>
          
          <div style="display:flex;gap:10px;margin-top:10px">
             <button class="btn primary" type="submit">Simpan Konfigurasi</button>
             <button class="btn" type="button" onclick="api('/api/ai/test', {method: 'POST'}).then(r=>toast(r.ok ? 'Connection OK: ' + r.response.provider : 'Failed')).catch(e=>toast(e.message,'error'))">Test Connection</button>
          </div>
        </form>
      </div>
      
      <div class="card" style="grid-column:1/-1">
        <h3>Account & Session</h3>
        <p class="muted" style="margin-top:-5px;margin-bottom:15px">Akhiri sesi dan keluar dari aplikasi secara aman.</p>
        <form method="post" action="/logout"><button class="btn ghost" style="border:1px solid var(--danger);color:var(--danger);width:100%" type="submit">Log Out (Keluar)</button></form>
      </div>
    </div>
  `;
    $('#aiConfigForm').onsubmit = async e => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const payload = {
            ardnotes_blog_webhook_url: fd.get('ardnotes_blog_webhook_url') || '',
            ai_capture_mode: fd.get('ai_capture_mode') || 'deepseek',
            deepseek_api_key: fd.get('deepseek_api_key') || '',
            clear_deepseek_key: fd.get('clear_deepseek_key') === 'on',
            gemini_api_key: fd.get('gemini_api_key') || '',
            clear_gemini_key: fd.get('clear_gemini_key') === 'on',
            chatgpt_api_key: fd.get('chatgpt_api_key') || '',
            clear_chatgpt_key: fd.get('clear_chatgpt_key') === 'on',
            custom_api_url: fd.get('custom_api_url') || '',
            custom_api_key: fd.get('custom_api_key') || '',
            clear_custom_key: fd.get('clear_custom_key') === 'on'
        };
        try {
            await api('/api/ai/settings', {
                method: 'PUT',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify(payload)
            });
            toast('Konfigurasi disimpan');
            reload();
        } catch (err) {
            toast(err.message, 'error');
        }
    };
}


function renderReporting() {
    const module = state.section;
    const items = allItems(module).filter(i => i.status === 'done');
    
    if (items.length === 0) {
        $('#content').innerHTML = `
        <div class="empty" style="margin-top:80px; text-align:center;">
            <h2>Semua Beres!</h2>
            <p class="muted">Tidak ada item yang telah berstatus Selesai untuk dilaporkan.</p>
        </div>`;
        return;
    }

    let totalEst = 0;
    let totalAct = 0;
    
    const groups = {};
    for (const item of items) {
        let groupName = 'General Activity';
        let groupType = 'activity';
        let groupId = item.activity_type || null;

        if (item.entity_type === 'task') {
            groupName = item.project_name ? `Project: ${esc(item.project_name)}` : 'Project: Untitled';
            groupType = 'project';
            groupId = item.project_id;
        } else {
            groupName = ACTIVITY_TYPES[item.activity_type] ? `Activity: ${esc(ACTIVITY_TYPES[item.activity_type])}` : 'General Activity';
        }
        
        if (!groups[groupName]) {
            groups[groupName] = { items: [], est: 0, act: 0, type: groupType, id: groupId };
        }
        
        const est = Number(item.estimate_minutes || minutesBetween(item.timebox_start, item.timebox_end) || 0);
        const act = Number(item.actual_minutes || 0);
        
        groups[groupName].items.push(item);
        groups[groupName].est += est;
        groups[groupName].act += act;
        
        totalEst += est;
        totalAct += act;
    }
    
    const effClass = totalAct > totalEst && totalEst > 0 ? 'warn' : 'primary';
    const effText = totalAct > totalEst && totalEst > 0 ? 'Melebihi Estimasi' : 'Tepat Waktu';

    const groupCards = Object.entries(groups).map(([name, g]) => `
        <div class="card" style="margin-bottom: 20px;">
            <div class="section-head" style="border-bottom: 1px solid var(--border); padding-bottom: 12px; margin-bottom: 16px;">
                <h3 style="margin:0; font-size: 1.2rem;">
                    ${g.type === 'project' && g.id ? `<a href="#" data-action="edit-project" data-id="${g.id}" style="color:var(--text); text-decoration:none;" title="Preview Project">${name}</a>` : name}
                </h3>
                <div class="muted">
                    <span>${g.items.length} items</span> &bull; 
                    <span>Est: ${fmtMinutes(g.est)}</span> &bull; 
                    <span>Real: ${fmtMinutes(g.act)}</span>
                </div>
            </div>
            <div style="display:flex; flex-direction:column; gap:8px;">
                ${g.items.map(i => {
                    const est = Number(i.estimate_minutes || minutesBetween(i.timebox_start, i.timebox_end) || 0);
                    const act = Number(i.actual_minutes || 0);
                    const previewBtn = i.entity_type === 'activity' ? `<button class="btn small" data-action="preview-activity" data-id="${i.id}" title="Preview Activity">👁</button>` : '';
                    const timeStr = i.timebox_date ? `<div class="muted" style="font-size:0.85rem; margin-top:2px; font-weight:normal;">${fmtDate(i.timebox_date)} ${esc(i.timebox_start||'')}</div>` : '';
                    return `<div style="display:flex; justify-content:space-between; align-items:center; padding: 8px 12px; background:var(--bg); border-radius: 6px;">
                        <div style="flex-grow:1; display:flex; align-items:center; gap:12px;">
                            <span class="badge ${i.quadrant.toLowerCase()}">${i.quadrant}</span>
                            <div>
                                <a href="#" data-action="edit-${i.entity_type}" data-id="${i.id}" style="color:var(--text); text-decoration:none; font-weight:bold;" title="Klik untuk mengedit/preview detail tugas ini">${esc(i.title)}</a>
                                ${timeStr}
                            </div>
                        </div>
                        <div class="muted" style="font-size:0.9rem; display:flex; align-items:center; gap:12px;">
                            <span>Est: ${fmtMinutes(est)} | Real: ${fmtMinutes(act)}</span>
                            ${previewBtn}
                            <button class="btn small" data-action="edit-${i.entity_type}" data-id="${i.id}">Edit</button>
                        </div>
                    </div>`;
                }).join('')}
            </div>
        </div>
    `).join('');

    $('#content').innerHTML = `
    <div class="reporting-view" style="max-width: 900px; margin: 20px auto; display: flex; flex-direction: column; gap: 24px;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
            <div>
                <h2 style="margin:0; font-size: 2rem;">Done Report</h2>
                <div class="muted">Kompilasi pekerjaan yang telah diselesaikan. Klik pada judul untuk melihat preview.</div>
            </div>
            <button class="btn danger" data-action="archive-all-report" style="padding: 12px 24px; font-weight: bold;">Archive All ${items.length} Items</button>
        </div>
        
        <div class="grid3" style="margin-bottom: 10px;">
            <div class="card" style="text-align:center; padding: 20px;">
                <div class="muted">Total Items</div>
                <strong style="font-size: 2rem;">${items.length}</strong>
            </div>
            <div class="card" style="text-align:center; padding: 20px;">
                <div class="muted">Total Waktu (Est / Real)</div>
                <strong style="font-size: 1.5rem;">${fmtMinutes(totalEst)} / ${fmtMinutes(totalAct)}</strong>
            </div>
            <div class="card ${effClass}" style="text-align:center; padding: 20px;">
                <div class="muted">Efisiensi</div>
                <strong style="font-size: 1.5rem;">${effText}</strong>
            </div>
        </div>
        
        <div class="report-groups">
            ${groupCards}
        </div>
    </div>`;
}


document.addEventListener('click', async e => {

    const action = e.target.closest('[data-action]');
    if (!action) return;
    const act = action.dataset.action;
        if (act === 'open-menu') {
            $('#sidebar').classList.add('active');
            $('#scrim').classList.add('active');
            return;
        }
    
    if (act === 'prev-report') {
        if (state.reportSlideIndex > 0) {
            state.reportSlideIndex--;
            renderReporting();
        }
    } else if (act === 'next-report') {
        const items = allItems(state.section).filter(i => i.status === 'done');
        if (state.reportSlideIndex < items.length - 1) {
            state.reportSlideIndex++;
            renderReporting();
        }
    } else if (act === 'archive-report-item') {
        const id = Number(action.dataset.id);
        const type = action.dataset.type;
        const item = findWorkItem(type, id);
        if (item) {
            await api(`/api/${type==='task'?'tasks':'activities'}/${id}`, {
                method: 'PUT',
                body: workPayload(type, item, { status: 'archived' })
            });
            toast('Item diarsipkan');
            await reload();
        }
    } else if (act === 'go-report') {
        state.view = 'report';
        renderContent();
    } else if (act === 'archive-all-report') {
        if (!confirm('Arsipkan semua item yang telah selesai? Aksi ini akan mengirimkannya ke dalam arsip selamanya.')) return;
        const items = allItems(state.section).filter(i => i.status === 'done');
        let count = 0;
        for (const item of items) {
            await api(`/api/${item.entity_type==='task'?'tasks':'activities'}/${item.id}`, {
                method: 'PUT',
                body: workPayload(item.entity_type, item, { status: 'archived' })
            });
            count++;
        }
        toast(`${count} item selesai diarsipkan`);
        state.reportSlideIndex = 0;
        await reload();
    }
});

// Global Ripple Listener & Theme Toggle Logic
document.addEventListener('DOMContentLoaded', () => {
    // Ripple Effect
    document.addEventListener('click', (e) => {
        const btn = e.target.closest('.btn');
        if (!btn) return;
        const r = document.createElement('span');
        r.className = 'ripple-dot';
        const rect = btn.getBoundingClientRect();
        r.style.cssText = `position: absolute; left:${e.clientX - rect.left}px; top:${e.clientY - rect.top}px;`;
        btn.appendChild(r);
        r.addEventListener('animationend', () => r.remove());
    });

    // Theme Toggle
    const btn = document.getElementById('themeToggle');
    if(btn) {
        btn.addEventListener('click', () => {
            const current = document.documentElement.getAttribute('data-mode') || 'light';
            const next = current === 'light' ? 'dark' : 'light';
            btn.style.transform = 'rotate(360deg)';
            btn.style.transition = 'transform 0.4s ease';
            setTimeout(() => btn.style.transform = '', 400);
            document.documentElement.setAttribute('data-mode', next);
            localStorage.setItem('themeMode', next);
        });
    }
});


/* =========================================
   UNIVERSAL SHOW MORE / SHOW LESS LOGIC
========================================= */
function applyShowMore() {
    document.querySelectorAll('.list:not(.expandable-list), .matrix-list:not(.expandable-list), .pulse-list:not(.expandable-list), .playbook-grid:not(.expandable-list), .routine-grid:not(.expandable-list)').forEach(list => {
        // Hanya mencari anak langsung (DIV) yang bukan class empty
        const items = Array.from(list.children).filter(el => el.tagName === 'DIV' && !el.classList.contains('empty') && !el.classList.contains('show-more-wrap'));
        const limit = 5;
        
        if (items.length > limit) {
            list.classList.add('expandable-list');
            for (let i = limit; i < items.length; i++) {
                items[i].style.display = 'none';
                items[i].classList.add('hidden-item');
            }
            const btnWrap = document.createElement('div');
            btnWrap.className = 'show-more-wrap';
            btnWrap.style.cssText = 'text-align:center; padding-top:10px; margin-top:5px; border-top:1px dashed var(--border); width:100%; grid-column: 1 / -1;';
            const btn = document.createElement('button');
            btn.className = 'btn small outline';
            btn.innerText = `Show More (+${items.length - limit} item)`;
            btn.onclick = (e) => {
                const isHidden = btn.innerText.includes('Show More');
                for (let i = limit; i < items.length; i++) {
                    items[i].style.display = isHidden ? '' : 'none';
                }
                btn.innerText = isHidden ? `Show Less` : `Show More (+${items.length - limit} item)`;
            };
            btnWrap.appendChild(btn);
            list.appendChild(btnWrap);
        }
    });
}

// Pantau perubahan pada halaman (DOM)
document.addEventListener('DOMContentLoaded', () => {
    const listObserver = new MutationObserver((mutations) => {
        let shouldApply = false;
        for (let m of mutations) {
            if (m.addedNodes.length > 0) {
                shouldApply = true; break;
            }
        }
        if (shouldApply) applyShowMore();
    });
    
    listObserver.observe(document.body, { childList: true, subtree: true });
    // Trigger sekali di awal
    setTimeout(applyShowMore, 500);
});


// Custom UI Select
function initCustomSelects(container) {
    const selects = container.querySelectorAll('select');
    selects.forEach(select => {
        if (select.dataset.customized) return;
        select.dataset.customized = 'true';
        select.style.display = 'none';

        const wrapper = document.createElement('div');
        wrapper.className = 'custom-sel';
        select.parentNode.insertBefore(wrapper, select);
        wrapper.appendChild(select);

        const trigger = document.createElement('div');
        trigger.className = 'custom-sel-trigger';
        wrapper.appendChild(trigger);

        const optionsWrap = document.createElement('div');
        optionsWrap.className = 'custom-sel-options';
        wrapper.appendChild(optionsWrap);

        function updateTrigger() {
            trigger.textContent = select.options[select.selectedIndex]?.text || 'Select...';
        }
        updateTrigger();

        Array.from(select.options).forEach((opt, i) => {
            const optDiv = document.createElement('div');
            optDiv.className = 'custom-sel-option' + (opt.selected ? ' selected' : '');
            optDiv.textContent = opt.text;
            optDiv.dataset.value = opt.value;
            optDiv.addEventListener('click', (e) => {
                e.stopPropagation();
                select.selectedIndex = i;
                select.dispatchEvent(new Event('change'));
                updateTrigger();
                optionsWrap.querySelectorAll('.custom-sel-option').forEach(o => o.classList.remove('selected'));
                optDiv.classList.add('selected');
                wrapper.classList.remove('open');
            });
            optionsWrap.appendChild(optDiv);
        });

        trigger.addEventListener('click', (e) => {
            e.stopPropagation();
            document.querySelectorAll('.custom-sel').forEach(w => w !== wrapper && w.classList.remove('open'));
            wrapper.classList.toggle('open');
        });
    });
}
document.addEventListener('click', () => {
    document.querySelectorAll('.custom-sel').forEach(w => w.classList.remove('open'));
});


// Global Mutation Observer to apply UI upgrades automatically
const globalUIObserver = new MutationObserver((mutations) => {
    let shouldUpdate = false;
    for (let m of mutations) {
        if (m.addedNodes.length > 0) {
            shouldUpdate = true;
            break;
        }
    }
    if (!shouldUpdate) return;

    // Apply custom selects globally
    initCustomSelects(document.body);

    // Apply Flatpickr globally
    if (window.flatpickr) {
        document.querySelectorAll('input[type="time"]:not(.flatpickr-input)').forEach(el => {
            el.setAttribute('type', 'text'); // Strip native time UI
            window.flatpickr(el, { enableTime: true, noCalendar: true, dateFormat: "H:i", time_24hr: true, disableMobile: true });
        });
        document.querySelectorAll('input[type="date"]:not(.flatpickr-input)').forEach(el => {
            el.setAttribute('type', 'text'); // Strip native date UI
            window.flatpickr(el, { dateFormat: "Y-m-d", disableMobile: true });
        });
    }
});
globalUIObserver.observe(document.body, { childList: true, subtree: true });
