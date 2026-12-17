import { MODULE, DEFAULT_CROP, fileStem, aliasKey, bounded, timestamp, normalizeRows, mergeDetails, displayChatName, entitiesFromContext, isFavorite, isPinned, filterEntities, SORT_OPTIONS, normalizeSort, createArchiveCache, switchNativeChat, createNativeChat, deleteNativeChat, selectedEntityMatches } from './core.js';
import { PAGE_SIZES, pageSize, pageWindow, filterFolder, attachOrganizer, shelfView, rememberShelfView } from './organizer.js?v=1.7.22';
import { BOOKSHELF_VERSION, createVersionManager } from './versions.js?v=1.7.27';
import { openVersionDialog } from './version-ui.js?v=1.7.22';
import { attachHomeLayout } from './layout.js';

const appRoot = new URL('../../../../', import.meta.url);
const nativeModuleURL = import.meta.url;
const ctx = () => globalThis.SillyTavern.getContext();
const url = path => new URL(path, appRoot).href;
const shells = new Set();
const listeners = [];
const requests = new Set();
const counts = new Map();
const pendingCounts = new Map();
const fileCache = createArchiveCache();
const detailCache = createArchiveCache();
const queue = [];
let activeJobs = 0;
let enabledRuntime = false;
let opening = false;
let dismissedHome = false;
let observer;
let frame;
let welcomeModule;
let coreModule;
let groupModule;
let rootHome;
let cardsRevision = 0;
let dialogId = 0;
let characterIndex;
let characterSource;
let characterLength = -1;
let characterRevision = -1;
let versionManager;

function settings() {
    const store = ctx().extensionSettings;
    if (!store[MODULE] || typeof store[MODULE] !== 'object') store[MODULE] = {};
    const s = store[MODULE];
    if (typeof s.enabled !== 'boolean') s.enabled = true;
    for (const key of ['favorites', 'aliases', 'crops', 'covers']) if (!s[key] || typeof s[key] !== 'object' || Array.isArray(s[key])) s[key] = {};
    if (!Array.isArray(s.pinned)) s.pinned = [];
    if (!Array.isArray(s.customOrder)) s.customOrder = [];
    s.customOrder = [...new Set(s.customOrder.filter(key => typeof key === 'string' && key))];
    s.sort = normalizeSort(s.sort);
    s.pageSize = pageSize(s.pageSize);
    return s;
}
function save() { ctx().saveSettingsDebounced(); }
function element(tag, className = '', text = '') {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
}
// DW2 Veil: only static, locally defined SVG geometry. No icon font dependency.
const SHELF_ICONS = {
    import: '<path d="M4.7 15v3.1a1.5 1.5 0 0 0 1.5 1.5h11.6a1.5 1.5 0 0 0 1.5-1.5V15M12 4.2v11.3m-3.8-3.8 3.8 3.8 3.8-3.8"/><path d="M8.3 5.2h7.4" opacity=".35"/>',
    export: '<path d="M4.7 15v3.1a1.5 1.5 0 0 0 1.5 1.5h11.6a1.5 1.5 0 0 0 1.5-1.5V15M12 15.5V4.2m-3.8 3.8L12 4.2 15.8 8"/>',
    organize: '<path d="M4.6 5.8h6.1v12.4H4.6zM13.2 5.8h2.9v12.4h-2.9zM17.7 6.2l2.7-.5 2 12.2-2.7.5zM6.4 8.7h2.5m-2.5 6.6h2.5"/>',
    search: '<path d="M15.7 15.7l4.3 4.3"/><circle cx="10.5" cy="10.5" r="6.2"/><path d="M7.5 9.5a3.3 3.3 0 0 1 2.1-2.2" opacity=".55"/>',
    sort: '<path d="M5 6h14M5 12h10M5 18h5"/>',
    refresh: '<path d="M19 8a7.5 7.5 0 1 0 .1 7M19 3v5h-5"/>',
    pin: '<path class="jd-mark-fill" d="M7.2 4.2h9.6v15.6L12 16.7l-4.8 3.1z"/><path class="jd-mark-detail" d="M9.7 7.5h4.6M12 9.3v4.2m-2.1-2.1h4.2"/>',
    favorite: '<path class="jd-mark-fill" d="M12 3.6c1.3 4.3 4.1 7.1 8.4 8.4-4.3 1.3-7.1 4.1-8.4 8.4-1.3-4.3-4.1-7.1-8.4-8.4 4.3-1.3 7.1-4.1 8.4-8.4Z"/><path class="jd-mark-detail" d="m12 8.8 3.2 3.2-3.2 3.2-3.2-3.2z"/>',
    crop: '<path d="M7 3v14h14M3 7h14v14M17 7l-2 2"/>',
    close: '<path d="m6.5 6.5 11 11m0-11-11 11"/>',
    edit: '<path d="m5 15.8-.9 4.1 4.1-.9L19 8.2a1.5 1.5 0 0 0 0-2.1L17.9 5a1.5 1.5 0 0 0-2.1 0L5 15.8Zm8.9-8.9 3.2 3.2M5 15.8l3.2 3.2"/>',
    trash: '<path d="M5 7h14M9 7V4.5h6V7M7 7l.7 12h8.6L17 7M10 10.5v5.5m4-5.5v5.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    prev: '<path d="m14.5 5.5-6.5 6.5 6.5 6.5"/>',
    next: '<path d="m9.5 5.5 6.5 6.5-6.5 6.5"/>',
    down: '<path d="m6.5 9 5.5 5.5L17.5 9"/>',
    horizontal: '<path d="M3.5 12h17m-13-4-4 4 4 4m9-8 4 4-4 4"/>',
    vertical: '<path d="M12 3.5v17m-4-13 4-4 4 4m-8 9 4 4 4-4"/>',
    scale: '<path d="M4.5 9V4.5H9m6 0h4.5V9m0 6v4.5H15m-6 0H4.5V15M9 15l6-6m-4 0h4v4"/>',
    image: '<rect x="3.5" y="5" width="17" height="14" rx="1.8"/><path d="m4 16 5-5 4 4 2.5-2.5 5 4.5M15.5 8.5h.1"/>',
    reset: '<path d="M5 9a7.5 7.5 0 1 1 .3 6M5 4v5h5"/>',
    check: '<path d="m5.5 12 4 4 9-9"/>',
    folder: '<path d="M3.5 7.5V5.8h6l2 2h9v11h-17Z"/><path d="M3.5 10h17"/>',
    book: '<path d="M5 4.5h12.5a1.5 1.5 0 0 1 1.5 1.5v13.5H6.5A1.5 1.5 0 0 1 5 18V4.5Zm0 12.5h14M9 8h6m-6 3h4"/>',
    warning: '<path d="M12 3.8 21 19H3Z M12 9v4.8m0 2.7h.01"/>',
    history: '<path d="M5 8a8 8 0 1 1-.1 8M5 3v5h5M12 8v4l3 2"/>',
    grid: '<rect x="4.5" y="4.5" width="5.5" height="5.5" rx=".8"/><rect x="14" y="4.5" width="5.5" height="5.5" rx=".8"/><rect x="4.5" y="14" width="5.5" height="5.5" rx=".8"/><rect x="14" y="14" width="5.5" height="5.5" rx=".8"/>',
    starlight: '<path fill="currentColor" stroke="none" d="M12 1.8Q13.3 10.7 22.2 12Q13.3 13.3 12 22.2Q10.7 13.3 1.8 12Q10.7 10.7 12 1.8Z"/>',
};
function shelfIcon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'jd-veil-icon');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.setAttribute('width', '18'); svg.setAttribute('height', '18');
    svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.5'); svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round');
    svg.innerHTML = SHELF_ICONS[name];
    return svg;
}
// The tally is the sole exception to the shelf's SC typography lock.
function shelfNumber(value) {
    const span = element('span', 'jd-veil-number', String(value));
    span.style.setProperty('font-family', 'Georgia, serif', 'important');
    return span;
}
function button(text, className, click, title) {
    const el = element('button', className, text); el.type = 'button';
    const classes = className.split(' ');
    const icon = classes.includes('jd-favorite') ? 'favorite' : classes.includes('jd-pin') ? 'pin' : text === '⌖' ? 'crop' : classes.includes('jd-organize') ? 'organize' : classes.includes('jd-sort-toggle') ? 'sort' : classes.includes('jd-veil-refresh') ? 'refresh' : classes.includes('jd-export-character') ? 'export' : classes.includes('jd-add-character') ? 'import' : '';
    if (icon) { el.replaceChildren(shelfIcon(icon)); if (!title && text) title = text; }
    if (title) { el.title = title; el.setAttribute('aria-label', title); }
    if (click) el.addEventListener('click', click);
    return el;
}
function report(message) {
    for (const shell of shells) shell.notice.textContent = message;
    const top = [...document.querySelectorAll('.jd-shelf-dialog[open] .jd-shelf-notice')].at(-1);
    if (top) top.textContent = message;
    if (globalThis.toastr && message) globalThis.toastr.info(message, 'DW2 · Story Archive');
}
function flashShelfNotice(shell, message, delay = 2200) {
    if (!shell?.notice) return;
    clearTimeout(shell.noticeTimer);
    shell.notice.textContent = message;
    shell.noticeTimer = setTimeout(() => {
        if (shell.notice.textContent === message) shell.notice.textContent = '';
        shell.noticeTimer = null;
    }, delay);
}
const loadWelcome = () => welcomeModule ||= import(new URL('scripts/welcome-screen.js', appRoot).href);
const loadCore = () => coreModule ||= import(new URL('script.js', appRoot).href);
const loadGroups = () => groupModule ||= import(new URL('scripts/group-chats.js', appRoot).href);

async function saveConfirmedSettings() {
    const api = await loadCore(), context = ctx(), types = context.eventTypes || context.event_types;
    if (!api.saveSettings || !types.SETTINGS_UPDATED) throw new Error('当前酒馆无法确认设置已保存，请先更新酒馆。');
    let acknowledged = false;
    const confirmed = () => { acknowledged = true; };
    context.eventSource.on(types.SETTINGS_UPDATED, confirmed);
    try {
        await api.saveSettings();
        if (!acknowledged) throw new Error('书架设置尚未保存成功，已停止操作。请检查酒馆连接。');
    } finally {
        context.eventSource.removeListener ? context.eventSource.removeListener(types.SETTINGS_UPDATED, confirmed) : context.eventSource.off(types.SETTINGS_UPDATED, confirmed);
    }
}
async function prepareVersionChange() {
    const [api, groups] = await Promise.all([loadCore(), loadGroups()]);
    if (opening || api.is_send_press || api.isChatSaving || groups.is_group_generating) throw new Error('酒馆正在生成、打开或保存聊天，请结束后再切换版本。');
    if (hasSelection() && ctx().chat?.length) {
        if (!ctx().saveChat) throw new Error('请先返回酒馆首页，再切换版本。');
        await ctx().saveChat();
    }
}
function showVersionManager() {
    versionManager ||= createVersionManager({
        settings, save, flush: saveConfirmedSettings, context: ctx, apiRoot: appRoot,
        moduleURL: nativeModuleURL,
        helperId: globalThis[Symbol.for('jingdu.bookshelf.helper.runtime')]?.scriptId,
        beforeChange: prepareVersionChange,
    });
    openVersionDialog({ manager: versionManager, element, button, dialog, decorateDialog: decorateVeilDialog, icon: shelfIcon, currentVersion: BOOKSHELF_VERSION,
        notify: report, refresh: async () => { await prepareVersionChange(); await saveConfirmedSettings(); location.reload(); } });
}

function assistantAvatar() {
    const chosen = ctx().accountStorage?.getItem('assistant');
    return chosen && ctx().characters?.some(c => c.avatar === chosen) ? chosen : 'default_Assistant.png';
}
function charFor(entity) {
    const source = ctx().characters || [];
    if (source !== characterSource || source.length !== characterLength || characterRevision !== cardsRevision) {
        characterSource = source; characterLength = source.length; characterRevision = cardsRevision;
        characterIndex = new Map(source.filter(Boolean).map(c => [c.avatar, c]));
    }
    return characterIndex.get(entity.id);
}
function groupFor(entity) { return (ctx().groups || []).find(g => String(g.id) === entity.id); }
function entityForKey(key) {
    // Re-read live entities after deletion; cached cards may have become stale.
    return entitiesFromContext(ctx(), assistantAvatar()).find(entity => entity.key === key) || null;
}

async function request(path, body) {
    const controller = new AbortController();
    requests.add(controller);
    const timeout = setTimeout(() => controller.abort(), 30000);
    try {
        const response = await fetch(url(path), { method: 'POST', headers: ctx().getRequestHeaders(), body: JSON.stringify(body), signal: controller.signal, cache: 'no-store' });
        if (!response.ok) throw new Error(`读取失败（HTTP ${response.status}）`);
        return await response.json();
    } catch (error) {
        if (error.name === 'AbortError') throw new Error('读取存档超时，可以稍后重试');
        throw error;
    } finally { clearTimeout(timeout); requests.delete(controller); }
}

async function readFiles(entity) {
    if (entity.kind === 'assistant') return [];
    if (entity.kind === 'group') {
        const group = groupFor(entity);
        if (!group) throw new Error('这个群聊已不在角色列表中，请刷新书架');
        return [...new Set(group.chats || [])].map(name => ({ name: fileStem(name), date: 0, messages: null }));
    }
    const character = charFor(entity);
    if (!character) throw new Error('这张角色卡已被移动或改名，请刷新书架');
    const data = await request('api/characters/chats', { avatar_url: entity.id, simple: true });
    // Native 1.18.0 returns {error:true} when a new character has no chat folder.
    // Accept it only when native character metadata independently says no chats.
    if (data?.error === true && character.chat_size === 0 && !timestamp(character.date_last_chat)) return [];
    return normalizeRows(data);
}
async function readDetails(entity, files) {
    const data = entity.kind === 'group'
        ? await request('api/chats/search', { group_id: groupFor(entity)?.id ?? entity.id, query: '' })
        : await request('api/characters/chats', { avatar_url: entity.id });
    return mergeDetails(files, normalizeRows(data));
}

async function readDeletionFiles(entity) {
    if (entity.kind !== 'group') return readFiles(entity);
    const groups = await request('api/groups/all', {});
    if (!Array.isArray(groups)) throw new Error('群聊列表暂未读取');
    const remote = groups.find(g => String(g.id) === String(entity.id));
    const local = groupFor(entity);
    if (!remote || !local || !Array.isArray(remote.chats)) throw new Error('群聊已不存在，请刷新书架');
    local.chats = [...remote.chats]; local.chat_id = remote.chat_id;
    return [...new Set(remote.chats)].map(name => ({ name: fileStem(name), date: 0, messages: null }));
}

function invalidateArchiveData() {
    cardsRevision++; counts.clear(); fileCache.clear(); detailCache.clear();
}
function getFiles(entity, options) {
    return fileCache.load(entity.key, () => readFiles(entity), options);
}
function getDetails(entity, files) {
    return detailCache.load(entity.key, () => readDetails(entity, files)).then(details => mergeDetails(files, details));
}

function pump() {
    while (activeJobs < 3 && queue.length) {
        const task = queue.shift(); activeJobs++;
        task().finally(() => { activeJobs--; pump(); });
    }
}
function loadCount(entity, force = false) {
    if (!force && counts.has(entity.key)) return Promise.resolve(counts.get(entity.key));
    const revision = cardsRevision;
    const jobKey = `${revision}:${entity.key}`;
    if (pendingCounts.has(jobKey)) return pendingCounts.get(jobKey);
    const result = new Promise(resolve => {
        queue.push(async () => {
            let value = null;
            const needed = [...shells].some(view => view.visible.has(entity.key) || (normalizeSort(settings().sort) === 'count' && view.countTargets?.has(entity.key)));
            if (revision !== cardsRevision || !enabledRuntime || !needed) { pendingCounts.delete(jobKey); resolve(undefined); return; }
            try { value = (await getFiles(entity)).length; if (revision === cardsRevision) counts.set(entity.key, value); }
            catch { if (revision === cardsRevision) counts.set(entity.key, null); /* Unknown is not zero. */ }
            finally { pendingCounts.delete(jobKey); resolve(revision === cardsRevision ? value : undefined); }
        });
    });
    pendingCounts.set(jobKey, result); pump(); return result;
}

function dateLabel(value, relative = true) {
    const time = timestamp(value);
    if (!time) return '尚未游玩';
    const date = new Date(time);
    const delta = Date.now() - time;
    if (relative && delta >= 0 && delta < 86400000) {
        if (delta < 60000) return '刚刚玩过';
        if (delta < 3600000) return `${Math.floor(delta / 60000)} 分钟前`;
        return `${Math.floor(delta / 3600000)} 小时前`;
    }
    return new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', ...(relative ? {} : { hour: '2-digit', minute: '2-digit' }) }).format(date);
}
function nativeImageSource(entity) {
    if (entity.kind === 'char') return entity.id && entity.id !== 'none' ? url(`characters/${encodeURIComponent(entity.id)}`) : '';
    if (entity.kind === 'group' && typeof entity.avatar === 'string' && entity.avatar !== 'none') {
        try { const parsed = new URL(entity.avatar, appRoot); if (['http:', 'https:'].includes(parsed.protocol) || entity.avatar.startsWith('data:image/')) return parsed.href; } catch {}
    }
    return '';
}
function customCoverPath(entity) {
    const path = settings().covers?.[entity.key];
    return typeof path === 'string' && path.trim() ? path.trim() : '';
}
function imageSource(entity) {
    const custom = customCoverPath(entity);
    return custom ? url(custom) : nativeImageSource(entity);
}
const coverRatioCache = new Map();
const coverRatioPending = new Map();
// Defer card-image requests until the card is approaching the viewport.
const deferredCovers = new WeakMap();
function zoomValue(value) {
    const numeric = Number(value);
    return Number.isFinite(numeric) ? Math.max(100, Math.min(200, numeric)) : 100;
}
function cropValues(entity) {
    const crop = settings().crops[entity.key] || DEFAULT_CROP;
    return { x: bounded(crop.x, 50), y: bounded(crop.y, 25), zoom: zoomValue(crop.zoom) };
}
function cropFor(entity) {
    const crop = cropValues(entity);
    return `${crop.x}% ${crop.y}%`;
}
function coverURL(entity, source, native = false) {
    if (!source) return '';
    return native && entity.kind === 'char'
        ? `${source}${source.includes('?') ? '&' : '?'}dw2=${cardsRevision}`
        : source;
}
function coverRatio(source) {
    if (coverRatioCache.has(source)) return Promise.resolve(coverRatioCache.get(source));
    if (coverRatioPending.has(source)) return coverRatioPending.get(source);
    const pending = new Promise(resolve => {
        const probe = new Image();
        probe.onload = () => resolve(probe.naturalWidth && probe.naturalHeight ? probe.naturalWidth / probe.naturalHeight : 0.75);
        probe.onerror = () => resolve(0.75);
        probe.src = source;
    }).then(ratio => {
        coverRatioCache.set(source, ratio);
        coverRatioPending.delete(source);
        return ratio;
    });
    coverRatioPending.set(source, pending);
    return pending;
}
function applyCoverFrame(art, source, values) {
    const x = bounded(values?.x, 50), y = bounded(values?.y, 25), zoom = zoomValue(values?.zoom);
    art.dataset.coverSource = source;
    art.dataset.coverZoom = String(zoom);
    art.style.setProperty('background-position', `${x}% ${y}%`, 'important');
    art.style.setProperty('background-size', 'cover', 'important');
    // At 100%, CSS cover already gives the correct crop without an image-size probe.
    if (zoom === 100) return;
    void coverRatio(source).then(ratio => {
        if (!art.isConnected || art.dataset.coverSource !== source) return;
        const liveZoom = zoomValue(art.dataset.coverZoom);
        const box = art.parentElement;
        const boxRatio = box?.clientWidth && box?.clientHeight ? box.clientWidth / box.clientHeight : 0.75;
        const size = ratio >= boxRatio ? `auto ${liveZoom}%` : `${liveZoom}% auto`;
        art.style.setProperty('background-size', size, 'important');
    });
}
function activateCover(art) {
    if (!art) return;
    const plan = deferredCovers.get(art);
    if (!plan) return;
    deferredCovers.delete(art);
    art.style.setProperty('background-image', plan.layers, 'important');
    applyCoverFrame(art, plan.source, plan.crop);
}
function cover(entity, className = 'jd-cover') {
    const box = element('div', className);
    const fallback = element('span', 'jd-cover-letter', entity.assistant ? 'ST' : [...entity.name][0] || '书');
    fallback.setAttribute('aria-hidden', 'true'); box.append(fallback);

    const custom = customCoverPath(entity);
    const primary = custom ? url(custom) : nativeImageSource(entity);
    const native = custom ? nativeImageSource(entity) : '';
    if (primary) {
        const art = element('div', 'jd-cover-art');
        art.setAttribute('aria-hidden', 'true');
        const layers = [
            coverURL(entity, primary, !custom),
            coverURL(entity, native, true),
        ].filter(Boolean);
        deferredCovers.set(art, {
            layers: layers.map(source => `url(${JSON.stringify(source)})`).join(', '),
            source: primary,
            crop: cropValues(entity),
        });
        art.style.setProperty('background-repeat', 'no-repeat', 'important');
        box.append(art);
    }
    return box;
}

function dialog(title, wide = false) {
    const modal = element('dialog', `jd-shelf-dialog${wide ? ' jd-shelf-wide' : ''}`);
    const head = element('header', 'jd-dialog-head');
    const heading = element('h2', '', title); heading.id = `jd-heading-${++dialogId}`;
    modal.setAttribute('aria-labelledby', heading.id);
    const close = button('×', 'jd-icon-button', () => modal.close(), '关闭');
    head.append(heading, close);
    const body = element('div', 'jd-dialog-body');
    const notice = element('p', 'jd-shelf-notice'); notice.setAttribute('role', 'status');
    modal.append(head, body, notice); document.body.append(modal);
    const priorFocus = document.activeElement;
    modal.addEventListener('close', () => { modal.remove(); if (priorFocus?.isConnected) priorFocus.focus({ preventScroll: true }); });
    modal.addEventListener('click', event => {
        if (event.target !== modal) return;
        const rect = modal.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) modal.close();
    });
    modal.showModal();
    return { modal, body, notice };
}

// Shared masthead for the remaining DW2-owned dialogs only. Existing callbacks,
 // accessible heading IDs and native modal/focus lifecycle stay intact.
function decorateVeilDialog(modal, kickerText, editionText, kind = '') {
    modal.classList.add('jd-veil-dialog');
    if (kind) modal.classList.add(kind);
    const head = modal.querySelector('.jd-dialog-head');
    const heading = head?.querySelector('h2');
    const close = head?.querySelector('button');
    if (!heading || !close || head.querySelector('.jd-veil-dialog-masthead')) return;
    const masthead = element('div', 'jd-veil-dialog-masthead');
    const kicker = element('span', 'jd-veil-dialog-kicker jd-veil-latin', kickerText);
    const titleRow = element('div', 'jd-veil-dialog-title-row');
    titleRow.append(heading, element('span', 'jd-veil-dialog-edition jd-veil-latin', editionText));
    masthead.append(kicker, titleRow); head.prepend(masthead);
    close.replaceChildren(shelfIcon('close')); close.classList.add('jd-veil-dialog-close');
}
function setBusy(value) {
    opening = value;
    document.querySelectorAll('.jd-open-card,.jd-open-chat,.jd-open-native,.jd-new-chat,.jd-delete-chat,.jd-edit-alias,.jd-add-character,.jd-delete-character,.jd-set-shelf-cover,.jd-reset-shelf-cover,#jd-bookshelf-settings button').forEach(el => { el.disabled = value; });
    document.getElementById('jd-bookshelf-open')?.setAttribute('aria-disabled', String(value));
}
async function safeAction(action) {
    if (opening) return;
    for (const shell of shells) shell.notice.textContent = '';
    document.querySelectorAll('.jd-shelf-dialog .jd-shelf-notice').forEach(el => { el.textContent = ''; });
    setBusy(true);
    try { await action(); }
    catch (error) { console.warn('[DW2 Story Archive]', error); report(error.message || '暂时未能打开，请重试或使用原生入口'); }
    finally { setBusy(false); }
}

// Always call the native selectors, which own saving, metadata, lore bindings,
// regex activation and CHAT_CHANGED notifications used by other extensions.
async function openNative(entity, filename = null) {
    await switchNativeChat({ context: ctx, entity, filename, api: await loadCore(), groups: await loadGroups(), openAssistant: async () => (await loadWelcome()).openPermanentAssistantChat() });
    document.querySelectorAll('.jd-shelf-dialog[open]').forEach(d => d.close());
    unmountHome(); invalidateArchiveData();
}

function choose(entity) {
    if (opening) return;
    if (entity.kind === 'assistant') return safeAction(() => openNative(entity));
    showArchives(entity, fileCache.peek(entity.key));
}
async function newChat(entity) {
    const revision = cardsRevision;
    const files = await getFiles(entity, { fresh: true });
    if (!enabledRuntime || revision !== cardsRevision) throw new Error('聊天或角色列表已经变化，请重新选择。');
    // Selecting a never-played character already creates its first greeting.
    // Reuse that new story instead of saving it and making a second empty file.
    if (!files.length && !selectedEntityMatches(ctx(), entity)) return openNative(entity);
    await createNativeChat({ context: ctx, entity, api: await loadCore(), groups: await loadGroups(), openAssistant: async () => (await loadWelcome()).openPermanentAssistantChat() });
    document.querySelectorAll('.jd-shelf-dialog[open]').forEach(d => d.close());
    unmountHome(); invalidateArchiveData();
}

function updateCounts(key, count) {
    if (count === undefined) return;
    for (const shell of shells) {
        const item = shell.visible.get(key);
        if (!item) continue;
        const badge = item.querySelector('.jd-save-count');
        if (badge) badge.textContent = count === null ? '查看存档' : count ? `${count} 个存档` : '开始新故事';
        const action = item.querySelector('.jd-card-action');
        if (action) action.textContent = '查看存档';
    }
}

function showArchives(entity, cached, successMessage = '') {
    const existing = [...document.querySelectorAll('.jd-archives-dialog[open]')].find(d => d.dataset.entity === entity.key);
    if (existing) { existing.querySelector('.jd-dialog-head button')?.focus(); return; }
    const { modal, body, notice } = dialog(entity.name);
    modal.classList.add('jd-archives-dialog'); modal.dataset.entity = entity.key;
    const head = modal.querySelector('.jd-dialog-head');
    const heading = head.querySelector('h2');
    const close = head.querySelector('button');
    const masthead = element('div', 'jd-archive-masthead');
    const kicker = element('span', 'jd-archive-kicker jd-veil-latin', 'S.A. · STORY ARCHIVE');
    const edition = element('span', 'jd-archive-edition jd-veil-latin', 'Collected Stories');
    const titleRow = element('div', 'jd-archive-title-row');
    titleRow.append(heading, edition);
    masthead.append(kicker, titleRow);
    head.prepend(masthead);
    close.replaceChildren(shelfIcon('close'));
    close.classList.add('jd-archive-close');
    const successNotice = successMessage ? `✓ ${successMessage}` : '';
    if (successNotice) {
        notice.textContent = successNotice;
        const timer = setTimeout(() => {
            if (notice.textContent === successNotice) notice.textContent = '';
        }, 3200);
        modal.addEventListener('close', () => clearTimeout(timer), { once: true });
    }
    const revision = cardsRevision;
    const current = () => enabledRuntime && revision === cardsRevision && modal.isConnected && modal.open;
    const top = element('div', 'jd-archive-toolbar');
    const sub = element('p', 'jd-dialog-intro', '正在读取存档…');
    const add = button('新故事', 'jd-text-button jd-new-chat', () => {
        safeAction(() => newChat(entity));
    }, `为${entity.name}新建聊天`);
    add.prepend(shelfIcon('plus'));
    add.disabled = opening;
    top.append(sub, add);
    const list = element('div', 'jd-save-list'); body.append(top, list);
    let rows = cached === undefined ? null : mergeDetails(cached, []);
    let detailsState = 'loading', requestId = 0;
    const draw = () => {
        const activeName = document.activeElement?.closest('.jd-save-row')?.dataset.filename;
        list.replaceChildren();
        if (rows === null) sub.textContent = '正在读取存档…';
        else sub.replaceChildren(shelfNumber(String(rows.length).padStart(2, '0')), document.createTextNode(' 个故事存档'));
        if (rows === null) { list.append(element('p', 'jd-loading', '正在读取存档列表，可以随时关闭。')); return; }
        if (!rows.length) list.append(element('p', 'jd-empty', '还没有存档，点「新故事」开始。'));
        for (const [index, row] of rows.entries()) {
            const item = element('div', 'jd-save-row'); item.dataset.filename = row.name;
            const main = button('', 'jd-open-chat', () => {
                safeAction(async () => {
                    const latest = await getFiles(entity, { fresh: true });
                    if (!current()) return;
                    if (!latest.some(r => r.name === row.name)) {
                        rows = mergeDetails(latest, rows); counts.set(entity.key, rows.length); updateCounts(entity.key, rows.length); draw();
                        throw new Error('这份存档已被移动或改名，列表已刷新');
                    }
                    await openNative(entity, row.name);
                });
            });
            main.title = row.name; main.disabled = opening;
            const title = element('strong', '', displayChatName(entity, row, settings().aliases));
            const detail = element('small', '', [row.date ? dateLabel(row.date, false) : timestamp(row.name) ? dateLabel(timestamp(row.name), false) : '日期未知', row.messages == null ? '' : `${row.messages} 条消息`, row.size || ''].filter(Boolean).join(' · '));
            const previewText = row.preview || (detailsState === 'loading' ? '正在读取聊天片段…' : row.preview === '' ? '该条消息暂无可显示的正文。' : '聊天片段暂未读取，可直接打开存档。');
            const preview = element('span', `jd-save-preview${row.preview ? '' : ' jd-preview-empty'}`, previewText);
            if (row.preview) preview.title = row.preview;
            const serial = element('span', 'jd-archive-serial jd-veil-latin');
            serial.append(shelfNumber(String(index + 1).padStart(2, '0')), document.createTextNode(' / STORY'));
            main.append(serial, title, detail, preview);
            const tools = element('div', 'jd-save-tools');
            const edit = button('✎', 'jd-icon-button jd-edit-alias', () => editAlias(entity, row, draw), '修改显示名');
            const remove = button('', 'jd-icon-button jd-delete-chat', () => confirmDelete(entity, row, modal, current), '删除这份存档');
            edit.replaceChildren(shelfIcon('edit'));
            remove.replaceChildren(shelfIcon('trash')); edit.disabled = remove.disabled = opening;
            tools.append(edit, remove); item.append(main, tools); list.append(item);
            if (activeName === row.name) main.focus({ preventScroll: true });
        }
    };
    const load = async (fresh = false) => {
        const id = ++requestId;
        try {
            const files = await getFiles(entity, { fresh });
            if (!current() || id !== requestId) return;
            counts.set(entity.key, files.length); updateCounts(entity.key, files.length);
            rows = mergeDetails(files, rows || []); detailsState = 'loading';
            if (notice.textContent !== successNotice) notice.textContent = '';
            draw();
            if (!files.length) return;
            // Previews can be slow on long chats; filenames are already usable.
            getDetails(entity, files).then(details => {
                if (current() && id === requestId) { rows = details; detailsState = 'ready'; draw(); }
            }).catch(() => {
                if (current() && id === requestId) { detailsState = 'error'; draw(); notice.textContent = '聊天片段暂未读取，仍可直接打开存档，或点「刷新列表」重试。'; }
            });
        } catch (error) {
            if (current() && id === requestId) {
                if (rows === null) sub.textContent = '存档列表暂未读取';
                if (rows === null) list.replaceChildren();
                notice.textContent = `${error.message || '读取失败'}，可点「刷新列表」重试。`;
            }
        }
    };
    const foot = element('div', 'jd-dialog-footer');
    const refresh = button('', 'jd-text-button jd-archive-refresh', () => { detailCache.clear(); load(true); }, '刷新列表');
    refresh.append(shelfIcon('refresh')); foot.append(refresh);
    foot.append(button('原生存档管理', 'jd-text-button jd-open-native', () => {
        safeAction(async () => {
            await openNative(entity);
            const api = await loadCore();
            if (typeof api.displayPastChats === 'function') await api.displayPastChats();
        });
    }));
    if (entity.kind === 'char') {
        const remove = button('', 'jd-icon-button jd-delete-character', () => deleteCharacterFromShelf(entity, modal), `删除角色卡「${entity.name}」`);
        remove.append(shelfIcon('trash')); remove.disabled = opening; foot.append(remove);
    }
    body.append(foot); draw(); void load();
}

function confirmDelete(entity, row, archive, current) {
    if (opening || !current()) return;
    const { modal, body, notice } = dialog('删除这份存档？');
    modal.classList.add('jd-delete-dialog');
    decorateVeilDialog(modal, 'S.A. · ARCHIVE NOTICE', 'Please confirm.', 'jd-veil-danger');
    const name = displayChatName(entity, row, settings().aliases);
    const label = element('strong', 'jd-delete-name', name);
    const info = element('p', 'jd-dialog-intro', [entity.name, row.date ? dateLabel(row.date, false) : '', row.messages == null ? '' : `${row.messages} 条消息`].filter(Boolean).join(' · '));
    body.append(label, info);
    if (name !== row.name) body.append(element('p', 'jd-delete-file', `原文件名：${row.name}`));
    body.append(element('p', 'jd-dialog-intro', '删除后无法在书架恢复。角色卡和其他存档会保留。'));
    const wasActive = selectedEntityMatches(ctx(), entity) && fileStem(ctx().getCurrentChatId()) === row.name;
    if (wasActive) body.append(element('p', 'jd-dialog-intro', '这是正在打开的存档，确认后会先退出当前聊天。'));
    const location = () => JSON.stringify([ctx().groupId ?? null, ctx().characters?.[ctx().characterId]?.avatar ?? null, ctx().getCurrentChatId() ?? null]);
    const originalLocation = location();
    let pending = false;
    const cancel = button('取消', 'jd-secondary-button', () => modal.close());
    const commit = button('删除存档', 'jd-primary-button jd-delete-confirm', async () => {
        if (pending || opening) return;
        pending = true; setBusy(true); notice.textContent = '';
        cancel.disabled = commit.disabled = true;
        const close = modal.querySelector('.jd-dialog-head button'); close.disabled = true;
        commit.textContent = '正在删除…';
        try {
            const result = await deleteNativeChat({ context: ctx, entity, filename: row.name, api: await loadCore(), groups: await loadGroups(), listFiles: readDeletionFiles, isCurrent: () => current() && modal.open, isEnabled: () => enabledRuntime });
            const s = settings(); delete s.aliases[aliasKey(entity.key, row.name)]; save();
            invalidateArchiveData(); counts.set(entity.key, result.files.length);
            for (const shell of shells) shell.draw(); updateCounts(entity.key, result.files.length);
            const samePlace = result.closedCurrent ? !hasSelection() : location() === originalLocation;
            if (enabledRuntime && samePlace) {
                const scrollTop = archive.scrollTop;
                modal.close(); archive.close();
                const next = entityForKey(entity.key);
                if (next) {
                    showArchives(next, result.files, '已删除这份存档。');
                    const updated = [...document.querySelectorAll('.jd-archives-dialog[open]')].find(d => d.dataset.entity === entity.key);
                    if (updated) updated.scrollTop = scrollTop;
                }
                // The archive dialog occupies the top layer; show success inside it.
                if (!next) globalThis.toastr?.success('已删除这份存档。', 'DW2 · Story Archive');
            }
        } catch (error) {
            const message = error.message || '删除未完成，请刷新列表检查';
            if (enabledRuntime) {
                if (!modal.isConnected && wasActive && !hasSelection()) {
                    const next = entityForKey(entity.key); if (next) showArchives(next);
                }
                report(message);
            }
        } finally {
            pending = false; setBusy(false); cancel.disabled = commit.disabled = close.disabled = false; commit.textContent = '删除存档';
        }
    });
    modal.addEventListener('cancel', event => { if (pending) event.preventDefault(); });
    modal.addEventListener('click', event => { if (pending && event.target === modal) event.stopImmediatePropagation(); }, true);
    const actions = element('div', 'jd-delete-actions'); actions.append(cancel, commit); body.append(actions); cancel.focus();
}

async function deleteCharacterFromShelf(entity, archive) {
    if (opening || entity.kind !== 'char' || !archive?.open) return;
    let api, popupModule, templateModule;
    try {
        [api, popupModule, templateModule] = await Promise.all([
            loadCore(),
            import(new URL('scripts/popup.js', appRoot).href),
            import(new URL('scripts/templates.js', appRoot).href),
        ]);
    } catch {
        report('当前酒馆没有找到原生角色删除弹窗，请从酒馆角色管理中删除。');
        return;
    }
    if (typeof api.deleteCharacter !== 'function' || !popupModule.Popup?.show?.confirm) {
        report('当前酒馆没有找到原生角色删除接口，请从酒馆角色管理中删除。');
        return;
    }
    let deleteChats = false;
    const confirmed = await popupModule.Popup.show.confirm('删除角色？', await templateModule.renderTemplateAsync('deleteConfirm'), {
        onClose: () => { deleteChats = !!document.querySelector('#del_char_checkbox')?.checked; },
    });
    if (!confirmed) return;
    setBusy(true);
    try {
        const deleted = await api.deleteCharacter(entity.id, { deleteChats });
        if (!deleted) throw new Error('角色卡未删除，可能有正在保存的聊天。');
        invalidateArchiveData();
        for (const shell of shells) shell.draw();
        archive.close();
        globalThis.toastr?.success('已删除角色卡。', 'DW2 · Story Archive');
    } catch (error) {
        report(error.message || '角色卡删除失败，请刷新后重试。');
    } finally {
        setBusy(false);
    }
}

function editAlias(entity, row, refresh) {
    const { modal, body } = dialog('故事题名');
    decorateVeilDialog(modal, 'S.A. · STORY NOTES', 'Name your story.', 'jd-veil-rename');
    const input = element('input', 'jd-input'); input.type = 'text'; input.maxLength = 90;
    input.value = settings().aliases[aliasKey(entity.key, row.name)] || '';
    input.placeholder = displayChatName(entity, row, {}); input.setAttribute('aria-label', '存档显示名');
    const help = element('p', 'jd-dialog-intro', '仅修改书架显示名，不影响原始存档。留空可恢复原名。');
    const commit = () => {
        const s = settings(); const key = aliasKey(entity.key, row.name);
        if (input.value.trim()) s.aliases[key] = input.value.trim(); else delete s.aliases[key];
        save(); refresh(); modal.close();
    };
    input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); commit(); } });
    const field = element('label', 'jd-veil-field');
    field.append(element('span', '', '存档显示名称'), input);
    const actions = element('div', 'jd-veil-form-actions');
    const cancel = button('取消', 'jd-secondary-button', () => modal.close());
    const submit = button('保存题名', 'jd-primary-button', commit);
    submit.prepend(shelfIcon('check')); actions.append(cancel, submit);
    body.append(field, help, actions); input.focus();
}

function editCrop(entity) {
    const { modal, body } = dialog('封面编辑室');
    modal.classList.add('jd-atelier-dialog');
    const head = modal.querySelector('.jd-dialog-head');
    const heading = head.querySelector('h2');
    const close = head.querySelector('button');
    const masthead = element('div', 'jd-atelier-masthead');
    const kicker = element('span', 'jd-atelier-kicker jd-veil-latin', 'S.A. · COVER ATELIER');
    const titleRow = element('div', 'jd-atelier-title-row');
    titleRow.append(heading, element('span', 'jd-atelier-edition jd-veil-latin', 'Personal Edition'));
    masthead.append(kicker, titleRow); head.prepend(masthead);
    close.replaceChildren(shelfIcon('close')); close.classList.add('jd-atelier-close');
    const image = cover(entity, 'jd-cover jd-crop-preview');
    // Cropping previews must load immediately, regardless of card visibility.
    activateCover(image.querySelector('.jd-cover-art'));
    const preview = element('div', 'jd-atelier-preview');
    preview.append(image, element('p', 'jd-atelier-preview-caption jd-veil-latin', '03 : 04 · Cover Preview'));
    body.append(preview);
    const values = cropValues(entity);
    const source = imageSource(entity);
    const refreshPreview = () => {
        const art = image.querySelector('.jd-cover-art');
        if (art && source) applyCoverFrame(art, source, values);
    };
    const sliders = element('div', 'jd-atelier-sliders');
    const controls = new Map();
    for (const [key, title, icon, min, max] of [
        ['x', '水平位置', 'horizontal', 0, 100],
        ['y', '垂直位置', 'vertical', 0, 100],
        ['zoom', '封面缩放', 'scale', 100, 200],
    ]) {
        const label = element('label', 'jd-atelier-slider');
        const row = element('span', 'jd-atelier-slider-head');
        const caption = element('span', 'jd-atelier-slider-title', title);
        const number = shelfNumber(values[key] + '%');
        number.classList.add('jd-atelier-value');
        row.append(shelfIcon(icon), caption, number);
        const range = element('input', 'jd-atelier-range'); range.type = 'range';
        range.min = String(min); range.max = String(max); range.step = '1';
        range.setAttribute('aria-label', title);
        const sync = () => {
            range.value = String(values[key]);
            number.textContent = values[key] + '%';
            range.style.setProperty('--jd-atelier-progress', ((values[key] - min) / (max - min) * 100) + '%');
        };
        const update = () => {
            values[key] = key === 'zoom' ? zoomValue(range.value) : bounded(range.value, DEFAULT_CROP[key]);
            sync(); refreshPreview();
        };
        range.addEventListener('input', update); range.addEventListener('change', update);
        controls.set(key, sync); sync();
        label.append(row, range); sliders.append(label);
    }
    body.append(sliders);
    const hint = element('p', 'jd-atelier-hint', '仅调整书架展示，不影响角色原图。');
    hint.title = '如需同时水平、垂直移动，可先稍微放大封面。';
    body.append(hint);

    const coverActions = element('div', 'jd-cover-actions jd-atelier-actions');
    if (entity.kind === 'char') {
        const replaceInput = element('input'); replaceInput.type = 'file'; replaceInput.accept = 'image/*'; replaceInput.hidden = true;
        const replace = button('更换封面', 'jd-text-button jd-set-shelf-cover', () => replaceInput.click(), '只替换 DW2 书架封面，不修改酒馆角色卡原图');
        replaceInput.addEventListener('change', () => {
            const file = replaceInput.files?.[0]; replaceInput.value = '';
            if (!file) return;
            safeAction(async () => {
                await setShelfCover(entity, file);
                modal.close();
                globalThis.toastr?.success('已设置独立书架封面。', 'DW2 · Story Archive');
            });
        });
        replace.prepend(shelfIcon('image'));
        coverActions.append(replace, replaceInput);
        if (customCoverPath(entity)) {
            const restore = button('恢复角色原图', 'jd-text-button jd-reset-shelf-cover', () => {
                safeAction(async () => {
                    await resetShelfCover(entity);
                    modal.close();
                    globalThis.toastr?.success('书架已恢复角色原图。', 'DW2 · Story Archive');
                });
            }, '移除 DW2 独立封面，重新显示酒馆角色卡原图');
            restore.prepend(shelfIcon('image')); coverActions.append(restore);
        }
    }
    const reset = button('复位', 'jd-text-button jd-atelier-reset', () => {
        Object.assign(values, DEFAULT_CROP);
        for (const sync of controls.values()) sync();
        refreshPreview();
    }, '恢复默认裁切参数，不更换封面；保存后生效');
    reset.prepend(shelfIcon('reset')); coverActions.append(reset); body.append(coverActions);
    const footer = element('div', 'jd-atelier-footer');
    const saveCover = button('保存封面', 'jd-primary-button jd-atelier-save', () => { settings().crops[entity.key] = values; save(); for (const shell of shells) shell.draw(); modal.close(); });
    saveCover.prepend(shelfIcon('check'));
    footer.append(element('span', 'jd-atelier-signature jd-veil-latin', 'Made for your stories.'), saveCover);
    body.append(footer);
}

function coverFileFormat(file) {
    const mime = String(file.type || '').toLowerCase();
    const byMime = {
        'image/png': 'png',
        'image/jpeg': 'jpg',
        'image/jpg': 'jpg',
        'image/webp': 'webp',
        'image/gif': 'gif',
        'image/bmp': 'bmp',
    };
    if (byMime[mime]) return byMime[mime];
    const ext = String(file.name || '').split('.').pop()?.toLowerCase();
    return ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'jfif'].includes(ext) ? ext : '';
}
function coverFileBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('读取图片失败，请重新选择。'));
        reader.onload = () => {
            const result = String(reader.result || '');
            const comma = result.indexOf(',');
            if (comma < 0) return reject(new Error('图片格式无法读取。'));
            resolve(result.slice(comma + 1));
        };
        reader.readAsDataURL(file);
    });
}
function coverKeyHash(value) {
    let hash = 2166136261;
    for (const char of String(value)) {
        hash ^= char.codePointAt(0);
        hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(36);
}
function ownedShelfCover(path) {
    return typeof path === 'string' && /(?:^|\/)user\/images\/DW2-Story-Archive\//.test(path);
}
async function deleteShelfCoverFile(path) {
    if (!ownedShelfCover(path)) return;
    const response = await fetch(url('api/images/delete'), {
        method: 'POST',
        headers: ctx().getRequestHeaders(),
        body: JSON.stringify({ path }),
        cache: 'no-store',
    });
    if (!response.ok && response.status !== 404) console.warn('[DW2 Story Archive] 未能清理旧书架封面', response.status);
}
async function setShelfCover(entity, file) {
    if (entity.kind !== 'char') throw new Error('只有角色卡支持设置独立书架封面。');
    if (!file.type?.startsWith('image/')) throw new Error('请选择图片文件。');
    const format = coverFileFormat(file);
    if (!format) throw new Error('暂不支持这张图片格式，请使用 PNG、JPG、WEBP、GIF 或 BMP。');
    const image = await coverFileBase64(file);
    const filename = `dw2-${coverKeyHash(entity.key)}-${Date.now()}.${format}`;
    const response = await fetch(url('api/images/upload'), {
        method: 'POST',
        headers: ctx().getRequestHeaders(),
        body: JSON.stringify({ image, format, filename, ch_name: 'DW2-Story-Archive' }),
        cache: 'no-store',
    });
    if (!response.ok) throw new Error('酒馆未能保存书架封面，请稍后重试。');
    const result = await response.json();
    if (!result?.path) throw new Error('酒馆没有返回书架封面路径。');

    const s = settings();
    const previous = s.covers[entity.key];
    s.covers[entity.key] = result.path;
    save();
    cardsRevision++;
    for (const shell of shells) shell.draw();
    if (previous && previous !== result.path) await deleteShelfCoverFile(previous);
}
async function resetShelfCover(entity) {
    const s = settings();
    const previous = s.covers[entity.key];
    if (!previous) return;
    delete s.covers[entity.key];
    save();
    cardsRevision++;
    for (const shell of shells) shell.draw();
    await deleteShelfCoverFile(previous);
}

function card(entity, shell) {
    const item = element('article', `jd-story-card${entity.assistant ? ' jd-assistant-card' : ''}`); item.dataset.key = entity.key;
    const main = button('', 'jd-open-card', () => { if (!shell.organizing) choose(entity); }, `打开${entity.name}`); main.disabled = opening;
    const image = cover(entity); const count = element('span', 'jd-save-count');
    count.textContent = entity.kind === 'assistant' ? '随时开始' : Number.isFinite(counts.get(entity.key)) ? `${counts.get(entity.key)} 个存档` : '查看存档';
    image.append(count);
    const text = element('div', 'jd-card-body');
    const name = element('h3', '', entity.name); name.title = entity.name;
    const tags = element('p', 'jd-card-tags', entity.assistant ? '随手聊聊 · 工具' : entity.tags.slice(0, 2).join(' / ') || (entity.kind === 'group' ? '群像故事' : '角色故事'));
    const bottom = element('div', 'jd-card-bottom');
    bottom.append(element('small', 'jd-last-played', entity.assistant ? '酒馆助手' : dateLabel(entity.last)), element('span', 'jd-card-action', '打开'));
    text.append(name, tags, bottom); main.append(image, text); item.append(main);
    const actions = element('div', 'jd-card-tools');
    if (!entity.assistant) {
        const pinned = isPinned(entity, settings());
        const pin = button('', 'jd-icon-button jd-pin', () => {
            const s = settings();
            const wasPinned = isPinned(entity, s);
            s.pinned = s.pinned.filter(key => key !== entity.key);
            if (!wasPinned) s.pinned.push(entity.key);
            save();
            for (const view of shells) view.draw();
            flashShelfNotice(shell, `${entity.name}${wasPinned ? '已取消置顶' : '已置顶'}`);
            [...shell.grid.children].find(card => card.dataset.key === entity.key)?.querySelector('.jd-pin')?.focus({ preventScroll: true });
        }, `${pinned ? '取消置顶' : '置顶'}${entity.name}`);
        pin.setAttribute('aria-pressed', String(pinned));
        actions.append(pin);
    }
    const favored = isFavorite(entity, settings());
    const favorite = button('', 'jd-icon-button jd-favorite', () => {
        settings().favorites[entity.key] = !isFavorite(entity, settings()); save(); for (const view of shells) view.draw();
    }, `${favored ? '取消收藏' : '收藏'}${entity.name}`);
    favorite.setAttribute('aria-pressed', String(favored)); actions.append(favorite);
    if (entity.kind === 'char' || imageSource(entity)) actions.append(button('⌖', 'jd-icon-button', () => editCrop(entity), `调整或更换${entity.name}的封面`));
    item.append(actions);
    shell.visible.set(entity.key, item);
    shell.organizer.decorateCard(item, main, entity);
    if (shell.visibility) shell.visibility.observe(item);
    else {
        activateCover(image.querySelector('.jd-cover-art'));
        if (entity.kind !== 'assistant') loadCount(entity).then(value => updateCounts(entity.key, value));
    }
    return item;
}

function createShelf(isHome = false) {
    const root = element('section', 'jd-bookshelf'); root.setAttribute('aria-label', '角色书架');
    const toolbar = element('div', 'jd-shelf-toolbar');
    const navigation = element('div', 'jd-shelf-navigation');
    const tabs = element('div', 'jd-tabs'); tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', '筛选角色');
    const search = element('input', 'jd-input jd-search'); search.type = 'search'; search.placeholder = '搜索角色名或标签…'; search.setAttribute('aria-label', '搜索角色名或标签');
    const sortControl = element('div', 'jd-sort-control');
    const sortMenu = element('div', 'jd-sort-menu'); sortMenu.id = `jd-bookshelf-sort-${++dialogId}`;
    sortMenu.setAttribute('role', 'menu'); sortMenu.setAttribute('aria-label', '角色排序'); sortMenu.hidden = true;
    const sortHeading = element('div', 'jd-veil-menu-kicker jd-veil-latin', 'STORY ORDER');
    sortHeading.setAttribute('aria-hidden', 'true'); sortMenu.append(sortHeading);
    const sortItems = new Map();
    const closeSort = (restoreFocus = false) => {
        sortMenu.hidden = true; sort.setAttribute('aria-expanded', 'false');
        document.removeEventListener('pointerdown', outsideSort, true);
        if (restoreFocus && sort.isConnected) sort.focus({ preventScroll: true });
    };
    const outsideSort = event => { if (!sortControl.contains(event.target)) closeSort(); };
    const openSort = () => {
        sortMenu.hidden = false; sort.setAttribute('aria-expanded', 'true');
        document.addEventListener('pointerdown', outsideSort, true);
        sortItems.get(normalizeSort(settings().sort))?.focus({ preventScroll: true });
    };
    const sort = button('排序', 'jd-tab jd-sort-toggle', () => sortMenu.hidden ? openSort() : closeSort(true));
    sort.setAttribute('aria-haspopup', 'menu'); sort.setAttribute('aria-expanded', 'false'); sort.setAttribute('aria-controls', sortMenu.id);
    for (const [value, label] of SORT_OPTIONS) {
        const option = button('', 'jd-sort-option', () => {
            closeSort(true);
            const s = settings();
            if (normalizeSort(s.sort) === value) return;
            if (value === 'custom' && !s.customOrder.length) {
                s.customOrder = filterEntities([...shell.entities.values()], '', 'all', s, counts)
                    .filter(entity => !entity.assistant)
                    .map(entity => entity.key);
            }
            s.sort = value; save();
            for (const view of shells) { view.page = 0; view.draw(); }
            shell.remember();
        });
        const mark = element('span', 'jd-sort-mark'); mark.setAttribute('aria-hidden', 'true'); mark.append(shelfIcon('check'));
        option.append(element('span', '', label), mark); option.dataset.sort = value;
        option.setAttribute('role', 'menuitemradio'); option.tabIndex = -1;
        sortItems.set(value, option); sortMenu.append(option);
    }
    sortControl.addEventListener('keydown', event => {
        if (event.target === sort && ['ArrowDown', 'ArrowUp'].includes(event.key)) {
            event.preventDefault(); event.stopPropagation(); openSort(); return;
        }
        if (sortMenu.hidden) return;
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeSort(true); return; }
        if (event.key === 'Tab') { closeSort(true); return; }
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault(); event.stopPropagation();
        const options = [...sortItems.values()], current = options.indexOf(document.activeElement);
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 : (current + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
        options[next].focus({ preventScroll: true });
    });
    sortControl.addEventListener('focusout', event => {
        if (event.relatedTarget && !sortControl.contains(event.relatedTarget)) closeSort();
    });
    sortControl.append(sort, sortMenu);
    navigation.append(tabs, sortControl);
    toolbar.append(navigation);
    if (isHome) toolbar.append(button('故事之外', 'jd-tab jd-native-home', () => { dismissedHome = true; reconcileHome(); }));
    const searchWrap = element('div', 'jd-veil-search'); searchWrap.append(shelfIcon('search'), search);
    toolbar.append(searchWrap);
    const info = element('div', 'jd-shelf-info'); const tally = element('span', 'jd-card-tally');
    const refresh = button('', 'jd-text-button jd-veil-refresh', () => { invalidateArchiveData(); for (const view of shells) view.draw(); }, '刷新书架');
    const sortStatus = element('span', 'jd-sort-status'); sortStatus.setAttribute('role', 'status');
    const addCharacter = button('', 'jd-add-character', openNativeCharacterImporter, '从文件导入角色卡');
    const exportCharacter = button('', 'jd-add-character jd-export-character', openNativeCharacterExporter, '从书架导出角色卡');
    const transfer = element('div', 'jd-card-transfer'); transfer.append(addCharacter, exportCharacter);
    const notice = element('p', 'jd-shelf-notice'); notice.setAttribute('role', 'status');
    const grid = element('div', 'jd-story-grid');
    const pager = element('nav', 'jd-pager'); pager.setAttribute('aria-label', '书架分页');
    const shell = { root, grid, notice, ...shelfView(settings()), query: '', sortRun: 0, noticeTimer: null,
        entities: new Map(), visible: new Map(), countTargets: new Set(), visibility: null, dispose: null, draw: null };
    shell.remember = () => {
        shell.viewTouched = true;
        if (rememberShelfView(settings(), { scope: shell.scope, filter: shell.filter, page: shell.query ? 0 : shell.page })) save();
    };
    shell.organizer = attachOrganizer({ shell, settings, save, element, button, dialog, decorateDialog: decorateVeilDialog, icon: shelfIcon, number: shelfNumber,
        redraw: () => { for (const view of shells) view.draw(); } });
    tabs.append(shell.organizer.control);
    const favoriteTab = button('收藏', 'jd-tab', () => { shell.filter = shell.filter === 'favorites' ? 'all' : 'favorites'; shell.page = 0; shell.draw(); shell.remember(); });
    favoriteTab.dataset.filter = 'favorites'; tabs.append(favoriteTab);
    const shelfActions = element('div', 'jd-veil-actions');
    const tools = element('div', 'jd-veil-tool-strip');
    tools.id = `jd-bookshelf-tools-${++dialogId}`;
    tools.setAttribute('role', 'group'); tools.setAttribute('aria-label', '书架管理工具');
    tools.append(transfer, shell.organizer.organize, refresh); tools.hidden = true;
    const toolToggle = button('', 'jd-veil-tool-toggle', () => setTools(tools.hidden), '展开书架管理工具');
    toolToggle.append(shelfIcon('grid'));
    toolToggle.setAttribute('aria-controls', tools.id); toolToggle.setAttribute('aria-expanded', 'false');
    // Retain all four existing controls and handlers; reveal them inline.
    function setTools(open, restoreFocus = false) {
        tools.hidden = !open;
        toolToggle.setAttribute('aria-expanded', String(open));
        toolToggle.title = open ? '收起书架管理工具' : '展开书架管理工具';
        toolToggle.setAttribute('aria-label', toolToggle.title);
        if (open) document.addEventListener('pointerdown', outsideTools, true);
        else document.removeEventListener('pointerdown', outsideTools, true);
        if (restoreFocus && toolToggle.isConnected) toolToggle.focus({ preventScroll: true });
    }
    function outsideTools(event) { if (!shelfActions.contains(event.target)) setTools(false); }
    tools.addEventListener('click', event => {
        const action = event.target.closest('button');
        if (action && tools.contains(action) && !action.disabled) {
            setTools(false, tools.contains(document.activeElement));
        }
    });
    shelfActions.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !tools.hidden) {
            event.preventDefault(); event.stopPropagation(); setTools(false, true);
        }
    });
    shelfActions.append(tools, toolToggle);
    info.append(tally, shelfActions, sortStatus);
    const pageLabel = element('span', 'jd-page-label'); pageLabel.setAttribute('aria-live', 'polite');
    const turnPage = delta => {
        shell.page += delta; shell.draw(); if (!shell.query) shell.remember();
        if (isHome) document.getElementById('chat').scrollTop = 0;
        else root.scrollIntoView({ block: 'start', behavior: 'instant' });
    };
    const previous = button('', 'jd-text-button jd-veil-page-arrow', () => turnPage(-1), '上一页');
    const next = button('', 'jd-text-button jd-veil-page-arrow', () => turnPage(1), '下一页');
    previous.append(shelfIcon('prev')); next.append(shelfIcon('next'));
    const sizeLabel = element('label', 'jd-page-size-label');
    const size = element('select', 'jd-page-size'); size.setAttribute('aria-label', '每页卡片数量');
    for (const value of PAGE_SIZES) { const option = element('option', '', `${value} / 页`); option.value = String(value); size.append(option); }
    size.value = String(settings().pageSize);
    size.addEventListener('change', () => {
        settings().pageSize = pageSize(size.value); save();
        for (const view of shells) { view.page = 0; view.draw(); }
        shell.remember();
    });
    const pageIndex = element('span', 'jd-veil-page-index jd-veil-latin', 'INDEX');
    const pageCenter = element('div', 'jd-veil-page-center');
    pageCenter.append(previous, pageLabel, next);
    sizeLabel.append(size);
    pager.append(pageIndex, pageCenter, sizeLabel);
    // Fixed, private Ballet edition; the title opens the existing TT toolbar.
    if (isHome) {
        const masthead = element('header', 'jd-veil-masthead jd-ballet-masthead');
        const byline = button('FOR DW2 · BY SY7', 'jd-ballet-byline jd-veil-latin', () => shell.balletNav?.toggle(), 'FOR DW2 · BY SY7 · 展开原生顶栏');
        const heading = element('h2', 'jd-ballet-heading jd-veil-latin');
        const title = button('The Private Library', 'jd-ballet-title jd-veil-latin', () => shell.balletNav?.toggle(), 'The Private Library · 展开或收起原生顶栏');
        title.style.setProperty('font-family', '"Ballet", "Cormorant Garamond", Georgia, serif', 'important');
        title.style.setProperty('font-style', 'normal', 'important');
        title.setAttribute('aria-controls', 'top-settings-holder');
        title.setAttribute('aria-expanded', 'false');
        heading.append(title);
        const ornament = element('div', 'jd-ballet-ornament');
        ornament.setAttribute('aria-hidden', 'true');
        ornament.append(element('span', 'jd-ballet-ray'), shelfIcon('starlight'), element('span', 'jd-ballet-ray'));
        const motto = element('span', 'jd-ballet-motto jd-veil-latin', 'Of all the stories, you are my favorite forever.');
        masthead.append(byline, heading, ornament, motto);
        root.append(masthead);
    }
    root.append(toolbar, info, shell.organizer.bar, notice, grid, pager);
    if ('IntersectionObserver' in window) shell.visibility = new IntersectionObserver(entries => {
        for (const entry of entries) if (entry.isIntersecting) {
            shell.visibility.unobserve(entry.target);
            const key = entry.target.dataset.key;
            // Ignore queued observations from a page that has already been replaced.
            if (shell.visible.get(key) !== entry.target) continue;
            activateCover(entry.target.querySelector('.jd-cover-art'));
            const entity = shell.entities.get(key);
            if (entity && entity.kind !== 'assistant') loadCount(entity).then(value => updateCounts(key, value));
        }
    // Home scrolls inside #chat; using the viewport as the root can delay
    // intersection callbacks until a card is already visible inside #chat.
    }, { root: isHome ? document.getElementById('chat') : null, rootMargin: '440px 0px' });
    shell.draw = () => {
        const all = entitiesFromContext(ctx(), assistantAvatar());
        shell.entities = new Map(all.map(entity => [entity.key, entity]));
        const activeSort = normalizeSort(settings().sort);
        shell.customSort = activeSort === 'custom';
        root.classList.toggle('jd-custom-sort', shell.customSort);
        shell.organizer.beforeDraw();
        const chosen = filterEntities(filterFolder(all, shell.scope, settings()), shell.query, shell.filter, settings(), counts);
        const renderPage = ordered => {
            shell.visibility?.disconnect();
            const window = pageWindow(ordered, shell.page, settings().pageSize); shell.page = window.page;
            shell.visible.clear(); grid.replaceChildren(...window.items.map(entity => card(entity, shell)));
            // Start first-screen covers immediately, before waiting for the
            // asynchronous visibility observer. Only the remaining cards are lazy.
            for (const item of [...grid.children].slice(0, 6)) activateCover(item.querySelector('.jd-cover-art'));
            if (!chosen.length) grid.append(element('p', 'jd-empty', shell.filter === 'favorites' ? '这里还没有收藏的角色卡。' : shell.scope === 'all' ? '没有找到匹配的角色卡或群聊。' : '这个文件夹里还没有匹配的卡片。点「整理」可批量移入。'));
            for (const entity of window.items) if (counts.has(entity.key)) updateCounts(entity.key, counts.get(entity.key));
            const currentPage = shelfNumber(String(window.page + 1).padStart(2, '0'));
            currentPage.classList.add('jd-veil-page-current');
            const totalPages = shelfNumber(String(window.pages).padStart(2, '0'));
            totalPages.classList.add('jd-veil-page-total');
            pageLabel.replaceChildren(currentPage, element('span', 'jd-veil-page-slash', '/'), totalPages);
            previous.disabled = window.page === 0; next.disabled = window.page + 1 >= window.pages;
            size.value = String(settings().pageSize); pager.hidden = !chosen.length;
            shell.organizer.sync();
        };
        const characterCount = chosen.filter(e => e.kind === 'char' && !e.assistant).length;
        const groupCount = chosen.filter(e => e.kind === 'group').length;
        tally.replaceChildren(shelfNumber(characterCount), document.createTextNode(' 张角色卡'));
        if (groupCount) tally.append(document.createTextNode(' · '), shelfNumber(groupCount), document.createTextNode(' 个群聊'));
        if (shell.query) tally.append(document.createTextNode(' · 搜索结果'));
        favoriteTab.setAttribute('aria-pressed', String(shell.filter === 'favorites'));
        sort.title = `当前排序：${SORT_OPTIONS.find(([value]) => value === activeSort)[1]}`;
        for (const [value, option] of sortItems) option.setAttribute('aria-checked', String(value === activeSort));
        const run = ++shell.sortRun;
        shell.countTargets = new Set(activeSort === 'count' ? chosen.filter(e => !e.assistant).map(e => e.key) : []);
        renderPage(chosen);
        sortStatus.textContent = activeSort === 'custom' ? '长按拖动卡片调整顺序' : '';
        if (activeSort === 'count') {
            const targets = chosen.filter(entity => !entity.assistant);
            const missing = targets.filter(entity => !counts.has(entity.key));
            const showUnknown = () => {
                const unknown = targets.filter(entity => !Number.isFinite(counts.get(entity.key))).length;
                sortStatus.textContent = unknown ? `${unknown} 张卡数量未读到，可点刷新重试` : '';
            };
            if (missing.length) {
                sortStatus.textContent = '正在统计存档…';
                const revision = cardsRevision;
                Promise.all(missing.map(entity => loadCount(entity))).then(() => {
                    if (!enabledRuntime || !shells.has(shell) || run !== shell.sortRun || revision !== cardsRevision || normalizeSort(settings().sort) !== 'count') return;
                    renderPage(filterEntities(chosen, '', 'all', settings(), counts)); showUnknown();
                });
            } else showUnknown();
        }
    };
    let searchTimer;
    const scheduleSearch = () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
            shell.query = search.value;
            const saved = shelfView(settings());
            shell.page = !shell.query && saved.scope === shell.scope && saved.filter === shell.filter ? saved.page : 0;
            shell.draw();
        }, 100);
    };
    search.addEventListener('input', event => { if (!event.isComposing) scheduleSearch(); });
    search.addEventListener('compositionend', scheduleSearch);
    shell.dispose = () => { shell.balletNav?.dispose(); shell.layout?.dispose(); closeSort(); setTools(false); clearTimeout(searchTimer); clearTimeout(shell.noticeTimer); shell.noticeTimer = null; shell.sortRun++; shell.organizer.dispose(); shell.visibility?.disconnect(); shell.visible.clear(); shell.countTargets.clear(); shells.delete(shell); };
    shells.add(shell); shell.draw(); return shell;
}

function hasSelection() {
    const c = ctx();
    return (c.characterId !== undefined && c.characterId !== null && c.characterId !== '') || (c.groupId !== undefined && c.groupId !== null && c.groupId !== '');
}
// No reparenting, clone buttons, synthetic native clicks, or host setting changes.
 // The original toolbar retains its height, z-index, drawer layout and events.
function attachBalletNav(shelf) {
    const body = document.body;
    const holder = document.getElementById('top-settings-holder');
    const title = shelf.querySelector('.jd-ballet-title');
    const trigger = shelf.querySelector('.jd-ballet-byline');
    if (!title || !trigger || !holder?.querySelector(':scope > .drawer > .drawer-toggle') || !globalThis.CSS?.supports?.('selector(:has(*))')) {
        if (title) { title.disabled = true; title.removeAttribute('aria-controls'); title.removeAttribute('aria-expanded'); }
        if (trigger) trigger.disabled = true;
        return { toggle() {}, dispose() {} };
    }
    let expanded = false, disposed = false;
    const originalParent = trigger.parentElement;
    trigger.classList.add('jd-ballet-nav-trigger');
    trigger.setAttribute('aria-controls', 'top-settings-holder');
    trigger.setAttribute('aria-expanded', 'false');
    const nativeOpen = () => !!holder.querySelector(':scope > .drawer > .drawer-toggle .openIcon, :scope > .drawer > .drawer-content.openDrawer') || !!document.querySelector('#movingDivs > .drawer-content.openDrawer');
    function setExpanded(value) {
        if (disposed) return;
        expanded = !!value;
        body.classList.toggle('jd-ballet-nav-open', expanded);
        title.setAttribute('aria-expanded', String(expanded || nativeOpen()));
        trigger.setAttribute('aria-expanded', String(expanded || nativeOpen()));
    }
    const outside = event => {
        if (!expanded || nativeOpen() || holder.contains(event.target) || title.contains(event.target)) return;
        setExpanded(false);
    };
    const escape = event => {
        if (event.key === 'Escape' && expanded && !nativeOpen()) { setExpanded(false); if (title.isConnected) title.focus({ preventScroll: true }); }
    };
    holder.append(trigger);
    body.classList.add('jd-ballet-nav-ready');
    setExpanded(false);
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', escape);
    return {
        toggle() { setExpanded(!expanded); },
        dispose() {
            if (disposed) return;
            disposed = true;
            document.removeEventListener('pointerdown', outside, true);
            document.removeEventListener('keydown', escape);
            trigger.classList.remove('jd-ballet-nav-trigger');
            trigger.removeAttribute('aria-controls');
            trigger.removeAttribute('aria-expanded');
            if (originalParent?.isConnected) originalParent.prepend(trigger);
            else trigger.remove();
            body.classList.remove('jd-ballet-nav-ready', 'jd-ballet-nav-open');
        },
    };
}
function unmountHome() {
    document.body.classList.remove('jd-bookshelf-home-active', 'jd-ballet-nav-ready', 'jd-ballet-nav-open');
    document.getElementById('chat')?.classList.remove('jd-bookshelf-home');
    if (rootHome) { rootHome.dispose(); rootHome.root.remove(); rootHome = null; }
}
function reconcileHome() {
    const chat = document.getElementById('chat');
    const welcome = chat?.querySelector('.welcomePanel');
    const eligible = enabledRuntime && settings().enabled && !hasSelection() && welcome;
    const returnButton = document.getElementById('jd-bookshelf-return');
    if (eligible && dismissedHome) {
        let entry = returnButton;
        if (!entry) {
            entry = button('', 'menu_button menu_button_icon', restoreHome, '重返故事');
            entry.id = 'jd-bookshelf-return';
            const icon = element('i', 'fa-solid fa-book-open');
            icon.setAttribute('aria-hidden', 'true');
            entry.append(icon, element('span', '', '重返故事'));
        }
        // Share the native welcome shortcuts row; keep its other controls intact.
        const shortcuts = welcome.querySelector('.welcomeShortcuts') || welcome.querySelector('.welcomeHeader') || welcome;
        if (entry.parentElement !== shortcuts) shortcuts.append(entry);
    } else returnButton?.remove();
    if (!eligible || dismissedHome) { unmountHome(); return; }
    if (rootHome?.root.isConnected) return;
    unmountHome(); rootHome = createShelf(true); chat.prepend(rootHome.root);
    chat.classList.add('jd-bookshelf-home'); document.body.classList.add('jd-bookshelf-home-active');
    rootHome.balletNav = attachBalletNav(rootHome.root);
    rootHome.layout = attachHomeLayout(chat, rootHome.root);
    chat.scrollTop = 0;
}
function scheduleHome() { if (frame || !enabledRuntime) return; frame = requestAnimationFrame(() => { frame = null; reconcileHome(); }); }
// Mount the shelf as soon as TT adds its welcome panel, before the next paint
// when possible. Keep frame batching for all other chat DOM changes.
function onHomeContentChanged() {
    const chat = document.getElementById('chat');
    if (enabledRuntime && !dismissedHome && settings().enabled && !hasSelection() && chat?.querySelector(':scope > .welcomePanel')) {
        reconcileHome();
    } else scheduleHome();
}

function restoreHome() {
    dismissedHome = false;
    reconcileHome();
    if (rootHome?.root.isConnected) {
        document.getElementById('chat').scrollTop = 0;
        rootHome.root.querySelector('.jd-tab')?.focus({ preventScroll: true });
    }
}
function openNativeCharacterExporter() {
    if (opening) { report('书架正在处理其他操作，请稍候。'); return; }
    const cards = entitiesFromContext(ctx(), assistantAvatar())
        .filter(entity => entity.kind === 'char')
        .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN') || a.id.localeCompare(b.id));
    if (!cards.length) { report('当前没有可以导出的角色卡。'); return; }

    const { modal, body, notice } = dialog('馆藏导出');
    modal.classList.add('jd-character-export-dialog');
    decorateVeilDialog(modal, 'S.A. · EXPORT COLLECTION', 'Take a story with you.');
    body.append(element('p', 'jd-dialog-intro', '选择角色卡后导出 PNG 或 JSON。导出使用 TT 原生角色数据，不包含聊天记录或书架独立封面。'));
    const search = element('input', 'jd-input jd-character-export-search');
    search.type = 'search'; search.placeholder = '搜索角色名或文件名…';
    search.setAttribute('aria-label', '搜索要导出的角色卡');
    const list = element('div', 'jd-character-export-list');
    const selectedLabel = element('p', 'jd-dialog-intro jd-character-export-selected', '请选择要导出的角色卡。');
    const actions = element('div', 'jd-character-export-actions');
    let selected = null, busy = false;

    async function exportCard(format) {
        if (busy || !selected || !modal.open) return;
        if (!ctx().characters?.some(character => character?.avatar === selected.id)) {
            notice.textContent = '这张角色卡已不存在，请关闭窗口重新选择。';
            return;
        }
        busy = true;
        png.disabled = json.disabled = search.disabled = true;
        notice.textContent = '正在准备角色卡文件…';
        try {
            const response = await fetch(url('api/characters/export'), {
                method: 'POST',
                headers: { ...ctx().getRequestHeaders(), 'Content-Type': 'application/json' },
                body: JSON.stringify({ avatar_url: selected.id, format }),
                cache: 'no-store',
            });
            if (!response.ok) {
                let detail = '';
                try { const result = await response.json(); detail = result?.error || result?.message || ''; } catch {}
                throw new Error(detail || ('角色卡导出失败（HTTP ' + response.status + '）'));
            }
            const blob = await response.blob();
            if (!blob.size) throw new Error('酒馆返回了空文件，已停止导出。');
            const stem = String(selected.id).replace(/\.png$/i, '')
                .replace(/[\\/:*?"<>|]+/g, '_').replace(/^[.\s]+|[.\s]+$/g, '').slice(0, 100) || '角色卡';
            // Reuse the host's download pipeline: iPhone receives the native Share Sheet.
            const { downloadBlobWithRuntime } = await import(new URL('scripts/file-export.js', appRoot).href);
            const result = await downloadBlobWithRuntime(blob, stem + '.' + format, { fallbackName: '角色卡.' + format });
            notice.textContent = result?.completed === false
                ? '已取消系统分享，没有保存文件。'
                : result?.mode === 'ios-native-share'
                    ? '✓ 角色卡已通过系统分享菜单导出。'
                    : '✓ 文件已提交给系统下载或保存，请检查保存位置。';
        } catch (error) {
            console.warn('[DW2 Story Archive] 角色卡导出失败', error);
            notice.textContent = error?.message || '角色卡导出失败，请稍后重试。';
        } finally {
            busy = false;
            search.disabled = false;
            png.disabled = json.disabled = !selected;
        }
    }

    const png = button('导出 PNG', 'jd-primary-button jd-character-export-action', () => { void exportCard('png'); });
    const json = button('导出 JSON', 'jd-secondary-button jd-character-export-action', () => { void exportCard('json'); });
    png.disabled = json.disabled = true;
    png.prepend(shelfIcon('export')); json.prepend(shelfIcon('export'));
    actions.append(png, json);
    const draw = () => {
        list.replaceChildren();
        const query = search.value.trim().toLocaleLowerCase();
        const matches = cards.filter(card => !query || card.name.toLocaleLowerCase().includes(query) || card.id.toLocaleLowerCase().includes(query));
        if (!matches.length) list.append(element('p', 'jd-dialog-intro', '没有找到对应角色卡。'));
        for (const card of matches) {
            const chosen = button('', 'jd-character-export-row', () => {
                if (busy) return;
                selected = card;
                selectedLabel.textContent = '已选择：' + card.name + '（' + card.id + '）';
                notice.textContent = '';
                png.disabled = json.disabled = false;
                draw();
            }, '选择角色卡 ' + card.name + '（' + card.id + '）');
            chosen.setAttribute('aria-pressed', String(card.key === selected?.key));
            const copy = element('span', 'jd-veil-export-copy');
            copy.append(element('span', 'jd-character-export-name', card.name), element('small', 'jd-character-export-file', card.id));
            chosen.append(shelfIcon('book'), copy, shelfIcon(card.key === selected?.key ? 'check' : 'next'));
            list.append(chosen);
        }
    };
    search.addEventListener('input', draw);
    const searchWrap = element('div', 'jd-veil-export-search');
    searchWrap.append(shelfIcon('search'), search);
    body.append(searchWrap, list, selectedLabel, actions);
    draw(); search.focus({ preventScroll: true });
}

function openNativeCharacterImporter() {
    // Reuse the native import button in the user's click stack. This opens
    // the OS file picker without leaving the bookshelf or navigating through
    // the character-management home screen.
    const native = document.getElementById('character_import_button');
    const input = document.getElementById('character_import_file');
    if (native) native.click();
    else if (input) input.click();
    else report('当前酒馆没有找到原生角色卡导入入口。');
}
function openShelf() {
    if (opening) { report('正在打开存档，请稍候。'); return; }
    if (!hasSelection() && settings().enabled && document.querySelector('#chat .welcomePanel')) { restoreHome(); return; }
    if (rootHome?.root.isConnected) { document.getElementById('chat').scrollTop = 0; rootHome.root.querySelector('.jd-search').focus(); return; }
    const { modal, body } = dialog('The Private Library', true);
    decorateVeilDialog(modal, 'S.A. · STORY ARCHIVE', 'Private Collection', 'jd-veil-shelf-window');
    const shelf = createShelf(); body.append(shelf.root);
    modal.addEventListener('close', shelf.dispose, { once: true });
}
function installControls() {
    if (!document.getElementById('jd-bookshelf-open')) {
        const menu = document.getElementById('extensionsMenu');
        if (menu) {
            const entry = element('div', 'list-group-item flex-container flexGap5 interactable'); entry.id = 'jd-bookshelf-open'; entry.tabIndex = 0; entry.setAttribute('role', 'button'); entry.setAttribute('aria-disabled', String(opening));
            entry.append(element('i', 'fa-solid fa-book-open'), element('span', '', 'Story Archive'));
            entry.addEventListener('click', openShelf); entry.addEventListener('keydown', e => { if (['Enter', ' '].includes(e.key)) { e.preventDefault(); openShelf(); } }); menu.append(entry);
        }
    }
    const host = document.getElementById('extensions_settings2') || document.getElementById('extensions_settings');
    if (host && !document.getElementById('jd-bookshelf-settings')) {
        const panel = element('div'); panel.id = 'jd-bookshelf-settings';
        const drawer = element('div', 'inline-drawer');
        const header = element('div', 'inline-drawer-toggle inline-drawer-header');
        const icon = element('div', 'inline-drawer-icon fa-solid fa-circle-chevron-down down');
        icon.setAttribute('aria-hidden', 'true');
        header.tabIndex = 0; header.setAttribute('role', 'button');
        header.setAttribute('aria-expanded', 'false'); header.setAttribute('aria-controls', 'jd-bookshelf-settings-content');
        const titleGroup = element('div', 'jd-settings-title-group');
        titleGroup.append(
            element('b', '', '✧ DW2 · Story Archive'),
            element('span', 'jd-settings-byline', 'S.A. · DW2'),
        );
        header.append(titleGroup, icon);
        // Native delegated click handling owns the drawer and its theme styling.
        header.addEventListener('click', () => header.setAttribute('aria-expanded', String(icon.classList.contains('down'))));
        header.addEventListener('keydown', event => {
            if (['Enter', ' '].includes(event.key)) { event.preventDefault(); event.stopPropagation(); header.click(); }
        });
        const content = element('div', 'inline-drawer-content'); content.id = 'jd-bookshelf-settings-content';
        content.append(element('small', 'jd-install-status', `已加载 · V${BOOKSHELF_VERSION} · DW2 独立视觉`));
        const label = element('label', 'checkbox_label'); const check = element('input'); check.type = 'checkbox'; check.checked = settings().enabled;
        check.addEventListener('change', () => { settings().enabled = check.checked; dismissedHome = false; save(); scheduleHome(); });
        label.append(check, element('span', '', '首页显示 Story Archive'));
        content.append(label);
        // One uniform button row; the existing book and update callbacks stay intact.
        const actions = element('div', 'jd-settings-actions');
        actions.append(
            button('打开书架', 'menu_button jd-settings-action', openShelf),
            button('版本与更新', 'menu_button jd-version-open jd-settings-action', showVersionManager),
        );
        content.append(actions);
        content.append(element('small', 'jd-settings-guide', '置顶 · 收藏 · 更换封面 · 自由排序 · 查看存档'));
        drawer.append(header, content); panel.append(drawer); host.append(panel);
    }
}
export function onEnable() {
    if (enabledRuntime) return;
    enabledRuntime = true;
    const context = ctx(); const types = context.eventTypes || context.event_types;
    const subscribe = (type, fn) => { if (type) { context.eventSource.on(type, fn); listeners.push([type, fn]); } };
    const ready = () => { installControls(); if (!observer && document.getElementById('chat')) { observer = new MutationObserver(onHomeContentChanged); observer.observe(document.getElementById('chat'), { childList: true }); } onHomeContentChanged(); };
    subscribe(types.APP_READY, () => {
        ready();
        for (const shell of shells) if (!shell.viewTouched) { Object.assign(shell, shelfView(settings())); shell.draw(); }
    });
    subscribe(types.CHAT_CHANGED, () => { dismissedHome = false; invalidateArchiveData(); document.querySelectorAll('.jd-shelf-dialog[open]').forEach(d => d.close()); scheduleHome(); });
    for (const type of [types.CHARACTER_EDITED, types.CHARACTER_DELETED, types.CHARACTER_DUPLICATED, types.CHARACTERS_IMPORTED, types.CHAT_DELETED, types.GROUP_CHAT_DELETED, types.CHAT_RENAMED, types.CHAT_CREATED]) subscribe(type, () => {
        invalidateArchiveData(); for (const shell of shells) shell.draw(); scheduleHome();
    });
    // Also supports enabling after APP_READY has already fired.
    ready();
}
export function onDisable() {
    enabledRuntime = false;
    versionManager?.dispose(); versionManager = null;
    for (const request of requests) request.abort(); requests.clear();
    invalidateArchiveData();
    const source = ctx().eventSource;
    for (const [type, fn] of listeners.splice(0)) source.removeListener ? source.removeListener(type, fn) : source.off(type, fn);
    observer?.disconnect(); observer = null;
    if (frame) cancelAnimationFrame(frame); frame = null;
    unmountHome(); document.querySelectorAll('.jd-shelf-dialog[open]').forEach(d => d.close());
    document.getElementById('jd-bookshelf-open')?.remove(); document.getElementById('jd-bookshelf-settings')?.remove();
    document.getElementById('jd-bookshelf-return')?.remove();
}
onEnable();
