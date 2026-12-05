/**
 * CineGrab AI Studio - Minimalist Client Application
 * Clean Tabler Icons & Minimalist Dark Aesthetics
 */

// Global State
const state = {
    user: window.__APP_USER__ || { id: 1, name: 'User', email: 'user@example.com', role: 'user' },
    currentView: 'chat',
    sessionId: `session_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    chatHistory: [],
    sendingChat: false,
    activeDownloads: new Map(),
    searchResultSession: null,
    ws: null,
};

const KOBRA_POSTER_FALLBACK = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='450' viewBox='0 0 300 450'%3E%3Crect width='300' height='450' fill='%2318181b'/%3E%3Ctext x='150' y='225' fill='%2371717a' font-family='sans-serif' font-size='13' text-anchor='middle'%3ENo Poster%3C/text%3E%3C/svg%3E";

// SVG Constants
const ICONS = {
    ai: `<svg class="tabler-icon" viewBox="0 0 24 24" style="width:16px;height:16px;stroke:#fff;"><path d="M6 4m0 2a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v4a2 2 0 0 1 -2 2h-8a2 2 0 0 1 -2 -2z"/><path d="M12 2v2"/><path d="M9 12v9"/><path d="M15 12v9"/><path d="M5 16l4 -2"/><path d="M15 14l4 2"/><path d="M9 8h.01"/><path d="M15 8h.01"/></svg>`,
    download: `<svg class="tabler-icon" viewBox="0 0 24 24" style="width:16px;height:16px;"><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2 -2v-2"/><path d="M7 11l5 5l5 -5"/><path d="M12 4l0 12"/></svg>`,
    success: `<svg class="tabler-icon text-emerald" viewBox="0 0 24 24" style="width:16px;height:16px;"><path d="M5 12l5 5l10 -10"/></svg>`,
    error: `<svg class="tabler-icon text-rose" viewBox="0 0 24 24" style="width:16px;height:16px;"><path d="M18 6l-12 12"/><path d="M6 6l12 12"/></svg>`,
    movie: `<svg class="tabler-icon text-blue" viewBox="0 0 24 24" style="width:16px;height:16px;"><path d="M4 4m0 2a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2z"/><path d="M8 4l0 16"/><path d="M16 4l0 16"/><path d="M4 8l4 0"/><path d="M4 16l4 0"/><path d="M4 12l16 0"/><path d="M16 8l4 0"/><path d="M16 16l4 0"/></svg>`,
    bot: `<svg class="tabler-icon text-blue" viewBox="0 0 24 24" style="width:16px;height:16px;"><path d="M15 10l-4 4l6 6l4 -16l-18 7l4 2l2 6l3 -4"/></svg>`,
};

// Reusable Tabler SVG Icon Helper (zero emojis)
function tablerIcon(name, size = 14, extraClass = '', extraStyle = '') {
    const s = Number(size) || 14;
    const cls = extraClass ? `tabler-icon ${extraClass}` : 'tabler-icon';
    const style = `width:${s}px;height:${s}px;${extraStyle}`;
    const paths = {
        loader: '<path d="M12 3a9 9 0 1 0 9 9"/>',
        search: '<path d="M10 10m-7 0a7 7 0 1 0 14 0a7 7 0 1 0 -14 0"/><path d="M21 21l-6 -6"/>',
        bolt: '<path d="M13 3l0 7l6 0l-8 11l0 -7l-6 0l8 -11"/>',
        check: '<path d="M5 12l5 5l10 -10"/>',
        x: '<path d="M18 6l-12 12"/><path d="M6 6l12 12"/>',
        alert: '<path d="M12 9v4"/><path d="M12 17h.01"/><path d="M5 19h14a2 2 0 0 0 1.84 -2.75l-7.1 -12.25a2 2 0 0 0 -3.5 0l-7.1 12.25a2 2 0 0 0 1.75 2.75"/>',
        box: '<path d="M12 3l8 4.5l0 9l-8 4.5l-8 -4.5l0 -9l8 -4.5"/><path d="M12 12l8 -4.5"/><path d="M12 12l0 9"/><path d="M12 12l-8 -4.5"/>',
        tv: '<path d="M3 7m0 2a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v9a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2z"/><path d="M16 3l-4 4l-4 -4"/>',
        movie: '<path d="M4 4m0 2a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2z"/><path d="M8 4l0 16"/><path d="M16 4l0 16"/><path d="M4 8l4 0"/><path d="M4 16l4 0"/><path d="M4 12l16 0"/><path d="M16 8l4 0"/><path d="M16 16l4 0"/>',
        rocket: '<path d="M4 13a8 8 0 0 1 7 7a6 6 0 0 0 3 -5a9 9 0 0 0 6 -8a3 3 0 0 0 -3 -3a9 9 0 0 0 -8 6a6 6 0 0 0 -5 3"/><path d="M7 14a6 6 0 0 0 -3 6a6 6 0 0 0 6 -3"/><path d="M15 9m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0"/>',
        refresh: '<path d="M20 11a8.1 8.1 0 0 0 -15.5 -2m-.5 -4v4h4"/><path d="M4 13a8.1 8.1 0 0 0 15.5 2m.5 4v-4h-4"/>',
        globe: '<path d="M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0"/><path d="M3.6 9h16.8"/><path d="M3.6 15h16.8"/><path d="M11.5 3a17 17 0 0 0 0 18"/><path d="M12.5 3a17 17 0 0 1 0 18"/>',
        ban: '<path d="M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"/><path d="M5.7 5.7l12.6 12.6"/>',
        'trending-down': '<path d="M3 7l6 6l4 -4l8 8"/><path d="M21 10l0 7l-7 0"/>',
        files: '<path d="M15 3v4a1 1 0 0 0 1 1h4"/><path d="M18 17h-7a2 2 0 0 1 -2 -2v-10a2 2 0 0 1 2 -2h4l5 5v7a2 2 0 0 1 -2 2z"/><path d="M16 17v2a2 2 0 0 1 -2 2h-7a2 2 0 0 1 -2 -2v-10a2 2 0 0 1 2 -2h2"/>',
        star: '<path d="M12 17.75l-6.172 3.245l1.179 -6.873l-5 -4.867l6.9 -1l3.086 -6.253l3.086 6.253l6.9 1l-5 4.867l1.179 6.873z"/>',
        'arrow-right': '<path d="M5 12l14 0"/><path d="M13 18l6 -6"/><path d="M13 6l6 6"/>',
        'chevron-up': '<path d="M6 15l6 -6l6 6"/>',
        trash: '<path d="M4 7l16 0"/><path d="M10 11l0 6"/><path d="M14 11l0 6"/><path d="M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2 -2l1 -12"/><path d="M9 7v-3a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v3"/>',
        download: '<path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2 -2v-2"/><path d="M7 11l5 5l5 -5"/><path d="M12 4l0 12"/>',
        play: '<path d="M6 4v16a1 1 0 0 0 1.524 .852l13 -8a1 1 0 0 0 0 -1.704l-13 -8a1 1 0 0 0 -1.524 .852z"/>',
        pause: '<path d="M6 5m0 1a1 1 0 0 1 1 -1h2a1 1 0 0 1 1 1v12a1 1 0 0 1 -1 1h-2a1 1 0 0 1 -1 -1z"/><path d="M14 5m0 1a1 1 0 0 1 1 -1h2a1 1 0 0 1 1 1v12a1 1 0 0 1 -1 1h-2a1 1 0 0 1 -1 -1z"/>',
        library: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>'
    };
    return `<svg class="${cls}" viewBox="0 0 24 24" style="${style}" aria-hidden="true">${paths[name] || paths.bolt}</svg>`;
}

// Spam-click lock & button loading helper
const pendingActionLocks = new Set();

async function withButtonLoading(btnEl, loadingLabel, asyncFn, opts = {}) {
    const lockKey = opts.lockKey || null;
    if (lockKey && pendingActionLocks.has(lockKey)) return;
    if (btnEl && btnEl.dataset && btnEl.dataset.loading === 'true') return;

    if (lockKey) pendingActionLocks.add(lockKey);
    const origHtml = btnEl ? btnEl.innerHTML : null;
    const origDisabled = btnEl ? Boolean(btnEl.disabled) : false;

    if (btnEl) {
        btnEl.dataset.loading = 'true';
        btnEl.classList.add('is-loading');
        btnEl.disabled = true;
        const spinnerSize = opts.spinnerSize || 13;
        btnEl.innerHTML = loadingLabel
            ? `${tablerIcon('loader', spinnerSize, 'spin')}<span>${escapeHtml(loadingLabel)}</span>`
            : tablerIcon('loader', spinnerSize, 'spin');
    }

    try {
        return await asyncFn();
    } finally {
        if (lockKey) pendingActionLocks.delete(lockKey);
        if (btnEl) {
            delete btnEl.dataset.loading;
            btnEl.classList.remove('is-loading');
            if (btnEl.isConnected && opts.restore !== false) {
                btnEl.disabled = origDisabled;
                if (origHtml !== null) btnEl.innerHTML = origHtml;
            }
        }
    }
}

// ==========================================================================
// TOAST NOTIFICATIONS
// ==========================================================================
function showToast(message, type = 'info') {
    let container = document.getElementById('toastContainer');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toastContainer';
        container.className = 'toast-container';
        document.body.appendChild(container);
    }

    const iconHtml = type === 'success' ? ICONS.success : type === 'error' ? ICONS.error : ICONS.ai;

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
        ${iconHtml}
        <div>${escapeHtml(message)}</div>
    `;
    container.appendChild(toast);

    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(10px)';
        toast.style.transition = 'all 0.2s ease';
        setTimeout(() => toast.remove(), 200);
    }, 4000);
}

function escapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

let isAuthRedirecting = false;
function handleAuthExpired() {
    if (isAuthRedirecting) return;
    if (window.location.pathname === '/login' || window.location.pathname === '/register') return;

    isAuthRedirecting = true;
    showToast('Session expired. Redirecting to login...', 'error');

    try {
        if (typeof state !== 'undefined' && state && state.ws) {
            state.ws.close();
        }
    } catch {}

    setTimeout(() => {
        window.location.href = '/login';
    }, 800);
}

// Global fetch interceptor to catch any unhandled 401s and guard non-JSON error responses across the app
const originalWindowFetch = window.fetch;
window.fetch = async function(...args) {
    const res = await originalWindowFetch.apply(this, args);
    if (res && res.status === 401) {
        const targetUrl = (typeof args[0] === 'string') ? args[0] : (args[0]?.url || '');
        const isAuthRoute = targetUrl.includes('/api/auth/login') || targetUrl.includes('/api/auth/register') || targetUrl.includes('/api/auth/logout');
        if (!isAuthRoute) {
            handleAuthExpired();
        }
    }
    if (res && typeof res.json === 'function') {
        res.json = async function() {
            let text = '';
            try {
                text = await res.text();
            } catch {
                const status = res.status || 500;
                return { success: false, error: `Failed to read server response (HTTP ${status})` };
            }
            const cleanText = String(text || '').replace(/^\uFEFF/, '').trim();
            if (!cleanText) {
                return res.ok ? {} : { success: false, error: `Empty response (HTTP ${res.status || 500})` };
            }
            try {
                return JSON.parse(cleanText);
            } catch {
                const status = res.status || 500;
                const msg = (status === 502 || status === 504)
                    ? `Server temporarily unreachable (HTTP ${status}). Please retry.`
                    : `Server returned non-JSON response (HTTP ${status})`;
                return { success: false, error: msg };
            }
        };
    }
    return res;
};

window.addEventListener('unhandledrejection', (event) => {
    console.error('[APP] Unhandled promise rejection:', event.reason);
});

async function safeApiFetch(url, options = {}) {
    try {
        const headers = { ...(options.headers || {}) };
        if (options.body && typeof options.body === 'string' && !headers['Content-Type']) {
            headers['Content-Type'] = 'application/json';
        }
        const res = await fetch(url, { credentials: 'include', ...options, headers });
        if (res.status === 401) {
            const isAuthRoute = typeof url === 'string' && (url.includes('/api/auth/login') || url.includes('/api/auth/register'));
            if (!isAuthRoute) {
                handleAuthExpired();
                return { success: false, error: 'Session expired. Please log in again.' };
            }
        }

        const text = await res.text();
        let data = null;
        try {
            data = JSON.parse(text);
        } catch {
            if (!res.ok) {
                return { success: false, error: `Server returned HTTP ${res.status} (${res.statusText || 'Error'})` };
            }
            return { success: false, error: 'Unexpected server response format' };
        }
        if (!res.ok) {
            if (data?.code === 'AUTH_EXPIRED' || (typeof data?.error === 'string' && (data.error === 'Not authenticated' || data.error.toLowerCase().includes('session expired')))) {
                handleAuthExpired();
            }
            return { success: false, error: data?.error || data?.message || `HTTP ${res.status}` };
        }
        return data;
    } catch (err) {
        return { success: false, error: err.message || 'Network error' };
    }
}

function getLanguageTag(text) {
    if (!text) return null;
    const lower = text.toLowerCase();
    if (/\b(hindi|hin|hindi-dubbed|dubbed\s*in\s*hindi|hindi\s*dub|hindi\s*clean|clean\s*hindi|org\s*hindi|hindi\s*org|dd5\.1\s*hindi|hq\s*hindi)\b/i.test(lower) ||
        /\[(?:hin|hindi)[-+_\s/][^\]]+\]/i.test(lower) ||
        /\[[^\]]+[-+_\s/](?:hin|hindi)\]/i.test(lower) ||
        /\b(hin-eng|eng-hin|hin-tam|tam-hin|hin-tel|tel-hin|hin-kan|kan-hin)\b/i.test(lower)) {
        return { type: 'lang-hindi', label: 'HINDI' };
    }
    if (/\b(bengali|bangla|ben|beng)\b/i.test(lower) || /\[(?:ben|bengali|bangla)[-+_\s/][^\]]+\]/i.test(lower) || /\b(ben-eng|eng-ben|hin-ben|ben-hin)\b/i.test(lower)) {
        return { type: 'lang-bengali', label: 'BENGALI' };
    }
    if (/\b(dual|dual-audio|dual\s*audio|multi|multi-audio|multi\s*audio|tri-audio)\b/i.test(lower) || /\[(?:dual|multi)[^\]]*\]/i.test(lower)) {
        return { type: 'lang-dual', label: `${tablerIcon('globe', 11)} DUAL AUDIO` };
    }
    if (/\b(malayalam|malay|mal)\b/i.test(lower)) return { type: 'lang-other', label: 'MALAYALAM' };
    if (/\b(telugu|tel)\b/i.test(lower)) return { type: 'lang-other', label: 'TELUGU' };
    if (/\b(tamil|tam)\b/i.test(lower)) return { type: 'lang-other', label: 'TAMIL' };
    if (/\b(kannada|kan)\b/i.test(lower)) return { type: 'lang-other', label: 'KANNADA' };
    if (/\b(punjabi|panjabi)\b/i.test(lower)) return { type: 'lang-other', label: 'PUNJABI' };
    if (/\b(marathi|mar)\b/i.test(lower)) return { type: 'lang-other', label: 'MARATHI' };
    if (/\b(korean|kor)\b/i.test(lower)) return { type: 'lang-other', label: 'KOREAN' };
    if (/\b(japanese|jap)\b/i.test(lower)) return { type: 'lang-other', label: 'JAPANESE' };
    if (/\b(chinese|chi)\b/i.test(lower)) return { type: 'lang-other', label: 'CHINESE' };
    if (/\b(spanish|spa)\b/i.test(lower)) return { type: 'lang-other', label: 'SPANISH' };
    if (/\b(french|fre)\b/i.test(lower)) return { type: 'lang-other', label: 'FRENCH' };
    if (/\b(russian|rus)\b/i.test(lower)) return { type: 'lang-other', label: 'RUSSIAN' };
    if (/\b(english|eng)\b/i.test(lower)) return { type: 'lang-eng', label: 'ENGLISH' };
    return null;
}

// ==========================================================================
// BEAUTIFUL MODAL & CONFIRMATION DIALOGS
// ==========================================================================
function showConfirmModal({
    title = 'Confirm Action',
    message = 'Are you sure you want to proceed?',
    confirmText = 'Confirm',
    cancelText = 'Cancel',
    type = 'danger',
    actions = null
} = {}) {
    return new Promise((resolve) => {
        const existing = document.getElementById('appConfirmModal');
        if (existing) existing.remove();

        const iconSvg = type === 'danger'
            ? `<svg class="tabler-icon" style="width:22px;height:22px;" viewBox="0 0 24 24"><path d="M4 7l16 0"/><path d="M10 11l0 6"/><path d="M14 11l0 6"/><path d="M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2 -2l1 -12"/><path d="M9 7v-3a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v3"/></svg>`
            : type === 'warning'
            ? `<svg class="tabler-icon" style="width:22px;height:22px;" viewBox="0 0 24 24"><path d="M12 9v4"/><path d="M12 17h.01"/><path d="M5 19h14a2 2 0 0 0 1.84 -2.75l-7.1 -12.25a2 2 0 0 0 -3.5 0l-7.1 12.25a2 2 0 0 0 1.75 2.75"/></svg>`
            : `<svg class="tabler-icon" style="width:22px;height:22px;" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><line x1="12" y1="8" x2="12.01" y2="8"/><polyline points="11 12 12 12 12 16 13 16"/></svg>`;

        const hasCustomActions = Array.isArray(actions) && actions.length > 0;
        const buttonsHtml = hasCustomActions
            ? actions.map((action, idx) => `<button type="button" class="${escapeHtml(action.className || 'btn-modal-cancel')}" data-modal-action="${idx}">${escapeHtml(action.label)}</button>`).join('')
            : `${cancelText ? `<button type="button" class="btn-modal-cancel" id="btnModalCancel">${escapeHtml(cancelText)}</button>` : ''}<button type="button" class="btn-modal-confirm ${type === 'danger' ? 'danger' : 'primary'}" id="btnModalConfirm">${escapeHtml(confirmText)}</button>`;

        const backdrop = document.createElement('div');
        backdrop.id = 'appConfirmModal';
        backdrop.className = 'modal-backdrop';
        backdrop.innerHTML = `
            <div class="modal-card" role="dialog" aria-modal="true">
                <div class="modal-icon-badge ${type}">
                    ${iconSvg}
                </div>
                <div class="modal-title">${escapeHtml(title)}</div>
                <div class="modal-message">${escapeHtml(message)}</div>
                <div class="modal-actions">
                    ${buttonsHtml}
                </div>
            </div>
        `;
        document.body.appendChild(backdrop);

        requestAnimationFrame(() => {
            backdrop.classList.add('active');
            if (hasCustomActions) {
                const focusIdx = actions.findIndex((a) => a.focus);
                const focusBtn = focusIdx >= 0
                    ? backdrop.querySelector(`[data-modal-action="${focusIdx}"]`)
                    : backdrop.querySelector('[data-modal-action]');
                focusBtn?.focus();
            } else {
                document.getElementById('btnModalConfirm')?.focus();
            }
        });

        const dismissValue = hasCustomActions ? 'cancel' : false;
        let settled = false;
        const cleanup = (result) => {
            if (settled) return;
            settled = true;
            backdrop.querySelectorAll('button').forEach((b) => { b.disabled = true; });
            backdrop.classList.remove('active');
            window.removeEventListener('keydown', handleKey);
            setTimeout(() => backdrop.remove(), 200);
            resolve(result);
        };

        const handleKey = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                cleanup(dismissValue);
            }
        };
        window.addEventListener('keydown', handleKey);

        if (hasCustomActions) {
            actions.forEach((action, idx) => {
                backdrop.querySelector(`[data-modal-action="${idx}"]`)?.addEventListener('click', () => cleanup(action.value));
            });
        } else {
            document.getElementById('btnModalCancel')?.addEventListener('click', () => cleanup(false));
            document.getElementById('btnModalConfirm')?.addEventListener('click', () => cleanup(true));
        }

        backdrop.addEventListener('click', (e) => {
            if (e.target === backdrop) cleanup(dismissValue);
        });
    });
}

async function promptDeleteWithFileOption({
    title = 'Remove Download',
    message = 'Choose whether to delete any temp file from disk or only remove the entry from the list.',
    listOnlyLabel = 'Remove from List Only',
    deleteFileLabel = 'Delete File & Remove'
} = {}) {
    return showConfirmModal({
        title,
        message,
        type: 'danger',
        actions: [
            { label: 'Cancel', className: 'btn-modal-cancel', value: 'cancel' },
            { label: listOnlyLabel, className: 'btn-modal-secondary', value: 'list-only' },
            { label: deleteFileLabel, className: 'btn-modal-confirm danger', value: 'delete-file', focus: true }
        ]
    });
}

function showAlertModal({
    title = 'Notice',
    message = '',
    confirmText = 'Got It',
    type = 'info'
} = {}) {
    return showConfirmModal({
        title,
        message,
        confirmText,
        cancelText: '',
        type
    });
}

// ==========================================================================
// ==========================================================================
// NAVIGATION & ROUTING CONTROLLER
// ==========================================================================
const VIEW_ROUTES = {
    chat: '/ai',
    releases: '/',
    'download-picker': '/download/select',
    trending: '/trending',
    popular: '/popular',
    downloads: '/download',
    requested: '/request',
    media: '/media',
    optimizer: '/optimizer',
    jellyfin: '/jellyfin',
    cleanup: '/cleanup',
    'mod-removals': '/mod-removals',
    admin: '/user'
};

const VIEW_TITLES = {
    releases: 'Media Catalog',
    'download-picker': 'Download Media',
    chat: 'AI Copilot',
    trending: 'Trending Media',
    popular: 'Popular Media',
    downloads: 'Download Station',
    requested: 'Requested Media',
    media: 'Library Mover',
    optimizer: 'Library Optimizer',
    jellyfin: 'Jellyfin Library',
    cleanup: 'Admin Removal',
    'mod-removals': 'Mod Removals',
    admin: 'User Management'
};

function getViewForPath(pathname) {
    const userRole = state.user?.role || 'user';
    if (userRole === 'user') return 'jellyfin';

    const p = (pathname || window.location.pathname || '/').toLowerCase();
    if (p.startsWith('/download/select') || p.startsWith('/download-picker')) return 'download-picker';
    if (p.startsWith('/releases') || p.startsWith('/new-releases') || p.startsWith('/ott')) return 'releases';
    if (p.startsWith('/trending')) return 'trending';
    if (p.startsWith('/popular')) return 'popular';
    if (p.startsWith('/download') || p.startsWith('/downlaod')) return 'downloads';
    if (p.startsWith('/request')) return 'requested';
    if (p.startsWith('/media')) return 'media';
    if (p.startsWith('/optimizer') || p.startsWith('/optimise')) return 'optimizer';
    if (p.startsWith('/jellyfin')) return 'jellyfin';
    if (p.startsWith('/cleanup')) {
        return userRole === 'admin' ? 'cleanup' : 'releases';
    }
    if (p.startsWith('/mod-removals')) {
        return userRole === 'admin' ? 'mod-removals' : 'releases';
    }
    if (p.startsWith('/ai') || p.startsWith('/chat')) return 'chat';
    if (p.startsWith('/user') || p.startsWith('/users') || p.startsWith('/admin')) {
        return userRole === 'admin' ? 'admin' : 'releases';
    }
    return 'releases';
}

function switchView(viewName, updateHistory = true) {
    if (typeof closePickerFormatsModal === 'function') {
        closePickerFormatsModal();
    }
    const userRole = state.user?.role || 'user';

    // Role protection on client view switching:
    if (userRole === 'user' && viewName !== 'jellyfin') {
        viewName = 'jellyfin';
    } else if (userRole === 'mod' && (viewName === 'admin' || viewName === 'cleanup' || viewName === 'mod-removals')) {
        viewName = 'releases';
    }

    // Capture current scroll before switching away from releases
    if (state.currentView === 'releases' && viewName !== 'releases') {
        if (typeof getReleasesScrollTop === 'function') {
            releasesState.savedScrollTop = getReleasesScrollTop();
            if (typeof saveReleasesSessionCache === 'function') {
                saveReleasesSessionCache();
            }
        }
    }

    state.currentView = viewName;

    document.querySelectorAll('.nav-link').forEach(link => {
        link.classList.toggle('active', link.dataset.view === viewName || (viewName === 'download-picker' && link.dataset.view === 'releases'));
    });

    document.querySelectorAll('.view-container').forEach(container => {
        container.classList.toggle('active', container.id === `view-${viewName}`);
    });

    const titleEl = document.getElementById('headerViewTitle');
    if (titleEl) {
        titleEl.textContent = VIEW_TITLES[viewName] || 'Dashboard';
    }
    const btnHeaderAction = document.getElementById('btnHeaderAction');
    const btnHeaderActionText = document.getElementById('btnHeaderActionText');
    if (btnHeaderAction && btnHeaderActionText) {
        if (viewName === 'requested') {
            btnHeaderAction.style.display = 'inline-flex';
            btnHeaderAction.classList.remove('search-active');
            btnHeaderAction.innerHTML = `<svg class="tabler-icon" viewBox="0 0 24 24"><path d="M20 11a8.1 8.1 0 0 0 -15.5 -2m-.5 -5v5h5"/><path d="M4 13a8.1 8.1 0 0 0 15.5 2m.5 5v-5h-5"/></svg><span id="btnHeaderActionText">Refresh</span>`;
            btnHeaderAction.onclick = () => loadRequestedMedia();
        } else if (viewName === 'releases') {
            btnHeaderAction.style.display = 'inline-flex';
            const isOpen = isMediaSearchVisible();
            btnHeaderAction.classList.toggle('search-active', isOpen);
            btnHeaderAction.innerHTML = isOpen
                ? `<svg class="tabler-icon" viewBox="0 0 24 24"><path d="M18 6l-12 12"/><path d="M6 6l12 12"/></svg><span id="btnHeaderActionText">Close</span>`
                : `<svg class="tabler-icon" viewBox="0 0 24 24"><path d="M10 10m-7 0a7 7 0 1 0 14 0a7 7 0 1 0 -14 0"/><path d="M21 21l-6 -6"/></svg><span id="btnHeaderActionText">Search</span>`;
            btnHeaderAction.onclick = toggleMediaCatalogSearch;
        } else if (viewName === 'chat') {
            btnHeaderAction.style.display = 'inline-flex';
            btnHeaderAction.classList.remove('search-active');
            btnHeaderAction.innerHTML = `<svg class="tabler-icon" viewBox="0 0 24 24"><path d="M12 5l0 14"/><path d="M5 12l14 0"/></svg><span id="btnHeaderActionText">New Chat</span>`;
            btnHeaderAction.onclick = startNewChat;
        } else {
            btnHeaderAction.style.display = 'none';
        }
    }
    document.title = `CineGrab - ${VIEW_TITLES[viewName] || 'Media Catalog'}`;

    if (updateHistory) {
        const targetPath = VIEW_ROUTES[viewName] || '/';
        if (window.location.pathname !== targetPath) {
            history.pushState({ view: viewName }, '', targetPath);
        }
    }

    if (viewName === 'releases') {
        syncReleasesStateFromUrl();
        const grid = document.getElementById('releasesGrid');
        const hasExistingCards = grid && grid.querySelectorAll('.movie-release-card').length > 0;

        if (hasExistingCards && releasesState.items && releasesState.items.length > 0) {
            // Already populated in DOM: preserve cards and restore scroll position
            const targetY = releasesState.savedScrollTop || Number(sessionStorage.getItem('releases_saved_scroll')) || 0;
            restoreReleasesScrollPosition(targetY);
            setupReleasesInfiniteScroll();
        } else {
            // Check session cache first before making fresh network request
            const cache = typeof loadReleasesSessionCache === 'function' ? loadReleasesSessionCache() : null;
            if (cache && Array.isArray(cache.items) && cache.items.length > 0) {
                releasesState.items = cache.items;
                releasesState.page = cache.page || 1;
                releasesState.totalPages = cache.totalPages || 1;
                releasesState.total = cache.total || 0;
                releasesState.savedScrollTop = cache.scrollTop || 0;

                renderReleaseCards(releasesState.items, false);
                setupReleasesInfiniteScroll();
                restoreReleasesScrollPosition(releasesState.savedScrollTop);
            } else {
                loadNewReleases(1, false, false);
            }
        }
    }
    if (viewName === 'download-picker') {
        initDownloadPickerFromUrl();
    }
    if (viewName === 'trending') {
        loadTrendingMedia(trendingState.page || 1, false);
    }
    if (viewName === 'popular') {
        loadPopularMedia(popularState.page || 1, false);
    }
    if (viewName === 'downloads') loadDownloadHistory();
    if (viewName === 'requested') loadRequestedMedia();
    if (viewName === 'media') {
        scanPendingMedia();
        loadMediaStatus();
        loadMediaHistory();
    }
    if (viewName === 'optimizer') {
        loadOptimizerData();
        loadOptimizerStatus();
    }
    if (viewName === 'jellyfin') {
        loadJellyfinStats();
        loadJellyfinLibrary();
    }
    if (viewName === 'cleanup') {
        loadAdminPhysicalRemoval();
    }
    if (viewName === 'mod-removals') {
        loadModRemovalRequestsPage();
    }
    if (viewName === 'admin') {
        loadAdminUsers();
        loadAdminSources();
    }

    document.getElementById('appSidebar')?.classList.remove('open');
}

function navigateRoute(e, viewName) {
    if (e) {
        if (e.ctrlKey || e.metaKey || e.shiftKey) return;
        if (e.preventDefault) e.preventDefault();
    }
    switchView(viewName, true);
}

window.addEventListener('popstate', (e) => {
    const view = (e.state && e.state.view) || getViewForPath(window.location.pathname);
    switchView(view, false);
});

function toggleSidebar() {
    document.getElementById('appSidebar')?.classList.toggle('open');
}

function closeSidebar() {
    document.getElementById('appSidebar')?.classList.remove('open');
}

function toggleUserMenu() {
    document.getElementById('userPopover')?.classList.toggle('hidden');
}

document.addEventListener('click', (e) => {
    const popover = document.getElementById('userPopover');
    const userCard = document.getElementById('userCardTrigger');
    if (popover && userCard && !userCard.contains(e.target) && !popover.contains(e.target)) {
        popover.classList.add('hidden');
    }
});

// ==========================================================================
// WEBSOCKET & DOWNLOAD PROGRESS
// ==========================================================================
function initWebSocket() {
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${location.host}/ws`;

    try {
        state.ws = new WebSocket(wsUrl);

        state.ws.onopen = () => {
            state.ws.send(JSON.stringify({
                type: 'auth',
                userId: state.user.id,
                role: state.user.role
            }));
        };

        state.ws.onmessage = (event) => {
            try {
                const msg = JSON.parse(event.data);
                handleWebSocketMessage(msg);
            } catch (err) {
                console.error('[WS] Parse error:', err);
            }
        };

        state.ws.onclose = () => {
            setTimeout(initWebSocket, 3000);
        };
    } catch (e) {
        console.error('[WS] Setup failed:', e);
    }
}

const COMPILE_ANIMATED_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 56 56" role="img" aria-label="Compile" class="ai-matrix-loader-svg"><title>Compile</title><desc>Each column fills bottom-up, then releases as one.</desc><defs><circle id="b" r="2.4" fill="#ffffff" opacity="0.12"/><circle id="l" r="3.1"/></defs><style>.l{fill:#ffffff;opacity:0;animation:icon-28-k 700ms cubic-bezier(0.65, 0, 0.35, 1) infinite both;}@keyframes icon-28-k{0%{opacity:0.08;}14%{opacity:1;}72%{opacity:0.95;}100%{opacity:0.08;}}@media (prefers-reduced-motion:reduce){.l{animation:none;opacity:0.45;}}.d00{animation-delay:280ms;}.d01{animation-delay:308ms;}.d02{animation-delay:336ms;}.d03{animation-delay:364ms;}.d04{animation-delay:392ms;}.d10{animation-delay:210ms;}.d11{animation-delay:238ms;}.d12{animation-delay:266ms;}.d13{animation-delay:294ms;}.d14{animation-delay:322ms;}.d20{animation-delay:140ms;}.d21{animation-delay:168ms;}.d22{animation-delay:196ms;}.d23{animation-delay:224ms;}.d24{animation-delay:252ms;}.d30{animation-delay:70ms;}.d31{animation-delay:98ms;}.d32{animation-delay:126ms;}.d33{animation-delay:154ms;}.d34{animation-delay:182ms;}.d40{animation-delay:0ms;}.d41{animation-delay:28ms;}.d42{animation-delay:56ms;}.d43{animation-delay:84ms;}.d44{animation-delay:112ms;}</style><use href="#b" x="6" y="6"/><use href="#b" x="17" y="6"/><use href="#b" x="28" y="6"/><use href="#b" x="39" y="6"/><use href="#b" x="50" y="6"/><use href="#b" x="6" y="17"/><use href="#b" x="17" y="17"/><use href="#b" x="28" y="17"/><use href="#b" x="39" y="17"/><use href="#b" x="50" y="17"/><use href="#b" x="6" y="28"/><use href="#b" x="17" y="28"/><use href="#b" x="28" y="28"/><use href="#b" x="39" y="28"/><use href="#b" x="50" y="28"/><use href="#b" x="6" y="39"/><use href="#b" x="17" y="39"/><use href="#b" x="28" y="39"/><use href="#b" x="39" y="39"/><use href="#b" x="50" y="39"/><use href="#b" x="6" y="50"/><use href="#b" x="17" y="50"/><use href="#b" x="28" y="50"/><use href="#b" x="39" y="50"/><use href="#b" x="50" y="50"/><use class="l d00" href="#l" x="6" y="6"/><use class="l d01" href="#l" x="17" y="6"/><use class="l d02" href="#l" x="28" y="6"/><use class="l d03" href="#l" x="39" y="6"/><use class="l d04" href="#l" x="50" y="6"/><use class="l d10" href="#l" x="6" y="17"/><use class="l d11" href="#l" x="17" y="17"/><use class="l d12" href="#l" x="28" y="17"/><use class="l d13" href="#l" x="39" y="17"/><use class="l d14" href="#l" x="50" y="17"/><use class="l d20" href="#l" x="6" y="28"/><use class="l d21" href="#l" x="17" y="28"/><use class="l d22" href="#l" x="28" y="28"/><use class="l d23" href="#l" x="39" y="28"/><use class="l d24" href="#l" x="50" y="28"/><use class="l d30" href="#l" x="6" y="39"/><use class="l d31" href="#l" x="17" y="39"/><use class="l d32" href="#l" x="28" y="39"/><use class="l d33" href="#l" x="39" y="39"/><use class="l d34" href="#l" x="50" y="39"/><use class="l d40" href="#l" x="6" y="50"/><use class="l d41" href="#l" x="17" y="50"/><use class="l d42" href="#l" x="28" y="50"/><use class="l d43" href="#l" x="39" y="50"/><use class="l d44" href="#l" x="50" y="50"/></svg>`;

function handleWebSocketMessage(msg) {
    if (msg.type === 'ai_status') {
        if (msg.sessionId === state.sessionId) {
            updateTypingIndicator(msg.label);
        }
    } else if (msg.type === 'new_download') {
        state.activeDownloads.set(msg.jobId, {
            jobId: msg.jobId,
            title: msg.title,
            percent: 0,
            speed: 'Connecting...',
            eta: 'Calculating...',
            downloaded: '0 MB',
            total: 'Unknown',
            status: 'downloading'
        });
        showToast(`Started download: ${msg.title}`, 'info');
        renderActiveDownloads();
        addChatDownloadInitiated(msg.jobId, msg.title);
        updateDownloadBadge();
    } else if (msg.type === 'download_progress') {
        const existing = state.activeDownloads.get(msg.jobId) || { jobId: msg.jobId, title: msg.title };
        const updated = {
            ...existing,
            percent: msg.percent || 0,
            speed: msg.speed || '0 MB/s',
            eta: msg.eta || '',
            downloaded: msg.downloaded || '0 MB',
            total: msg.total || '0 MB',
            status: 'downloading'
        };
        state.activeDownloads.set(msg.jobId, updated);
        renderActiveDownloads();
    } else if (msg.type === 'download_complete') {
        const item = state.activeDownloads.get(msg.jobId);
        if (item) {
            item.status = msg.success ? 'completed' : 'failed';
            item.percent = msg.success ? 100 : item.percent;
            item.error = msg.error;
        }
        showToast(msg.success ? `Downloaded: ${msg.title}` : `Download failed: ${msg.title}`, msg.success ? 'success' : 'error');
        renderActiveDownloads();
        completeChatDownload(msg.jobId, msg.title, msg.success, msg.error);
        loadDownloadHistory();
        setTimeout(() => {
            state.activeDownloads.delete(msg.jobId);
            renderActiveDownloads();
            updateDownloadBadge();
        }, 6000);
    }
}

function updateDownloadBadge() {
    const badge = document.getElementById('activeDownloadsBadge');
    if (badge) {
        const count = state.activeDownloads.size;
        badge.textContent = count;
        badge.classList.toggle('pulse', count > 0);
        badge.style.display = count > 0 ? 'inline-block' : 'none';
    }
}

function renderActiveDownloads() {
    const container = document.getElementById('liveDownloadsGrid');
    const emptyState = document.getElementById('noActiveDownloadsMsg');
    if (!container) return;

    const list = Array.from(state.activeDownloads.values());
    if (list.length === 0) {
        container.innerHTML = '';
        if (emptyState) emptyState.style.display = 'block';
        return;
    }

    if (emptyState) emptyState.style.display = 'none';

    // If card count changed or layout mismatch, do full template render
    const existingCards = container.querySelectorAll('.live-progress-card');
    const needsFullRender = existingCards.length !== list.length || 
        Array.from(existingCards).some((c, i) => c.id !== `lpc-${list[i]?.jobId}`);

    if (needsFullRender) {
        container.innerHTML = list.map(dl => {
            const circ = 125.6;
            const offset = circ * (1 - (dl.percent || 0) / 100);
            const isComplete = dl.status === 'completed';
            const isFailed = dl.status === 'failed';
            const ringClass = isComplete ? 'completed' : isFailed ? 'failed' : '';

            return `
                <div class="live-progress-card" id="lpc-${dl.jobId}">
                    <div class="lpc-header">
                        <div class="lpc-ring-wrap">
                            <svg viewBox="0 0 44 44">
                                <circle class="lpc-ring-bg" cx="22" cy="22" r="20"></circle>
                                <circle class="lpc-ring-fill ${ringClass}" cx="22" cy="22" r="20" style="stroke-dashoffset: ${offset}"></circle>
                            </svg>
                            <div class="lpc-percent-text">${isComplete ? tablerIcon('check', 15, 'text-emerald') : isFailed ? tablerIcon('x', 15, 'text-rose') : (dl.percent || 0) + '%'}</div>
                        </div>
                        <div class="lpc-info">
                            <div class="lpc-title" title="${escapeHtml(dl.title)}">${escapeHtml(dl.title)}</div>
                            <div class="lpc-status-tag">
                                <span class="status-dot ${isComplete ? 'online' : isFailed ? 'offline' : 'connecting'}"></span>
                                <span class="lpc-status-label">${isComplete ? 'Completed' : isFailed ? 'Failed' : (dl.status === 'connecting' ? 'Preparing...' : 'Downloading')}</span>
                            </div>
                        </div>
                    </div>
                    <div class="lpc-linear-progress">
                        <div class="lpc-linear-bar" style="width: ${dl.percent || 0}%;"></div>
                    </div>
                    <div class="lpc-stats-row">
                        <span class="lpc-size-label">${dl.downloaded || '0 MB'} / ${dl.total || '0 MB'}</span>
                        <span class="tabular-nums lpc-speed-label">${dl.speed || ''} ${dl.eta ? '· ETA ' + dl.eta : ''}</span>
                    </div>
                </div>
            `;
        }).join('');
    } else {
        // Butter-smooth direct DOM mutation for 60fps real-time updates
        list.forEach(dl => {
            const card = document.getElementById(`lpc-${dl.jobId}`);
            if (!card) return;
            const circ = 125.6;
            const offset = circ * (1 - (dl.percent || 0) / 100);
            const isComplete = dl.status === 'completed';
            const isFailed = dl.status === 'failed';

            const fill = card.querySelector('.lpc-ring-fill');
            if (fill) {
                fill.className = `lpc-ring-fill ${isComplete ? 'completed' : isFailed ? 'failed' : ''}`;
                fill.style.strokeDashoffset = offset;
            }

            const pctText = card.querySelector('.lpc-percent-text');
            if (pctText) {
                if (isComplete) pctText.innerHTML = tablerIcon('check', 15, 'text-emerald');
                else if (isFailed) pctText.innerHTML = tablerIcon('x', 15, 'text-rose');
                else pctText.textContent = (dl.percent || 0) + '%';
            }

            const bar = card.querySelector('.lpc-linear-bar');
            if (bar) bar.style.width = `${dl.percent || 0}%`;

            const statusDot = card.querySelector('.status-dot');
            if (statusDot) statusDot.className = `status-dot ${isComplete ? 'online' : isFailed ? 'offline' : 'connecting'}`;

            const statusLabel = card.querySelector('.lpc-status-label');
            if (statusLabel) statusLabel.textContent = isComplete ? 'Completed' : isFailed ? 'Failed' : (dl.status === 'connecting' ? 'Preparing...' : 'Downloading');

            const sizeLabel = card.querySelector('.lpc-size-label');
            if (sizeLabel) sizeLabel.textContent = `${dl.downloaded || '0 MB'} / ${dl.total || '0 MB'}`;

            const speedLabel = card.querySelector('.lpc-speed-label');
            if (speedLabel) speedLabel.textContent = `${dl.speed || ''} ${dl.eta ? '· ETA ' + dl.eta : ''}`;
        });
    }
}

// ==========================================================================
// AI COPILOT CHAT CONTROLLER
// ==========================================================================
function addChatMessage(content, sender = 'assistant', meta = {}) {
    const chatBox = document.getElementById('chatMessagesBox');
    if (!chatBox) return null;

    const isAtBottom = chatBox.scrollHeight - chatBox.scrollTop - chatBox.clientHeight < 80;

    const row = document.createElement('div');
    const hasPanels = !!(meta.searchResults || meta.mediaFormats);
    row.className = `message-row ${sender} ${hasPanels ? 'has-panels' : ''}`;

    let formattedHtml = '';
    const safeContent = (content || '').trim();

    if (!safeContent) {
        formattedHtml = `<p style="color: var(--text-muted); font-style: italic; display: inline-flex; align-items: center; gap: 6px;">${tablerIcon('alert', 14)} <span>No response received. Please try again or check your bot connection.</span></p>`;
    } else if (meta.alertType === 'warning') {
        formattedHtml = `<p style="color: var(--accent-amber); display: inline-flex; align-items: center; gap: 6px;">${tablerIcon('alert', 14)} <span>${escapeHtml(safeContent)}</span></p>`;
    } else if (sender === 'user') {
        formattedHtml = `<p>${escapeHtml(safeContent).replace(/\n/g, '<br>')}</p>`;
    } else {
        try {
            formattedHtml = typeof marked !== 'undefined' ? marked.parse(safeContent) : `<p>${escapeHtml(safeContent).replace(/\n/g, '<br>')}</p>`;
        } catch {
            formattedHtml = `<p>${escapeHtml(safeContent).replace(/\n/g, '<br>')}</p>`;
        }
    }

    let actionButtonsHtml = '';
    if (meta.actions && Array.isArray(meta.actions) && meta.actions.length > 0) {
        actionButtonsHtml = `
            <div class="chat-action-grid">
                ${meta.actions.map(act => `
                    <button class="chat-action-btn ${act.recommended ? 'recommended' : ''}" onclick="handleChatAction('${escapeHtml(act.action)}', '${escapeHtml(act.param)}')">
                        ${escapeHtml(act.label)}
                    </button>
                `).join('')}
            </div>
        `;
    }

    let searchResultsHtml = '';
    if (meta.searchResults && Array.isArray(meta.searchResults.results) && meta.searchResults.results.length > 0) {
        const results = meta.searchResults.results;
        const movieTitle = meta.searchResults.title || '';
        const movieYear = meta.searchResults.year || '';
        const bestIdx = meta.searchResults.bestIdx;

        // If mediaFormats is present (Step 2: Selected Version Formats), only show a compact toggle for other releases
        if (meta.mediaFormats) {
            if (results.length > 1) {
                searchResultsHtml = `
                    <div class="chat-other-releases-toggle-wrap">
                        <button type="button" class="btn-toggle-other-releases" onclick="toggleOtherReleases(this)">
                            <span style="display:inline-flex;align-items:center;gap:6px;">${tablerIcon('refresh', 14)} View other available releases (${results.length} total)</span>
                            <svg class="tabler-icon" style="width:14px;height:14px;" viewBox="0 0 24 24"><path d="M6 9l6 6l6 -6"/></svg>
                        </button>
                        <div class="chat-search-results-panel collapsible-other-releases" style="display: none; margin-top: 8px;">
                            <div class="chat-search-list">
                                ${results.map((r, idx) => {
                                    const optionIndex = r.index || (idx + 1);
                                    const isSelected = meta.selectedOption === optionIndex;
                                    const titleText = r.name || r.text || '';
                                    const sizeStr = r.sizeMB ? (r.sizeMB >= 1024 ? `${(r.sizeMB / 1024).toFixed(2)} GB` : `${r.sizeMB} MB`) : '';
                                    const res = (titleText.match(/\b(480p|720p|1080p|2160p|4k|400p)\b/i) || [])[1] || '720p';
                                    const codec = (titleText.match(/\b(hevc|x265|h265|x264|h264|avc)\b/i) || [])[1] || '';
                                    const langTag = getLanguageTag(titleText);

                                    return `
                                        <div class="chat-release-card ${isSelected ? 'active-release' : ''}" onclick="handleQuickPrompt('#${optionIndex}')">
                                            <div class="chat-release-left">
                                                ${r.thumbnail ? `
                                                    <img src="${escapeHtml(r.thumbnail)}" alt="Poster" class="chat-release-thumb" onerror="this.style.display='none'">
                                                ` : `
                                                    <span class="chat-release-index">#${optionIndex}</span>
                                                `}
                                                <div class="chat-release-meta">
                                                    <div class="chat-release-title" title="${escapeHtml(titleText)}">
                                                        <strong>Option #${optionIndex}:</strong> ${escapeHtml(titleText)}
                                                    </div>
                                                    <div class="chat-release-tags">
                                                        <span class="badge" style="background: rgba(16, 185, 129, 0.2); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.4); font-weight: 700;">${tablerIcon('bolt', 12)} 10Gbps</span>
                                                        ${langTag ? `<span class="badge ${langTag.type}">${langTag.label}</span>` : ''}
                                                        <span class="badge res">${escapeHtml(res.toUpperCase())}</span>
                                                        ${sizeStr ? `<span class="badge size">${sizeStr}</span>` : ''}
                                                        ${codec ? `<span class="badge codec">${escapeHtml(codec.toUpperCase())}</span>` : ''}
                                                    </div>
                                                </div>
                                            </div>
                                            <button class="btn-download-release ${isSelected ? 'selected-btn' : ''}" onclick="event.stopPropagation(); handleQuickPrompt('#${optionIndex}')">
                                                ${isSelected ? `${tablerIcon('check', 13)} Selected` : `Option #${optionIndex} Formats ${tablerIcon('arrow-right', 13)}`}
                                            </button>
                                        </div>
                                    `;
                                }).join('')}
                            </div>
                        </div>
                    </div>
                `;
            }
        } else {
            // STEP 1: Search options only - user selects one
            const isUnavailable = meta.noFormatsAvailable || (meta.selectedOption && !meta.mediaFormats);
            const unavailableIdx = meta.unavailableOption || meta.selectedOption;

            searchResultsHtml = `
                <div class="chat-search-results-panel">
                    ${isUnavailable ? `
                        <div style="background: rgba(239, 68, 68, 0.12); border: 1px solid rgba(239, 68, 68, 0.35); border-radius: 8px; padding: 12px 14px; margin-bottom: 12px; display: flex; align-items: center; gap: 10px; color: #fca5a5;">
                            <span style="display:inline-flex;align-items:center;">${tablerIcon('alert', 18)}</span>
                            <span style="font-size: 0.85rem; line-height: 1.4;">
                                <strong>Option #${unavailableIdx} is currently unavailable</strong> (source links on upstream file host have expired or been removed). Please select one of the other working releases below:
                            </span>
                        </div>
                    ` : ''}
                    <div class="chat-search-header">
                        <span style="display:inline-flex;align-items:center;gap:6px;">${tablerIcon('box', 15)} <span><strong>${escapeHtml(movieTitle || 'Available Releases')}</strong> ${movieYear ? `(${escapeHtml(movieYear)})` : ''} · <strong>${results.length} Options Available</strong></span></span>
                        <span class="chat-search-hint">${isUnavailable ? 'Choose another release below' : 'Select a release below to view download qualities'}</span>
                    </div>
                    <div class="chat-search-list">
                        ${results.map((r, idx) => {
                            const optionIndex = r.index || (idx + 1);
                            const isThisUnavailable = isUnavailable && optionIndex === unavailableIdx;
                            const isRecommended = !isThisUnavailable && (r.isBest || optionIndex === bestIdx || idx === 0);
                            const titleText = r.name || r.text || '';
                            const sizeStr = r.sizeMB ? (r.sizeMB >= 1024 ? `${(r.sizeMB / 1024).toFixed(2)} GB` : `${r.sizeMB} MB`) : '';
                            const res = (titleText.match(/\b(480p|720p|1080p|2160p|4k|400p)\b/i) || [])[1] || '720p';
                            const codec = (titleText.match(/\b(hevc|x265|h265|x264|h264|avc)\b/i) || [])[1] || '';
                            const langTag = getLanguageTag(titleText);
                            const categories = Array.isArray(r.category) ? r.category : [];

                            return `
                                <div class="chat-release-card ${isRecommended ? 'recommended' : ''}" style="${isThisUnavailable ? 'opacity: 0.65; border-color: rgba(239, 68, 68, 0.4);' : ''}" onclick="${isThisUnavailable ? '' : `handleQuickPrompt('#${optionIndex}')`}">
                                    <div class="chat-release-left">
                                        ${r.thumbnail ? `
                                            <img src="${escapeHtml(r.thumbnail)}" alt="Poster" class="chat-release-thumb" onerror="this.style.display='none'">
                                        ` : `
                                            <span class="chat-release-index">#${optionIndex}</span>
                                        `}
                                        <div class="chat-release-meta">
                                            <div class="chat-release-title" title="${escapeHtml(titleText)}">
                                                <strong>Option #${optionIndex}:</strong> ${escapeHtml(titleText)}
                                            </div>
                                            <div class="chat-release-tags">
                                                ${isThisUnavailable ? `
                                                    <span class="badge" style="background: rgba(239, 68, 68, 0.2); color: #f87171; border: 1px solid rgba(239, 68, 68, 0.4); font-weight: 700;">${tablerIcon('x', 12)} Links Expired</span>
                                                ` : `
                                                    <span class="badge" style="background: rgba(16, 185, 129, 0.2); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.4); font-weight: 700;">${tablerIcon('bolt', 12)} 10Gbps</span>
                                                `}
                                                ${langTag ? `<span class="badge ${langTag.type}">${langTag.label}</span>` : ''}
                                                <span class="badge res">${escapeHtml(res.toUpperCase())}</span>
                                                ${sizeStr ? `<span class="badge size">${sizeStr}</span>` : ''}
                                                ${codec ? `<span class="badge codec">${escapeHtml(codec.toUpperCase())}</span>` : ''}
                                                ${categories.slice(0, 2).map(c => `<span class="badge" style="background: var(--bg-surface-elevated); color: var(--text-secondary);">${escapeHtml(c)}</span>`).join('')}
                                            </div>
                                        </div>
                                    </div>
                                    ${isThisUnavailable ? `
                                        <button class="btn-download-release" disabled style="opacity: 0.5; cursor: not-allowed; background: #374151; color: #9ca3af;" onclick="event.stopPropagation();">
                                            ${tablerIcon('alert', 13)} Expired
                                        </button>
                                    ` : `
                                        <button class="btn-download-release ${isRecommended ? 'primary' : ''}" onclick="event.stopPropagation(); handleQuickPrompt('#${optionIndex}')">
                                            Select Option #${optionIndex} ${tablerIcon('arrow-right', 13)}
                                        </button>
                                    `}
                                </div>
                            `;
                        }).join('')}
                    </div>
                </div>
            `;
        }
    }

    let mediaFormatsHtml = '';
    if (meta.mediaFormats) {
        const mf = meta.mediaFormats;
        const targetUrl = meta.targetUrl || mf.url || '';
        const title = mf.name || '';

        if (mf.isSeries) {
            const batches = mf.seriesBatches || [];
            const episodes = mf.seriesEpisodes || [];

            mediaFormatsHtml = `
                <div class="chat-formats-panel">
                    ${batches.length > 0 ? `
                        <div class="formats-section">
                            <div class="formats-section-title">
                                <svg class="tabler-icon" style="width:15px;height:15px;color:#38bdf8;" viewBox="0 0 24 24"><path d="M4 4m0 2a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2z"/><path d="M12 4v16"/><path d="M4 12h16"/></svg>
                                <span>Complete Season Batch Packs (1-Click Full Download)</span>
                            </div>
                            <div class="formats-grid">
                                ${batches.map(b => {
                                    const isInLib = Boolean(b.inLibrary);
                                    return `
                                    <div class="format-card ${b.isRecommended ? 'recommended' : ''} ${isInLib ? 'in-library' : ''}">
                                        <div class="format-card-top">
                                            <div class="format-badges-row">
                                                <span class="badge ${b.resolution === '4K' ? 'codec' : 'res'}">${escapeHtml(b.resolution)}</span>
                                                ${b.fileSize ? `<span class="badge size">${escapeHtml(b.fileSize)}</span>` : ''}
                                                ${isInLib ? `<span class="badge" style="background:rgba(234,179,8,0.15);color:#facc15;border:1px solid rgba(234,179,8,0.35);">${tablerIcon('alert', 12)} In Library</span>` : (b.isRecommended ? `<span class="badge rec">${tablerIcon('star', 12, '', 'fill:currentColor;')} Recommended</span>` : '')}
                                            </div>
                                        </div>
                                        <div class="format-card-label">${escapeHtml(b.label)}</div>
                                        ${isInLib ? `
                                        <button class="btn-download-format" disabled style="opacity:0.65;cursor:not-allowed;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.12);color:var(--text-muted);" title="Already in your Jellyfin Library">
                                            ${tablerIcon('alert', 13)} In Library
                                        </button>
                                        ` : `
                                        <button class="btn-download-format ${b.isRecommended ? 'primary' : ''}" onclick="triggerSpecificFormatDownload('${escapeHtml(targetUrl).replace(/'/g, "\\'")}', '${escapeHtml(b.qualityKey)}', '${escapeHtml(title).replace(/'/g, "\\'")}', true, undefined, '${escapeHtml(b.fileSize)}', this, '${b.linkUrl ? escapeHtml(b.linkUrl).replace(/'/g, "\\'") : ''}')">
                                            <svg class="tabler-icon" style="width:14px;height:14px;" viewBox="0 0 24 24"><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2 -2v-2"/><path d="M7 11l5 5l5 -5"/><path d="M12 4l0 12"/></svg>
                                            Download Batch
                                        </button>
                                        `}
                                    </div>
                                    `;
                                }).join('')}
                            </div>
                        </div>
                    ` : ''}

                    ${episodes.length > 0 ? `
                        <div class="formats-section" style="margin-top: 14px;">
                            <div class="formats-section-title">
                                <svg class="tabler-icon" style="width:15px;height:15px;color:#a855f7;" viewBox="0 0 24 24"><path d="M3 7m0 2a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v9a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2z"/><path d="M16 3l-4 4l-4 -4"/></svg>
                                <span>Individual Episodes (${episodes.length} Episodes)</span>
                            </div>
                            <div class="episodes-grid">
                                ${episodes.map(ep => `
                                    <div class="episode-row-card">
                                        <div class="episode-header-info">
                                            <span class="episode-num-badge">EP ${ep.episodeNum}</span>
                                            <span class="episode-title">${escapeHtml(ep.title)}</span>
                                        </div>
                                        <div class="episode-qualities-row">
                                            ${ep.qualities.map(q => `
                                                <button class="btn-ep-download ${q.resolution === '720p' ? 'preferred' : ''}" onclick="triggerSpecificFormatDownload('${escapeHtml(targetUrl).replace(/'/g, "\\'")}', '${escapeHtml(q.qualityKey)}', '${escapeHtml(title).replace(/'/g, "\\'")}', false, ${ep.episodeNum}, '${escapeHtml(q.fileSize)}', this, '${q.linkUrl ? escapeHtml(q.linkUrl).replace(/'/g, "\\'") : ''}')">
                                                    <svg class="tabler-icon" style="width:12px;height:12px;" viewBox="0 0 24 24"><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2 -2v-2"/><path d="M7 11l5 5l5 -5"/><path d="M12 4l0 12"/></svg>
                                                    <span class="ep-res-text">${escapeHtml(q.label || q.resolution)}</span>
                                                    ${q.fileSize ? `<span class="ep-size-pill">${escapeHtml(q.fileSize)}</span>` : ''}
                                                </button>
                                            `).join('')}
                                        </div>
                                    </div>
                                `).join('')}
                            </div>
                        </div>
                    ` : ''}
                </div>
            `;
        } else if (mf.movieFormats && mf.movieFormats.length > 0) {
            mediaFormatsHtml = `
                <div class="chat-formats-panel">
                    <div class="formats-section-title">
                        <svg class="tabler-icon" style="width:15px;height:15px;color:#38bdf8;" viewBox="0 0 24 24"><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2 -2v-2"/><path d="M7 11l5 5l5 -5"/><path d="M12 4l0 12"/></svg>
                        <span>Available Movie Formats (Direct 10Gbps CDN)</span>
                    </div>
                    <div class="formats-grid">
                        ${mf.movieFormats.map(f => {
                            const isBroken = Boolean(f.isBroken || (window._brokenFormats && (window._brokenFormats.has(f.qualityKey) || window._brokenFormats.has(f.linkUrl))));
                            return `
                            <div class="format-card ${f.isRecommended && !isBroken ? 'recommended' : ''} ${isBroken ? 'broken' : ''}" style="${isBroken ? 'border-color: rgba(239,68,68,0.35);' : ''}">
                                <div class="format-card-top">
                                    <div class="format-badges-row">
                                        <span class="badge ${f.resolution === '4K' ? 'codec' : 'res'}">${escapeHtml(f.resolution)}</span>
                                        ${f.fileSize ? `<span class="badge size">${escapeHtml(f.fileSize)}</span>` : ''}
                                        ${f.isRecommended && !isBroken ? `<span class="badge rec">${tablerIcon('star', 12, '', 'fill:currentColor;')} Recommended</span>` : ''}
                                        ${isBroken ? `<span class="badge badge-broken" style="background: rgba(239, 68, 68, 0.2); color: #f87171; border: 1px solid rgba(239, 68, 68, 0.4); font-weight: 600; padding: 2px 7px; border-radius: 4px;">${tablerIcon('x', 12)} Link Not Working</span>` : ''}
                                    </div>
                                </div>
                                <div class="format-card-label">${escapeHtml(f.label)}</div>
                                <button class="btn-download-format ${f.isRecommended && !isBroken ? 'primary' : ''} ${isBroken ? 'btn-broken' : ''}" ${isBroken ? 'disabled style="opacity:0.6;cursor:not-allowed;border-color:rgba(239,68,68,0.4);color:#f87171;"' : `onclick="triggerSpecificFormatDownload('${escapeHtml(targetUrl).replace(/'/g, "\\'")}', '${escapeHtml(f.qualityKey)}', '${escapeHtml(title).replace(/'/g, "\\'")}', false, undefined, '${escapeHtml(f.fileSize)}', this, '${f.linkUrl ? escapeHtml(f.linkUrl).replace(/'/g, "\\'") : ''}')"`}>
                                    <svg class="tabler-icon" style="width:14px;height:14px;" viewBox="0 0 24 24"><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2 -2v-2"/><path d="M7 11l5 5l5 -5"/><path d="M12 4l0 12"/></svg>
                                    ${isBroken ? `${tablerIcon('alert', 13)} Link Broken` : `Download ${escapeHtml(f.resolution)}`}
                                </button>
                            </div>
                            `;
                        }).join('')}
                    </div>
                </div>
            `;
        }
    }

    let jellyfinBannerHtml = '';
    if (meta.alreadyInJellyfin && meta.alreadyInJellyfin.exists) {
        const jf = meta.alreadyInJellyfin;
        const jfType = jf.type === 'series' ? 'TV Show' : 'Movie';
        const jfName = jf.name || 'This media';
        const jfYear = jf.year ? ` (${jf.year})` : '';

        // Disallow duplicate download formats when media is already in Jellyfin
        mediaFormatsHtml = '';

        jellyfinBannerHtml = `
            <div class="chat-jellyfin-exists-banner">
                <div class="jf-banner-icon-box">
                    <svg class="tabler-icon" viewBox="0 0 24 24"><polygon points="12 2 2 7 12 12 22 7 12 2"></polygon><polyline points="2 17 12 22 22 17"></polyline><polyline points="2 12 12 17 22 12"></polyline></svg>
                </div>
                <div class="jf-banner-details">
                    <div class="jf-banner-status-badge">
                        <span class="status-dot online"></span>
                        <span>Already In Your Jellyfin Library</span>
                    </div>
                    <h3 class="jf-banner-heading">${escapeHtml(jfName)}${escapeHtml(jfYear)} · ${escapeHtml(jfType)}</h3>
                    <p class="jf-banner-text">This title is already stored on your media server in full quality. To conserve storage and bandwidth, re-downloading is prevented.</p>
                    <div class="jf-banner-buttons">
                        <a href="https://movie.pallabdev.in" target="_blank" rel="noopener noreferrer" class="btn-jf-stream">
                            <svg class="tabler-icon" viewBox="0 0 24 24" style="width:14px;height:14px;"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
                            <span>Watch on Jellyfin</span>
                        </a>
                        <button type="button" class="btn-jf-view" onclick="switchView('jellyfin')">
                            <span>Browse in Jellyfin View</span>
                        </button>
                    </div>
                </div>
            </div>
        `;
    }

    row.innerHTML = `
        <div class="msg-bubble">
            ${meta.workflowChip ? `<div class="workflow-chip ${meta.workflowChip.type}">${meta.workflowChip.label}</div>` : ''}
            ${formattedHtml}
            ${jellyfinBannerHtml}
            ${mediaFormatsHtml}
            ${searchResultsHtml}
            ${actionButtonsHtml}
        </div>
    `;

    chatBox.appendChild(row);
    if (isAtBottom) chatBox.scrollTop = chatBox.scrollHeight;
    return row;
}


function showTypingIndicator(initialLabel = 'Thinking...') {
    removeTypingIndicator();
    const chatBox = document.getElementById('chatMessagesBox');
    if (!chatBox) return;

    const row = document.createElement('div');
    row.id = 'chatTypingIndicator';
    row.className = 'message-row assistant typing-row';
    row.innerHTML = `
        <div class="ai-thought-pill">
            <div class="ai-thought-svg-icon">
                ${COMPILE_ANIMATED_SVG}
            </div>
            <div class="ai-thought-body">
                <span class="ai-thought-label" id="aiThoughtLabel">${escapeHtml(initialLabel)}</span>
            </div>
        </div>
    `;
    chatBox.appendChild(row);
    chatBox.scrollTop = chatBox.scrollHeight;
}

function updateTypingIndicator(label) {
    const labelEl = document.getElementById('aiThoughtLabel');
    if (labelEl && label) {
        labelEl.textContent = label;
    }
}

function removeTypingIndicator() {
    document.getElementById('chatTypingIndicator')?.remove();
}

function addChatDownloadInitiated(jobId, title) {
    const chatBox = document.getElementById('chatMessagesBox');
    if (!chatBox) return;

    let el = document.getElementById(`chat-dl-${jobId}`);
    const isAtBottom = chatBox.scrollHeight - chatBox.scrollTop - chatBox.clientHeight < 80;

    if (!el) {
        el = document.createElement('div');
        el.id = `chat-dl-${jobId}`;
        el.className = 'message-row assistant';
        chatBox.appendChild(el);
    }

    el.innerHTML = `
        <div class="msg-bubble chat-dl-bubble" style="max-width: 480px; width: 100%;">
            <div style="font-weight: 600; font-size: 13px; color: #fff; margin-bottom: 3px; display: flex; align-items: center; gap: 6px;">
                ${tablerIcon('rocket', 15, 'text-blue')}
                <span>Download Queued: ${escapeHtml(title)}</span>
            </div>
            <div style="font-size: 12px; color: var(--text-secondary); margin-bottom: 10px;">
                File is downloading in the background. Check live speed, progress, and logs in the Download Station.
            </div>
            <a href="/download" class="btn-chat-station-link" onclick="navigateRoute(event, 'downloads')">
                <svg class="tabler-icon" style="width:14px;height:14px;" viewBox="0 0 24 24"><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2 -2v-2"/><path d="M7 11l5 5l5 -5"/><path d="M12 4l0 12"/></svg>
                <span>Go to Download Station</span>
                ${tablerIcon('arrow-right', 13)}
            </a>
        </div>
    `;

    if (isAtBottom) chatBox.scrollTop = chatBox.scrollHeight;
}

function completeChatDownload(jobId, title, success, error) {
    const el = document.getElementById(`chat-dl-${jobId}`);
    if (!el) return;
    el.innerHTML = `
        <div class="msg-bubble chat-dl-bubble" style="max-width: 480px; width: 100%;">
            <div style="font-weight: 600; font-size: 13px; color: ${success ? 'var(--accent-emerald)' : 'var(--accent-rose)'}; margin-bottom: 3px; display: flex; align-items: center; gap: 6px;">
                ${success ? `${tablerIcon('check', 15, 'text-emerald')}<span>Download Finished & Ready</span>` : `${tablerIcon('x', 15, 'text-rose')}<span>Download Failed</span>`}
            </div>
            <div style="font-size: 12px; color: var(--text-secondary); margin-bottom: 10px;">${escapeHtml(title)}</div>
            ${error ? `<div style="font-size: 11.5px; color: var(--accent-rose); margin-bottom: 10px;">${escapeHtml(error)}</div>` : ''}
            <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                <a href="/download" class="btn-chat-station-link" onclick="navigateRoute(event, 'downloads')">
                    <svg class="tabler-icon" style="width:14px;height:14px;" viewBox="0 0 24 24"><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2 -2v-2"/><path d="M7 11l5 5l5 -5"/><path d="M12 4l0 12"/></svg>
                    <span>View Download Station</span>
                </a>
                ${success ? `
                <a href="/jellyfin" class="btn-chat-station-link" style="background: rgba(16, 185, 129, 0.15); color: #34d399; border-color: rgba(16, 185, 129, 0.4);" onclick="navigateRoute(event, 'jellyfin')">
                    <svg class="tabler-icon" style="width:14px;height:14px;" viewBox="0 0 24 24"><polygon points="12 2 2 7 12 12 22 7 12 2"></polygon><polyline points="2 17 12 22 22 17"></polyline><polyline points="2 12 12 17 22 12"></polyline></svg>
                    <span>Jellyfin Library</span>
                </a>` : ''}
            </div>
        </div>
    `;
}

async function sendChatMessage() {
    const input = document.getElementById('chatInput');
    if (!input) return;
    const text = input.value.trim();
    if (!text || state.sendingChat) return;

    state.sendingChat = true;
    input.value = '';
    input.style.height = 'auto';
    document.getElementById('btnSendChat').disabled = true;

    addChatMessage(text, 'user');
    state.chatHistory.push({ role: 'user', content: text });
    showTypingIndicator();

    try {
        const response = await fetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
                message: text,
                history: state.chatHistory.slice(-15),
                sessionId: state.sessionId
            })
        });

        const data = await response.json();
        removeTypingIndicator();

        if (data.sessionId) state.sessionId = data.sessionId;

        if (!response.ok || data.error) {
            const errText = data.error || `Server error (${response.status})`;
            addChatMessage(errText, 'assistant', { alertType: 'warning' });
        } else {
            const replyText = data.reply || 'Done processing your request!';
            let searchResults = data.meta?.searchResults || null;
            if (!searchResults && data.toolCalls && Array.isArray(data.toolCalls)) {
                const sCall = data.toolCalls.find(tc =>
                    (tc.tool === 'search_media' || tc.tool === 'search_movie' || tc.tool === 'search_series') &&
                    tc.result?.data?.results?.length > 0
                );
                if (sCall) {
                    searchResults = sCall.result.data;
                }
            }

            const mediaFormats = data.meta?.mediaFormats || (data.toolCalls?.find(tc => tc.tool === 'get_media_formats')?.result?.data?.details);
            const targetUrl = data.meta?.targetUrl || (data.toolCalls?.find(tc => tc.tool === 'get_media_formats')?.args?.targetUrl);

            addChatMessage(replyText, 'assistant', {
                searchResults,
                mediaFormats,
                targetUrl,
                selectedOption: data.meta?.selectedOption,
                selectedItem: data.meta?.selectedItem,
                actions: data.meta?.actions
            });
            state.chatHistory.push({ role: 'assistant', content: replyText });
            saveChatSession(text, replyText);
        }
    } catch (err) {
        removeTypingIndicator();
        addChatMessage(`Connection error: ${err.message}. Please check your bot connection and try again.`, 'assistant', { alertType: 'warning' });
    } finally {
        state.sendingChat = false;
        document.getElementById('btnSendChat').disabled = false;
        input.focus();
    }
}

function toggleOtherReleases(btn) {
    const wrap = btn.closest('.chat-other-releases-toggle-wrap');
    if (!wrap) return;
    const panel = wrap.querySelector('.collapsible-other-releases');
    if (!panel) return;
    const isHidden = panel.style.display === 'none';
    panel.style.display = isHidden ? 'flex' : 'none';
    const icon = btn.querySelector('svg');
    if (icon) {
        icon.style.transform = isHidden ? 'rotate(180deg)' : 'rotate(0deg)';
        icon.style.transition = 'transform 0.2s ease';
    }
}

function handleQuickPrompt(promptText) {
    const input = document.getElementById('chatInput');
    if (!input) return;
    input.value = promptText;
    sendChatMessage();
}

function handleChatAction(action, param) {
    if (action === 'quick_prompt') {
        handleQuickPrompt(param);
    } else if (action === 'view_studio') {
        askCopilotRelease(param, '');
    }
}

function startNewChat() {
    state.sessionId = `session_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    state.chatHistory = [];
    const chatBox = document.getElementById('chatMessagesBox');
    if (chatBox) {
        chatBox.innerHTML = `
            <div class="chat-welcome-card">
                <div class="welcome-icon-box">
                    ${ICONS.movie}
                </div>
                <h2>Search Movies to add on movie.pallabdev.in</h2>
                <p>Type any movie title to check releases and download directly to your streaming server.</p>
            </div>
        `;
    }
    document.getElementById('chatInput')?.focus();
}

function saveChatSession(prompt, reply) {
    try {
        const key = `cinegrab_recents_${state.user.id}`;
        let list = JSON.parse(localStorage.getItem(key) || '[]');
        list.unshift({ prompt, reply: reply.slice(0, 60), time: Date.now() });
        if (list.length > 20) list = list.slice(0, 20);
        localStorage.setItem(key, JSON.stringify(list));
        loadChatSessions();
    } catch {}
}

function loadChatSessions() {
    const listEl = document.getElementById('chatSessionsList');
    if (!listEl) return;
    try {
        const key = `cinegrab_recents_${state.user.id}`;
        const list = JSON.parse(localStorage.getItem(key) || '[]');
        if (list.length === 0) {
            listEl.innerHTML = '<div style="font-size: 11.5px; color: var(--text-muted); padding: 4px 8px;">No chats yet</div>';
            return;
        }
        listEl.innerHTML = list.map((item, idx) => `
            <div class="session-item" onclick="loadChatSessionPrompt(${idx})">
                <svg class="tabler-icon" style="width:14px;height:14px;" viewBox="0 0 24 24"><path d="M8 9h8"/><path d="M8 13h6"/><path d="M18 4a3 3 0 0 1 3 3v8a3 3 0 0 1 -3 3h-5l-5 3v-3h-2a3 3 0 0 1 -3 -3v-8a3 3 0 0 1 3 -3h12z"/></svg>
                <span>${escapeHtml(item.prompt)}</span>
            </div>
        `).join('');
    } catch {}
}

function loadChatSessionPrompt(index) {
    try {
        const key = `cinegrab_recents_${state.user.id}`;
        const list = JSON.parse(localStorage.getItem(key) || '[]');
        if (list[index]) {
            const input = document.getElementById('chatInput');
            if (input) {
                input.value = list[index].prompt;
                input.focus();
            }
        }
    } catch {}
}

// ==========================================================================
// SEARCH & DISCOVER STUDIO
// ==========================================================================
let studioSearchType = 'movie';

function setStudioType(type = 'movie') {
    studioSearchType = 'movie';
}

async function performStudioSearch() {
    const queryInput = document.getElementById('studioSearchInput');
    const yearInput = document.getElementById('studioYearInput');
    const btn = document.getElementById('btnStudioSearch');
    const resultsArea = document.getElementById('studioResultsArea');
    if (!queryInput || !resultsArea) return;

    const title = queryInput.value.trim();
    const year = yearInput ? yearInput.value.trim() : '';
    if (!title) {
        showToast('Please enter a movie title', 'error');
        return;
    }

    return withButtonLoading(btn, 'Searching...', async () => {
        resultsArea.innerHTML = `
            <div style="text-align: center; padding: 30px; color: var(--text-secondary);">
                <div class="typing-dot" style="display: inline-block; width: 6px; height: 6px; margin: 0 3px;"></div>
                <div class="typing-dot" style="display: inline-block; width: 6px; height: 6px; margin: 0 3px;"></div>
                <div class="typing-dot" style="display: inline-block; width: 6px; height: 6px; margin: 0 3px;"></div>
                <div style="margin-top: 10px; font-size: 12.5px;">Searching movie releases...</div>
            </div>
        `;

        try {
            const response = await fetch('/api/search', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ title, type: 'movie', year })
            });

            const data = await response.json();
            if (data.error) {
                resultsArea.innerHTML = `<div class="auth-error-alert" style="display: block;">${escapeHtml(data.error)}</div>`;
                return;
            }

            if (data.status === 'skipped') {
                resultsArea.innerHTML = `
                    <div class="media-result-card" style="border-color: var(--accent-emerald);">
                        <div style="display: flex; align-items: center; gap: 10px;">
                            <svg class="tabler-icon text-emerald" style="width:22px;height:22px;" viewBox="0 0 24 24"><path d="M5 12l5 5l10 -10"/></svg>
                            <div>
                                <div class="card-title">${escapeHtml(data.message)}</div>
                                <div class="chip jellyfin" style="margin-top: 4px;">Already in Jellyfin Movie Library</div>
                            </div>
                        </div>
                    </div>
                `;
                return;
            }

            if (data.status === 'no_results' || !data.results || data.results.length === 0) {
                resultsArea.innerHTML = `
                    <div style="text-align: center; padding: 30px; color: var(--text-muted);">
                        <div style="font-size: 13px; font-weight: 600; color: #fff;">No movie releases found</div>
                        <div style="font-size: 12px; margin-top: 2px;">Try adjusting the title or query.</div>
                    </div>
                `;
                return;
            }

            state.searchResultSession = data.searchId;
            renderMovieStudioResults(data, resultsArea);
        } catch (err) {
            resultsArea.innerHTML = `<div class="auth-error-alert" style="display: block;">Search error: ${escapeHtml(err.message)}</div>`;
        }
    }, { lockKey: 'studioSearch' });
}

function renderMovieStudioResults(data, container) {
    const results = data.results || [];
    const total = results.length;
    const movieTitle = data.title || '';
    const movieYear = data.year || '';
    const bestIdx = data.bestIdx || 0;

    container.innerHTML = `
        <div class="chat-search-results-panel studio-panel-wrap">
            <div class="chat-search-header">
                <div style="display: flex; justify-content: space-between; align-items: center; width: 100%; flex-wrap: wrap; gap: 8px;">
                    <span style="display:inline-flex;align-items:center;gap:6px;">${tablerIcon('movie', 15, 'text-blue')} <span><strong>${escapeHtml(movieTitle)}</strong> ${movieYear ? `(${escapeHtml(movieYear)})` : ''} · <strong>${total} Available Releases</strong></span></span>
                    <span class="chip best" style="background: rgba(16, 185, 129, 0.2); color: #34d399; font-weight: 700;">${tablerIcon('bolt', 12)} 10Gbps Fast CDN</span>
                </div>
                <span class="chat-search-hint">Click any release below to choose your desired format (Movies) or batch/episodes (Series):</span>
            </div>
            <div class="chat-search-list">
                ${results.map((r, i) => {
                    const optIndex = r.index || (i + 1);
                    const isRecommended = i === bestIdx || optIndex === 1;
                    const titleText = r.name || r.text || '';
                    const categories = Array.isArray(r.category) ? r.category : [];
                    const stars = Array.isArray(r.stars) ? r.stars.join(', ') : '';
                    const safeUrl = escapeHtml(r.url || '').replace(/'/g, "\\'");
                    const safeTitle = escapeHtml(titleText).replace(/'/g, "\\'");

                    return `
                        <div class="studio-release-item" id="studioReleaseItem_${optIndex}">
                            <div class="chat-release-card ${isRecommended ? 'recommended' : ''}" onclick="toggleStudioFormatSelector(${optIndex}, '${safeUrl}', '${safeTitle}')">
                                <div class="chat-release-left" style="display: flex; gap: 14px; align-items: center;">
                                    ${r.thumbnail ? `
                                        <img src="${escapeHtml(r.thumbnail)}" alt="Poster" class="chat-release-thumb" style="width: 54px; height: 78px; object-fit: cover; border-radius: 6px; box-shadow: 0 2px 10px rgba(0,0,0,0.5); flex-shrink: 0;" onerror="this.style.display='none'">
                                    ` : `
                                        <span class="chat-release-index">#${optIndex}</span>
                                    `}
                                    <div class="chat-release-meta" style="flex: 1; min-width: 0;">
                                        <div class="chat-release-title" title="${escapeHtml(titleText)}" style="font-weight: 600; font-size: 13.5px; line-height: 1.35; color: #fff; margin-bottom: 5px;">
                                            ${escapeHtml(titleText)}
                                        </div>
                                        <div class="chat-release-tags" style="display: flex; flex-wrap: wrap; gap: 5px; margin-bottom: 4px;">
                                            <span class="badge" style="background: rgba(16, 185, 129, 0.2); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.4); font-weight: 700;">${tablerIcon('bolt', 12)} 10Gbps CDN</span>
                                            ${categories.slice(0, 3).map(c => `<span class="badge" style="background: var(--bg-surface-elevated); color: var(--text-secondary);">${escapeHtml(c)}</span>`).join('')}
                                            ${r.post_date ? `<span class="badge" style="background: var(--bg-surface-elevated); color: var(--text-muted);">${escapeHtml(r.post_date)}</span>` : ''}
                                            ${isRecommended ? `<span class="badge rec">${tablerIcon('star', 12, '', 'fill:currentColor;')} Recommended</span>` : ''}
                                        </div>
                                        ${stars ? `<div style="font-size: 11px; color: var(--text-muted); text-overflow: ellipsis; overflow: hidden; white-space: nowrap;">Cast: ${escapeHtml(stars)}</div>` : ''}
                                    </div>
                                </div>
                                <button class="btn-download-release ${isRecommended ? 'primary' : ''}" onclick="event.stopPropagation(); toggleStudioFormatSelector(${optIndex}, '${safeUrl}', '${safeTitle}')" id="btnToggleDrawer_${optIndex}">
                                    <svg class="tabler-icon" style="width:15px;height:15px;" viewBox="0 0 24 24"><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2 -2v-2"/><path d="M7 11l5 5l5 -5"/><path d="M12 4l0 12"/></svg>
                                    Choose Format
                                </button>
                            </div>
                            <div id="studioFormatDrawer_${optIndex}" class="studio-format-drawer" style="display: none;"></div>
                        </div>
                    `;
                }).join('')}
            </div>
        </div>
    `;
}

const formatDetailsCache = new Map();

async function toggleStudioFormatSelector(optionIndex, targetUrl, rawTitle) {
    const drawer = document.getElementById(`studioFormatDrawer_${optionIndex}`);
    const toggleBtn = document.getElementById(`btnToggleDrawer_${optionIndex}`);
    if (!drawer) return;

    if (drawer.style.display !== 'none') {
        drawer.style.display = 'none';
        if (toggleBtn) toggleBtn.innerHTML = `<svg class="tabler-icon" style="width:15px;height:15px;" viewBox="0 0 24 24"><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2 -2v-2"/><path d="M7 11l5 5l5 -5"/><path d="M12 4l0 12"/></svg> Choose Format`;
        return;
    }

    drawer.style.display = 'block';
    if (toggleBtn) toggleBtn.innerHTML = `${tablerIcon('chevron-up', 14)} Close`;

    if (formatDetailsCache.has(targetUrl)) {
        renderDrawerContent(drawer, formatDetailsCache.get(targetUrl), targetUrl, rawTitle);
        return;
    }

    drawer.innerHTML = `
        <div style="text-align: center; padding: 20px; color: var(--text-secondary); font-size: 12px;">
            <div class="spinner" style="width: 18px; height: 18px; margin: 0 auto 8px;"></div>
            Loading available download formats & episode links...
        </div>
    `;

    try {
        const res = await fetch('/api/media/details', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ targetUrl })
        });
        const data = await res.json();
        if (data.success && data.details) {
            formatDetailsCache.set(targetUrl, data.details);
            renderDrawerContent(drawer, data.details, targetUrl, rawTitle);
        } else {
            drawer.innerHTML = `<div style="color: var(--accent-rose); font-size: 12px; padding: 10px;">${escapeHtml(data.error || 'No downloadable links found')}</div>`;
        }
    } catch (err) {
        drawer.innerHTML = `<div style="color: var(--accent-rose); font-size: 12px; padding: 10px;">Failed to load formats: ${escapeHtml(err.message)}</div>`;
    }
}

const drawerFormatsRegistry = new Map();
let drawerFormatCounter = 0;

function registerDrawerFormatAction(actionData) {
    drawerFormatCounter++;
    const key = `df_${drawerFormatCounter}`;
    drawerFormatsRegistry.set(key, actionData);
    return key;
}

function handleDrawerFormatClick(key, btnElement) {
    const data = drawerFormatsRegistry.get(key);
    if (!data) return;
    triggerSpecificFormatDownload(
        data.targetUrl,
        data.qualityKey,
        data.customTitle,
        data.isBatch,
        data.episodeNum,
        data.fileSize,
        btnElement,
        data.linkUrl,
        data.type
    );
}

function renderDrawerContent(drawer, details, targetUrl, rawTitle) {
    const title = details.name || rawTitle || 'Media';

    if (details.isSeries) {
        const batches = details.seriesBatches || [];
        const episodes = details.seriesEpisodes || [];

        drawer.innerHTML = `
            <div class="chat-formats-panel" style="margin-top: 0; background: transparent; border: none; padding: 0;">
                ${batches.length > 0 ? `
                    <div class="formats-section">
                        <div class="formats-section-title">${tablerIcon('box', 15, 'text-blue')}<span>Complete Season Batch Packs (Full Download)</span></div>
                        <div class="formats-grid">
                            ${batches.map(b => {
                                const actionKey = registerDrawerFormatAction({
                                    targetUrl,
                                    qualityKey: b.qualityKey,
                                    customTitle: title,
                                    isBatch: true,
                                    episodeNum: undefined,
                                    fileSize: b.fileSize,
                                    linkUrl: b.linkUrl,
                                    type: 'series'
                                });
                                const isInLib = Boolean(b.inLibrary);
                                return `
                                <div class="format-card ${b.isRecommended ? 'recommended' : ''} ${isInLib ? 'in-library' : ''}">
                                    <div class="format-card-info">
                                        <div class="format-card-label">${escapeHtml(b.label)}</div>
                                        <div class="format-card-sub">
                                            <span class="badge ${b.resolution === '4K' ? 'codec' : 'res'}">${escapeHtml(b.resolution)}</span>
                                            ${b.fileSize ? `<span class="badge size">${escapeHtml(b.fileSize)}</span>` : ''}
                                            ${isInLib ? `<span class="badge" style="background:rgba(234,179,8,0.15);color:#facc15;border:1px solid rgba(234,179,8,0.35);">${tablerIcon('alert', 12)} In Library</span>` : (b.isRecommended ? `<span class="badge rec">${tablerIcon('star', 12, '', 'fill:currentColor;')} Recommended</span>` : '')}
                                        </div>
                                    </div>
                                    ${isInLib ? `
                                    <button class="btn-download-format" disabled style="opacity:0.65;cursor:not-allowed;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.12);color:var(--text-muted);" title="Already in your Jellyfin Library">
                                        ${tablerIcon('alert', 13)} In Library
                                    </button>
                                    ` : `
                                    <button class="btn-download-format ${b.isRecommended ? 'primary' : ''}" onclick="handleDrawerFormatClick('${actionKey}', this)">
                                        <svg class="tabler-icon" style="width:14px;height:14px;" viewBox="0 0 24 24"><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2 -2v-2"/><path d="M7 11l5 5l5 -5"/><path d="M12 4l0 12"/></svg>
                                        Download Batch
                                    </button>
                                    `}
                                </div>
                                `;
                            }).join('')}
                        </div>
                    </div>
                ` : ''}

                ${episodes.length > 0 ? `
                    <div class="formats-section" style="margin-top: 12px;">
                        <div class="formats-section-title">${tablerIcon('tv', 15)}<span>Single Episodes (${episodes.length} Episodes Available)</span></div>
                        <div class="episodes-grid">
                            ${episodes.map(ep => `
                                <div class="episode-row-card ${ep.inLibrary ? 'in-library' : ''}">
                                    <div class="episode-row-header">
                                        <strong>${escapeHtml(ep.title)}</strong>
                                        ${ep.inLibrary ? `<span class="badge" style="font-size:10px;padding:2px 6px;background:rgba(234,179,8,0.15);color:#facc15;border:1px solid rgba(234,179,8,0.35);border-radius:4px;margin-left:6px;">In Library</span>` : ''}
                                    </div>
                                    <div class="episode-qualities-row">
                                        ${ep.qualities.map(q => {
                                            const actionKey = registerDrawerFormatAction({
                                                targetUrl,
                                                qualityKey: q.qualityKey,
                                                customTitle: title,
                                                isBatch: false,
                                                episodeNum: ep.episodeNum,
                                                fileSize: q.fileSize,
                                                linkUrl: q.linkUrl,
                                                type: 'series'
                                            });
                                            const isQInLib = Boolean(q.inLibrary || ep.inLibrary);
                                            return `
                                            <button class="btn-ep-download ${isQInLib ? 'in-library' : ''}" ${isQInLib ? 'disabled style="opacity:0.6;cursor:not-allowed;border-color:rgba(234,179,8,0.35);color:#facc15;" title="Already in Jellyfin Library"' : `onclick="handleDrawerFormatClick('${actionKey}', this)"`}>
                                                <span>${escapeHtml(q.label || q.resolution)}</span>
                                                ${isQInLib ? `<small>(In Lib)</small>` : (q.fileSize ? `<small>(${escapeHtml(q.fileSize)})</small>` : '')}
                                            </button>
                                            `;
                                        }).join('')}
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                ` : ''}
            </div>
        `;
    } else if (details.movieFormats && details.movieFormats.length > 0) {
        drawer.innerHTML = `
            <div class="chat-formats-panel" style="margin-top: 0; background: transparent; border: none; padding: 0;">
                <div class="formats-section-title">${tablerIcon('bolt', 15)}<span>Available Movie Qualities (Direct 10Gbps CDN)</span></div>
                <div class="formats-grid">
                    ${details.movieFormats.map(f => {
                        const isBroken = Boolean(f.isBroken || (window._brokenFormats && (window._brokenFormats.has(f.qualityKey) || window._brokenFormats.has(f.linkUrl))));
                        const actionKey = registerDrawerFormatAction({
                            targetUrl,
                            qualityKey: f.qualityKey,
                            customTitle: title,
                            isBatch: false,
                            episodeNum: undefined,
                            fileSize: f.fileSize,
                            linkUrl: f.linkUrl,
                            type: 'movie'
                        });
                        return `
                        <div class="format-card ${f.isRecommended && !isBroken ? 'recommended' : ''} ${isBroken ? 'broken' : ''}" data-format-key="${escapeHtml(f.qualityKey || f.linkUrl || '')}" style="${isBroken ? 'border-color: rgba(239,68,68,0.35);' : ''}">
                            <div class="format-card-info">
                                <div class="format-card-label">${escapeHtml(f.label)}</div>
                                <div class="format-card-sub">
                                    <span class="badge ${f.resolution === '4K' ? 'codec' : 'res'}">${escapeHtml(f.resolution)}</span>
                                    ${f.fileSize ? `<span class="badge size">${escapeHtml(f.fileSize)}</span>` : ''}
                                    ${f.isRecommended && !isBroken ? `<span class="badge rec">${tablerIcon('star', 12, '', 'fill:currentColor;')} Recommended</span>` : ''}
                                    ${isBroken ? `<span class="badge badge-broken" style="background: rgba(239, 68, 68, 0.2); color: #f87171; border: 1px solid rgba(239, 68, 68, 0.4); font-weight: 600; padding: 2px 7px; border-radius: 4px;">${tablerIcon('x', 12)} Link Not Working</span>` : ''}
                                </div>
                            </div>
                            <button class="btn-download-format ${f.isRecommended && !isBroken ? 'primary' : ''} ${isBroken ? 'btn-broken' : ''}" ${isBroken ? 'disabled style="opacity:0.6;cursor:not-allowed;border-color:rgba(239,68,68,0.4);color:#f87171;"' : `onclick="handleDrawerFormatClick('${actionKey}', this)"`}>
                                <svg class="tabler-icon" style="width:14px;height:14px;" viewBox="0 0 24 24"><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2 -2v-2"/><path d="M7 11l5 5l5 -5"/><path d="M12 4l0 12"/></svg>
                                ${isBroken ? `${tablerIcon('alert', 13)} Link Broken` : `Download ${escapeHtml(f.resolution)}`}
                            </button>
                        </div>
                        `;
                    }).join('')}
                </div>
            </div>
        `;
        // Pre-validate any unverified formats asynchronously in background to ensure accurate live status
        validateDrawerFormats(drawer, details, targetUrl);
    } else {
        drawer.innerHTML = `<div style="color: var(--text-muted); font-size: 12px; padding: 10px;">No specific formats found.</div>`;
    }
}

async function validateDrawerFormats(drawer, details, targetUrl) {
    if (!details || !details.movieFormats || details.movieFormats.length === 0) return;
    const unverified = details.movieFormats.filter(f => f.isBroken === undefined);
    if (unverified.length === 0) return;

    try {
        const res = await fetch('/api/media/validate-formats', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
                targetUrl,
                formats: details.movieFormats.map(f => ({
                    qualityKey: f.qualityKey,
                    linkUrl: f.linkUrl,
                    label: f.label,
                    resolution: f.resolution
                }))
            })
        });
        const data = await res.json();
        if (!data.success || !data.statuses) return;

        window._brokenFormats = window._brokenFormats || new Set();

        details.movieFormats.forEach(f => {
            const key = f.qualityKey || f.linkUrl;
            const status = data.statuses[key];
            if (!status) return;

            f.isBroken = status.isBroken;
            if (status.isBroken) {
                window._brokenFormats.add(f.qualityKey);
                window._brokenFormats.add(f.linkUrl);
                f.isRecommended = false;
            }

            const card = drawer.querySelector(`[data-format-key="${key}"]`);
            if (card) {
                if (status.isBroken) {
                    card.classList.add('broken');
                    card.classList.remove('recommended');
                    card.style.borderColor = 'rgba(239,68,68,0.35)';
                    const sub = card.querySelector('.format-card-sub');
                    if (sub) {
                        const recBadge = sub.querySelector('.badge.rec');
                        if (recBadge) recBadge.remove();
                        if (!sub.querySelector('.badge-broken')) {
                            const b = document.createElement('span');
                            b.className = 'badge badge-broken';
                            b.style.cssText = 'background: rgba(239, 68, 68, 0.2); color: #f87171; border: 1px solid rgba(239, 68, 68, 0.4); font-weight: 600; padding: 2px 7px; border-radius: 4px;';
                            b.innerHTML = `${tablerIcon('x', 12)} Link Not Working`;
                            sub.appendChild(b);
                        }
                    }
                    const btn = card.querySelector('.btn-download-format');
                    if (btn) {
                        btn.disabled = true;
                        btn.classList.remove('primary');
                        btn.classList.add('btn-broken');
                        btn.style.opacity = '0.6';
                        btn.style.cursor = 'not-allowed';
                        btn.style.borderColor = 'rgba(239,68,68,0.4)';
                        btn.style.color = '#f87171';
                        btn.innerHTML = `${tablerIcon('alert', 13)} Link Broken`;
                    }
                }
            }
        });

        if (data.suggestedWorkingKey) {
            const sugCard = drawer.querySelector(`[data-format-key="${data.suggestedWorkingKey}"]`);
            if (sugCard && !sugCard.classList.contains('broken')) {
                sugCard.classList.add('recommended');
                const sub = sugCard.querySelector('.format-card-sub');
                if (sub && !sub.querySelector('.badge.rec')) {
                    const rec = document.createElement('span');
                    rec.className = 'badge rec';
                    rec.innerHTML = `${tablerIcon('star', 12, '', 'fill:currentColor;')} Recommended`;
                    sub.appendChild(rec);
                }
                const btn = sugCard.querySelector('.btn-download-format');
                if (btn && !btn.disabled) {
                    btn.classList.add('primary');
                }
            }
        }
    } catch (e) {
        console.warn('[DRAWER] Async format validation error:', e.message);
    }
}

let isTriggeringDownload = false;
async function triggerSpecificFormatDownload(targetUrl, qualityKey, customTitle, isBatch, episodeNum, fileSize, btnElement, linkUrl, type) {
    if (isTriggeringDownload) return;
    isTriggeringDownload = true;

    if (btnElement) {
        btnElement.disabled = true;
        btnElement.dataset.origHtml = btnElement.innerHTML;
        btnElement.innerHTML = `${tablerIcon('loader', 13, 'spin')} Queuing...`;
    }

    try {
        const activeFlickId = downloadPickerState.flickRequestId || state.pendingFlickRequestId || sessionStorage.getItem('pendingFlickRequestId') || undefined;

        const res = await fetch('/api/download-specific', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
                targetUrl,
                qualityKey,
                customTitle,
                isBatch: Boolean(isBatch),
                episodeNum,
                fileSize,
                linkUrl,
                type: type || (isBatch || episodeNum !== undefined ? 'series' : 'movie'),
                flickRequestId: activeFlickId
            })
        });

        const data = await res.json();
        if (data.success) {
            if (activeFlickId) {
                delete state.pendingFlickRequestId;
                sessionStorage.removeItem('pendingFlickRequestId');
                sessionStorage.removeItem('pendingRequestedMediaId');
            }
            showToast(data.message || 'Download queued successfully!', 'success');
            if (btnElement) {
                btnElement.innerHTML = `${tablerIcon('check', 13)} Queued`;
                btnElement.classList.remove('primary');
                btnElement.classList.add('btn-queued-success');
            }
            if (state.activeView === 'chat') {
                if (data.downloadId && typeof addChatDownloadInitiated === 'function') {
                    addChatDownloadInitiated(data.downloadId, customTitle || 'Media Download');
                }
            } else {
                switchView('downloads');
            }
        } else {
            if (data.isBroken) {
                // Provider link is broken: warn user, do not push to download, suggest working alternative
                const failedRes = data.failedResolution || '720p';
                const suggestedRes = data.suggestedResolution || '1080p';
                const brokenMsg = data.error || `The ${failedRes} download link is broken from provider end. Please try downloading with the ${suggestedRes} link!`;
                showToast(brokenMsg, 'warning', 8500);

                window._brokenFormats = window._brokenFormats || new Set();
                if (qualityKey) window._brokenFormats.add(qualityKey);
                if (linkUrl) window._brokenFormats.add(linkUrl);

                if (btnElement) {
                    btnElement.disabled = true;
                    btnElement.innerHTML = `${tablerIcon('alert', 13)} Broken (Try ${escapeHtml(suggestedRes)})`;
                    btnElement.classList.remove('primary');
                    btnElement.classList.add('btn-broken');
                    btnElement.style.opacity = '0.6';
                    btnElement.style.cursor = 'not-allowed';
                    btnElement.style.borderColor = 'rgba(239, 68, 68, 0.4)';
                    btnElement.style.color = '#f87171';

                    const card = btnElement.closest('.format-card');
                    if (card) {
                        card.classList.add('broken');
                        card.style.borderColor = 'rgba(239, 68, 68, 0.35)';
                        const sub = card.querySelector('.format-card-sub');
                        if (sub && !sub.querySelector('.badge-broken')) {
                            const brokenBadge = document.createElement('span');
                            brokenBadge.className = 'badge badge-broken';
                            brokenBadge.style.cssText = 'background: rgba(239, 68, 68, 0.2); color: #f87171; border: 1px solid rgba(239, 68, 68, 0.4); font-weight: 600; padding: 2px 7px; border-radius: 4px;';
                            brokenBadge.innerHTML = `${tablerIcon('x', 12)} Link Not Working`;
                            sub.appendChild(brokenBadge);
                        }
                    }

                    // Highlight suggested alternative card in the modal
                    const modal = btnElement.closest('#downloadOptionsModal, .drawer-formats-list, .chat-formats-panel') || document;
                    const allCards = modal.querySelectorAll('.format-card');
                    allCards.forEach(c => {
                        const label = c.querySelector('.format-card-label')?.textContent || '';
                        const sub = c.querySelector('.format-card-sub')?.textContent || '';
                        if (label.includes(suggestedRes) || sub.includes(suggestedRes)) {
                            c.classList.add('recommended', 'suggested-active');
                            c.style.borderColor = '#10b981';
                            c.style.boxShadow = '0 0 15px rgba(16, 185, 129, 0.35)';
                            const cSub = c.querySelector('.format-card-sub');
                            if (cSub && !cSub.querySelector('.badge-suggested')) {
                                const sugBadge = document.createElement('span');
                                sugBadge.className = 'badge rec badge-suggested';
                                sugBadge.style.cssText = 'background: rgba(16, 185, 129, 0.2); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.4); font-weight: 600; padding: 2px 7px; border-radius: 4px;';
                                sugBadge.innerHTML = `${tablerIcon('star', 12, '', 'fill:currentColor;')} Recommended: ${escapeHtml(suggestedRes)} Working`;
                                cSub.appendChild(sugBadge);
                            }
                            const btn = c.querySelector('.btn-download-format');
                            if (btn && !btn.disabled) {
                                btn.classList.add('primary');
                            }
                        }
                    });
                }
            } else if (data.alreadyInJellyfin) {
                showToast(data.error || 'Media already exists in your Jellyfin library!', 'warning', 6000);
                if (btnElement) {
                    btnElement.disabled = true;
                    btnElement.innerHTML = `${tablerIcon('alert', 13)} In Library`;
                    btnElement.classList.remove('primary');
                }
            } else {
                const errorMsg = data.error || 'This download link is currently unavailable on the upstream server. Please try another quality or release.';
                showToast(errorMsg, 'error', 7000);
                if (btnElement) {
                    btnElement.disabled = false;
                    btnElement.innerHTML = `${tablerIcon('alert', 13)} Unavailable`;
                    setTimeout(() => {
                        if (btnElement && btnElement.dataset.origHtml) {
                            btnElement.innerHTML = btnElement.dataset.origHtml;
                        }
                    }, 4000);
                }
            }
        }
    } catch (err) {
        showToast(err.message || 'Failed to start download. Upstream server may be unavailable.', 'error', 7000);
        if (btnElement && btnElement.dataset.origHtml) {
            btnElement.disabled = false;
            btnElement.innerHTML = btnElement.dataset.origHtml;
        }
    } finally {
        setTimeout(() => { isTriggeringDownload = false; }, 800);
    }
}

async function triggerStudioMovieDownload(optionIndex, targetUrl, btnElement) {
    await triggerSpecificFormatDownload(targetUrl, 'auto_720p', undefined, false, undefined, undefined, btnElement);
}

async function triggerStudioEpisodeDownload(buttonText, btnElement) {
    await triggerStudioMovieDownload(buttonText, undefined, btnElement);
}


async function triggerStudioBulkSeasonDownload(season) {
    if (!state.searchResultSession) {
        showToast('Session expired. Search again.', 'error');
        return;
    }
    try {
        const res = await fetch('/api/select-all-episodes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ searchId: state.searchResultSession, season })
        });
        const data = await res.json();
        if (data.success) {
            showToast(`Queued Season ${season}`, 'success');
            switchView('downloads');
        } else {
            showToast(data.error || 'Bulk download failed', 'error');
        }
    } catch (err) {
        showToast(err.message, 'error');
    }
}

// ==========================================================================
// DOWNLOAD STATION & CONTROLS
// ==========================================================================
const downloadHistoryItemsMap = new Map();

function formatDownloadDisplayTitle(title, type) {
    if (!title) return 'Unknown Media';
    let clean = title.trim();

    // 1. Split on common delimiter pipes or release dashes
    if (clean.includes('|')) clean = clean.split('|')[0].trim();
    else if (clean.includes(' – ')) clean = clean.split(' – ')[0].trim();
    else if (clean.includes(' — ')) clean = clean.split(' — ')[0].trim();

    // 2. Cut off at standard scene/web quality keywords
    const markerRegex = /\b(?:WEB-DL|BluRay|WEBRip|HDRip|HDTC|480p|720p|1080p|4K|Dual\s*Audio|x264|x265|HEVC|10Bit|NF\s*Series|Full\s*Movie|ALL\s*Episodes)\b/i;
    const match = clean.match(markerRegex);
    if (match && match.index > 2) clean = clean.substring(0, match.index).trim();

    // 3. Remove language and audio descriptions: e.g. Hindi, English, (ORG 5.1), [Hindi...]
    clean = clean.replace(/\[[^\]]*\]/g, ' ').trim();
    clean = clean.replace(/\((?:ORG|DD|Hindi|English|Tamil|Telugu)[^)]*\)/gi, ' ').trim();
    clean = clean.replace(/\b(?:Hindi|English|Tamil|Telugu|Dual\s*Audio|Multi\s*Audio|ORG|5\.1|7\.1)\b/gi, ' ').trim();

    // 4. Clean any trailing non-word characters except a balanced closing parenthesis ')'
    clean = clean.replace(/\s+/g, ' ').trim();
    clean = clean.replace(/[\s\-_–—:]+$/, '').trim();

    // If an opening parenthesis was left unclosed at the end, close it
    const openCount = (clean.match(/\(/g) || []).length;
    const closeCount = (clean.match(/\)/g) || []).length;
    if (openCount > closeCount) {
        clean = clean + ')'.repeat(openCount - closeCount);
    }

    return clean.length >= 2 ? clean : title.trim();
}

async function loadDownloadHistory(page = 1) {
    const tableBody = document.getElementById('downloadHistoryTableBody');
    if (!tableBody) return;

    try {
        const res = await fetch(`/api/downloads?page=${page}&limit=20`, {
            credentials: 'include'
        });
        const data = await res.json();
        fetchQueueStats();
        downloadHistoryItemsMap.clear();

        if (!data.downloads || data.downloads.length === 0) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="6" style="text-align:center; padding: 48px 20px;">
                        <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px;">
                            <div style="width: 52px; height: 52px; border-radius: 50%; background: var(--bg-surface-elevated); border: 1px solid var(--border-medium); display: flex; align-items: center; justify-content: center; color: var(--accent-cyan);">
                                <svg class="tabler-icon" style="width:26px;height:26px;" viewBox="0 0 24 24"><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2 -2v-2"/><path d="M7 11l5 5l5 -5"/><path d="M12 4l0 12"/></svg>
                            </div>
                            <div>
                                <div style="font-size: 15px; font-weight: 600; color: #fff;">No Download History</div>
                                <div style="font-size: 12.5px; color: var(--text-secondary); max-width: 380px; margin: 4px auto 14px; line-height: 1.5;">
                                    You have not started any downloads yet. Ask Copilot to find a movie or TV season pack.
                                </div>
                                <button class="btn-primary-action" onclick="switchView('chat')" style="display: inline-flex; align-items: center; gap: 6px; padding: 7px 16px; font-size: 12.5px;">
                                    <svg class="tabler-icon" viewBox="0 0 24 24"><path d="M8 9h8"/><path d="M8 13h6"/><path d="M18 4a3 3 0 0 1 3 3v8a3 3 0 0 1 -3 3h-5l-5 3v-3h-2a3 3 0 0 1 -3 -3v-8a3 3 0 0 1 3 -3h12z"/></svg>
                                    Search with Copilot
                                </button>
                            </div>
                        </div>
                    </td>
                </tr>
            `;
            return;
        }

        tableBody.innerHTML = data.downloads.map(item => {
            downloadHistoryItemsMap.set(item.requestId, item);
            const isDownloading = item.status === 'downloading' || item.status === 'clicking';
            const isPaused = item.status === 'paused';
            const isFailed = item.status === 'failed';
            const isCompleted = item.status === 'completed';

            let actionButtons = '';
            if (isDownloading) {
                actionButtons = `
                    <button class="btn-header" style="color: var(--accent-amber); padding: 3px 7px;" onclick="pauseDownload('${item.requestId}', this)" title="Pause Download">
                        Pause
                    </button>
                    <button class="btn-header" style="color: var(--accent-rose); padding: 3px 7px;" onclick="cancelDownload('${item.requestId}', this)" title="Cancel & Delete">
                        Cancel
                    </button>
                `;
            } else if (isPaused) {
                actionButtons = `
                    <button class="btn-header" style="color: var(--accent-emerald); padding: 3px 7px;" onclick="resumeDownload('${item.requestId}', this)" title="Resume Download">
                        Resume
                    </button>
                    <button class="btn-header" style="color: var(--accent-rose); padding: 3px 7px;" onclick="cancelDownload('${item.requestId}', this)" title="Cancel & Delete">
                        Delete
                    </button>
                `;
            } else if (isFailed) {
                actionButtons = `
                    <button class="btn-header" style="color: var(--accent-blue); padding: 3px 7px;" onclick="retryDownload('${item.requestId}', this)" title="Retry Download">
                        Retry
                    </button>
                    <button class="btn-header" style="color: var(--accent-rose); padding: 3px 7px;" onclick="cancelDownload('${item.requestId}', this)" title="Delete">
                        Delete
                    </button>
                `;
            } else {
                actionButtons = `
                    <button class="btn-header" style="color: var(--text-muted); padding: 3px 7px;" onclick="cancelDownload('${item.requestId}', this)" title="Remove Entry">
                        Delete
                    </button>
                `;
            }

            const cleanTitle = formatDownloadDisplayTitle(item.title, item.type);

            return `
                <tr>
                    <td>
                        <div style="font-weight: 600; color: #fff; font-size: 13.5px;" title="${escapeHtml(item.title)}">${escapeHtml(cleanTitle)}</div>
                        ${cleanTitle !== item.title ? `<div style="font-size: 11px; color: var(--text-muted); margin-top: 2px; max-width: 420px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</div>` : ''}
                        ${isFailed && item.error ? `<div style="font-size: 11px; color: #fca5a5; margin-top: 3px; max-width: 440px; line-height: 1.35;" title="${escapeHtml(item.error)}">${escapeHtml(item.error)}</div>` : ''}
                    </td>
                    <td><span class="chip ${item.type === 'movie' ? 'quality' : 'best'}">${escapeHtml(item.type)}</span></td>
                    <td>${escapeHtml(item.fileSize || 'N/A')}</td>
                    <td>
                        <span class="status-badge ${item.status}">
                            <span class="status-dot ${isCompleted ? 'online' : isFailed ? 'offline' : isPaused ? 'paused' : 'connecting'}"></span>
                            ${escapeHtml(item.status)}
                        </span>
                    </td>
                    <td style="color: var(--text-secondary); font-size: 11.5px;">${new Date(item.createdAt).toLocaleDateString()} ${new Date(item.createdAt).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</td>
                    <td style="text-align: right; white-space: nowrap;">
                        <div style="display: inline-flex; gap: 4px; align-items: center;">
                            <button class="btn-header" style="color: var(--accent-cyan); padding: 3px 7px; display: inline-flex; align-items: center; gap: 4px;" onclick="openStreamInspector('${item.requestId}', this)" title="Inspect Stream Link Hops & Endpoints">
                                ${tablerIcon('search', 12)}
                                <span>Inspect</span>
                            </button>
                            ${actionButtons}
                        </div>
                    </td>
                </tr>
            `;
        }).join('');
    } catch (err) {
        tableBody.innerHTML = `<tr><td colspan="6" style="text-align:center; color: var(--accent-rose);">Failed to load</td></tr>`;
    }
}

async function pauseDownload(requestId, btnEl) {
    if (!requestId) return;
    return withButtonLoading(btnEl, 'Pausing...', async () => {
        const data = await safeApiFetch(`/api/downloads/${encodeURIComponent(requestId)}/pause`, { method: 'POST' });
        if (data.success) {
            showToast('Download paused', 'info');
            await loadDownloadHistory();
        } else {
            showToast(data.error || 'Failed to pause download', 'error');
        }
    }, { lockKey: `dl-action-${requestId}` });
}

async function resumeDownload(requestId, btnEl) {
    if (!requestId) return;
    return withButtonLoading(btnEl, 'Resuming...', async () => {
        const data = await safeApiFetch(`/api/downloads/${encodeURIComponent(requestId)}/resume`, { method: 'POST' });
        if (data.success) {
            showToast('Download resumed', 'success');
            await loadDownloadHistory();
        } else {
            showToast(data.error || 'Failed to resume download', 'error');
        }
    }, { lockKey: `dl-action-${requestId}` });
}

async function retryDownload(requestId, btnEl) {
    if (!requestId) return;
    return withButtonLoading(btnEl, 'Retrying...', async () => {
        const data = await safeApiFetch(`/api/downloads/${encodeURIComponent(requestId)}/retry`, { method: 'POST' });
        if (data.success) {
            showToast('Download retry queued', 'info');
            await loadDownloadHistory();
        } else {
            showToast(data.error || 'Failed to retry download', 'error');
        }
    }, { lockKey: `dl-action-${requestId}` });
}

async function cancelDownload(requestId, btnEl) {
    if (!requestId) return;
    return withButtonLoading(btnEl, 'Deleting...', async () => {
        const item = downloadHistoryItemsMap.get(requestId);
        const displayTitle = item ? formatDownloadDisplayTitle(item.title, item.type) : 'this download';
        const message = item?.hasTempFile
            ? `"${displayTitle}" has a downloaded or partial file in temp storage. Delete the file from disk to re-download from scratch, or only remove this entry from the list.`
            : `Do you want to remove "${displayTitle}" from the list only, or also delete any temporary/partial file from temp storage so you can re-download from scratch?`;

        const choice = await promptDeleteWithFileOption({
            title: 'Delete Download',
            message,
            listOnlyLabel: 'Remove from List Only',
            deleteFileLabel: 'Delete File & Remove'
        });
        if (!choice || choice === 'cancel') return;

        const deleteFile = choice === 'delete-file';
        const data = await safeApiFetch(`/api/downloads/${encodeURIComponent(requestId)}?deleteFile=${deleteFile}`, {
            method: 'DELETE'
        });
        if (data.success) {
            state.activeDownloads.delete(requestId);
            renderActiveDownloads();
            updateDownloadBadge();
            showToast(data.message || (deleteFile ? 'Download removed and temp file deleted' : 'Download removed from list'), 'info');
            await loadDownloadHistory();
        } else {
            showToast(data.error || 'Failed to remove download', 'error');
        }
    }, { lockKey: `dl-action-${requestId}` });
}

async function clearFailedDownloads(btnEl) {
    return withButtonLoading(btnEl, 'Clearing...', async () => {
        const choice = await promptDeleteWithFileOption({
            title: 'Clear Failed Downloads',
            message: 'Do you want to remove failed download entries from the list only, or also delete their partial/temp files from disk?',
            listOnlyLabel: 'Remove from List Only',
            deleteFileLabel: 'Delete Files & Clear'
        });
        if (!choice || choice === 'cancel') return;

        const deleteFile = choice === 'delete-file';
        const data = await safeApiFetch(`/api/downloads/clear/failed?deleteFile=${deleteFile}`, {
            method: 'DELETE'
        });
        if (data.success) {
            showToast(data.message || 'Cleared failed downloads', 'info');
            await loadDownloadHistory();
        } else {
            showToast(data.error || 'Failed to clear failed downloads', 'error');
        }
    }, { lockKey: 'dl-clear-failed' });
}

async function clearAllDownloads(btnEl) {
    return withButtonLoading(btnEl, 'Clearing...', async () => {
        const choice = await promptDeleteWithFileOption({
            title: 'Clear Download History',
            message: 'This clears completed, failed, cancelled, and paused downloads (active downloads are not affected). Delete files from temp storage as well, or only clear the list?',
            listOnlyLabel: 'Clear List Only',
            deleteFileLabel: 'Delete Files & Clear'
        });
        if (!choice || choice === 'cancel') return;

        const deleteFile = choice === 'delete-file';
        const data = await safeApiFetch(`/api/downloads/clear/all?deleteFile=${deleteFile}`, {
            method: 'DELETE'
        });
        if (data.success) {
            showToast(data.message || 'Cleared download history', 'info');
            await loadDownloadHistory();
        } else {
            showToast(data.error || 'Failed to clear download history', 'error');
        }
    }, { lockKey: 'dl-clear-all' });
}

// ==========================================================================
// REQUESTED MEDIA LIST
// ==========================================================================
async function loadRequestedMedia(btnEl) {
    const tableBody = document.getElementById('requestedMediaTableBody');
    if (!tableBody) return;

    return withButtonLoading(btnEl, 'Loading...', async () => {
        try {
            const res = await fetch('/api/requested-media', { credentials: 'include' });
            const data = await res.json();
            const items = data.items || [];

            if (items.length === 0) {
                tableBody.innerHTML = `
                    <tr>
                        <td colspan="6" style="text-align:center; padding: 48px 20px;">
                            <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px;">
                                <div style="width: 52px; height: 52px; border-radius: 50%; background: var(--bg-surface-elevated); border: 1px solid var(--border-medium); display: flex; align-items: center; justify-content: center; color: var(--accent-blue);">
                                    <svg class="tabler-icon" style="width:26px;height:26px;" viewBox="0 0 24 24"><path d="M19 4v16h-12a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2h12z"/><path d="M19 16h-12a2 2 0 0 0 -2 2"/><path d="M9 8h6"/></svg>
                                </div>
                                <div>
                                    <div style="font-size: 15px; font-weight: 600; color: #fff;">No Requested Media Yet</div>
                                    <div style="font-size: 12.5px; color: var(--text-secondary); max-width: 420px; margin: 6px auto 16px; line-height: 1.5;">
                                        When members submit media requests on <a href="https://flick.pallabdev.in" target="_blank" style="color: var(--accent-blue); text-decoration: underline;">Flick</a>, they will appear here automatically with one-click download & rejection options.
                                    </div>
                                    <div style="display: flex; gap: 8px; justify-content: center; margin-top: 14px; flex-wrap: wrap;">
                                        <button class="btn-header" onclick="syncRequestedMediaFromFlick()" style="display: inline-flex; align-items: center; gap: 6px; padding: 7px 16px; font-size: 12.5px; color: var(--accent-blue); border-color: rgba(59,130,246,0.35);">
                                            <svg class="tabler-icon" viewBox="0 0 24 24" style="width:15px;height:15px;"><path d="M20 11a8.1 8.1 0 0 0 -15.5 -2m-.5 -5v5h5"/><path d="M4 13a8.1 8.1 0 0 0 15.5 2m.5 5v-5h-5"/></svg>
                                            Sync from Flick
                                        </button>
                                        <button class="btn-header" onclick="loadRequestedMedia(this)" style="display: inline-flex; align-items: center; gap: 6px; padding: 7px 16px; font-size: 12.5px;">
                                            <svg class="tabler-icon" viewBox="0 0 24 24" style="width:15px;height:15px;"><path d="M20 11a8.1 8.1 0 0 0 -15.5 -2m-.5 -5v5h5"/><path d="M4 13a8.1 8.1 0 0 0 15.5 2m.5 5v-5h-5"/></svg>
                                            Check for Requests
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </td>
                    </tr>
                `;
                return;
            }

            tableBody.innerHTML = items.map(item => {
                const posterSrc = item.posterUrl || KOBRA_POSTER_FALLBACK;
                const safeTitle = escapeHtml(item.title);
                const rawTitleEscaped = safeTitle.replace(/'/g, "\\'");
                const safePosterEscaped = escapeHtml(item.posterUrl || '').replace(/'/g, "\\'");
                const isDownloading = item.status === 'downloading';
                const isInLibrary = item.status === 'inlibrary' || item.status === 'in_library';
                const isRejected = item.status === 'rejected';
                let statusBadgeClass = 'pending';
                let statusLabel = item.status;
                let statusDotClass = 'online';
                let statusBadgeStyle = '';

                if (item.status === 'approved') {
                    statusBadgeClass = 'downloading';
                    statusLabel = 'Approved';
                    statusDotClass = 'online';
                } else if (item.status === 'downloading') {
                    statusBadgeClass = 'downloading';
                    statusLabel = `${tablerIcon('bolt', 12)} <span>Downloading</span>`;
                    statusDotClass = 'online';
                } else if (isInLibrary) {
                    statusBadgeClass = 'completed';
                    statusLabel = `${tablerIcon('check', 12)} <span>In Library</span>`;
                    statusDotClass = 'online';
                } else if (isRejected) {
                    statusBadgeClass = 'failed';
                    statusLabel = 'Rejected';
                    statusDotClass = 'offline';
                } else {
                    statusBadgeClass = 'pending';
                    statusLabel = 'Pending Review';
                    statusDotClass = 'warning';
                    statusBadgeStyle = 'background: rgba(245, 158, 11, 0.15); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.3);';
                }

                return `
                <tr>
                    <!-- Media Details with Poster -->
                    <td style="padding: 10px 12px;">
                        <div style="display: flex; align-items: center; gap: 12px;">
                            <img src="${posterSrc}" alt="${safeTitle}" 
                                 style="width: 38px; height: 54px; border-radius: 5px; object-fit: cover; flex-shrink: 0; background: #18181b; border: 1px solid #262629;" 
                                 onerror="this.onerror=null; this.src=KOBRA_POSTER_FALLBACK;" />
                            <div>
                                <div style="font-weight: 600; color: #fff; font-size: 13.5px; line-height: 1.3;">
                                    ${safeTitle}
                                    ${item.year ? `<span style="color: var(--text-muted); font-weight: 400; font-size: 12px; margin-left: 4px;">(${escapeHtml(item.year)})</span>` : ''}
                                </div>
                                <div style="display: flex; align-items: center; gap: 6px; margin-top: 4px; flex-wrap: wrap;">
                                    ${item.flickRequestId ? `
                                        <span class="chip" style="background: rgba(59,130,246,0.12); color: #60a5fa; border: 1px solid rgba(59,130,246,0.25); font-size: 9.5px; padding: 1px 6px;">
                                            Flick: ${escapeHtml(item.flickRequestId.slice(0, 14))}...
                                        </span>
                                    ` : `
                                        <span class="chip" style="background: rgba(255,255,255,0.06); color: var(--text-muted); font-size: 9.5px; padding: 1px 6px;">CineGrab</span>
                                    `}
                                    ${item.tmdbId ? `<span class="chip" style="background: rgba(245,158,11,0.1); color: #fbbf24; font-size: 9.5px; padding: 1px 5px;">TMDB ${item.tmdbId}</span>` : ''}
                                </div>
                                ${item.note ? `<div style="font-size: 11px; color: var(--text-muted); font-style: italic; margin-top: 3px; max-width: 320px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${escapeHtml(item.note)}">“${escapeHtml(item.note)}”</div>` : ''}
                            </div>
                        </div>
                    </td>

                    <!-- Type -->
                    <td>
                        <span class="chip ${item.type === 'movie' ? 'quality' : 'best'}" style="text-transform: capitalize;">
                            ${escapeHtml(item.type || 'movie')}
                        </span>
                    </td>

                    <!-- Requester -->
                    <td>
                        <div style="font-size: 12.5px; font-weight: 500; color: #fff;">
                            ${escapeHtml(item.userName || item.requestedBy || 'Member')}
                        </div>
                        ${item.userEmail ? `<div style="font-size: 11px; color: var(--text-muted); margin-top: 2px;">${escapeHtml(item.userEmail)}</div>` : ''}
                    </td>

                    <!-- Status -->
                    <td>
                        <span class="status-badge ${statusBadgeClass}" ${statusBadgeStyle ? `style="${statusBadgeStyle}"` : ''}>
                            <span class="status-dot ${statusDotClass}"></span>
                            ${statusLabel}
                        </span>
                    </td>

                    <!-- Requested Date -->
                    <td style="color: var(--text-secondary); font-size: 11.5px; white-space: nowrap;">
                        <div>${new Date(item.createdAt).toLocaleDateString()}</div>
                        <div style="color: var(--text-muted); font-size: 10.5px;">${new Date(item.createdAt).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</div>
                    </td>

                    <!-- Actions: Download (redirects to search) & Reject -->
                    <td style="text-align: right; white-space: nowrap;">
                        <div style="display: inline-flex; align-items: center; gap: 6px; justify-content: flex-end;">
                            <!-- Download Button -> Redirects to /?search=Title -->
                            ${!isInLibrary ? `
                                <button class="btn-primary-action" id="btnDl_${item.id}" 
                                        style="padding: 5px 12px; font-size: 11.5px; display: inline-flex; align-items: center; gap: 5px;" 
                                        title="Search and select download format for this title"
                                        onclick="redirectToSearchForRequest(${item.id}, '${rawTitleEscaped}', '${item.flickRequestId || ''}')">
                                    <svg class="tabler-icon" viewBox="0 0 24 24" style="width:13px;height:13px;"><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2 -2v-2"/><path d="M7 11l5 5l5 -5"/><path d="M12 4l0 12"/></svg>
                                    Download
                                </button>
                            ` : `
                                <span style="font-size: 11.5px; color: var(--accent-emerald); font-weight: 500; display: inline-flex; align-items: center; gap: 4px; margin-right: 4px;">
                                    <svg class="tabler-icon" viewBox="0 0 24 24" style="width:14px;height:14px;"><path d="M5 12l5 5l10 -10"/></svg> Available
                                </span>
                            `}

                            <!-- Reject Action -->
                            ${!isInLibrary && !isRejected ? `
                                <button class="btn-header" 
                                        style="color: var(--accent-rose); border-color: rgba(244,63,94,0.3); padding: 5px 9px; font-size: 11.5px; display: inline-flex; align-items: center; gap: 4px;" 
                                        title="Decline request and notify member"
                                        onclick="promptRejectRequest(${item.id}, '${rawTitleEscaped}', '${item.flickRequestId || ''}')">
                                    <svg class="tabler-icon" viewBox="0 0 24 24" style="width:13px;height:13px;"><path d="M18 6l-12 12"/><path d="M6 6l12 12"/></svg>
                                    Reject
                                </button>
                            ` : ''}

                            <!-- Delete button -->
                            <button class="btn-header" style="color: var(--text-muted); padding: 5px 6px;" title="Remove from list" onclick="deleteRequestedMedia(${item.id}, '${rawTitleEscaped}', this)">
                                <svg class="tabler-icon" viewBox="0 0 24 24" style="width:13px;height:13px;"><path d="M4 7l16 0"/><path d="M10 11l0 6"/><path d="M14 11l0 6"/><path d="M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2 -2l1 -12"/><path d="M9 7v-3a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v3"/></svg>
                            </button>
                        </div>
                    </td>
                </tr>
                `;
            }).join('');
        } catch (e) {
            console.error('[LOAD-REQUESTED-MEDIA ERROR]:', e);
            tableBody.innerHTML = `<tr><td colspan="6" style="text-align:center; color: var(--accent-rose);">Failed to load requests: ${escapeHtml(e?.message || 'Unknown error')}</td></tr>`;
        }
    }, { lockKey: 'load-requested-media' });
}

// --------------------------------------------------------------------------
// REQUESTED MEDIA ACTIONS: Redirect to Search, Auto Download, Reject Modal
// --------------------------------------------------------------------------

function redirectToSearchForRequest(id, title, flickRequestId) {
    const params = new URLSearchParams();
    params.set('search', title);
    if (flickRequestId) params.set('flickRequestId', flickRequestId);
    params.set('requestId', String(id));
    window.location.href = `/?${params.toString()}`;
}
window.redirectToSearchForRequest = redirectToSearchForRequest;

async function triggerAutoDownloadForRequest(id) {
    const btn = document.getElementById(`btnAutoDl_${id}`);
    return withButtonLoading(btn, 'Searching...', async () => {
        showToast('Searching 10Gbps CDN servers for best release...', 'info');
        const res = await fetch(`/api/requested-media/${id}/auto-download`, {
            method: 'POST',
            credentials: 'include'
        });
        const data = await res.json();

        if (data.success) {
            showToast(data.message || 'Download started! Status updated to Flick.', 'success', 6000);
            if (btn) btn.innerHTML = `${tablerIcon('check', 13)} Queued`;
            await loadRequestedMedia();
        } else {
            showToast(data.message || 'No releases found automatically. Please try "Search & Pick".', 'warning', 6000);
        }
    }, { lockKey: `req-auto-dl-${id}`, restore: false }).catch((err) => {
        showToast(err.message || 'Failed to auto-download', 'error');
    });
}

function triggerSearchAndDownloadForRequest(id, title, type, flickRequestId, posterUrl, year, tmdbId) {
    openDownloadPickerForMedia({
        title,
        searchQuery: title,
        mediaType: type === 'series' ? 'series' : 'movie',
        year: year || '',
        tmdbId: tmdbId || null,
        posterUrl: posterUrl || null,
        flickRequestId: flickRequestId || null,
    });
}

function promptRejectRequest(id, title, flickRequestId) {
    const existing = document.getElementById('rejectRequestModal');
    if (existing) existing.remove();

    const backdrop = document.createElement('div');
    backdrop.id = 'rejectRequestModal';
    backdrop.className = 'modal-backdrop active';
    backdrop.innerHTML = `
        <div class="modal-card" style="max-width: 440px;" role="dialog" aria-modal="true">
            <div class="modal-icon-badge danger">
                <svg class="tabler-icon" style="width:22px;height:22px;" viewBox="0 0 24 24"><path d="M18 6l-12 12"/><path d="M6 6l12 12"/></svg>
            </div>
            <div class="modal-title">Reject Media Request</div>
            <div class="modal-message" style="margin-bottom: 12px; font-size: 13px; line-height: 1.4;">
                Decline request for <strong>"${escapeHtml(title)}"</strong>?
                ${flickRequestId ? `<div style="font-size:11.5px; color:#60a5fa; margin-top:4px; display:flex; align-items:center; gap:5px;">${tablerIcon('bolt', 13)} <span>This will deliver a rejection webhook to Flick and automatically email the member with your reason.</span></div>` : ''}
            </div>

            <div style="margin-bottom: 12px; text-align: left;">
                <label style="font-size: 11px; color: var(--text-secondary); display: block; margin-bottom: 6px; font-weight: 600; text-transform: uppercase;">Quick Reason:</label>
                <div style="display: flex; flex-direction: column; gap: 5px;">
                    <button type="button" class="btn-header" style="text-align: left; padding: 6px 10px; font-size: 11.5px; display:flex; align-items:center; gap:6px;" onclick="document.getElementById('rejectNoteInput').value = 'Currently not available on streaming platforms or release indexers.'">
                        ${tablerIcon('ban', 13, 'text-rose')} <span>Not released on streaming indexers yet</span>
                    </button>
                    <button type="button" class="btn-header" style="text-align: left; padding: 6px 10px; font-size: 11.5px; display:flex; align-items:center; gap:6px;" onclick="document.getElementById('rejectNoteInput').value = 'No working 4K/HD streaming sources available at this time.'">
                        ${tablerIcon('trending-down', 13)} <span>No working HD/4K sources available</span>
                    </button>
                    <button type="button" class="btn-header" style="text-align: left; padding: 6px 10px; font-size: 11.5px; display:flex; align-items:center; gap:6px;" onclick="document.getElementById('rejectNoteInput').value = 'Duplicate request - title is already queued or in library.'">
                        ${tablerIcon('files', 13)} <span>Duplicate request</span>
                    </button>
                </div>
            </div>

            <div style="text-align: left; margin-bottom: 14px;">
                <label style="font-size: 11px; color: var(--text-secondary); display: block; margin-bottom: 4px; font-weight: 600;">Custom Reason / Note for Member:</label>
                <textarea id="rejectNoteInput" class="form-input" rows="3" style="width: 100%; font-size: 12px; resize: vertical;" placeholder="Enter message to be sent to user..."></textarea>
            </div>

            <div class="modal-actions">
                <button type="button" class="btn-modal-cancel" onclick="document.getElementById('rejectRequestModal').remove()">Cancel</button>
                <button type="button" class="btn-modal-confirm danger" id="btnSubmitReject" onclick="executeRejectRequest(${id})">Reject & Notify</button>
            </div>
        </div>
    `;
    document.body.appendChild(backdrop);
    document.getElementById('rejectNoteInput')?.focus();
}

async function executeRejectRequest(id) {
    const note = document.getElementById('rejectNoteInput')?.value || '';
    const btn = document.getElementById('btnSubmitReject');
    return withButtonLoading(btn, 'Rejecting...', async () => {
        try {
            const res = await fetch(`/api/requested-media/${id}/reject`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ note })
            });
            const data = await res.json();
            if (data.success) {
                showToast('Request rejected and user notified', 'info');
                document.getElementById('rejectRequestModal')?.remove();
                await loadRequestedMedia();
            } else {
                showToast(data.error || 'Failed to reject request', 'error');
            }
        } catch (e) {
            showToast(e.message || 'Network error', 'error');
        }
    }, { lockKey: `req-reject-${id}` });
}

async function deleteRequestedMedia(id, title, btnEl) {
    return withButtonLoading(btnEl, '', async () => {
        const displayTitle = title ? `"${title}"` : 'this request';
        const confirmed = await showConfirmModal({
            title: 'Remove Request',
            message: `Are you sure you want to remove ${displayTitle} from the requested media list?`,
            confirmText: 'Delete',
            type: 'danger'
        });
        if (!confirmed) return;

        try {
            const res = await safeApiFetch(`/api/requested-media/${id}`, { method: 'DELETE' });
            if (res && res.success) {
                showToast('Request removed from list', 'info');
                await loadRequestedMedia();
            } else {
                showToast(res?.error || 'Failed to remove request', 'error');
            }
        } catch (e) {
            showToast(e?.message || 'Error removing request', 'error');
        }
    }, { lockKey: `req-del-${id}`, spinnerSize: 12 });
}
window.deleteRequestedMedia = deleteRequestedMedia;

async function clearAllRequestedMedia(btnEl) {
    return withButtonLoading(btnEl, 'Clearing...', async () => {
        const confirmed = await showConfirmModal({
            title: 'Clear Requested Media',
            message: 'Are you sure you want to clear all tracked requested movies and series?',
            confirmText: 'Clear Requests',
            type: 'danger'
        });
        if (!confirmed) return;
        try {
            const res = await safeApiFetch('/api/requested-media/clear', { method: 'DELETE' });
            if (res && res.success) {
                showToast('Cleared all requested media', 'info');
                await loadRequestedMedia();
            } else {
                showToast(res?.error || 'Failed to clear requests', 'error');
            }
        } catch (e) {
            showToast(e?.message || 'Error clearing requests', 'error');
        }
    }, { lockKey: 'req-clear-all' });
}
window.clearAllRequestedMedia = clearAllRequestedMedia;

async function syncRequestedMediaFromFlick() {
    const btn = document.getElementById('btnSyncFlick');
    const origHtml = btn ? btn.innerHTML : '';
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = `<svg class="tabler-icon spin" viewBox="0 0 24 24" style="width:14px;height:14px;"><path d="M12 3a9 9 0 1 0 9 9"/></svg> Syncing...`;
    }

    try {
        const res = await safeApiFetch('/api/requested-media/sync-flick', { method: 'POST' });
        if (res && res.success) {
            const countMsg = res.syncedCount > 0
                ? `Imported ${res.syncedCount} new request${res.syncedCount === 1 ? '' : 's'} from Flick!`
                : `All requests are up to date with Flick (${res.totalFlickRequests || 0} total).`;
            showToast(countMsg, 'success');
            await loadRequestedMedia();
        } else {
            showToast(res?.error || 'Failed to sync with Flick', 'error');
        }
    } catch (e) {
        showToast(e?.message || 'Error syncing with Flick', 'error');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = origHtml;
        }
    }
}
window.syncRequestedMediaFromFlick = syncRequestedMediaFromFlick;

// ─── NEW MEDIA REQUEST MODAL ───

function openNewRequestModal() {
    const existing = document.getElementById('newRequestModal');
    if (existing) existing.remove();

    const backdrop = document.createElement('div');
    backdrop.id = 'newRequestModal';
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
        <div class="modal-card" style="max-width: 440px; text-align: left;" role="dialog" aria-modal="true">
            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px;">
                <div style="display: flex; align-items: center; gap: 10px;">
                    <div class="modal-icon-badge primary" style="width: 36px; height: 36px; display: flex; align-items: center; justify-content: center; border-radius: 50%; background: rgba(59, 130, 246, 0.15); color: #60a5fa; border: 1px solid rgba(59, 130, 246, 0.3);">
                        <svg class="tabler-icon" style="width:18px;height:18px;" viewBox="0 0 24 24"><path d="M12 5l0 14"/><path d="M5 12l14 0"/></svg>
                    </div>
                    <div>
                        <div style="font-size: 15px; font-weight: 700; color: #fff;">New Media Request</div>
                        <div style="font-size: 11.5px; color: var(--text-secondary); margin-top: 2px;">Track a movie or show to download</div>
                    </div>
                </div>
                <button type="button" class="trailer-modal-close" onclick="closeNewRequestModal()" title="Close" style="width: 28px; height: 28px; font-size: 18px; line-height: 1; cursor: pointer; background: transparent; border: none; color: var(--text-secondary);">&times;</button>
            </div>

            <form id="newRequestForm" onsubmit="handleNewRequestSubmit(event)">
                <!-- Field 1: Name -->
                <div class="modal-form-group">
                    <label class="modal-form-label" for="newReqTitle">Media Title *</label>
                    <input type="text" id="newReqTitle" class="modal-form-input" placeholder="e.g. Inception or Stranger Things" required autofocus />
                </div>

                <!-- Field 2: Type Dropdown -->
                <div class="modal-form-group">
                    <label class="modal-form-label" for="newReqType">Media Type *</label>
                    <select id="newReqType" class="modal-form-select" onchange="toggleRequestYearField()">
                        <option value="movie" selected>Movie</option>
                        <option value="series">Show (TV Series)</option>
                    </select>
                </div>

                <!-- Field 3: Year (Visible only for movie) -->
                <div class="modal-form-group" id="newReqYearGroup">
                    <label class="modal-form-label" for="newReqYear">Release Year</label>
                    <input type="number" id="newReqYear" class="modal-form-input" placeholder="e.g. 2024" min="1900" max="2099" />
                    <div style="font-size: 11px; color: var(--text-muted); margin-top: 2px;">Used for accurate movie identification</div>
                </div>

                <div class="modal-actions" style="margin-top: 20px; display: flex; justify-content: flex-end; gap: 8px;">
                    <button type="button" class="btn-modal-cancel" onclick="closeNewRequestModal()">Cancel</button>
                    <button type="submit" class="btn-modal-confirm primary" id="btnSubmitNewRequest" style="display: inline-flex; align-items: center; gap: 6px;">
                        <span>Add Request</span>
                    </button>
                </div>
            </form>
        </div>
    `;

    document.body.appendChild(backdrop);
    requestAnimationFrame(() => {
        backdrop.classList.add('active');
        document.getElementById('newReqTitle')?.focus();
    });

    backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) closeNewRequestModal();
    });
}

function closeNewRequestModal() {
    const modal = document.getElementById('newRequestModal');
    if (!modal) return;
    modal.classList.remove('active');
    setTimeout(() => modal.remove(), 200);
}

function toggleRequestYearField() {
    const typeSelect = document.getElementById('newReqType');
    const yearGroup = document.getElementById('newReqYearGroup');
    if (!typeSelect || !yearGroup) return;
    if (typeSelect.value === 'movie') {
        yearGroup.style.display = 'flex';
    } else {
        yearGroup.style.display = 'none';
        const yearInput = document.getElementById('newReqYear');
        if (yearInput) yearInput.value = '';
    }
}

async function handleNewRequestSubmit(e) {
    e.preventDefault();
    const titleInput = document.getElementById('newReqTitle');
    const typeSelect = document.getElementById('newReqType');
    const yearInput = document.getElementById('newReqYear');
    const btnSubmit = document.getElementById('btnSubmitNewRequest');

    const title = titleInput?.value?.trim();
    const type = typeSelect?.value || 'movie';
    const year = type === 'movie' ? yearInput?.value?.trim() : '';

    if (!title) {
        showToast('Please enter a media title', 'warning');
        return;
    }

    if (btnSubmit) {
        btnSubmit.disabled = true;
        btnSubmit.innerHTML = `<div class="spinner" style="width:12px;height:12px;border-width:2px;display:inline-block;margin-right:6px;"></div> Adding...`;
    }

    try {
        const res = await safeApiFetch('/api/requested-media', {
            method: 'POST',
            body: JSON.stringify({ title, type, year: year || null })
        });

        if (isApiSuccessful(res)) {
            showToast(res.message || `Added "${title}" to requested list`, 'success');
            closeNewRequestModal();
            loadRequestedMedia();
        } else {
            showToast(res?.error || res?.message || 'Failed to submit request', 'error');
            if (btnSubmit) {
                btnSubmit.disabled = false;
                btnSubmit.textContent = 'Add Request';
            }
        }
    } catch (err) {
        showToast(err.message || 'Error submitting request', 'error');
        if (btnSubmit) {
            btnSubmit.disabled = false;
            btnSubmit.textContent = 'Add Request';
        }
    }
}

let hasActiveDownloadJobs = false;

async function fetchQueueStats() {
    try {
        const res = await fetch('/api/queue', { credentials: 'include' });
        const data = await res.json();
        if (data.stats) {
            document.getElementById('metricActiveCount').textContent = data.stats.active || 0;
            document.getElementById('metricWaitingCount').textContent = data.stats.waiting || 0;
            document.getElementById('metricCompletedCount').textContent = data.stats.completed || 0;
            document.getElementById('metricFailedCount').textContent = data.stats.failed || 0;
        }
        hasActiveDownloadJobs = Boolean(data.hasActiveDownloads || (data.stats && ((data.stats.active || 0) > 0 || (data.stats.waiting || 0) > 0)) || ((data.activeDbCount || 0) > 0));
        updateMoveAllButtonState();
    } catch {}
}

// ==========================================================================
// JELLYFIN MEDIA HUB (MOVIES & TV SHOWS)
// ==========================================================================
let cachedJellyfinMedia = {
    movies: [],
    series: [],
    all: []
};
let currentJellyfinFilter = 'all'; // 'all' | 'movies' | 'series'
let jfSearchDebounceTimer = null;

function updateJellyfinConnectionPill(connected, errorMsg) {
    const dot = document.getElementById('jfSyncStatusDot');
    const text = document.getElementById('jfSyncStatusText');
    const pill = document.getElementById('jfSyncStatusPill');
    if (!dot || !text) return;

    if (connected) {
        dot.className = 'status-dot online';
        text.textContent = 'Synchronized';
        text.style.color = 'var(--accent-emerald)';
        if (pill) pill.title = 'Connected to Jellyfin';
    } else {
        dot.className = 'status-dot offline';
        text.textContent = 'Sync Error';
        text.style.color = 'var(--accent-rose)';
        if (pill) pill.title = errorMsg || 'Unable to connect to Jellyfin';
    }
}

async function loadJellyfinStats() {
    try {
        const res = await fetch('/api/jellyfin/stats', { credentials: 'include' });
        const data = await res.json();

        const totalEl = document.getElementById('jfTotalCount');
        const moviesEl = document.getElementById('jfMoviesCount');
        const seriesEl = document.getElementById('jfSeriesCount');

        const moviesCount = data.movies ?? 0;
        const seriesCount = data.series ?? 0;
        const totalCount = data.total ?? (moviesCount + seriesCount);

        if (totalEl) totalEl.textContent = totalCount;
        if (moviesEl) moviesEl.textContent = moviesCount;
        if (seriesEl) seriesEl.textContent = seriesCount;

        const tabAll = document.getElementById('tabCountAll');
        const tabMovies = document.getElementById('tabCountMovies');
        const tabSeries = document.getElementById('tabCountSeries');
        if (tabAll) tabAll.textContent = totalCount;
        if (tabMovies) tabMovies.textContent = moviesCount;
        if (tabSeries) tabSeries.textContent = seriesCount;

        if (data.connected === false || data.error) {
            updateJellyfinConnectionPill(false, data.error);
        } else if (data.connected === true) {
            updateJellyfinConnectionPill(true);
        }
    } catch (err) {
        updateJellyfinConnectionPill(false, err?.message || 'Stats request failed');
    }
}

function setJellyfinFilter(filter) {
    currentJellyfinFilter = filter || 'all';
    document.querySelectorAll('.jf-tab-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.filter === currentJellyfinFilter);
    });

    const searchInput = document.getElementById('jfCheckInput');
    const query = searchInput ? searchInput.value : '';
    performJellyfinLookup(query);
}

function renderJellyfinMediaCardHtml(item) {
    const isSeries = item.Type === 'Series';
    const isAdmin = state.user?.role === 'admin';
    const year = item.ProductionYear || item.Year || (item.PremiereDate ? new Date(item.PremiereDate).getFullYear() : '');
    const rating = item.CommunityRating ? Number(item.CommunityRating).toFixed(1) : null;
    const posterUrl = `/api/jellyfin/image/${item.Id}`;

    let subMeta = '';
    if (isSeries) {
        const seasons = item.ChildCount ? `${item.ChildCount} Season${item.ChildCount > 1 ? 's' : ''}` : 'Series';
        subMeta = `<span class="chip series-tag">${seasons}</span>`;
    } else {
        subMeta = `<span class="chip quality">Movie</span>`;
    }

    const adminDeleteBtn = isAdmin ? `
        <button type="button" class="jf-card-delete-btn" onclick="deleteJellyfinCardFromDisk('${escapeHtml(item.Id)}', event)" title="Delete ${isSeries ? 'TV Show' : 'Movie'} from Physical Disk">
            <svg class="tabler-icon" style="width:15px;height:15px;" viewBox="0 0 24 24"><path d="M4 7l16 0"/><path d="M10 11l0 6"/><path d="M14 11l0 6"/><path d="M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2 -2l1 -12"/><path d="M9 7v-3a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v3"/></svg>
        </button>
    ` : '';

    return `
        <div class="jf-movie-card ${isSeries ? 'series-card' : 'movie-card'}" title="${escapeHtml(item.Name)}${year ? ` (${year})` : ''}" onclick="window.open('https://movie.pallabdev.in', '_blank')">
            <div class="jf-movie-poster-wrap">
                ${adminDeleteBtn}
                <img class="jf-movie-poster" 
                     src="${posterUrl}" 
                     alt="${escapeHtml(item.Name)}" 
                     loading="lazy" 
                     onerror="this.style.display='none'; if (this.nextElementSibling) this.nextElementSibling.style.display='flex';" />
                <div class="jf-movie-poster-fallback" style="display: none;">
                    <svg class="tabler-icon" style="width:28px;height:28px;" viewBox="0 0 24 24"><path d="M4 4m0 2a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2z"/><path d="M8 4l0 16"/><path d="M16 4l0 16"/><path d="M4 8l4 0"/><path d="M4 16l4 0"/><path d="M4 12l16 0"/><path d="M16 8l4 0"/><path d="M16 16l4 0"/></svg>
                    <span style="font-size: 11px; font-weight: 600; line-height: 1.3;">${escapeHtml(item.Name)}</span>
                </div>
                ${rating ? `<div class="jf-movie-rating-badge">${tablerIcon('star', 11, '', 'color:#fbbf24;fill:#fbbf24;')} ${rating}</div>` : ''}
                <div class="jf-type-badge ${isSeries ? 'series' : 'movie'}">${isSeries ? 'TV Show' : 'Movie'}</div>
            </div>
            <div class="jf-movie-info">
                <div class="jf-movie-title">${escapeHtml(item.Name)}</div>
                <div class="jf-movie-meta">
                    <span>${year || (isSeries ? 'Series' : 'Movie')}</span>
                    ${subMeta}
                </div>
            </div>
        </div>
    `;
}

function renderJellyfinGrid(items) {
    const grid = document.getElementById('jfMoviesGrid');
    if (!grid) return;

    if (!items || items.length === 0) {
        const typeLabel = currentJellyfinFilter === 'movies' ? 'Movies' : currentJellyfinFilter === 'series' ? 'TV Shows' : 'Media';
        grid.innerHTML = `
            <div style="text-align: center; color: var(--text-muted); padding: 48px 20px; width: 100%; grid-column: 1 / -1;">
                <div style="width: 52px; height: 52px; border-radius: 50%; background: var(--bg-surface-elevated); border: 1px solid var(--border-medium); display: flex; align-items: center; justify-content: center; color: var(--accent-cyan); margin: 0 auto 12px;">
                    <svg class="tabler-icon" style="width:26px;height:26px;" viewBox="0 0 24 24"><polygon points="12 2 2 7 12 12 22 7 12 2"></polygon><polyline points="2 17 12 22 22 17"></polyline><polyline points="2 12 12 17 22 12"></polyline></svg>
                </div>
                <div style="font-size: 15px; font-weight: 600; color: #fff;">No ${typeLabel} Found</div>
                <div style="font-size: 12.5px; color: var(--text-secondary); margin-top: 4px;">No ${typeLabel.toLowerCase()} matching your filter in your Jellyfin collection.</div>
            </div>
        `;
        return;
    }

    grid.innerHTML = items.map(renderJellyfinMediaCardHtml).join('');
}

async function loadJellyfinLibrary(force = false, btnEl = null) {
    const grid = document.getElementById('jfMoviesGrid');
    if (!grid) return;

    return withButtonLoading(btnEl, 'Refreshing...', async () => {
        if (force || cachedJellyfinMedia.all.length === 0) {
            grid.innerHTML = `
                <div style="text-align: center; color: var(--text-muted); padding: 40px; width: 100%; grid-column: 1 / -1;">
                    <div class="spinner" style="margin: 0 auto 12px; width: 28px; height: 28px; border: 2px solid var(--border-medium); border-top-color: var(--accent-cyan); border-radius: 50%; animation: spin 0.8s linear infinite;"></div>
                    Refreshing Jellyfin Library (Movies & TV Shows)...
                </div>
            `;
        }

        try {
            const safeJson = async (url) => {
                try {
                    const r = await fetch(url, { credentials: 'include' });
                    return await r.json();
                } catch (e) {
                    return { items: [], connected: false, error: e?.message || 'Request failed' };
                }
            };

            const [moviesRes, seriesRes] = await Promise.all([
                safeJson('/api/jellyfin/movies'),
                safeJson('/api/jellyfin/series')
            ]);

            const movies = (moviesRes.items || []).map(m => ({ ...m, Type: m.Type || 'Movie' }));
            const series = (seriesRes.items || []).map(s => ({ ...s, Type: s.Type || 'Series' }));
            const connectionError = moviesRes.error || seriesRes.error;
            const isConnected = moviesRes.connected !== false && seriesRes.connected !== false && !connectionError;

            cachedJellyfinMedia.movies = movies;
            cachedJellyfinMedia.series = series;
            cachedJellyfinMedia.all = [...series, ...movies];

            // Update tab badges
            const tabAll = document.getElementById('tabCountAll');
            const tabMovies = document.getElementById('tabCountMovies');
            const tabSeries = document.getElementById('tabCountSeries');
            if (tabAll) tabAll.textContent = cachedJellyfinMedia.all.length;
            if (tabMovies) tabMovies.textContent = movies.length;
            if (tabSeries) tabSeries.textContent = series.length;

            const totalEl = document.getElementById('jfTotalCount');
            const moviesEl = document.getElementById('jfMoviesCount');
            const seriesEl = document.getElementById('jfSeriesCount');
            if (totalEl) totalEl.textContent = cachedJellyfinMedia.all.length;
            if (moviesEl) moviesEl.textContent = movies.length;
            if (seriesEl) seriesEl.textContent = series.length;

            updateJellyfinConnectionPill(isConnected, connectionError);

            if (!isConnected && cachedJellyfinMedia.all.length === 0) {
                grid.innerHTML = `
                    <div style="text-align: center; color: var(--text-muted); padding: 48px 20px; width: 100%; grid-column: 1 / -1;">
                        <div style="font-size: 15px; font-weight: 600; color: var(--accent-rose); margin-bottom: 6px;">Jellyfin Connection Failed</div>
                        <div style="font-size: 12.5px; color: var(--text-secondary); max-width: 460px; margin: 0 auto 14px;">${escapeHtml(connectionError || 'Unable to fetch items from Jellyfin server.')}</div>
                        <button class="btn-header" onclick="loadJellyfinLibrary(true, this)">Retry</button>
                    </div>
                `;
                return;
            }

            // Render current filter view
            let currentList = cachedJellyfinMedia.all;
            if (currentJellyfinFilter === 'movies') currentList = cachedJellyfinMedia.movies;
            if (currentJellyfinFilter === 'series') currentList = cachedJellyfinMedia.series;

            renderJellyfinGrid(currentList);
        } catch (err) {
            grid.innerHTML = `
                <div style="text-align: center; color: var(--accent-rose); padding: 40px; width: 100%; grid-column: 1 / -1;">
                    Failed to load Jellyfin library: ${escapeHtml(err.message)}
                </div>
            `;
        }
    }, { lockKey: 'load-jf-library' });
}

function handleJellyfinSearchInput(val) {
    clearTimeout(jfSearchDebounceTimer);
    jfSearchDebounceTimer = setTimeout(() => {
        performJellyfinLookup(val);
    }, 150);
}

async function performJellyfinLookup(query) {
    const q = (query || '').trim().toLowerCase();
    const resultBox = document.getElementById('jfCheckResultBox');

    let baseList = cachedJellyfinMedia.all;
    if (currentJellyfinFilter === 'movies') baseList = cachedJellyfinMedia.movies;
    if (currentJellyfinFilter === 'series') baseList = cachedJellyfinMedia.series;

    if (!q) {
        if (resultBox) {
            resultBox.style.display = 'none';
            resultBox.innerHTML = '';
        }
        renderJellyfinGrid(baseList);
        return;
    }

    // Filter in cached library across name, original title, and series name
    const matched = baseList.filter(m => {
        const name = (m.Name || '').toLowerCase();
        const orig = (m.OriginalTitle || '').toLowerCase();
        const sName = (m.SeriesName || '').toLowerCase();
        return name.includes(q) || orig.includes(q) || sName.includes(q);
    });

    // Also update library collection grid below in real-time
    renderJellyfinGrid(matched);

    if (resultBox) {
        resultBox.style.display = 'block';

        if (matched.length > 0) {
            const seriesMatches = matched.filter(m => m.Type === 'Series');
            const movieMatches = matched.filter(m => m.Type !== 'Series');
            let breakdownText = [];
            if (movieMatches.length > 0) breakdownText.push(`${movieMatches.length} ${movieMatches.length === 1 ? 'movie' : 'movies'}`);
            if (seriesMatches.length > 0) breakdownText.push(`${seriesMatches.length} ${seriesMatches.length === 1 ? 'TV show' : 'TV shows'}`);

            resultBox.innerHTML = `
                <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;">
                    <div style="color: var(--accent-emerald); font-weight: 600; display: flex; align-items: center; gap: 6px; font-size: 12.5px;">
                        <svg class="tabler-icon text-emerald" style="width:16px;height:16px;" viewBox="0 0 24 24"><path d="M5 12l5 5l10 -10"/></svg>
                        <span>Found ${matched.length} matching item${matched.length > 1 ? 's' : ''} in your Jellyfin Library (${breakdownText.join(', ')})</span>
                    </div>
                    <a href="https://movie.pallabdev.in" target="_blank" rel="noopener noreferrer" class="btn-primary-action" style="padding: 4px 10px; font-size: 11px; display: inline-flex; align-items: center; gap: 4px; text-decoration: none;">
                        <svg class="tabler-icon" viewBox="0 0 24 24" style="width:12px;height:12px;"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
                        Open Jellyfin
                    </a>
                </div>
            `;
        } else {
            resultBox.innerHTML = `
                <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px;">
                    <div>
                        <div style="color: var(--text-secondary); display: flex; align-items: center; gap: 6px; font-size: 12.5px;">
                            <svg class="tabler-icon text-blue" style="width:16px;height:16px;" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><line x1="12" y1="8" x2="12.01" y2="8"/><polyline points="11 12 12 12 12 16 13 16"/></svg>
                            <span><strong>"${escapeHtml(q)}"</strong> is not in your Jellyfin Library.</span>
                        </div>
                        <p style="font-size: 11.5px; color: var(--text-muted); margin-top: 3px; margin-bottom: 0;">You can discover & download this title directly using AI Copilot.</p>
                    </div>
                    <button class="btn-primary-action" onclick="askCopilotRelease('${escapeHtml(q).replace(/'/g, "\\'")}', '')" style="padding: 5px 12px; font-size: 11.5px; display: inline-flex; align-items: center; gap: 5px;">
                        <svg class="tabler-icon" viewBox="0 0 24 24" style="width:13px;height:13px;"><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2 -2v-2"/><path d="M7 11l5 5l5 -5"/><path d="M12 4l0 12"/></svg>
                        Download with AI
                    </button>
                </div>
            `;
        }
    }
}

function checkJellyfinItem(btnEl = null) {
    const input = document.getElementById('jfCheckInput');
    if (!input) return;
    return withButtonLoading(btnEl, 'Checking...', () => performJellyfinLookup(input.value), { lockKey: 'jf-check-item' });
}

// ==========================================================================
// TELEGRAM BOT & 2FA
// ==========================================================================
async function checkBotStatus() {
    try {
        const res = await fetch('/api/bot/status', { credentials: 'include' });
        const data = await res.json();

        const dot = document.getElementById('headerBotDot');
        const label = document.getElementById('headerBotStatusText');
        const centerDot = document.getElementById('botCenterStatusDot');
        const centerDetail = document.getElementById('botCenterStatusDetail');
        const wizardArea = document.getElementById('botAuthWizardArea');

        if (data.connected) {
            if (dot) dot.className = 'status-dot online';
            if (label) { label.textContent = 'Connected'; label.style.color = 'var(--accent-emerald)'; }
            if (centerDot) centerDot.className = 'status-dot online';
            if (centerDetail) centerDetail.innerHTML = '<span style="color:var(--accent-emerald); font-weight:600;">Active & Connected</span> (MTProto Client)';
            if (wizardArea) { wizardArea.style.display = 'none'; wizardArea.innerHTML = ''; }
        } else if (data.auth && data.auth.step && data.auth.step !== 'idle' && data.auth.step !== 'done') {
            if (dot) dot.className = 'status-dot connecting';
            if (label) { label.textContent = `Auth: ${data.auth.step}`; label.style.color = 'var(--accent-amber)'; }
            if (centerDot) centerDot.className = 'status-dot connecting';
            if (centerDetail) centerDetail.innerHTML = `<span style="color:var(--accent-amber); font-weight:600;">Authenticating... (${data.auth.step})</span>`;
            renderBotAuthStep(data.auth);
        } else if (data.connecting) {
            if (dot) dot.className = 'status-dot connecting';
            if (label) { label.textContent = 'Connecting...'; label.style.color = 'var(--accent-amber)'; }
            if (centerDot) centerDot.className = 'status-dot connecting';
            if (centerDetail) centerDetail.innerHTML = '<span style="color:var(--accent-amber);">Connecting to Telegram...</span>';
            if (wizardArea) { wizardArea.style.display = 'none'; }
        } else {
            if (dot) dot.className = 'status-dot offline';
            if (label) { label.textContent = 'Disconnected'; label.style.color = 'var(--accent-rose)'; }
            if (centerDot) centerDot.className = 'status-dot offline';
            if (centerDetail) centerDetail.innerHTML = '<span style="color:var(--accent-rose);">Disconnected. Click Reconnect to link session.</span>';
            if (wizardArea) { wizardArea.style.display = 'none'; }
        }
    } catch {}
}

function renderBotAuthStep(auth) {
    const wizardArea = document.getElementById('botAuthWizardArea');
    if (!wizardArea) return;

    wizardArea.style.display = 'block';
    const step = auth.step;

    if (step === 'need_phone') {
        wizardArea.innerHTML = `
            <div class="auth-wizard-card">
                <h3>Phone Number</h3>
                <p style="font-size: 12px; color: var(--text-secondary);">Enter international format (+1234567890)</p>
                <div style="display: flex; gap: 8px; margin-top: 8px;">
                    <input type="text" id="botPhoneInput" class="form-input" placeholder="+1234567890" style="flex: 1;" onkeydown="if(event.key==='Enter') submitBotPhone()">
                    <button class="btn-primary-action" onclick="submitBotPhone()">Next</button>
                </div>
            </div>
        `;
        setTimeout(() => document.getElementById('botPhoneInput')?.focus(), 100);
    } else if (step === 'need_code') {
        wizardArea.innerHTML = `
            <div class="auth-wizard-card">
                <h3>Telegram Code</h3>
                <p style="font-size: 12px; color: var(--text-secondary);">Enter the verification code received on your Telegram app</p>
                <div style="display: flex; gap: 8px; margin-top: 8px;">
                    <input type="text" id="botCodeInput" class="form-input" placeholder="12345" style="flex: 1;" onkeydown="if(event.key==='Enter') submitBotCode()">
                    <button class="btn-primary-action" onclick="submitBotCode()">Verify</button>
                </div>
            </div>
        `;
        setTimeout(() => document.getElementById('botCodeInput')?.focus(), 100);
    } else if (step === 'need_password') {
        wizardArea.innerHTML = `
            <div class="auth-wizard-card">
                <h3>2FA Cloud Password</h3>
                <p style="font-size: 12px; color: var(--text-secondary);">Enter your Telegram Two-Step Verification cloud password</p>
                <div style="display: flex; gap: 8px; margin-top: 8px;">
                    <input type="password" id="botPasswordInput" class="form-input" placeholder="Password" style="flex: 1;" onkeydown="if(event.key==='Enter') submitBotPassword()">
                    <button class="btn-primary-action" onclick="submitBotPassword()">Sign In</button>
                </div>
            </div>
        `;
        setTimeout(() => document.getElementById('botPasswordInput')?.focus(), 100);
    } else if (step === 'authenticating') {
        wizardArea.innerHTML = `
            <div class="auth-wizard-card">
                <h3 style="color: var(--accent-amber);">Authenticating...</h3>
                <p style="font-size: 12px; color: var(--text-secondary); margin-top: 4px;">Communicating with Telegram servers...</p>
            </div>
        `;
    } else if (step === 'error') {
        wizardArea.innerHTML = `
            <div class="auth-wizard-card" style="border: 1px solid var(--accent-rose);">
                <h3 style="color: var(--accent-rose);">Authentication Error</h3>
                <p style="font-size: 12px; color: var(--text-secondary); margin-top: 4px;">${escapeHtml(auth.error || 'Connection or authentication failed')}</p>
                <div style="margin-top: 10px;">
                    <button class="btn-primary-action" onclick="startBotReconnect()">Retry Reconnect</button>
                </div>
            </div>
        `;
    }
}

async function startBotReconnect() {
    showToast('Starting bot reconnect...', 'info');
    try {
        const res = await fetch('/api/bot/reconnect', { method: 'POST', credentials: 'include' });
        const data = await res.json();
        if (data.connected || (data.success && data.message === 'Already connected')) {
            showToast('Telegram Bot connected successfully!', 'success');
        } else if (data.error) {
            showToast(data.error, 'error');
        } else {
            showToast('Connecting to Telegram...', 'info');
        }
        await checkBotStatus();

        // Rapid polling for 15 seconds to catch connection / auth updates smoothly
        let count = 0;
        const poller = setInterval(async () => {
            count++;
            await checkBotStatus();
            if (count >= 10) clearInterval(poller);
        }, 1500);
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function submitBotPhone() {
    const input = document.getElementById('botPhoneInput');
    if (!input || !input.value.trim()) return;
    try {
        const res = await fetch('/api/bot/auth/phone', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ phone: input.value.trim() })
        });
        const data = await res.json();
        if (data.error) showToast(data.error, 'error');
        await checkBotStatus();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function submitBotCode() {
    const input = document.getElementById('botCodeInput');
    if (!input || !input.value.trim()) return;
    try {
        const res = await fetch('/api/bot/auth/code', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ code: input.value.trim() })
        });
        const data = await res.json();
        if (data.error) showToast(data.error, 'error');
        await checkBotStatus();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function submitBotPassword() {
    const input = document.getElementById('botPasswordInput');
    if (!input || !input.value.trim()) return;
    try {
        const res = await fetch('/api/bot/auth/password', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ password: input.value.trim() })
        });
        const data = await res.json();
        if (data.error) showToast(data.error, 'error');
        await checkBotStatus();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

// ==========================================================================
// ADMIN USER MANAGEMENT
// ==========================================================================
let adminUsersList = [];

async function loadAdminUsers(btnEl = null) {
    const tableBody = document.getElementById('adminUsersTableBody');
    if (!tableBody) return;

    return withButtonLoading(btnEl, 'Loading...', async () => {
        try {
            const data = await safeApiFetch('/api/admin/users');
            if (!data.users) {
                throw new Error(data.error || 'Failed to fetch user list');
            }
            adminUsersList = data.users;
            if (adminUsersList.length === 0) {
                tableBody.innerHTML = `<tr><td colspan="5" style="text-align:center; color: var(--text-muted); padding: 24px;">No registered users found</td></tr>`;
                return;
            }

            tableBody.innerHTML = adminUsersList.map(u => {
                const isSelf = u.id === state.user.id;
                const roleBadgeClass = u.role === 'admin' ? 'best' : u.role === 'mod' ? 'quality' : 'source';
                const roleLabel = u.role === 'admin' ? 'Admin' : u.role === 'mod' ? 'Mod' : 'User';

                return `
                <tr>
                    <td style="font-weight: 600; color: #fff;">
                        <div style="display: flex; align-items: center; gap: 8px;">
                            <div class="user-avatar" style="width: 26px; height: 26px; font-size: 11px; flex-shrink: 0;">${escapeHtml((u.name || 'U').charAt(0).toUpperCase())}</div>
                            <span>${escapeHtml(u.name)}</span>
                            ${isSelf ? '<span class="chip" style="font-size: 9px; padding: 0 4px; background: rgba(56,139,253,0.15); color: #58a6ff;">You</span>' : ''}
                        </div>
                    </td>
                    <td style="color: var(--text-secondary); font-size: 12.5px;">${escapeHtml(u.email)}</td>
                    <td><span class="chip ${roleBadgeClass}" style="font-weight: 600; font-size: 11px;">${roleLabel}</span></td>
                    <td style="color: var(--text-muted); font-size: 11.5px;">${new Date(u.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}</td>
                    <td style="text-align: right;">
                        <div style="display: inline-flex; gap: 6px; align-items: center; justify-content: flex-end;">
                            <button class="btn-header" style="padding: 3px 8px; font-size: 11px; display: inline-flex; align-items: center; gap: 4px;" onclick="openEditUserModal(${u.id})">
                                <svg class="tabler-icon" viewBox="0 0 24 24" style="width: 12px; height: 12px;"><path d="M4 20h4l10.5 -10.5a2.828 2.828 0 1 0 -4 -4l-10.5 10.5v4"/><path d="M13.5 6.5l4 4"/></svg>
                                Edit
                            </button>
                            ${!isSelf ? `
                            <button class="btn-header" style="color: var(--accent-rose); padding: 3px 8px; font-size: 11px; display: inline-flex; align-items: center; gap: 4px;" onclick="deleteAdminUser(${u.id}, this)">
                                <svg class="tabler-icon" viewBox="0 0 24 24" style="width: 12px; height: 12px;"><path d="M4 7l16 0"/><path d="M10 11l0 6"/><path d="M14 11l0 6"/><path d="M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2 -2l1 -12"/><path d="M9 7v-3a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v3"/></svg>
                                Delete
                            </button>
                            ` : ''}
                        </div>
                    </td>
                </tr>
                `;
            }).join('');
        } catch (err) {
            tableBody.innerHTML = `<tr><td colspan="5" style="text-align:center; color: var(--accent-rose); padding: 20px;">Failed to load users: ${escapeHtml(err.message)}</td></tr>`;
        }
    }, { lockKey: 'admin-load-users' });
}

async function openEditUserModal(userId) {
    let user = adminUsersList.find(u => String(u.id) === String(userId));
    if (!user) {
        const data = await safeApiFetch('/api/admin/users');
        if (data.users) {
            adminUsersList = data.users;
            user = adminUsersList.find(u => String(u.id) === String(userId));
        }
    }
    if (!user) {
        showToast('User not found', 'error');
        return;
    }

    const existing = document.getElementById('editUserModalBackdrop');
    if (existing) existing.remove();

    const backdrop = document.createElement('div');
    backdrop.id = 'editUserModalBackdrop';
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
        <div class="modal-card" style="max-width: 440px;" role="dialog" aria-modal="true">
            <div class="modal-header">
                <div class="modal-header-icon" style="background: rgba(56, 139, 253, 0.15); color: #58a6ff;">
                    <svg class="tabler-icon" viewBox="0 0 24 24"><path d="M9 7m-4 0a4 4 0 1 0 8 0a4 4 0 1 0 -8 0"/><path d="M3 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/><path d="M21 21v-2a4 4 0 0 0 -3 -3.85"/></svg>
                </div>
                <div>
                    <h3 class="modal-title" style="font-size: 16px;">Edit User Account</h3>
                    <p class="modal-subtitle" style="font-size: 12px; color: var(--text-secondary); margin-top: 2px;">Managing ${escapeHtml(user.email)}</p>
                </div>
            </div>
            <form id="dynamicEditUserForm" onsubmit="saveEditUser(event, ${user.id})">
                <div class="modal-body" style="display: flex; flex-direction: column; gap: 14px; padding: 16px 0;">
                    <div class="form-group">
                        <label class="form-label" style="font-size: 12px; color: var(--text-secondary); margin-bottom: 4px; display: block;">Full Name</label>
                        <input type="text" id="editUserNameInput" class="form-input" required value="${escapeHtml(user.name || '')}" placeholder="Full Name">
                    </div>
                    <div class="form-group">
                        <label class="form-label" style="font-size: 12px; color: var(--text-secondary); margin-bottom: 4px; display: block;">Email Address</label>
                        <input type="email" id="editUserEmailInput" class="form-input" required value="${escapeHtml(user.email || '')}" placeholder="user@example.com">
                    </div>
                    <div class="form-group">
                        <label class="form-label" style="font-size: 12px; color: var(--text-secondary); margin-bottom: 4px; display: block;">Role</label>
                        <select id="editUserRoleInput" class="form-input" style="background: var(--bg-input);">
                            <option value="user" ${user.role === 'user' ? 'selected' : ''}>User (Jellyfin Library Only)</option>
                            <option value="mod" ${user.role === 'mod' ? 'selected' : ''}>Mod (Full Access except Users)</option>
                            <option value="admin" ${user.role === 'admin' ? 'selected' : ''}>Admin (Full Access + Users)</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label class="form-label" style="font-size: 12px; color: var(--text-secondary); margin-bottom: 4px; display: block;">New Password</label>
                        <input type="password" id="editUserPasswordInput" class="form-input" placeholder="Leave empty to keep current password" autocomplete="new-password">
                        <span style="font-size: 11px; color: var(--text-muted); margin-top: 4px; display: block;">Leave blank if you do not want to change the password.</span>
                    </div>
                </div>
                <div class="modal-actions" style="display: flex; gap: 10px; justify-content: flex-end; margin-top: 10px;">
                    <button type="button" class="btn-cancel" onclick="document.getElementById('editUserModalBackdrop')?.remove()">Cancel</button>
                    <button type="submit" id="btnSaveEditUser" class="btn-primary-action">Save Changes</button>
                </div>
            </form>
        </div>
    `;
    document.body.appendChild(backdrop);
    requestAnimationFrame(() => {
        backdrop.classList.add('active');
        document.getElementById('editUserNameInput')?.focus();
    });

    const handleKey = (e) => {
        if (e.key === 'Escape') {
            backdrop.remove();
            window.removeEventListener('keydown', handleKey);
        }
    };
    window.addEventListener('keydown', handleKey);

    backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) {
            backdrop.remove();
            window.removeEventListener('keydown', handleKey);
        }
    });
}

function closeEditUserModal() {
    const modal = document.getElementById('editUserModalBackdrop');
    if (modal) modal.remove();
}

async function saveEditUser(e, userId) {
    if (e && e.preventDefault) e.preventDefault();
    const id = userId || document.getElementById('editUserId')?.value;
    const name = document.getElementById('editUserNameInput')?.value.trim();
    const email = document.getElementById('editUserEmailInput')?.value.trim();
    const role = document.getElementById('editUserRoleInput')?.value;
    const password = document.getElementById('editUserPasswordInput')?.value.trim();

    if (!id || !name || !email || !role) {
        showToast('Name, email, and role are required', 'error');
        return;
    }

    const saveBtn = document.getElementById('btnSaveEditUser');
    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = 'Saving...';
    }

    try {
        const payload = { name, email, role };
        if (password) payload.password = password;

        const data = await safeApiFetch(`/api/admin/users/${id}`, {
            method: 'PUT',
            body: JSON.stringify(payload)
        });
        if (data.success) {
            showToast('User updated successfully', 'success');
            document.getElementById('editUserModalBackdrop')?.remove();
            loadAdminUsers();
            if (Number(id) === state.user.id) {
                state.user.name = name;
                state.user.email = email;
                state.user.role = role;
                document.querySelectorAll('.user-name').forEach(el => el.textContent = name);
            }
        } else {
            showToast(data.error || 'Failed to update user', 'error');
        }
    } catch (err) {
        showToast(err.message, 'error');
    } finally {
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.textContent = 'Save Changes';
        }
    }
}

window.openEditUserModal = openEditUserModal;
window.closeEditUserModal = closeEditUserModal;
window.saveEditUser = saveEditUser;

async function addAdminUser(btnEl = null) {
    const name = document.getElementById('adminNewName')?.value.trim();
    const email = document.getElementById('adminNewEmail')?.value.trim();
    const password = document.getElementById('adminNewPass')?.value.trim();
    const role = document.getElementById('adminNewRole')?.value || 'user';

    if (!name || !email || !password) {
        showToast('Please fill all fields', 'error');
        return;
    }

    return withButtonLoading(btnEl, 'Creating...', async () => {
        try {
            const data = await safeApiFetch('/api/admin/users', {
                method: 'POST',
                body: JSON.stringify({ name, email, password, role })
            });
            if (data.success) {
                showToast(`User ${name} created (${role})`, 'success');
                document.getElementById('adminNewName').value = '';
                document.getElementById('adminNewEmail').value = '';
                document.getElementById('adminNewPass').value = '';
                await loadAdminUsers();
            } else {
                showToast(data.error || 'Failed to add user', 'error');
            }
        } catch (err) {
            showToast(err.message, 'error');
        }
    }, { lockKey: 'admin-add-user' });
}

async function deleteAdminUser(id, btnEl = null) {
    return withButtonLoading(btnEl, 'Deleting...', async () => {
        const confirmed = await showConfirmModal({
            title: 'Delete User Account',
            message: 'Are you sure you want to permanently delete this user?',
            confirmText: 'Delete User',
            type: 'danger'
        });
        if (!confirmed) return;
        try {
            const data = await safeApiFetch(`/api/admin/users/${id}`, {
                method: 'DELETE'
            });
            if (data.success) {
                showToast('User deleted', 'success');
                await loadAdminUsers();
            } else {
                showToast(data.error || 'Failed to delete user', 'error');
            }
        } catch (err) {
            showToast(err.message || 'Failed to delete user', 'error');
        }
    }, { lockKey: `admin-del-user-${id}` });
}

// ─── ADMIN SCRAPER SOURCES MANAGEMENT ───
let adminSourcesList = [];

function switchAdminSubTab(tab) {
    const isUsers = tab !== 'sources';
    document.getElementById('adminTabUsers')?.classList.toggle('active', isUsers);
    document.getElementById('adminTabSources')?.classList.toggle('active', !isUsers);

    const secUsers = document.getElementById('adminSectionUsers');
    const secSources = document.getElementById('adminSectionSources');
    if (secUsers) secUsers.style.display = isUsers ? 'block' : 'none';
    if (secSources) secSources.style.display = isUsers ? 'none' : 'block';

    if (!isUsers) {
        loadAdminSources();
    } else {
        loadAdminUsers();
    }
}

async function loadAdminSources(btnEl = null) {
    const tableBody = document.getElementById('adminSourcesTableBody');
    const countBadge = document.getElementById('adminSourcesCountBadge');
    if (!tableBody) return;

    return withButtonLoading(btnEl, 'Loading...', async () => {
        try {
            const res = await fetch('/api/admin/sources', { credentials: 'include' });
            const data = await res.json();
            adminSourcesList = data.sources || [];
            if (countBadge) countBadge.textContent = adminSourcesList.length;

            if (adminSourcesList.length === 0) {
                tableBody.innerHTML = `<tr><td colspan="7" style="text-align:center; color: var(--text-muted); padding: 24px;">No scraper sources configured</td></tr>`;
                return;
            }

            tableBody.innerHTML = adminSourcesList.map(s => {
                const isEnabled = Boolean(s.enabled);
                const typeLabel = s.type === 'hdhub4u' ? 'HDHub4u Mirror' : (s.type === 'modlist' ? 'Modlist Directory' : (s.type === 'vegamovies' ? 'Vegamovies Mirror' : 'Custom'));
                const typeChipClass = s.type === 'hdhub4u' ? 'quality' : (s.type === 'modlist' ? 'best' : (s.type === 'vegamovies' ? 'source' : ''));

                return `
                <tr>
                    <td style="width: 50px; text-align: center;">
                        <label class="toggle-switch">
                            <input type="checkbox" ${isEnabled ? 'checked' : ''} onchange="handleSourceToggleChange(this, ${s.id})">
                            <span class="toggle-slider"></span>
                        </label>
                    </td>
                    <td style="font-weight: 600; color: #fff; font-size: 13px; width: 60px;">#${s.priority || 1}</td>
                    <td style="font-weight: 600; color: #fff; white-space: nowrap;">
                        <div style="display: flex; align-items: center; gap: 8px;">
                            <span>${escapeHtml(s.name)}</span>
                            <span class="chip source-disabled-badge" style="display: ${isEnabled ? 'none' : 'inline-block'}; font-size: 9px; padding: 0 4px; background: rgba(239,68,68,0.15); color: #ef4444;">Disabled</span>
                        </div>
                    </td>
                    <td style="white-space: nowrap;"><span class="chip ${typeChipClass}" style="font-weight: 600; font-size: 11px; white-space: nowrap;">${typeLabel}</span></td>
                    <td style="white-space: nowrap;">
                        <a href="${escapeHtml(s.baseUrl)}" target="_blank" rel="noopener noreferrer" style="color: var(--accent-cyan); text-decoration: none; font-size: 12px; display: inline-flex; align-items: center; gap: 4px;">
                            ${escapeHtml(s.baseUrl)}
                            <svg class="tabler-icon" viewBox="0 0 24 24" style="width: 11px; height: 11px;"><path d="M12 6h-6a2 2 0 0 0 -2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2 -2v-6"/><path d="M11 13l9 -9"/><path d="M15 4h5v5"/></svg>
                        </a>
                    </td>
                    <td style="white-space: nowrap;">
                        <span id="sourcePingBadge_${s.id}" class="chip" style="font-size: 11px; background: rgba(255,255,255,0.06); color: var(--text-muted); white-space: nowrap;">
                            Ready to test
                        </span>
                    </td>
                    <td style="text-align: right; white-space: nowrap;">
                        <div style="display: inline-flex; gap: 6px; align-items: center; justify-content: flex-end;">
                            <button class="btn-header" style="padding: 3px 8px; font-size: 11px; display: inline-flex; align-items: center; gap: 4px;" onclick="testAdminSource('${escapeHtml(s.baseUrl).replace(/'/g, "\\'")}', '${s.type}', this, 'sourcePingBadge_${s.id}')">
                                <svg class="tabler-icon" viewBox="0 0 24 24" style="width: 12px; height: 12px;"><path d="M12 18l.01 0"/><path d="M9.172 15.172a4 4 0 0 1 5.656 0"/><path d="M6.343 12.343a8 8 0 0 1 11.314 0"/><path d="M3.515 9.515c4.686 -4.687 12.284 -4.687 17 0"/></svg>
                                Ping
                            </button>
                            <button class="btn-header" style="padding: 3px 8px; font-size: 11px; display: inline-flex; align-items: center; gap: 4px;" onclick="openEditSourceModal(${s.id})">
                                <svg class="tabler-icon" viewBox="0 0 24 24" style="width: 12px; height: 12px;"><path d="M4 20h4l10.5 -10.5a2.828 2.828 0 1 0 -4 -4l-10.5 10.5v4"/><path d="M13.5 6.5l4 4"/></svg>
                                Edit
                            </button>
                            <button class="btn-header" style="color: var(--accent-rose); padding: 3px 8px; font-size: 11px; display: inline-flex; align-items: center; gap: 4px;" onclick="deleteAdminSource(${s.id}, this)">
                                <svg class="tabler-icon" viewBox="0 0 24 24" style="width: 12px; height: 12px;"><path d="M4 7l16 0"/><path d="M10 11l0 6"/><path d="M14 11l0 6"/><path d="M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2 -2l1 -12"/><path d="M9 7v-3a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v3"/></svg>
                                Delete
                            </button>
                        </div>
                    </td>
                </tr>
                `;
            }).join('');
        } catch (err) {
            tableBody.innerHTML = `<tr><td colspan="7" style="text-align:center; color: var(--accent-rose); padding: 20px;">Failed to load sources: ${escapeHtml(err.message)}</td></tr>`;
        }
    }, { lockKey: 'admin-load-sources' });
}

async function handleSourceToggleChange(inputEl, id) {
    const isChecked = inputEl.checked;
    try {
        const res = await fetch(`/api/admin/sources/toggle/${id}`, {
            method: 'POST',
            credentials: 'include'
        });
        const data = await res.json();
        if (data.success) {
            showToast(`Source ${data.source?.enabled ? 'enabled' : 'disabled'}`, 'info');
            const item = adminSourcesList.find(s => s.id === id);
            if (item) item.enabled = data.source?.enabled;
            const row = inputEl.closest('tr');
            if (row) {
                const disabledBadge = row.querySelector('.source-disabled-badge');
                if (disabledBadge) {
                    disabledBadge.style.display = data.source?.enabled ? 'none' : 'inline-block';
                }
            }
        } else {
            inputEl.checked = !isChecked;
            showToast(data.error || 'Failed to toggle source', 'error');
        }
    } catch (err) {
        inputEl.checked = !isChecked;
        showToast(err.message, 'error');
    }
}

async function testAdminSource(url, type, btnEl, badgeId) {
    const badge = document.getElementById(badgeId);
    return withButtonLoading(btnEl, 'Pinging...', async () => {
        if (badge) {
            badge.innerHTML = `${tablerIcon('loader', 11, 'spin')} Testing...`;
            badge.style.background = `rgba(255,255,255,0.08)`;
            badge.style.color = `var(--text-muted)`;
        }

        try {
            const res = await fetch('/api/admin/sources/test', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ url, type })
            });
            const data = await res.json();
            if (badge) {
                const isOnline = Boolean(data.ok === true || data.success === true || data.status === 'online' || data.status === 'ok' || (data.statusCode >= 200 && data.statusCode < 400));
                const latency = data.latencyMs ?? data.latency_ms ?? 0;
                if (isOnline) {
                    const color = latency < 800 ? '#10b981' : (latency < 2500 ? '#f59e0b' : '#38bdf8');
                    badge.style.background = `rgba(16, 185, 129, 0.15)`;
                    badge.style.color = color;
                    badge.style.border = `1px solid rgba(16, 185, 129, 0.3)`;
                    badge.innerHTML = `${tablerIcon('check', 12)} Online ${latency}ms`;
                } else {
                    badge.style.background = `rgba(239, 68, 68, 0.15)`;
                    badge.style.color = '#ef4444';
                    badge.style.border = `1px solid rgba(239, 68, 68, 0.3)`;
                    badge.innerHTML = `${tablerIcon('x', 12)} Offline (${escapeHtml(data.message || 'Error')})`;
                }
            }
        } catch (err) {
            if (badge) {
                badge.style.background = `rgba(239, 68, 68, 0.15)`;
                badge.style.color = '#ef4444';
                badge.innerHTML = `${tablerIcon('x', 12)} Failed (${escapeHtml(err.message)})`;
            }
        }
    }, { lockKey: `test-source-${badgeId}` });
}

async function testNewAdminSource() {
    const url = document.getElementById('adminNewSourceUrl')?.value?.trim();
    const type = document.getElementById('adminNewSourceType')?.value;
    const resultBox = document.getElementById('newSourceTestResult');
    const btn = document.getElementById('btnTestNewSource');
    if (!url) {
        showToast('Please enter a Base URL to test', 'error');
        return;
    }

    return withButtonLoading(btn, 'Testing...', async () => {
        if (resultBox) {
            resultBox.style.display = 'block';
            resultBox.style.background = 'rgba(56, 139, 253, 0.1)';
            resultBox.style.color = '#58a6ff';
            resultBox.innerHTML = `<span style="display:inline-flex;align-items:center;gap:6px;">${tablerIcon('loader', 12, 'spin')} Testing connection to mirror...</span>`;
        }

        try {
            const res = await fetch('/api/admin/sources/test', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ url, type })
            });
            const data = await res.json();
            if (resultBox) {
                const isOnline = Boolean(data.ok === true || data.success === true || data.status === 'online' || data.status === 'ok' || (data.statusCode >= 200 && data.statusCode < 400));
                const latency = data.latencyMs ?? data.latency_ms ?? 0;
                if (isOnline) {
                    resultBox.style.background = 'rgba(16, 185, 129, 0.15)';
                    resultBox.style.color = '#10b981';
                    resultBox.innerHTML = `<span style="display:inline-flex;align-items:center;gap:6px;">${tablerIcon('check', 13)} Connection Successful! Latency: ${latency}ms ${data.finalUrl ? `· Active Mirror: ${escapeHtml(data.finalUrl)}` : ''}</span>`;
                } else {
                    resultBox.style.background = 'rgba(239, 68, 68, 0.15)';
                    resultBox.style.color = '#ef4444';
                    resultBox.innerHTML = `<span style="display:inline-flex;align-items:center;gap:6px;">${tablerIcon('x', 13)} Test Failed: ${escapeHtml(data.message || 'Could not connect to target source mirror')}</span>`;
                }
            }
        } catch (err) {
            if (resultBox) {
                resultBox.style.background = 'rgba(239, 68, 68, 0.15)';
                resultBox.style.color = '#ef4444';
                resultBox.innerHTML = `<span style="display:inline-flex;align-items:center;gap:6px;">${tablerIcon('x', 13)} Error: ${escapeHtml(err.message)}</span>`;
            }
        }
    }, { lockKey: 'test-new-source' });
}

async function addAdminSource(btnEl = null) {
    const name = document.getElementById('adminNewSourceName')?.value?.trim();
    const type = document.getElementById('adminNewSourceType')?.value;
    const baseUrl = document.getElementById('adminNewSourceUrl')?.value?.trim();
    const priority = parseInt(document.getElementById('adminNewSourcePriority')?.value || '1', 10);

    if (!name || !baseUrl) {
        showToast('Source name and base URL are required', 'error');
        return;
    }

    return withButtonLoading(btnEl, 'Adding...', async () => {
        try {
            const res = await fetch('/api/admin/sources', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ name, type, baseUrl, priority, enabled: true })
            });
            const data = await res.json();
            if (data.success) {
                showToast('Scraper source added successfully', 'success');
                document.getElementById('adminNewSourceName').value = '';
                document.getElementById('adminNewSourceUrl').value = '';
                const resultBox = document.getElementById('newSourceTestResult');
                if (resultBox) resultBox.style.display = 'none';
                await loadAdminSources();
            } else {
                showToast(data.error || 'Failed to add scraper source', 'error');
            }
        } catch (err) {
            showToast(err.message, 'error');
        }
    }, { lockKey: 'admin-add-source' });
}

async function toggleAdminSource(id) {
    try {
        const res = await fetch(`/api/admin/sources/toggle/${id}`, {
            method: 'POST',
            credentials: 'include'
        });
        const data = await res.json();
        if (data.success) {
            showToast(`Source ${data.source?.enabled ? 'enabled' : 'disabled'}`, 'info');
            loadAdminSources();
        } else {
            showToast(data.error || 'Failed to toggle source', 'error');
        }
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function deleteAdminSource(id, btnEl = null) {
    return withButtonLoading(btnEl, 'Deleting...', async () => {
        const confirmed = await showConfirmModal({
            title: 'Delete Scraper Source',
            message: 'Are you sure you want to delete this scraper source from the pipeline?',
            confirmText: 'Delete Source',
            type: 'danger'
        });
        if (!confirmed) return;

        try {
            const res = await fetch(`/api/admin/sources/${id}`, {
                method: 'DELETE',
                credentials: 'include'
            });
            const data = await res.json();
            if (data.success) {
                showToast('Scraper source deleted', 'success');
                await loadAdminSources();
            } else {
                showToast(data.error || 'Failed to delete source', 'error');
            }
        } catch (err) {
            showToast(err.message, 'error');
        }
    }, { lockKey: `admin-del-source-${id}` });
}

// ==========================================================================
// ADMIN PHYSICAL LIBRARY CLEANUP, MOD SHARE LINKS & 10s CANCELLATION TIMER
// ==========================================================================
let adminSharesList = [];
let adminPendingDeletions = [];
let adminPhysicalLibraryItems = [];
let adminDeletionHistory = [];
let cleanupTypeFilter = 'all';
const selectedCleanupPaths = new Set();
const selectedPendingRequestIds = new Set();
const activeScheduledBatchesMap = new Map();
let deletionCountdownTickTimer = null;

function renderCleanupImgFallback(imgEl) {
    if (!imgEl) return;
    imgEl.style.display = 'none';
    if (imgEl.nextElementSibling) {
        imgEl.nextElementSibling.style.display = 'flex';
    }
}

function renderCleanupPosterMarkup(posterUrl, title, small = false) {
    const iconSize = small ? 20 : 32;
    const fontSize = small ? 9.5 : 12;
    const fallback = `<div class="cleanup-thumb-fallback" style="${posterUrl ? 'display:none;' : ''}"><svg class="tabler-icon" style="width:${iconSize}px;height:${iconSize}px;" viewBox="0 0 24 24"><path d="M4 4m0 2a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2z"/><path d="M8 4l0 16"/><path d="M16 4l0 16"/><path d="M4 12l16 0"/></svg>${small ? '' : `<span style="font-size:${fontSize}px;font-weight:600;line-height:1.3;">${escapeHtml(title)}</span>`}</div>`;
    if (!posterUrl) return fallback;
    return `<img src="${escapeHtml(posterUrl)}" alt="${escapeHtml(title)}" loading="lazy" onerror="renderCleanupImgFallback(this)">${fallback}`;
}

function formatBytesHuman(bytes) {
    const n = Number(bytes || 0);
    if (!n || n <= 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    let idx = 0;
    let val = n;
    while (val >= 1024 && idx < units.length - 1) {
        val /= 1024;
        idx++;
    }
    return `${val.toFixed(2)} ${units[idx]}`;
}

function showPhysicalDeletionConfirmModal({
    title = 'Confirm Permanent Disk Deletion',
    subtitle = 'This will permanently delete the entire Movie/TV Show folder from disk storage and refresh Jellyfin.',
    confirmLabel = 'Confirm & Start 10s Timer',
    items = []
} = {}) {
    return new Promise((resolve) => {
        const existing = document.getElementById('appPhysicalDeleteModal');
        if (existing) existing.remove();

        const totalBytes = items.reduce((s, it) => s + Number(it.sizeBytes || 0), 0);
        const rowsHtml = items.map(it => `
            <div class="lib-del-confirm-item">
                <div>
                    <div style="font-weight: 600; color: #fff;">${escapeHtml(it.title)}</div>
                    <div style="font-family: monospace; font-size: 11px; color: var(--text-muted); margin-top: 2px;">${escapeHtml(it.physicalPath || 'Unknown path')}</div>
                </div>
                <div style="text-align: right; white-space: nowrap;">
                    <span class="chip ${it.mediaType === 'series' ? 'best' : 'quality'}" style="font-size: 10px;">${it.mediaType === 'series' ? 'TV Show' : 'Movie'}</span>
                    <div style="font-size: 11px; color: var(--text-secondary); margin-top: 3px;">${escapeHtml(it.sizeStr || formatBytesHuman(it.sizeBytes))}</div>
                </div>
            </div>
        `).join('');

        const backdrop = document.createElement('div');
        backdrop.id = 'appPhysicalDeleteModal';
        backdrop.className = 'modal-backdrop';
        backdrop.innerHTML = `
            <div class="modal-card" style="max-width: 540px;" role="dialog" aria-modal="true">
                <div class="modal-icon-badge danger">
                    <svg class="tabler-icon" style="width:22px;height:22px;" viewBox="0 0 24 24"><path d="M4 7l16 0"/><path d="M10 11l0 6"/><path d="M14 11l0 6"/><path d="M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2 -2l1 -12"/><path d="M9 7v-3a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v3"/></svg>
                </div>
                <div class="modal-title">${escapeHtml(title)}</div>
                <div class="modal-message">${escapeHtml(subtitle)}</div>
                <div class="lib-del-confirm-list">${rowsHtml}</div>
                <div style="font-size: 12px; color: #fca5a5; margin: 10px 0 6px; padding: 8px 10px; border-radius: 8px; background: rgba(244, 63, 94, 0.12); border: 1px solid rgba(244, 63, 94, 0.25);">
                    <strong>${items.length} item(s)</strong> (${escapeHtml(formatBytesHuman(totalBytes))}) will enter a <strong>10-second cancellation window</strong> before files are deleted from disk.
                </div>
                <div class="modal-actions">
                    <button type="button" class="btn-modal-cancel" id="btnPhysDelCancel">Cancel</button>
                    <button type="button" class="btn-modal-confirm danger" id="btnPhysDelConfirm">${escapeHtml(confirmLabel)}</button>
                </div>
            </div>
        `;
        document.body.appendChild(backdrop);

        requestAnimationFrame(() => {
            backdrop.classList.add('active');
            document.getElementById('btnPhysDelConfirm')?.focus();
        });

        const cleanup = (ok) => {
            backdrop.classList.remove('active');
            window.removeEventListener('keydown', onKey);
            setTimeout(() => backdrop.remove(), 200);
            resolve(ok);
        };
        const onKey = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                cleanup(false);
            }
        };
        window.addEventListener('keydown', onKey);
        document.getElementById('btnPhysDelCancel')?.addEventListener('click', () => cleanup(false));
        document.getElementById('btnPhysDelConfirm')?.addEventListener('click', () => cleanup(true));
        backdrop.addEventListener('click', (e) => {
            if (e.target === backdrop) cleanup(false);
        });
    });
}

const recentlyCancelledBatchIds = new Set();

function registerScheduledDeletionBatch(batch) {
    if (!batch || !batch.batchId || recentlyCancelledBatchIds.has(batch.batchId)) return;
    const existing = activeScheduledBatchesMap.get(batch.batchId);
    if (existing && (existing.cancelling || existing.finalizing)) return;

    const remainingMs = Number.isFinite(Number(batch.remainingMs))
        ? Math.max(0, Number(batch.remainingMs))
        : (Number.isFinite(Number(batch.delaySeconds)) ? Number(batch.delaySeconds) * 1000 : 10000);
    if (remainingMs <= 0) return;

    if (!existing) {
        const clientExecuteAtMs = Date.now() + remainingMs;
        activeScheduledBatchesMap.set(batch.batchId, {
            ...batch,
            executeAtMs: clientExecuteAtMs,
            totalDurationMs: Math.max(10000, remainingMs),
            cancelling: false,
            finalizing: false
        });
    } else {
        // Keep stable local timer & button DOM; only refresh item metadata if needed
        existing.items = batch.items || existing.items;
        existing.totalSizeBytes = batch.totalSizeBytes ?? existing.totalSizeBytes;
    }
    renderScheduledDeletionCountdownBanner();
    ensureDeletionCountdownTicker();
}

function ensureDeletionCountdownTicker() {
    if (deletionCountdownTickTimer) return;
    deletionCountdownTickTimer = setInterval(() => {
        if (activeScheduledBatchesMap.size === 0) {
            clearInterval(deletionCountdownTickTimer);
            deletionCountdownTickTimer = null;
            renderScheduledDeletionCountdownBanner();
            return;
        }
        renderScheduledDeletionCountdownBanner();
    }, 100);
}

// Allow pressing Escape during an active deletion countdown (when no modal is open) to cancel immediately
window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || activeScheduledBatchesMap.size === 0) return;
    const openModal = document.querySelector('.modal-backdrop.active, .confirm-modal-backdrop.active');
    if (openModal) return;
    const batches = Array.from(activeScheduledBatchesMap.values()).filter(b => !b.cancelling && !b.finalizing);
    if (batches.length > 0) {
        e.preventDefault();
        cancelScheduledLibraryBatch(batches[batches.length - 1].batchId);
    }
});

function createScheduledCountdownCardElement(b) {
    const itemCount = (b.items || []).length;
    const label = itemCount === 1
        ? `"${b.items[0].title}"`
        : `${itemCount} library items (${formatBytesHuman(b.totalSizeBytes)})`;
    const pathsText = (b.items || []).slice(0, 2).map(x => escapeHtml(x.physicalPath)).join(', ')
        + (itemCount > 2 ? ` +${itemCount - 2} more` : '');

    const card = document.createElement('div');
    card.className = 'lib-del-countdown-card';
    card.dataset.batchId = b.batchId;
    card.dataset.label = label;
    card.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 10px;">
            <div style="min-width: 0; flex: 1;">
                <div data-role="title" style="font-size: 13.5px; font-weight: 700; color: #fff;"></div>
                <div style="font-size: 11.5px; color: var(--text-secondary); margin-top: 2px; word-break: break-word;">${pathsText}</div>
            </div>
            <span data-role="chip" class="chip" style="background: rgba(244,63,94,0.22); color: #fda4af; font-weight: 700; flex-shrink: 0;">10s</span>
        </div>
        <div class="lib-del-countdown-bar-track">
            <div data-role="bar" class="lib-del-countdown-bar-fill" style="width: 100%;"></div>
        </div>
        <div data-role="footer" style="display: flex; justify-content: flex-end; align-items: center; gap: 8px;">
            <button type="button" data-role="cancel-btn" class="btn-header lib-del-countdown-cancel-btn">Cancel Deletion</button>
            <span data-role="exec-msg" style="display: none; font-size: 11.5px; color: var(--text-muted);">Executing disk cleanup...</span>
        </div>
    `;

    const cancelBtn = card.querySelector('[data-role="cancel-btn"]');
    if (cancelBtn) {
        // Trigger cleanly on click without DOM destruction breaking mousedown -> mouseup
        cancelBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            cancelScheduledLibraryBatch(b.batchId);
        });
    }
    return card;
}

function renderScheduledDeletionCountdownBanner() {
    const host = document.getElementById('libraryDeletionCountdownHost');
    if (!host) return;

    const batches = Array.from(activeScheduledBatchesMap.values());
    if (batches.length === 0) {
        host.classList.add('hidden');
        host.innerHTML = '';
        return;
    }

    host.classList.remove('hidden');
    const now = Date.now();
    const expiredBatchIds = [];
    const activeIds = new Set(batches.map(b => b.batchId));

    // Remove DOM cards for batches no longer active
    Array.from(host.children).forEach((child) => {
        const bId = child.getAttribute('data-batch-id');
        if (!bId || !activeIds.has(bId)) {
            child.remove();
        }
    });

    for (const b of batches) {
        let card = Array.from(host.children).find(el => el.getAttribute('data-batch-id') === b.batchId);
        if (!card) {
            card = createScheduledCountdownCardElement(b);
            host.appendChild(card);
        }

        const label = card.dataset.label || 'selected item(s)';
        const remMs = Math.max(0, b.executeAtMs - now);
        const remSec = Math.ceil(remMs / 1000);
        const pct = Math.max(0, Math.min(100, (remMs / (b.totalDurationMs || 10000)) * 100));

        if (!b.cancelling && remMs <= 0 && !b.finalizing) {
            b.finalizing = true;
            expiredBatchIds.push(b.batchId);
        }

        const titleEl = card.querySelector('[data-role="title"]');
        const chipEl = card.querySelector('[data-role="chip"]');
        const barEl = card.querySelector('[data-role="bar"]');
        const cancelBtn = card.querySelector('[data-role="cancel-btn"]');
        const execMsgEl = card.querySelector('[data-role="exec-msg"]');

        if (b.cancelling) {
            if (titleEl) titleEl.textContent = `Cancelling deletion of ${label}...`;
            if (chipEl) chipEl.textContent = 'Stopping';
            if (cancelBtn) {
                cancelBtn.disabled = true;
                cancelBtn.textContent = 'Stopping...';
                cancelBtn.style.display = 'inline-flex';
            }
            if (execMsgEl) execMsgEl.style.display = 'none';
            continue;
        }

        if (titleEl) {
            titleEl.textContent = remMs > 0
                ? `Deleting ${label} in ${remSec}s...`
                : `Deleting ${label} from disk...`;
        }
        if (chipEl) chipEl.textContent = `${remSec}s`;
        if (barEl) barEl.style.width = `${pct.toFixed(1)}%`;

        if (remMs > 0) {
            if (cancelBtn) {
                cancelBtn.style.display = 'inline-flex';
                cancelBtn.disabled = false;
                cancelBtn.textContent = `Cancel Deletion (${remSec}s) [Esc]`;
            }
            if (execMsgEl) execMsgEl.style.display = 'none';
        } else {
            if (cancelBtn) cancelBtn.style.display = 'none';
            if (execMsgEl) execMsgEl.style.display = 'inline';
        }
    }

    for (const bId of expiredBatchIds) {
        setTimeout(() => finalizeExpiredDeletionBatch(bId), 700);
    }
}

async function finalizeExpiredDeletionBatch(batchId) {
    activeScheduledBatchesMap.delete(batchId);
    renderScheduledDeletionCountdownBanner();
    showToast('Physical library deletion executed; refreshing library...', 'info');
    setTimeout(() => {
        if (state.currentView === 'jellyfin') {
            loadJellyfinStats();
            loadJellyfinLibrary(true);
        }
        if (state.currentView === 'cleanup') {
            loadAdminPhysicalRemoval();
        }
        if (state.currentView === 'mod-removals') {
            loadModRemovalRequestsPage();
        }
    }, 600);
}

async function cancelScheduledLibraryBatch(batchId) {
    const batch = activeScheduledBatchesMap.get(batchId);
    if (batch && batch.cancelling) return;
    recentlyCancelledBatchIds.add(batchId);
    setTimeout(() => recentlyCancelledBatchIds.delete(batchId), 60000);

    if (batch) {
        batch.cancelling = true;
        renderScheduledDeletionCountdownBanner();
    }

    try {
        const data = await safeApiFetch('/api/admin/library-deletions/cancel', {
            method: 'POST',
            keepalive: true,
            body: JSON.stringify({ batchId })
        });
        activeScheduledBatchesMap.delete(batchId);
        renderScheduledDeletionCountdownBanner();

        if (data.success) {
            showToast(data.message || 'Deletion cancelled before files were touched', 'success');
        } else {
            showToast(data.error || 'Could not cancel deletion', 'error');
        }
        if (state.currentView === 'cleanup') {
            loadAdminPhysicalRemoval();
        }
        if (state.currentView === 'mod-removals') {
            loadModRemovalRequestsPage();
        }
    } catch (err) {
        activeScheduledBatchesMap.delete(batchId);
        renderScheduledDeletionCountdownBanner();
        showToast(err.message || 'Failed to cancel deletion', 'error');
    }
}

async function resumeScheduledLibraryDeletions() {
    if (state.user?.role !== 'admin') return;
    try {
        const [schedRes, delRes] = await Promise.all([
            fetch('/api/admin/library-deletions/scheduled', { credentials: 'include' }).then(r => r.json()).catch(() => ({})),
            fetch('/api/admin/library-deletions', { credentials: 'include' }).then(r => r.json()).catch(() => ({}))
        ]);
        if (schedRes.success && Array.isArray(schedRes.activeBatches)) {
            for (const b of schedRes.activeBatches) {
                if (b.remainingMs > 0) {
                    registerScheduledDeletionBatch(b);
                }
            }
        }
        if (Array.isArray(delRes.pending)) {
            updateCleanupSidebarBadge(delRes.pending.length);
        }
    } catch {}
}

async function deleteJellyfinCardFromDisk(jellyfinId, event) {
    if (event) {
        event.stopPropagation();
        event.preventDefault();
    }
    if (state.user?.role !== 'admin') return;

    const btnEl = event?.currentTarget || null;
    const jfItem = cachedJellyfinMedia.all.find(x => String(x.Id) === String(jellyfinId));
    if (!jfItem) return;

    return withButtonLoading(btnEl, '', async () => {
        showToast('Resolving physical path on disk...', 'info');
        try {
            const res = await fetch('/api/admin/library/items', { credentials: 'include' });
            const data = await res.json();
            const catalogItems = data.items || [];
            const match = catalogItems.find(it => it.jellyfinId === jellyfinId)
                || catalogItems.find(it => jfItem.Path && jfItem.Path.replace(/\\/g, '/').toLowerCase().includes(`/${it.physicalPath.toLowerCase()}`));

            if (!match) {
                showToast(`Could not locate physical folder on disk for "${jfItem.Name}"`, 'error');
                return;
            }

            const confirmed = await showPhysicalDeletionConfirmModal({
                title: `Delete "${match.title}" from Physical Disk?`,
                subtitle: `This permanently deletes the entire ${match.mediaType === 'series' ? 'TV Show' : 'Movie'} folder from storage and refreshes Jellyfin.`,
                confirmLabel: 'Confirm Delete (10s Timer)',
                items: [match]
            });
            if (!confirmed) return;

            const delRes = await fetch('/api/admin/library/delete', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ items: [{ physicalPath: match.physicalPath, jellyfinId: match.jellyfinId }] })
            });
            const delData = await delRes.json();
            if (delData.success) {
                registerScheduledDeletionBatch(delData);
            } else {
                showToast(delData.error || 'Failed to schedule physical deletion', 'error');
            }
        } catch (err) {
            showToast(err.message, 'error');
        }
    }, { lockKey: `jf-del-${jellyfinId}`, spinnerSize: 13 });
}

function updateCleanupSidebarBadge(count) {
    const sidebarBadge = document.getElementById('cleanupSidebarBadge');
    if (sidebarBadge) {
        sidebarBadge.textContent = String(count);
        sidebarBadge.style.display = count > 0 ? 'inline-block' : 'none';
    }
}

async function loadAdminPhysicalRemoval(btnEl = null) {
    if (state.user?.role !== 'admin') return;
    return withButtonLoading(btnEl, 'Refreshing...', async () => {
        try {
            const [physRes, delRes] = await Promise.all([
                fetch('/api/admin/library/items', { credentials: 'include' }).then(r => r.json()).catch(() => ({ items: [] })),
                fetch('/api/admin/library-deletions', { credentials: 'include' }).then(r => r.json()).catch(() => ({ pending: [], activeBatches: [] }))
            ]);

            adminPhysicalLibraryItems = physRes.items || [];
            const availablePaths = new Set(adminPhysicalLibraryItems.filter(it => !it.scheduledRequest).map(it => it.physicalPath));
            for (const p of Array.from(selectedCleanupPaths)) {
                if (!availablePaths.has(p)) selectedCleanupPaths.delete(p);
            }

            const totalBytes = adminPhysicalLibraryItems.reduce((s, it) => s + Number(it.sizeBytes || 0), 0);
            if (document.getElementById('cleanupStatTotalItems')) document.getElementById('cleanupStatTotalItems').textContent = String(adminPhysicalLibraryItems.length);
            if (document.getElementById('cleanupStatTotalSize')) document.getElementById('cleanupStatTotalSize').textContent = formatBytesHuman(totalBytes);
            if (document.getElementById('cleanupFilterAll')) document.getElementById('cleanupFilterAll').textContent = String(adminPhysicalLibraryItems.length);
            if (document.getElementById('cleanupFilterMovie')) document.getElementById('cleanupFilterMovie').textContent = String(adminPhysicalLibraryItems.filter(x => x.mediaType === 'movie').length);
            if (document.getElementById('cleanupFilterSeries')) document.getElementById('cleanupFilterSeries').textContent = String(adminPhysicalLibraryItems.filter(x => x.mediaType === 'series').length);

            updateCleanupSidebarBadge((delRes.pending || []).length);
            for (const b of delRes.activeBatches || []) {
                if (b.remainingMs > 0) registerScheduledDeletionBatch(b);
            }
            renderAdminPhysicalLibraryCards(physRes.error);
        } catch (err) {
            showToast(`Failed to load physical library: ${err.message}`, 'error');
        }
    }, { lockKey: 'load-admin-physical-removal' });
}

async function loadModRemovalRequestsPage(btnEl = null) {
    if (state.user?.role !== 'admin') return;
    return withButtonLoading(btnEl, 'Refreshing...', async () => {
        try {
            const [sharesRes, deletionsRes] = await Promise.all([
                fetch('/api/admin/removal-shares', { credentials: 'include' }).then(r => r.json()).catch(() => ({ shares: [] })),
                fetch('/api/admin/library-deletions', { credentials: 'include' }).then(r => r.json()).catch(() => ({ pending: [], scheduled: [], history: [], activeBatches: [] }))
            ]);

            adminSharesList = sharesRes.shares || [];
            adminPendingDeletions = deletionsRes.pending || [];
            adminDeletionHistory = deletionsRes.history || [];

            const validPendingIds = new Set(adminPendingDeletions.map(r => r.id));
            for (const id of Array.from(selectedPendingRequestIds)) {
                if (!validPendingIds.has(id)) selectedPendingRequestIds.delete(id);
            }

            const pendingBytes = adminPendingDeletions.reduce((s, r) => s + Number(r.sizeBytes || 0), 0);
            if (document.getElementById('cleanupStatPendingCount')) document.getElementById('cleanupStatPendingCount').textContent = String(adminPendingDeletions.length);
            if (document.getElementById('cleanupStatPendingSize')) document.getElementById('cleanupStatPendingSize').textContent = formatBytesHuman(pendingBytes);
            if (document.getElementById('cleanupPendingHeadCount')) document.getElementById('cleanupPendingHeadCount').textContent = String(adminPendingDeletions.length);

            updateCleanupSidebarBadge(adminPendingDeletions.length);
            for (const b of deletionsRes.activeBatches || []) {
                if (b.remainingMs > 0) registerScheduledDeletionBatch(b);
            }

            renderAdminSharesList();
            renderAdminPendingDeletionsCards();
            renderAdminDeletionHistoryCards();
        } catch (err) {
            showToast(`Failed to load mod removal requests: ${err.message}`, 'error');
        }
    }, { lockKey: 'load-mod-removals' });
}

async function loadAdminLibraryCleanup() {
    if (state.currentView === 'mod-removals') return loadModRemovalRequestsPage();
    if (state.currentView === 'cleanup') return loadAdminPhysicalRemoval();
    await Promise.all([loadAdminPhysicalRemoval(), loadModRemovalRequestsPage()]);
}

function renderAdminSharesList() {
    const wrap = document.getElementById('adminSharesListWrap');
    if (!wrap) return;
    if (adminSharesList.length === 0) {
        wrap.innerHTML = `<div style="font-size: 12px; color: var(--text-muted); padding: 6px 0;">No share links yet. Click <strong>Create Mod Share Link</strong> above to generate one.</div>`;
        return;
    }

    wrap.innerHTML = adminSharesList.map(s => {
        const fullUrl = `${window.location.origin}${s.sharePath}`;
        return `
            <div class="admin-share-card">
                <div style="min-width: 240px; flex: 1;">
                    <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                        <span class="chip best" style="font-size: 10.5px;">Active Link</span>
                        <span class="chip" style="font-size: 10.5px;">${s.pendingCount || 0} pending / ${s.totalMarks || 0} marked</span>
                        <span style="font-size: 11px; color: var(--text-muted);">${new Date(s.createdAt).toLocaleString()}</span>
                    </div>
                    <div style="font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11.5px; color: var(--text-secondary); margin-top: 5px; word-break: break-all;">${escapeHtml(fullUrl)}</div>
                </div>
                <div style="display: flex; gap: 6px; flex-wrap: wrap;">
                    <button type="button" class="btn-header" onclick="copyRemovalShareUrl('${escapeHtml(s.sharePath)}')" style="padding: 5px 11px; font-size: 11.5px;">Copy Link</button>
                    <a href="${escapeHtml(s.sharePath)}" target="_blank" class="btn-header" style="padding: 5px 11px; font-size: 11.5px; text-decoration: none;">Open</a>
                    <button type="button" class="btn-header" onclick="deleteRemovalShare(${s.id}, this)" style="color: var(--accent-rose); border-color: rgba(244,63,94,0.35); padding: 5px 11px; font-size: 11.5px;">Delete</button>
                </div>
            </div>
        `;
    }).join('');
}

async function createRemovalShareLink(btnEl = null) {
    return withButtonLoading(btnEl, 'Creating...', async () => {
        try {
            const res = await fetch('/api/admin/removal-shares', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({})
            });
            const data = await res.json();
            if (data.success) {
                const fullUrl = `${window.location.origin}${data.share.sharePath}`;
                try { await navigator.clipboard.writeText(fullUrl); showToast('Share link created and copied to clipboard!', 'success'); }
                catch { showToast('Share link created!', 'success'); }
                await loadAdminLibraryCleanup();
            } else {
                showToast(data.error || 'Failed to create share link', 'error');
            }
        } catch (err) {
            showToast(err.message, 'error');
        }
    }, { lockKey: 'create-removal-share' });
}

async function copyRemovalShareUrl(sharePath) {
    const fullUrl = `${window.location.origin}${sharePath}`;
    try {
        await navigator.clipboard.writeText(fullUrl);
        showToast('Removal form link copied to clipboard', 'success');
    } catch {
        showToast(fullUrl, 'info');
    }
}

async function deleteRemovalShare(id, btnEl = null) {
    return withButtonLoading(btnEl, 'Deleting...', async () => {
        const confirmed = await showConfirmModal({
            title: 'Delete Share Link',
            message: 'Delete this link? Moderators will no longer be able to open it.',
            confirmText: 'Delete Link',
            type: 'danger'
        });
        if (!confirmed) return;
        await fetch(`/api/admin/removal-shares/${id}`, { method: 'DELETE', credentials: 'include' });
        showToast('Share link deleted', 'info');
        await loadAdminLibraryCleanup();
    }, { lockKey: `del-share-${id}` });
}

function renderAdminPendingDeletionsCards() {
    const grid = document.getElementById('adminPendingDeletionsGrid');
    const actionsBar = document.getElementById('cleanupPendingActionsBar');
    if (!grid) return;

    if (adminPendingDeletions.length === 0) {
        if (actionsBar) actionsBar.style.display = 'none';
        grid.innerHTML = `<div style="grid-column: 1 / -1; text-align: center; padding: 18px; color: var(--text-muted); font-size: 12.5px;">No moderator removal requests awaiting approval.</div>`;
        return;
    }
    if (actionsBar) actionsBar.style.display = 'flex';

    grid.innerHTML = adminPendingDeletions.map(r => {
        const isChecked = selectedPendingRequestIds.has(r.id);
        return `
            <div class="cleanup-pending-card ${isChecked ? 'selected' : ''}">
                <div class="cleanup-thumb-sm">
                    ${renderCleanupPosterMarkup(r.posterUrl, r.title, true)}
                </div>
                <div style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px;">
                    <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
                        <label style="display: inline-flex; align-items: center; gap: 6px; cursor: pointer; min-width: 0;">
                            <input type="checkbox" ${isChecked ? 'checked' : ''} onchange="togglePendingRequestCard(${r.id}, this.checked)" style="accent-color:#ef4444;">
                            <strong style="color: #fff; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${escapeHtml(r.title)}${r.year ? ` (${escapeHtml(r.year)})` : ''}</strong>
                        </label>
                        <span class="chip ${r.mediaType === 'series' ? 'best' : 'quality'}" style="font-size: 10px; flex-shrink: 0;">${r.mediaType === 'series' ? 'TV Show' : 'Movie'}</span>
                    </div>
                    <div class="cleanup-card-path" title="${escapeHtml(r.physicalPath)}">${escapeHtml(r.physicalPath)} · ${escapeHtml(r.sizeStr || formatBytesHuman(r.sizeBytes))}</div>
                    <div style="font-size: 11px; color: #fcd34d;">By ${escapeHtml(r.requestedByName || 'Mod')}: ${escapeHtml(r.reason || 'Marked for removal')}</div>
                    <div style="display: flex; gap: 6px; margin-top: auto; padding-top: 4px;">
                        <button type="button" class="btn-header" style="flex: 1; color: #fff; background: #e11d48; border-color: #fb7185; padding: 4px 8px; font-size: 11.5px; font-weight: 600;" onclick="approveDeletionRequestsByIds([${r.id}], this)">Approve &amp; Delete (10s)</button>
                        <button type="button" class="btn-header" style="padding: 4px 10px; font-size: 11.5px;" onclick="rejectDeletionRequestsByIds([${r.id}], this)">Reject</button>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

function togglePendingRequestCard(id, checked) {
    if (checked) selectedPendingRequestIds.add(id);
    else selectedPendingRequestIds.delete(id);
    renderAdminPendingDeletionsCards();
}

function toggleSelectAllPendingCards() {
    if (selectedPendingRequestIds.size === adminPendingDeletions.length) {
        selectedPendingRequestIds.clear();
    } else {
        for (const r of adminPendingDeletions) selectedPendingRequestIds.add(r.id);
    }
    renderAdminPendingDeletionsCards();
}

function approveSelectedDeletionRequests(btnEl = null) {
    const ids = Array.from(selectedPendingRequestIds);
    if (ids.length === 0) return showToast('Select at least one pending request', 'warning');
    approveDeletionRequestsByIds(ids, btnEl);
}

function rejectSelectedDeletionRequests(btnEl = null) {
    const ids = Array.from(selectedPendingRequestIds);
    if (ids.length === 0) return showToast('Select at least one pending request', 'warning');
    rejectDeletionRequestsByIds(ids, btnEl);
}

async function approveDeletionRequestsByIds(ids, btnEl = null) {
    const items = adminPendingDeletions.filter(r => ids.includes(r.id));
    if (items.length === 0) return;

    return withButtonLoading(btnEl, 'Scheduling...', async () => {
        const confirmed = await showPhysicalDeletionConfirmModal({
            title: `Approve & Delete ${items.length} Marked Item(s)?`,
            subtitle: 'These movies/shows were marked by a Moderator for removal. Approving will delete their physical folders from disk after a 10-second cancellation window.',
            confirmLabel: 'Approve & Start 10s Timer',
            items
        });
        if (!confirmed) return;

        const res = await fetch('/api/admin/library-deletions/approve', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ requestIds: ids })
        });
        const data = await res.json();
        if (data.success) {
            selectedPendingRequestIds.clear();
            registerScheduledDeletionBatch(data);
            await loadAdminLibraryCleanup();
        } else {
            showToast(data.error || 'Failed to approve deletion', 'error');
        }
    }, { lockKey: `approve-del-${ids.join(',')}` });
}

async function rejectDeletionRequestsByIds(ids, btnEl = null) {
    return withButtonLoading(btnEl, 'Rejecting...', async () => {
        const confirmed = await showConfirmModal({
            title: 'Reject Removal Request(s)',
            message: `Reject ${ids.length} removal request(s) without deleting any files?`,
            confirmText: 'Reject',
            type: 'warning'
        });
        if (!confirmed) return;

        const res = await fetch('/api/admin/library-deletions/reject', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ requestIds: ids })
        });
        const data = await res.json();
        if (data.success) {
            selectedPendingRequestIds.clear();
            showToast(data.message || 'Rejected request(s)', 'info');
            await loadAdminLibraryCleanup();
        } else {
            showToast(data.error || 'Failed to reject request(s)', 'error');
        }
    }, { lockKey: `reject-del-${ids.join(',')}` });
}

function setCleanupTypeFilter(filter) {
    cleanupTypeFilter = filter || 'all';
    document.querySelectorAll('[data-cleanup-filter]').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.cleanupFilter === cleanupTypeFilter);
    });
    renderAdminPhysicalLibraryCards();
}

function getFilteredSortedPhysicalItems() {
    const q = (document.getElementById('adminPhysicalSearch')?.value || '').trim().toLowerCase();
    const sortBy = document.getElementById('cleanupSortSelect')?.value || 'size_desc';

    const list = adminPhysicalLibraryItems.filter(it => {
        if (cleanupTypeFilter === 'movie' && it.mediaType !== 'movie') return false;
        if (cleanupTypeFilter === 'series' && it.mediaType !== 'series') return false;
        if (q) {
            const matchTitle = (it.title || '').toLowerCase().includes(q);
            const matchPath = (it.physicalPath || '').toLowerCase().includes(q);
            const matchYear = (it.year || '').toLowerCase().includes(q);
            if (!matchTitle && !matchPath && !matchYear) return false;
        }
        return true;
    });

    list.sort((a, b) => {
        if (sortBy === 'title_asc') return (a.title || '').localeCompare(b.title || '');
        if (sortBy === 'title_desc') return (b.title || '').localeCompare(a.title || '');
        return Number(b.sizeBytes || 0) - Number(a.sizeBytes || 0);
    });

    return list;
}

function updateCleanupBulkSelectionUI(visibleList) {
    const btnDel = document.getElementById('btnCleanupDeleteSelected');
    const btnSel = document.getElementById('btnCleanupSelectVisible');
    const count = selectedCleanupPaths.size;
    if (btnDel) {
        if (count > 0) {
            const selectedBytes = adminPhysicalLibraryItems
                .filter(it => selectedCleanupPaths.has(it.physicalPath))
                .reduce((s, it) => s + Number(it.sizeBytes || 0), 0);
            btnDel.style.display = 'inline-flex';
            btnDel.textContent = `Delete Selected (${count} · ${formatBytesHuman(selectedBytes)})`;
        } else {
            btnDel.style.display = 'none';
        }
    }
    if (btnSel && Array.isArray(visibleList)) {
        const selectable = visibleList.filter(it => !it.scheduledRequest);
        const allSelected = selectable.length > 0 && selectable.every(it => selectedCleanupPaths.has(it.physicalPath));
        btnSel.textContent = allSelected ? 'Deselect All' : 'Select All';
    }
}

function toggleCleanupCardSelection(origIdx, event) {
    if (event) event.stopPropagation();
    const item = adminPhysicalLibraryItems[origIdx];
    if (!item || item.scheduledRequest) return;
    if (selectedCleanupPaths.has(item.physicalPath)) selectedCleanupPaths.delete(item.physicalPath);
    else selectedCleanupPaths.add(item.physicalPath);
    renderAdminPhysicalLibraryCards();
}

function toggleSelectVisibleCleanupItems() {
    const visible = getFilteredSortedPhysicalItems().filter(it => !it.scheduledRequest);
    const allSelected = visible.length > 0 && visible.every(it => selectedCleanupPaths.has(it.physicalPath));
    for (const it of visible) {
        if (allSelected) selectedCleanupPaths.delete(it.physicalPath);
        else selectedCleanupPaths.add(it.physicalPath);
    }
    renderAdminPhysicalLibraryCards();
}

function renderAdminPhysicalLibraryCards(loadError) {
    const grid = document.getElementById('adminPhysicalLibraryGrid');
    if (!grid) return;
    if (loadError) {
        grid.innerHTML = `<div style="grid-column: 1 / -1; text-align:center; padding: 36px 20px; color: var(--accent-rose);">${escapeHtml(loadError)}</div>`;
        return;
    }

    const filtered = getFilteredSortedPhysicalItems();
    updateCleanupBulkSelectionUI(filtered);

    if (filtered.length === 0) {
        grid.innerHTML = `<div style="grid-column: 1 / -1; text-align:center; padding: 36px 20px; color: var(--text-muted);">No matching movies or TV shows found on disk.</div>`;
        return;
    }

    grid.innerHTML = filtered.map(it => {
        const origIdx = adminPhysicalLibraryItems.indexOf(it);
        const isScheduled = Boolean(it.scheduledRequest);
        const isSelected = selectedCleanupPaths.has(it.physicalPath);
        const isSeries = it.mediaType === 'series';

        const subTag = isSeries && it.seasonCount
            ? `<span class="chip series-tag" style="font-size:10px;">${it.seasonCount} Season${it.seasonCount > 1 ? 's' : ''}</span>`
            : `<span class="chip" style="font-size:10px; background:rgba(0,0,0,0.65);">${it.fileCount || 1} file${(it.fileCount || 1) > 1 ? 's' : ''}</span>`;

        return `
            <div class="cleanup-card ${isSelected ? 'selected' : ''}">
                <div class="cleanup-poster-wrap" onclick="toggleCleanupCardSelection(${origIdx}, event)">
                    ${renderCleanupPosterMarkup(it.posterUrl, it.title, false)}
                    <div class="cleanup-poster-grad"></div>
                    <label class="cleanup-card-checkbox-pill" onclick="event.stopPropagation()">
                        <input type="checkbox" ${isSelected ? 'checked' : ''} ${isScheduled ? 'disabled' : ''} onchange="toggleCleanupCardSelection(${origIdx}, event)">
                    </label>
                    <div class="cleanup-card-size-pill tabular-nums">${escapeHtml(it.sizeStr)}</div>
                    <div class="cleanup-card-bottom-tags">
                        <span class="chip ${isSeries ? 'best' : 'quality'}" style="font-size:10px;">${isSeries ? 'TV Show' : 'Movie'}${it.year ? ` · ${escapeHtml(it.year)}` : ''}</span>
                        ${subTag}
                    </div>
                </div>
                <div class="cleanup-card-body">
                    <div class="cleanup-card-title" title="${escapeHtml(it.title)}">${escapeHtml(it.title)}</div>
                    <div class="cleanup-card-path" title="${escapeHtml(it.physicalPath)}">${escapeHtml(it.physicalPath)}</div>
                    ${it.pendingRequest ? `<div style="font-size:10.5px; color:#fcd34d;">Mod Marked (${escapeHtml(it.pendingRequest.requestedByName || 'Mod')})</div>` : ''}
                    ${isScheduled
                        ? `<span class="status-badge failed" style="text-align:center; margin-top:auto;">Scheduled (Deleting)</span>`
                        : `<button type="button" class="cleanup-card-delete-btn" onclick="deletePhysicalItemsByIndices([${origIdx}], this)">Delete from Disk</button>`
                    }
                </div>
            </div>
        `;
    }).join('');
}

function deleteSelectedPhysicalItems(btnEl = null) {
    const items = adminPhysicalLibraryItems.filter(it => selectedCleanupPaths.has(it.physicalPath));
    if (items.length === 0) return showToast('Select at least one movie or show card to delete', 'warning');
    const indices = items.map(it => adminPhysicalLibraryItems.indexOf(it));
    deletePhysicalItemsByIndices(indices, btnEl);
}

async function deletePhysicalItemsByIndices(indices, btnEl = null) {
    const items = indices.map(i => adminPhysicalLibraryItems[i]).filter(Boolean);
    if (items.length === 0) return;

    return withButtonLoading(btnEl, 'Scheduling...', async () => {
        const confirmed = await showPhysicalDeletionConfirmModal({
            title: `Delete ${items.length} Item(s) from Physical Location?`,
            subtitle: 'Warning: This removes the physical Movie/TV Show folders from disk permanently after a 10-second cancellation window.',
            confirmLabel: 'Confirm Delete (10s Timer)',
            items
        });
        if (!confirmed) return;

        const res = await fetch('/api/admin/library/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ items: items.map(x => ({ physicalPath: x.physicalPath, jellyfinId: x.jellyfinId })) })
        });
        const data = await res.json();
        if (data.success) {
            for (const it of items) selectedCleanupPaths.delete(it.physicalPath);
            registerScheduledDeletionBatch(data);
            await loadAdminLibraryCleanup();
        } else {
            showToast(data.error || 'Failed to schedule physical deletion', 'error');
        }
    }, { lockKey: `del-phys-${indices.join(',')}` });
}

function renderAdminDeletionHistoryCards() {
    const wrap = document.getElementById('adminDeletionHistoryGrid');
    if (!wrap) return;
    if (adminDeletionHistory.length === 0) {
        wrap.innerHTML = `<div style="text-align:center; padding: 18px; color: var(--text-muted); font-size: 12.5px;">No deletion audit records yet.</div>`;
        return;
    }

    wrap.innerHTML = adminDeletionHistory.slice(0, 25).map(h => {
        const badgeClass = h.status === 'deleted' ? 'completed' : (h.status === 'failed' ? 'failed' : 'paused');
        const ts = h.deletedAt || h.updatedAt || h.createdAt;
        return `
            <div class="cleanup-history-item">
                <div style="display: flex; align-items: center; gap: 10px; min-width: 220px; flex: 1;">
                    <div class="cleanup-thumb-sm" style="width: 38px; height: 54px;">
                        ${renderCleanupPosterMarkup(h.posterUrl, h.title, true)}
                    </div>
                    <div style="min-width: 0;">
                        <div style="font-weight: 600; color: #fff; font-size: 13px;">${escapeHtml(h.title)}</div>
                        <div class="cleanup-card-path">${escapeHtml(h.physicalPath)}</div>
                    </div>
                </div>
                <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap;">
                    <span class="tabular-nums" style="font-size: 12px; font-weight: 600; color: #fff;">${escapeHtml(h.freedBytes ? formatBytesHuman(h.freedBytes) : (h.sizeStr || '0 B'))}</span>
                    <span class="status-badge ${badgeClass}">${escapeHtml(h.status)}</span>
                    <span style="font-size: 11px; color: var(--text-secondary);">${escapeHtml(h.approvedByName || h.requestedByName || 'Admin')}</span>
                    <span style="font-size: 11px; color: var(--text-muted);">${ts ? new Date(ts).toLocaleString() : '-'}</span>
                </div>
            </div>
        `;
    }).join('');
}

function openEditSourceModal(sourceId) {
    const source = adminSourcesList.find(s => String(s.id) === String(sourceId));
    if (!source) {
        showToast('Source not found', 'error');
        return;
    }

    const existing = document.getElementById('editSourceModalBackdrop');
    if (existing) existing.remove();

    const backdrop = document.createElement('div');
    backdrop.id = 'editSourceModalBackdrop';
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
        <div class="modal-card" style="max-width: 480px;" role="dialog" aria-modal="true">
            <div class="modal-header">
                <div class="modal-header-icon" style="background: rgba(56, 139, 253, 0.15); color: #58a6ff;">
                    <svg class="tabler-icon" viewBox="0 0 24 24"><path d="M4 4m0 2a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2z"/><path d="M9 4v16"/><path d="M15 4v16"/><path d="M4 9h16"/><path d="M4 15h16"/></svg>
                </div>
                <div>
                    <h3 class="modal-title" style="font-size: 16px;">Edit Scraper Source</h3>
                    <p class="modal-subtitle" style="font-size: 12px; color: var(--text-secondary); margin-top: 2px;">Configure mirror and scraping parameters</p>
                </div>
            </div>
            <form id="dynamicEditSourceForm" onsubmit="saveEditSource(event, ${source.id})">
                <div class="modal-body" style="display: flex; flex-direction: column; gap: 14px; padding: 16px 0;">
                    <div class="form-group">
                        <label class="form-label" style="font-size: 12px; color: var(--text-secondary); margin-bottom: 4px; display: block;">Source Name</label>
                        <input type="text" id="editSourceNameInput" class="form-input" required value="${escapeHtml(source.name || '')}" placeholder="Source Name">
                    </div>
                    <div class="form-group">
                        <label class="form-label" style="font-size: 12px; color: var(--text-secondary); margin-bottom: 4px; display: block;">Source Type</label>
                        <select id="editSourceTypeInput" class="form-input" style="background: var(--bg-input);">
                            <option value="hdhub4u" ${source.type === 'hdhub4u' ? 'selected' : ''}>HDHub4u Mirror</option>
                            <option value="modlist" ${source.type === 'modlist' ? 'selected' : ''}>Modlist Directory (UHD/MoviesMod)</option>
                            <option value="vegamovies" ${source.type === 'vegamovies' ? 'selected' : ''}>Vegamovies Mirror</option>
                            <option value="custom" ${source.type === 'custom' ? 'selected' : ''}>Custom Site</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label class="form-label" style="font-size: 12px; color: var(--text-secondary); margin-bottom: 4px; display: block;">Base URL</label>
                        <input type="url" id="editSourceUrlInput" class="form-input" required value="${escapeHtml(source.baseUrl || '')}" placeholder="https://domain.com">
                    </div>
                    <div class="form-group">
                        <label class="form-label" style="font-size: 12px; color: var(--text-secondary); margin-bottom: 4px; display: block;">Priority</label>
                        <input type="number" id="editSourcePriorityInput" class="form-input" required value="${source.priority || 1}" min="1" max="100">
                    </div>
                </div>
                <div class="modal-actions" style="display: flex; gap: 10px; justify-content: flex-end; margin-top: 10px;">
                    <button type="button" class="btn-cancel" onclick="document.getElementById('editSourceModalBackdrop')?.remove()">Cancel</button>
                    <button type="submit" id="btnSaveEditSource" class="btn-primary-action">Save Source</button>
                </div>
            </form>
        </div>
    `;
    document.body.appendChild(backdrop);
    requestAnimationFrame(() => {
        backdrop.classList.add('active');
        document.getElementById('editSourceNameInput')?.focus();
    });
}

async function saveEditSource(event, sourceId) {
    if (event && event.preventDefault) event.preventDefault();
    const name = document.getElementById('editSourceNameInput')?.value?.trim();
    const type = document.getElementById('editSourceTypeInput')?.value;
    const baseUrl = document.getElementById('editSourceUrlInput')?.value?.trim();
    const priority = parseInt(document.getElementById('editSourcePriorityInput')?.value || '1', 10);

    if (!name || !baseUrl) {
        showToast('Source name and base URL are required', 'error');
        return;
    }

    const saveBtn = document.getElementById('btnSaveEditSource');
    return withButtonLoading(saveBtn, 'Saving...', async () => {
        try {
            const res = await fetch(`/api/admin/sources/${sourceId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ name, type, baseUrl, priority })
            });
            const data = await res.json();
            if (data.success) {
                showToast('Scraper source updated', 'success');
                document.getElementById('editSourceModalBackdrop')?.remove();
                await loadAdminSources();
            } else {
                showToast(data.error || 'Failed to update source', 'error');
            }
        } catch (err) {
            showToast(err.message, 'error');
        }
    }, { lockKey: `save-source-${sourceId}` });
}

// ==========================================================================
// NEW OTT RELEASES MODULE (MOVIES & SERIES ACROSS BOLLYWOOD, TOLLYWOOD, SOUTH, HOLLYWOOD)
// ==========================================================================
const releasesState = {
    items: [],
    page: 1,
    totalPages: 1,
    total: 0,
    typeFilter: 'all', // 'all' | 'movie' | 'series'
    providerFilter: 'all',
    industryFilter: 'all', // 'all' | 'bollywood' | 'tollywood' | 'south' | 'hollywood'
    searchQuery: '',
    sortBy: 'date_desc',
    loading: false,
    loadingMore: false,
    searchDebounce: null,
    scrollObserver: null,
    savedScrollTop: 0,
    initialLoadDone: false
};

function getReleasesFiltersKey() {
    return JSON.stringify({
        type: releasesState.typeFilter,
        provider: releasesState.providerFilter,
        industry: releasesState.industryFilter,
        search: releasesState.searchQuery,
        sort: releasesState.sortBy
    });
}

function serializeReleasesForCache(items) {
    return (items || []).slice(0, 200).map(item => ({
        tmdbId: item.tmdbId,
        title: item.title,
        year: item.year,
        mediaType: item.mediaType,
        posterUrl: item.posterUrl,
        rating: item.rating,
        releaseDate: item.releaseDate,
        ottReleaseDate: item.ottReleaseDate,
        industry: item.industry,
        overview: item.overview,
        trailerKey: item.trailerKey,
        jellyfinExists: item.jellyfinExists,
        providers: item.providers
    }));
}

function saveReleasesSessionCache() {
    try {
        if (!releasesState.items || releasesState.items.length === 0) return;
        const currentTop = getReleasesScrollTop();
        if (currentTop > 0) {
            releasesState.savedScrollTop = currentTop;
        }
        const cache = {
            items: serializeReleasesForCache(releasesState.items),
            page: releasesState.page,
            totalPages: releasesState.totalPages,
            total: releasesState.total,
            scrollTop: releasesState.savedScrollTop,
            filtersKey: getReleasesFiltersKey()
        };
        sessionStorage.setItem('releases_catalog_cache_v3', JSON.stringify(cache));
        sessionStorage.setItem('releases_saved_scroll', String(releasesState.savedScrollTop));
    } catch {}
}

function loadReleasesSessionCache() {
    try {
        const raw = sessionStorage.getItem('releases_catalog_cache_v3');
        if (!raw) return null;
        const cache = JSON.parse(raw);
        if (!cache || cache.filtersKey !== getReleasesFiltersKey()) {
            return null;
        }
        return cache;
    } catch {
        return null;
    }
}

function clearReleasesSessionCache() {
    try {
        sessionStorage.removeItem('releases_catalog_cache_v3');
        sessionStorage.removeItem('releases_catalog_cache_v2');
        sessionStorage.removeItem('releases_catalog_cache');
        sessionStorage.removeItem('releases_saved_scroll');
    } catch {}
}

function getReleasesScrollTop() {
    const viewEl = document.getElementById('view-releases');
    const viewScroll = viewEl ? viewEl.scrollTop : 0;
    const winScroll = window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
    return viewScroll > 0 ? viewScroll : winScroll;
}

function setReleasesScrollTop(top) {
    if (typeof top !== 'number' || isNaN(top) || top < 0) return;
    const viewEl = document.getElementById('view-releases');
    if (viewEl) {
        viewEl.scrollTop = top;
    }
    window.scrollTo({ top: top, behavior: 'instant' });
}

function restoreReleasesScrollPosition(targetY) {
    if (typeof targetY !== 'number' || isNaN(targetY) || targetY <= 0) return;
    requestAnimationFrame(() => {
        setReleasesScrollTop(targetY);
        requestAnimationFrame(() => {
            setReleasesScrollTop(targetY);
            setTimeout(() => {
                setReleasesScrollTop(targetY);
            }, 60);
        });
    });
}

let releasesScrollDebounce = null;
function handleReleasesScroll() {
    if (state.currentView !== 'releases') return;
    const top = getReleasesScrollTop();
    if (top > 0) {
        releasesState.savedScrollTop = top;
    }
    if (typeof checkInfiniteScrollFallback === 'function') {
        checkInfiniteScrollFallback();
    }

    if (releasesScrollDebounce) clearTimeout(releasesScrollDebounce);
    releasesScrollDebounce = setTimeout(() => {
        if (state.currentView === 'releases') {
            saveReleasesSessionCache();
        }
    }, 150);
}

window.addEventListener('scroll', handleReleasesScroll, { passive: true });

// Platform styling and brand identity map
const OTT_PLATFORMS = {
    netflix: { name: 'Netflix', color: '#E50914', bg: 'rgba(229, 9, 20, 0.15)', border: 'rgba(229, 9, 20, 0.4)' },
    'amazon prime video': { name: 'Prime Video', color: '#00A8E1', bg: 'rgba(0, 168, 225, 0.15)', border: 'rgba(0, 168, 225, 0.4)' },
    'amazon prime': { name: 'Prime Video', color: '#00A8E1', bg: 'rgba(0, 168, 225, 0.15)', border: 'rgba(0, 168, 225, 0.4)' },
    'disney+ hotstar': { name: 'Disney+ Hotstar', color: '#FFCC00', bg: 'rgba(255, 204, 0, 0.15)', border: 'rgba(255, 204, 0, 0.4)' },
    hotstar: { name: 'Hotstar', color: '#FFCC00', bg: 'rgba(255, 204, 0, 0.15)', border: 'rgba(255, 204, 0, 0.4)' },
    zee5: { name: 'Zee5', color: '#c084fc', bg: 'rgba(162, 28, 175, 0.15)', border: 'rgba(162, 28, 175, 0.4)' },
    'sony liv': { name: 'Sony LIV', color: '#818cf8', bg: 'rgba(99, 102, 241, 0.15)', border: 'rgba(99, 102, 241, 0.4)' },
    sonyliv: { name: 'Sony LIV', color: '#818cf8', bg: 'rgba(99, 102, 241, 0.15)', border: 'rgba(99, 102, 241, 0.4)' },
    jiocinema: { name: 'JioCinema', color: '#f43f5e', bg: 'rgba(244, 63, 94, 0.15)', border: 'rgba(244, 63, 94, 0.4)' },
    youtube: { name: 'YouTube', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.15)', border: 'rgba(239, 68, 68, 0.4)' },
};

function getPlatformBadge(provider) {
    const rawName = (provider?.name || '').toLowerCase();
    let match = null;
    for (const key of Object.keys(OTT_PLATFORMS)) {
        if (rawName.includes(key)) {
            match = OTT_PLATFORMS[key];
            break;
        }
    }

    if (!match) {
        let cleanName = (provider?.name || 'OTT')
            .replace(/Amazon Channel|Apple TV Channel|Channel/gi, '')
            .trim();
        if (cleanName.length > 14) cleanName = cleanName.slice(0, 13) + '…';
        match = { name: cleanName, color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.15)', border: 'rgba(56, 189, 248, 0.3)' };
    }

    return `<span class="ott-badge" style="color: ${match.color}; background: ${match.bg}; border-color: ${match.border};" title="${escapeHtml(provider?.name || match.name)}">
        ${provider?.logoUrl ? `<img src="${provider.logoUrl}" alt="${escapeHtml(match.name)}" class="ott-badge-logo" onerror="this.style.display='none'">` : ''}
        <span>${escapeHtml(match.name)}</span>
    </span>`;
}

function syncReleasesStateFromUrl() {
    try {
        const params = new URLSearchParams(window.location.search);
        const urlPage = parseInt(params.get('page'), 10);
        if (!isNaN(urlPage) && urlPage >= 1) {
            releasesState.page = urlPage;
        } else {
            releasesState.page = 1;
        }

        const type = params.get('type');
        if (type && ['all', 'movie', 'series'].includes(type.toLowerCase())) {
            releasesState.typeFilter = type.toLowerCase();
        } else {
            releasesState.typeFilter = 'all';
        }

        const platform = params.get('platform') || params.get('provider');
        if (platform) {
            releasesState.providerFilter = platform.toLowerCase();
        } else {
            releasesState.providerFilter = 'all';
        }

        const industry = params.get('industry');
        if (industry) {
            releasesState.industryFilter = industry.toLowerCase();
        } else {
            releasesState.industryFilter = 'all';
        }

        const sort = params.get('sort');
        if (sort) {
            releasesState.sortBy = sort;
        } else {
            releasesState.sortBy = 'date_desc';
        }

        const search = (params.get('search') || '').trim();
        releasesState.searchQuery = search;
        const searchInput = document.getElementById('mediaCatalogSearchInput');
        if (searchInput) {
            searchInput.value = search;
        }
        const btnClear = document.getElementById('btnClearMediaSearch');
        if (btnClear) {
            btnClear.classList.toggle('hidden', !search);
        }
        if (search) {
            toggleMediaCatalogSearch(true);
        } else {
            toggleMediaCatalogSearch(false);
        }

        // Sync UI form controls
        document.querySelectorAll('.releases-filters-bar .jf-tab-btn').forEach(btn => btn.classList.remove('active'));
        if (releasesState.typeFilter === 'all') document.getElementById('relTabAll')?.classList.add('active');
        else if (releasesState.typeFilter === 'movie') document.getElementById('relTabMovie')?.classList.add('active');
        else if (releasesState.typeFilter === 'series') document.getElementById('relTabSeries')?.classList.add('active');

        document.querySelectorAll('.rel-industry-pill').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.industry === releasesState.industryFilter);
        });
    } catch {}
}

function updateReleasesUrl(push = true) {
    try {
        if (state.currentView !== 'releases') return;
        const url = new URL(window.location.href);
        url.pathname = '/';
        url.searchParams.delete('page'); // Infinite scroll does not need page= in URL

        if (releasesState.typeFilter && releasesState.typeFilter !== 'all') {
            url.searchParams.set('type', releasesState.typeFilter);
        } else {
            url.searchParams.delete('type');
        }

        if (releasesState.providerFilter && releasesState.providerFilter !== 'all') {
            url.searchParams.set('platform', releasesState.providerFilter);
        } else {
            url.searchParams.delete('platform');
            url.searchParams.delete('provider');
        }

        if (releasesState.industryFilter && releasesState.industryFilter !== 'all') {
            url.searchParams.set('industry', releasesState.industryFilter);
        } else {
            url.searchParams.delete('industry');
        }

        if (releasesState.searchQuery) {
            url.searchParams.set('search', releasesState.searchQuery);
        } else {
            url.searchParams.delete('search');
        }

        if (releasesState.sortBy && releasesState.sortBy !== 'date_desc') {
            url.searchParams.set('sort', releasesState.sortBy);
        } else {
            url.searchParams.delete('sort');
        }

        const newPath = url.pathname + (url.search ? url.search : '');
        const currentPath = window.location.pathname + window.location.search;

        if (newPath !== currentPath) {
            if (push) {
                history.pushState({ view: 'releases' }, '', newPath);
            } else {
                history.replaceState({ view: 'releases' }, '', newPath);
            }
        }
    } catch {}
}

function isMediaSearchVisible() {
    const el = document.getElementById('mediaSearchHeader');
    return el && !el.classList.contains('hidden') && el.style.display !== 'none';
}

function toggleMediaCatalogSearch(forceOpen) {
    const header = document.getElementById('mediaSearchHeader');
    const input = document.getElementById('mediaCatalogSearchInput');
    const btn = document.getElementById('btnHeaderAction');
    if (!header) return;

    const currentlyVisible = isMediaSearchVisible();
    // Only use forceOpen if explicitly passed as boolean (ignores PointerEvent/MouseEvent)
    const shouldOpen = typeof forceOpen === 'boolean' ? forceOpen : !currentlyVisible;

    if (shouldOpen) {
        header.classList.remove('hidden');
        header.style.display = 'block';
        if (btn && state.currentView === 'releases') {
            btn.classList.add('search-active');
            btn.innerHTML = `<svg class="tabler-icon" viewBox="0 0 24 24"><path d="M18 6l-12 12"/><path d="M6 6l12 12"/></svg><span id="btnHeaderActionText">Close</span>`;
        }
        setTimeout(() => {
            if (input) {
                input.focus();
                input.select();
            }
        }, 50);
    } else {
        header.classList.add('hidden');
        header.style.display = 'none';
        if (btn && state.currentView === 'releases') {
            btn.classList.remove('search-active');
            btn.innerHTML = `<svg class="tabler-icon" viewBox="0 0 24 24"><path d="M10 10m-7 0a7 7 0 1 0 14 0a7 7 0 1 0 -14 0"/><path d="M21 21l-6 -6"/></svg><span id="btnHeaderActionText">Search</span>`;
        }
        if (releasesState.searchQuery) {
            clearMediaCatalogSearch(true);
        }
    }
}
window.toggleMediaCatalogSearch = toggleMediaCatalogSearch;
window.isMediaSearchVisible = isMediaSearchVisible;

function handleMediaCatalogSearch(query, immediate = false) {
    releasesState.searchQuery = (query || '').trim();
    const btnClear = document.getElementById('btnClearMediaSearch');
    if (btnClear) {
        btnClear.classList.toggle('hidden', !releasesState.searchQuery);
    }

    if (releasesState.searchDebounce) {
        clearTimeout(releasesState.searchDebounce);
        releasesState.searchDebounce = null;
    }

    if (immediate) {
        releasesState.page = 1;
        clearReleasesSessionCache();
        loadNewReleases(1, true, false);
    } else {
        releasesState.searchDebounce = setTimeout(() => {
            releasesState.page = 1;
            clearReleasesSessionCache();
            loadNewReleases(1, true, false);
        }, 350);
    }
}

function clearMediaCatalogSearch(reload = true) {
    releasesState.searchQuery = '';
    const input = document.getElementById('mediaCatalogSearchInput');
    if (input) input.value = '';
    const btnClear = document.getElementById('btnClearMediaSearch');
    if (btnClear) btnClear.classList.add('hidden');
    if (reload) {
        releasesState.page = 1;
        clearReleasesSessionCache();
        loadNewReleases(1, true, false);
    }
}

function setReleasesTypeFilter(type) {
    releasesState.typeFilter = type;
    releasesState.page = 1;

    document.querySelectorAll('.releases-filters-bar .jf-tab-btn').forEach(btn => btn.classList.remove('active'));
    if (type === 'all') document.getElementById('relTabAll')?.classList.add('active');
    else if (type === 'movie') document.getElementById('relTabMovie')?.classList.add('active');
    else if (type === 'series') document.getElementById('relTabSeries')?.classList.add('active');

    clearReleasesSessionCache();
    loadNewReleases(1, true, false);
}

function setReleasesIndustryFilter(ind) {
    releasesState.industryFilter = ind;
    releasesState.page = 1;

    document.querySelectorAll('.rel-industry-pill').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.industry === ind);
    });

    clearReleasesSessionCache();
    loadNewReleases(1, true, false);
}

async function loadNewReleases(page = null, updateUrl = true, preserveScroll = false) {
    if (page === null) {
        syncReleasesStateFromUrl();
        page = releasesState.page || 1;
    } else {
        releasesState.page = page;
    }

    if (!preserveScroll) {
        releasesState.savedScrollTop = 0;
        setReleasesScrollTop(0);
    }

    if (updateUrl) {
        updateReleasesUrl(true);
    }

    const grid = document.getElementById('releasesGrid');
    if (!grid) return;

    // Reset infinite scroll indicators
    showReleasesLoader(false);
    const endEl = document.getElementById('releasesInfiniteEnd');
    if (endEl) endEl.classList.add('hidden');

    releasesState.loading = true;
    releasesState.loadingMore = false;

    grid.innerHTML = `
        <div style="grid-column: 1 / -1; text-align: center; padding: 50px 20px; color: var(--text-muted);">
            <div class="spinner" style="margin: 0 auto 12px;"></div>
            <div>Loading fresh OTT releases...</div>
        </div>
    `;

    try {
        const queryParams = new URLSearchParams({
            page: String(releasesState.page),
            limit: '24',
            type: releasesState.typeFilter,
            provider: releasesState.providerFilter,
            industry: releasesState.industryFilter,
            sort: releasesState.sortBy,
        });

        if (releasesState.searchQuery) {
            queryParams.set('search', releasesState.searchQuery);
        }

        const [releasesRes, statsRes] = await Promise.all([
            fetch(`/api/new-releases?${queryParams.toString()}`, { credentials: 'include' }),
            fetch('/api/new-releases/stats', { credentials: 'include' }).catch(() => null)
        ]);

        const data = await releasesRes.json();
        const stats = statsRes ? await statsRes.json().catch(() => null) : null;

        if (!releasesRes.ok || data?.success === false || (data?.error && !Array.isArray(data?.releases))) {
            throw new Error(data?.error || data?.message || `Failed to load catalog (HTTP ${releasesRes.status})`);
        }

        // Update stats and badges
        if (stats && !stats.error) {
            const countAll = document.getElementById('relCountAll');
            const countMovie = document.getElementById('relCountMovie');
            const countSeries = document.getElementById('relCountSeries');

            if (countAll) countAll.textContent = stats.total || '0';
            if (countMovie) countMovie.textContent = stats.moviesCount || '0';
            if (countSeries) countSeries.textContent = stats.seriesCount || '0';
        }

        releasesState.items = data.releases || [];
        releasesState.total = data.pagination?.total || 0;
        releasesState.totalPages = data.pagination?.totalPages || 1;

        if (releasesState.items.length === 0) {
            grid.innerHTML = `
                <div style="grid-column: 1 / -1; text-align: center; padding: 60px 20px; color: var(--text-muted);">
                    <div style="font-size: 15px; font-weight: 600; color: #fff; margin-bottom: 4px;">No scraper-available releases found</div>
                    <div style="font-size: 12.5px;">Try changing your search query, industry, or OTT platform filters.</div>
                </div>
            `;
            return;
        }

        renderReleaseCards(releasesState.items, false);
        saveReleasesSessionCache();

        if (preserveScroll && releasesState.savedScrollTop > 0) {
            restoreReleasesScrollPosition(releasesState.savedScrollTop);
        }

        setupReleasesInfiniteScroll();

    } catch (err) {
        grid.innerHTML = `
            <div style="grid-column: 1 / -1; text-align: center; padding: 40px; color: var(--accent-rose);">
                <div>Failed to load OTT releases: ${escapeHtml(err.message)}</div>
                <button class="btn-header" style="margin-top: 10px;" onclick="loadNewReleases(1, true, false)">Retry</button>
            </div>
        `;
    } finally {
        releasesState.loading = false;
        releasesState.initialLoadDone = true;
    }
}

const releasesCardsDataMap = new Map();
let releasesCardCounter = 0;

function registerCardData(item) {
    releasesCardCounter++;
    const key = `rc_${releasesCardCounter}`;
    releasesCardsDataMap.set(key, item);
    return key;
}

function handleReleaseCardDownload(cardKey) {
    const item = releasesCardsDataMap.get(cardKey);
    if (!item) {
        console.warn('Release card data not found for key:', cardKey);
        return;
    }
    openDownloadPicker({
        title: item.title,
        year: item.year || (item.releaseDate ? item.releaseDate.slice(0, 4) : ''),
        tmdbId: item.tmdbId || null,
        posterUrl: item.posterUrl || '',
        mediaType: item.mediaType || 'movie',
        overview: item.overview || '',
        trailerKey: item.trailerKey || ''
    });
}
window.handleReleaseCardDownload = handleReleaseCardDownload;

function handleReleaseCardTrailer(cardKey, event) {
    if (event) {
        event.stopPropagation();
        event.preventDefault();
    }
    const item = releasesCardsDataMap.get(cardKey);
    if (!item) return;
    openTrailerModal(item.title, item.trailerKey || '', item.tmdbId, item.mediaType || 'movie', event);
}
window.handleReleaseCardTrailer = handleReleaseCardTrailer;

function handleReleaseCardCopilot(cardKey) {
    const item = releasesCardsDataMap.get(cardKey);
    if (!item) return;
    const year = item.year || (item.releaseDate ? item.releaseDate.slice(0, 4) : '');
    askCopilotRelease(item.title, year);
}
window.handleReleaseCardCopilot = handleReleaseCardCopilot;

function formatPrimaryPlatformLabel(providers) {
    if (!Array.isArray(providers) || providers.length === 0) return 'OTT';
    const raw = String(providers[0]?.name || 'OTT')
        .replace(/Amazon Channel|Apple TV Channel|Channel/gi, '')
        .replace(/Amazon Prime Video/i, 'Prime Video')
        .replace(/Disney\+ Hotstar/i, 'Hotstar')
        .trim();
    return raw.length > 14 ? `${raw.slice(0, 13)}…` : raw || 'OTT';
}

function buildKobraReleaseCard(item, opts = {}) {
    const cardKey = registerCardData(item);
    const posterSrc = item.posterUrl || KOBRA_POSTER_FALLBACK;
    const numRating = item.rating ? Number(item.rating) : 0;
    const ratingBadge = numRating > 0
        ? `<span class="badge-rating"><svg class="tabler-icon star-icon" viewBox="0 0 24 24"><path d="M12 17.75l-6.172 3.245l1.179 -6.873l-5 -4.867l6.9 -1l3.086 -6.253l3.086 6.253l6.9 1l-5 4.867l1.179 6.873z"/></svg>${numRating.toFixed(1)}</span>`
        : '<span></span>';

    const year = item.year || (item.releaseDate ? item.releaseDate.slice(0, 4) : '');
    const isExists = Boolean(item.jellyfinExists);
    const isSeries = item.mediaType === 'series';
    const typeLabel = isSeries
        ? (item.latestSeason && item.latestSeason > 1 ? `Series S${String(item.latestSeason).padStart(2, '0')}` : 'Series')
        : 'Movie';
    const industryLabel = item.industry || 'Cinema';
    const platformLabel = formatPrimaryPlatformLabel(item.providers || []);
    const extraCount = (item.providers || []).length > 1 ? ` +${item.providers.length - 1}` : '';

    const actionBtnHtml = (opts.showInLibraryAction && isExists)
        ? `<button class="btn-card-action in-library" onclick="switchView('jellyfin')" title="Already in your Jellyfin Library">
               <svg class="tabler-icon" viewBox="0 0 24 24"><path d="M5 12l5 5l10 -10"/></svg>
               <span>In Library</span>
           </button>`
        : `<button class="btn-card-action primary" onclick="handleReleaseCardDownload('${cardKey}')" title="Download ${escapeHtml(item.title)}">
               <svg class="tabler-icon" viewBox="0 0 24 24"><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2 -2v-2"/><path d="M7 11l5 5l5 -5"/><path d="M12 4l0 12"/></svg>
               <span>Download</span>
           </button>`;

    return `
        <div class="movie-release-card ${isExists ? 'in-library' : ''}">
            <div class="card-poster-wrap" style="cursor: pointer;" onclick="handleReleaseCardDownload('${cardKey}')">
                <img src="${posterSrc}" alt="${escapeHtml(item.title)}" class="card-poster-img" loading="lazy" onerror="this.onerror=null; this.src=KOBRA_POSTER_FALLBACK;">
                <div class="poster-overlay-gradient"></div>

                <button class="card-play-trailer-btn" onclick="handleReleaseCardTrailer('${cardKey}', event)" title="Watch Trailer" aria-label="Watch Trailer">
                    <svg viewBox="0 0 24 24"><path d="M6 4v16a1 1 0 0 0 1.524 .852l13 -8a1 1 0 0 0 0 -1.704l-13 -8a1 1 0 0 0 -1.524 .852z"/></svg>
                </button>

                <div class="card-top-badges">
                    ${ratingBadge}
                    ${isExists ? `<span class="badge-jellyfin-in" title="Available in Jellyfin Library">In Library</span>` : ''}
                </div>
            </div>

            <div class="card-body-content">
                <div class="card-title-row">
                    <h3 class="card-movie-title" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</h3>
                    ${year ? `<span class="card-movie-year">${escapeHtml(year)}</span>` : ''}
                </div>

                <div class="card-meta-line">
                    <span class="card-meta-left">${escapeHtml(typeLabel)}<span class="card-meta-dot">·</span>${escapeHtml(industryLabel)}</span>
                    <span class="card-platform-chip" title="${escapeHtml((item.providers || []).map(p => p.name).join(', ') || 'OTT')}">${escapeHtml(platformLabel + extraCount)}</span>
                </div>

                <div class="card-bottom-actions">
                    ${actionBtnHtml}
                </div>
            </div>
        </div>
    `;
}

function generateReleaseCardsHtml(items) {
    return items.map(item => buildKobraReleaseCard(item, { showInLibraryAction: false })).join('');
}

function renderReleaseCards(items, append = false) {
    const grid = document.getElementById('releasesGrid');
    if (!grid) return;

    const cardsHtml = generateReleaseCardsHtml(items);
    if (append) {
        grid.insertAdjacentHTML('beforeend', cardsHtml);
    } else {
        grid.innerHTML = cardsHtml;
    }
}

function showReleasesLoader(show) {
    const loader = document.getElementById('releasesInfiniteLoader');
    if (loader) {
        loader.classList.toggle('hidden', !show);
    }
}

function showReleasesEndIndicator() {
    showReleasesLoader(false);
    const endEl = document.getElementById('releasesInfiniteEnd');
    if (endEl) {
        if (releasesState.items && releasesState.items.length > 0) {
            endEl.classList.remove('hidden');
        } else {
            endEl.classList.add('hidden');
        }
    }
}

async function loadMoreReleases() {
    if (releasesState.loading || releasesState.loadingMore) return;
    if (releasesState.page >= releasesState.totalPages) {
        showReleasesEndIndicator();
        return;
    }

    releasesState.loadingMore = true;
    showReleasesLoader(true);

    const nextPage = releasesState.page + 1;

    try {
        const queryParams = new URLSearchParams({
            page: String(nextPage),
            limit: '24',
            type: releasesState.typeFilter,
            provider: releasesState.providerFilter,
            industry: releasesState.industryFilter,
            sort: releasesState.sortBy,
        });

        if (releasesState.searchQuery) {
            queryParams.set('search', releasesState.searchQuery);
        }

        const res = await fetch(`/api/new-releases?${queryParams.toString()}`, { credentials: 'include' });
        const data = await res.json();
        if (!res.ok || data?.success === false || (data?.error && !Array.isArray(data?.releases))) {
            throw new Error(data?.error || data?.message || `Failed to load more releases (HTTP ${res.status})`);
        }
        const rawNewItems = data.releases || [];
        const existingKeys = new Set((releasesState.items || []).map(x => `${x.mediaType}_${x.tmdbId}`));
        const newItems = rawNewItems.filter(x => {
            const k = `${x.mediaType}_${x.tmdbId}`;
            if (existingKeys.has(k)) return false;
            existingKeys.add(k);
            return true;
        });

        if (newItems.length > 0) {
            releasesState.page = nextPage;
            releasesState.totalPages = data.pagination?.totalPages || releasesState.totalPages;
            releasesState.total = data.pagination?.total || releasesState.total;
            releasesState.items.push(...newItems);

            renderReleaseCards(newItems, true); // true = append
            saveReleasesSessionCache();
        } else if (rawNewItems.length > 0) {
            releasesState.page = nextPage;
        }

        if (releasesState.page >= releasesState.totalPages || rawNewItems.length === 0) {
            showReleasesEndIndicator();
            if (releasesState.scrollObserver) {
                releasesState.scrollObserver.disconnect();
                releasesState.scrollObserver = null;
            }
        } else {
            showReleasesLoader(false);
        }
    } catch (err) {
        console.error('Failed to load more releases:', err);
        showToast(err.message || 'Failed to load more releases', 'error');
        showReleasesLoader(false);
    } finally {
        releasesState.loadingMore = false;
    }
}

function checkInfiniteScrollFallback() {
    if (state.currentView !== 'releases' || releasesState.loading || releasesState.loadingMore) return;
    if (releasesState.page >= releasesState.totalPages) return;

    const sentinel = document.getElementById('releasesInfiniteScrollSentinel');
    if (!sentinel) return;

    const rect = sentinel.getBoundingClientRect();
    const windowHeight = window.innerHeight || document.documentElement.clientHeight;
    if (rect.top <= windowHeight + 800) {
        loadMoreReleases();
    }
}

function setupReleasesInfiniteScroll() {
    const sentinel = document.getElementById('releasesInfiniteScrollSentinel');
    if (!sentinel) return;

    if (releasesState.scrollObserver) {
        releasesState.scrollObserver.disconnect();
        releasesState.scrollObserver = null;
    }

    if (releasesState.page >= releasesState.totalPages && releasesState.items && releasesState.items.length > 0) {
        showReleasesEndIndicator();
        return;
    }

    const viewEl = document.getElementById('view-releases');
    const rootEl = (viewEl && getComputedStyle(viewEl).overflowY !== 'visible') ? viewEl : null;

    releasesState.scrollObserver = new IntersectionObserver((entries) => {
        const entry = entries[0];
        if (entry && entry.isIntersecting) {
            if (!releasesState.loading && !releasesState.loadingMore && releasesState.page < releasesState.totalPages) {
                loadMoreReleases();
            }
        }
    }, {
        root: rootEl,
        rootMargin: '800px 0px',
        threshold: 0.01
    });

    releasesState.scrollObserver.observe(sentinel);
}

function goToReleasesPage(targetPage) {
    if (targetPage > releasesState.page) {
        loadMoreReleases();
    }
}
window.goToReleasesPage = goToReleasesPage;

function filterReleasesByPlatform(platform) {
    releasesState.providerFilter = platform;
    document.querySelectorAll('.ott-metric-card').forEach(card => {
        const attr = (card.getAttribute('onclick') || '').toLowerCase();
        card.classList.toggle('active', attr.includes(`'${platform}'`));
    });
    clearReleasesSessionCache();
    loadNewReleases(1, true, false);
}

function filterReleasesByIndustry(industry) {
    releasesState.industryFilter = industry;
    document.querySelectorAll('#industryFilterPills .pill-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.industry === industry);
    });
    clearReleasesSessionCache();
    loadNewReleases(1, true, false);
}

function handleReleasesSortChange() {
    const select = document.getElementById('releasesSortSelect');
    releasesState.sortBy = select?.value || 'date_desc';
    clearReleasesSessionCache();
    loadNewReleases(1, true, false);
}

function directSearchRelease(title, year) {
    askCopilotRelease(title, year);
}

function askCopilotRelease(title, year) {
    switchView('chat');
    const chatInput = document.getElementById('chatInput');
    if (chatInput) {
        chatInput.value = `${title} ${year ? year : ''}`.trim();
        sendChatMessage();
    }
}

async function addReleaseToWatchlist(title, year) {
    try {
        const res = await fetch('/api/requested-media', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ title, type: 'movie', year })
        });
        const data = await res.json();
        if (data.success) {
            showToast(`Added "${title}" to Requested Media`, 'success');
        } else {
            showToast(data.error || 'Failed to request', 'error');
        }
    } catch (err) {
        showToast(err.message, 'error');
    }
}

// ==========================================================================
// DEDICATED DOWNLOAD PICKER (JELLYSEERR / RADARR STYLE SCRAPER INTEGRATION)
// ==========================================================================
const downloadPickerState = {
    title: '',
    searchQuery: '',
    year: '',
    tmdbId: null,
    mediaType: 'movie',
    posterUrl: '',
    overview: '',
    trailerKey: null,
    searchId: null,
    scraperResults: [],
    loading: false,
    selectedRelease: null
};

function openDownloadPicker(media) {
    closePickerFormatsModal();
    if (!media || (!media.title && !media.searchQuery)) return;
    
    downloadPickerState.title = media.title || media.searchQuery || 'Media';
    downloadPickerState.searchQuery = media.searchQuery || media.title || '';
    downloadPickerState.year = media.year || '';
    downloadPickerState.tmdbId = media.tmdbId || null;
    downloadPickerState.mediaType = media.mediaType === 'series' ? 'series' : 'movie';
    downloadPickerState.posterUrl = media.posterUrl || KOBRA_POSTER_FALLBACK;
    downloadPickerState.overview = media.overview || '';
    downloadPickerState.trailerKey = media.trailerKey || null;
    downloadPickerState.flickRequestId = media.flickRequestId || null;
    downloadPickerState.scraperResults = [];
    downloadPickerState.selectedRelease = null;

    // Update UI elements in hero
    const posterEl = document.getElementById('pickerPosterImg');
    const titleEl = document.getElementById('pickerHeroTitle');
    const yearEl = document.getElementById('pickerHeroYear');
    const typeBadge = document.getElementById('pickerHeroTypeBadge');
    const overviewEl = document.getElementById('pickerHeroOverview');
    const trailerBtn = document.getElementById('btnPickerTrailer');
    const crumbTitle = document.getElementById('pickerCrumbTitle');
    const customInput = document.getElementById('pickerCustomSearchInput');
    const statusNote = document.getElementById('pickerHeroStatusNote');

    if (posterEl) posterEl.src = downloadPickerState.posterUrl;
    if (titleEl) titleEl.textContent = downloadPickerState.title;
    if (yearEl) yearEl.textContent = downloadPickerState.year ? `(${downloadPickerState.year})` : '';
    if (typeBadge) {
        typeBadge.textContent = downloadPickerState.mediaType === 'series' ? 'TV Series' : 'Movie';
        typeBadge.className = `card-type-tag ${downloadPickerState.mediaType === 'series' ? 'series' : 'movie'}`;
    }
    if (overviewEl) overviewEl.textContent = downloadPickerState.overview || 'No synopsis available.';
    if (crumbTitle) crumbTitle.textContent = `${downloadPickerState.title} ${downloadPickerState.year ? '(' + downloadPickerState.year + ')' : ''}`;
    if (customInput) customInput.value = downloadPickerState.searchQuery || downloadPickerState.title;
    if (statusNote) statusNote.textContent = 'Searching scraper index for HD/OTT releases...';

    if (trailerBtn) {
        if (downloadPickerState.trailerKey || downloadPickerState.tmdbId) {
            trailerBtn.style.display = 'inline-flex';
        } else {
            trailerBtn.style.display = 'none';
        }
    }

    // Capture current scroll before switching view
    if (state.currentView === 'releases') {
        releasesState.savedScrollTop = getReleasesScrollTop();
        saveReleasesSessionCache();
    }

    // Switch view to download-picker without auto-pushing default route
    state.currentView = 'download-picker';
    document.querySelectorAll('.nav-link').forEach(link => {
        link.classList.toggle('active', link.dataset.view === 'releases'); // highlight Media nav
    });
    document.querySelectorAll('.view-container').forEach(c => {
        c.classList.toggle('active', c.id === 'view-download-picker');
    });
    const headerTitle = document.getElementById('headerViewTitle');
    if (headerTitle) headerTitle.textContent = 'Download Media';

    // Update browser URL (Real pushState link so user can share or use browser back button)
    const url = new URL(window.location.href);
    url.pathname = '/download/select';
    url.searchParams.set('title', downloadPickerState.title);
    if (downloadPickerState.searchQuery && downloadPickerState.searchQuery !== downloadPickerState.title) {
        url.searchParams.set('search', downloadPickerState.searchQuery);
    }
    if (downloadPickerState.year) url.searchParams.set('year', downloadPickerState.year);
    if (downloadPickerState.tmdbId) url.searchParams.set('tmdbId', String(downloadPickerState.tmdbId));
    if (downloadPickerState.mediaType) url.searchParams.set('type', downloadPickerState.mediaType);
    if (downloadPickerState.posterUrl && !downloadPickerState.posterUrl.includes('placeholder')) {
        url.searchParams.set('poster', downloadPickerState.posterUrl);
    }
    history.pushState({ view: 'download-picker', title: downloadPickerState.title }, '', url.toString());

    // Auto-search scraper service with clean query
    const targetSearch = downloadPickerState.searchQuery || downloadPickerState.title;
    searchScraperForPicker(targetSearch, downloadPickerState.year, downloadPickerState.mediaType);
}

function initDownloadPickerFromUrl() {
    closePickerFormatsModal();
    const params = new URLSearchParams(window.location.search);
    const searchParam = params.get('search');
    const titleParam = params.get('title');
    const title = titleParam || searchParam;
    if (!title) {
        switchView('releases', true);
        return;
    }
    const year = params.get('year') || '';
    const tmdbId = params.get('tmdbId') ? Number(params.get('tmdbId')) : null;
    const mediaType = params.get('type') || 'movie';
    const posterUrl = params.get('poster') || '';
    const overview = params.get('overview') || '';

    // Prefer search query if passed specifically
    const searchQuery = searchParam || title;

    openDownloadPicker({
        title,
        searchQuery,
        year,
        tmdbId,
        mediaType,
        posterUrl,
        overview
    });
}

function closeDownloadPicker() {
    closePickerFormatsModal();
    if (window.history.length > 1 && window.history.state && window.history.state.view === 'download-picker') {
        window.history.back();
    } else {
        switchView('releases', true);
    }
}

function playPickerTrailer() {
    if (downloadPickerState.trailerKey || downloadPickerState.tmdbId) {
        openTrailerModal(downloadPickerState.title, downloadPickerState.trailerKey, downloadPickerState.tmdbId, downloadPickerState.mediaType);
    }
}

async function searchScraperForPicker(searchTitle, year, type) {
    closePickerFormatsModal();
    const grid = document.getElementById('pickerReleasesGrid');
    const badge = document.getElementById('pickerResultsCountBadge');
    const statusNote = document.getElementById('pickerHeroStatusNote');

    const cleanSearch = (searchTitle || '').trim();
    if (!cleanSearch) return;

    if (!grid) return;
    grid.innerHTML = `
        <div class="picker-loading-state" style="grid-column: 1 / -1; text-align: center; padding: 45px 20px; color: var(--text-muted);">
            <div class="spinner" style="margin: 0 auto 12px;"></div>
            <div>Searching scraper service (dl.pallabdev.in) for <strong>${escapeHtml(cleanSearch)}</strong>...</div>
        </div>
    `;
    if (badge) badge.textContent = 'Searching...';

    try {
        const res = await fetch('/api/search', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
                title: cleanSearch,
                type: type || 'all',
                year: year || ''
            })
        });

        const data = await res.json();
        if (!res.ok || data?.success === false || (data?.error && !Array.isArray(data?.results))) {
            throw new Error(data?.error || data?.message || `Search failed (HTTP ${res.status})`);
        }
        downloadPickerState.searchId = data.searchId;
        const results = data.results || [];
        downloadPickerState.scraperResults = results;

        if (badge) badge.textContent = `${results.length} release${results.length === 1 ? '' : 's'} found`;
        if (statusNote) {
            statusNote.textContent = results.length > 0 
                ? `Found ${results.length} release options from scraper.`
                : `No exact release matches found. Try adjusting the search query above.`;
        }

        if (results.length === 0) {
            grid.innerHTML = `
                <div class="picker-empty-state" style="grid-column: 1 / -1; text-align: center; padding: 45px 20px; background: rgba(255,255,255,0.02); border: 1px dashed rgba(255,255,255,0.1); border-radius: 12px;">
                    <div style="margin-bottom: 10px; display: inline-flex; color: var(--text-muted);">${tablerIcon('search', 32)}</div>
                    <h4 style="color: #fff; margin-bottom: 6px;">No Scraper Releases Found for "${escapeHtml(cleanSearch)}"</h4>
                    <p style="color: var(--text-muted); font-size: 13px; max-width: 450px; margin: 0 auto 16px;">
                        The title could not be matched automatically. Try entering an alternate spelling (e.g. without apostrophes) in the search box above.
                    </p>
                </div>
            `;
            return;
        }

        grid.innerHTML = results.map((rel, idx) => {
            let thumb = (rel.thumbnail || '').trim();
            thumb = thumb.replace(/^https?:\/\/i\d+\.wp\.com\//i, 'https://');
            if (/imagetot\.com|extraimage\.net|extraimages\.net|jiopic\.com|keepimg\.com/i.test(thumb)) {
                thumb = '';
            }
            const hasThumb = Boolean(thumb);
            const safeThumb = hasThumb ? escapeHtml(thumb).replace(/'/g, "\\'") : '';
            const srcName = rel.source || (rel.sourceType === 'vegamovies' ? 'Vegamovies' : (rel.sourceType === 'modlist' ? 'Modlist' : 'HDHub4u'));
            const srcClass = (rel.sourceType === 'vegamovies') ? 'source' : ((rel.sourceType === 'modlist' || (rel.source && (rel.source.includes('UHD') || rel.source.includes('MoviesMod')))) ? 'best' : 'quality');
            const qTags = Array.isArray(rel.qualityTags) ? rel.qualityTags : [];
            const cats = Array.isArray(rel.categories) ? rel.categories : (Array.isArray(rel.category) ? rel.category : (typeof rel.category === 'string' && rel.category ? [rel.category] : []));

            return `
                <div class="picker-release-card ${rel.isBest ? 'best-match' : ''}">
                    <div class="picker-release-thumb-wrap ${hasThumb ? '' : 'no-thumb'}">
                        ${hasThumb ? `
                            <div class="picker-release-thumb-bg" style="background-image: url('${safeThumb}');"></div>
                            <img src="${safeThumb}" 
                                 alt="${escapeHtml(rel.name)}" 
                                 class="picker-release-thumb" 
                                 referrerpolicy="no-referrer"
                                 loading="lazy" 
                                 onerror="this.onerror=null; this.style.display='none'; if(this.previousElementSibling) this.previousElementSibling.style.display='none'; const wrap = this.closest('.picker-release-thumb-wrap'); if(wrap) wrap.classList.add('no-thumb'); const ph = wrap ? wrap.querySelector('.picker-no-thumb-placeholder') : null; if(ph) ph.style.display='flex';">
                        ` : ''}
                        <div class="picker-no-thumb-placeholder" style="${hasThumb ? 'display: none;' : 'display: flex;'}">
                            <svg class="tabler-icon" viewBox="0 0 24 24" style="width: 32px; height: 32px; stroke-width: 1.5; color: rgba(255,255,255,0.25);">
                                <path d="M4 4m0 2a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2z"/>
                                <path d="M8 4l0 16"/>
                                <path d="M16 4l0 16"/>
                                <path d="M4 8l4 0"/>
                                <path d="M4 16l4 0"/>
                                <path d="M4 12l16 0"/>
                                <path d="M16 8l4 0"/>
                                <path d="M16 16l4 0"/>
                            </svg>
                            <span style="font-size: 11px; color: var(--text-muted); font-weight: 500; margin-top: 6px;">No Thumbnail Available</span>
                        </div>
                        <div style="position: absolute; top: 8px; left: 8px; display: flex; flex-direction: column; gap: 4px; z-index: 2;">
                            <span class="chip ${srcClass}" style="font-size: 9.5px; font-weight: 700; text-transform: uppercase; padding: 2px 7px; backdrop-filter: blur(8px); box-shadow: 0 2px 6px rgba(0,0,0,0.5);">${escapeHtml(srcName)}</span>
                            ${rel.isBest ? `<span class="badge-best-match" style="position: static;">Top Match</span>` : ''}
                        </div>
                    </div>
                    <div class="picker-release-body">
                        <div class="picker-release-title" title="${escapeHtml(rel.name)}">${escapeHtml(rel.name)}</div>
                        <div class="picker-release-meta">
                            <span class="chip ${srcClass}" style="font-size: 9px; font-weight: 700; padding: 1px 6px;">${escapeHtml(srcName)}</span>
                            ${rel.post_date ? `<span class="picker-meta-item"><svg class="tabler-icon" style="width:12px;height:12px;" viewBox="0 0 24 24"><path d="M4 5m0 2a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2z"/><path d="M16 3l0 4"/><path d="M8 3l0 4"/><path d="M4 11l16 0"/></svg> ${escapeHtml(rel.post_date)}</span>` : ''}
                            ${rel.stars && rel.stars.length ? `<span class="picker-meta-item"><svg class="tabler-icon" style="width:12px;height:12px;color:#fbbf24;" viewBox="0 0 24 24"><path d="M12 17.75l-6.172 3.245l1.179 -6.873l-5 -4.867l6.9 -1l3.086 -6.253l3.086 6.253l6.9 1l-5 4.867l1.179 6.873z"/></svg> ${escapeHtml(rel.stars.slice(0, 2).join(', '))}</span>` : ''}
                        </div>
                        ${(qTags.length > 0 || cats.length > 0) ? `
                            <div class="picker-release-tags">
                                ${qTags.map(q => `<span class="picker-tag" style="background: rgba(16,185,129,0.15); color: #34d399; border: 1px solid rgba(16,185,129,0.3); font-weight: 600;">${escapeHtml(q)}</span>`).join('')}
                                ${cats.slice(0, 4).map(c => `<span class="picker-tag">${escapeHtml(c)}</span>`).join('')}
                            </div>
                        ` : ''}
                        <div class="picker-release-actions">
                            <button class="btn-picker-select" onclick="handlePickerReleaseClick(${idx}, this)">
                                <svg class="tabler-icon" viewBox="0 0 24 24"><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2 -2v-2"/><path d="M7 11l5 5l5 -5"/><path d="M12 4l0 12"/></svg>
                                <span>Inspect Download Options</span>
                            </button>
                        </div>
                    </div>
                </div>
            `;
        }).join('');

    } catch (err) {
        if (grid) {
            grid.innerHTML = `
                <div style="grid-column: 1 / -1; color: var(--accent-rose); padding: 30px; text-align: center;">
                    Failed to search scraper index: ${escapeHtml(err.message)}
                </div>
            `;
        }
    }
}

function handlePickerReleaseClick(idx, btnElement) {
    const rel = downloadPickerState.scraperResults && downloadPickerState.scraperResults[idx];
    if (!rel) {
        console.warn('Scraper release not found at index:', idx);
        return;
    }
    return withButtonLoading(btnElement, 'Loading Options...', () => selectScraperRelease(rel.url, rel.name, btnElement), { lockKey: `picker-rel-${idx}` });
}

function triggerPickerCustomSearch(btnEl = null) {
    closePickerFormatsModal();
    const input = document.getElementById('pickerCustomSearchInput');
    const query = input ? input.value.trim() : '';
    if (!query) return;
    return withButtonLoading(btnEl, 'Searching...', () => searchScraperForPicker(query, downloadPickerState.year, downloadPickerState.mediaType), { lockKey: 'picker-custom-search' });
}

async function selectScraperRelease(targetUrl, releaseName, btnElement) {
    downloadPickerState.currentTargetUrl = targetUrl;
    downloadPickerState.currentReleaseName = releaseName;
    const modal = document.getElementById('pickerFormatsModal');
    const titleEl = document.getElementById('pickerFormatsTitle');
    const subEl = document.getElementById('pickerFormatsSubtitle');
    const bodyEl = document.getElementById('pickerFormatsBody');

    if (modal) {
        modal.classList.remove('hidden');
    }

    if (titleEl) {
        const fullTitle = releaseName || downloadPickerState.title;
        titleEl.textContent = fullTitle;
        titleEl.title = fullTitle;
    }
    if (subEl) subEl.textContent = 'Inspecting available download streams & server links...';

    if (bodyEl) {
        bodyEl.innerHTML = `
            <div style="text-align: center; padding: 40px 20px; color: var(--text-secondary);">
                <div class="spinner" style="margin: 0 auto 12px;"></div>
                <div>Resolving direct download links & quality packages...</div>
            </div>
        `;
    }

    try {
        const res = await fetch('/api/media/details', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ targetUrl })
        });
        const data = await res.json();
        if (btnElement && btnElement.dataset.origHtml) {
            btnElement.innerHTML = btnElement.dataset.origHtml;
        }
        if (data.success && data.details) {
            if (subEl) subEl.textContent = data.details.isSeries ? 'Available Season Batches & Episodes' : 'Select your desired quality';
            if (bodyEl) renderDrawerContent(bodyEl, data.details, targetUrl, releaseName);
        } else {
            if (bodyEl) {
                bodyEl.innerHTML = `
                    <div style="color: var(--accent-rose); padding: 30px 20px; text-align: center;">
                        <div style="margin-bottom: 8px; display: inline-flex; color: var(--accent-amber);">${tablerIcon('alert', 24)}</div>
                        <div>${escapeHtml(data.error || 'No download formats found for this release')}</div>
                        <button class="btn-primary" style="margin-top: 16px;" onclick="retrySelectScraperRelease()">Retry Inspection</button>
                    </div>
                `;
            }
        }
    } catch (err) {
        if (btnElement && btnElement.dataset.origHtml) {
            btnElement.innerHTML = btnElement.dataset.origHtml;
        }
        if (bodyEl) {
            bodyEl.innerHTML = `
                <div style="color: var(--accent-rose); padding: 30px 20px; text-align: center;">
                    <div style="margin-bottom: 8px; display: inline-flex; color: var(--accent-amber);">${tablerIcon('alert', 24)}</div>
                    <div>Failed to retrieve formats: ${escapeHtml(err.message)}</div>
                    <button class="btn-primary" style="margin-top: 16px;" onclick="retrySelectScraperRelease()">Retry</button>
                </div>
            `;
        }
    }
}

function retrySelectScraperRelease() {
    if (downloadPickerState.currentTargetUrl) {
        selectScraperRelease(downloadPickerState.currentTargetUrl, downloadPickerState.currentReleaseName);
    }
}

function closePickerFormatsModal() {
    const modal = document.getElementById('pickerFormatsModal');
    if (modal) modal.classList.add('hidden');
    const bodyEl = document.getElementById('pickerFormatsBody');
    if (bodyEl) bodyEl.innerHTML = '';
}

// ==========================================================================
// STREAM LINK INSPECTOR & HOP DIAGNOSTICS MODAL
// ==========================================================================
async function openStreamInspector(requestId, btnEl = null) {
    if (!requestId) return;
    return withButtonLoading(btnEl, 'Loading...', async () => {
        const modal = document.getElementById('streamInspectorModal');
        const titleEl = document.getElementById('streamInspectorTitle');
        const subEl = document.getElementById('streamInspectorSubtitle');
        const bodyEl = document.getElementById('streamInspectorBody');
        if (!modal || !bodyEl) return;

        modal.classList.remove('hidden');
        if (titleEl) titleEl.textContent = 'Stream Link Inspector';
        if (subEl) subEl.textContent = `Inspecting download session: ${requestId}`;

        bodyEl.innerHTML = `
            <div style="text-align: center; padding: 40px 20px; color: var(--text-muted);">
                <div class="spinner" style="margin: 0 auto 12px;"></div>
                <div>Loading stream hops & server connections...</div>
            </div>
        `;

        try {
            const res = await fetch(`/api/download/inspect/${encodeURIComponent(requestId)}`, { credentials: 'include' });
            const data = await res.json();
            if (!data.success) {
                bodyEl.innerHTML = `
                    <div style="text-align: center; padding: 30px; color: var(--accent-rose);">
                        <div style="margin-bottom: 8px; display: inline-flex; color: var(--accent-amber);">${tablerIcon('alert', 24)}</div>
                        <div>${escapeHtml(data.error || 'Failed to inspect stream')}</div>
                    </div>
                `;
                return;
            }

        const trace = data.trace || {};
        const dl = data.download || {};
        const title = trace.title || dl.title || 'Media Stream';
        const servers = trace.servers || [];
        const targetUrl = trace.targetUrl || dl.url || '';
        const linkUrl = trace.linkUrl || '';
        const fileSize = trace.fileSize || dl.fileSize || 'Direct Stream';
        const fileName = trace.fileName || dl.downloadPath || '';

        if (titleEl) titleEl.textContent = `Inspector: ${title}`;
        if (subEl) subEl.textContent = `Job ID: ${requestId} · Status: ${dl.status || 'active'} · Size: ${fileSize}`;

        bodyEl.innerHTML = `
            <div class="inspector-summary-box" style="background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08); border-radius: 10px; padding: 14px; margin-bottom: 16px;">
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px; font-size: 12px;">
                    <div><span style="color: var(--text-muted);">Media File:</span> <strong style="color: #fff; word-break: break-all;">${escapeHtml(fileName || title)}</strong></div>
                    <div><span style="color: var(--text-muted);">Active Status:</span> <span class="status-badge ${dl.status || 'active'}">${escapeHtml(dl.status || 'queued')}</span></div>
                    <div><span style="color: var(--text-muted);">Total CDN Endpoints:</span> <strong style="color: var(--accent-cyan);">${servers.length} Servers</strong></div>
                    <div><span style="color: var(--text-muted);">Resolved At:</span> <span style="color: var(--text-secondary);">${trace.resolvedAt ? new Date(trace.resolvedAt).toLocaleTimeString() : 'Recent'}</span></div>
                </div>
            </div>

            <!-- Hop 1: Scraper Target / Gateway Link -->
            <div class="stage-step-card completed" style="margin-bottom: 12px;">
                <div class="stage-step-header">
                    <div style="display: flex; align-items: center; gap: 8px;">
                        <span class="stage-step-num">1</span>
                        <strong style="font-size: 13.5px; color: #fff;">Initial Gateway / Portal Source</strong>
                    </div>
                    <span class="stage-status-badge completed">Bypassed (0s)</span>
                </div>
                <div class="inspector-url-box">
                    <code>${escapeHtml(targetUrl || linkUrl || 'Direct scraper resolution')}</code>
                    ${(targetUrl || linkUrl) ? `<button class="btn-copy-url" onclick="copyInspectorLink('${escapeHtml(targetUrl || linkUrl).replace(/'/g, "\\'")}', this)">Copy</button>` : ''}
                </div>
            </div>

            <!-- Hop 2: Direct High-Speed CDN Servers (HubCloud, Google, Pixeldrain, CF) -->
            <div class="stage-step-card active" style="margin-bottom: 12px;">
                <div class="stage-step-header">
                    <div style="display: flex; align-items: center; gap: 8px;">
                        <span class="stage-step-num">2</span>
                        <strong style="font-size: 13.5px; color: #fff;">Direct Download Streams & CDN Endpoints (${servers.length})</strong>
                    </div>
                    <span class="stage-status-badge active">Active CDN</span>
                </div>
                <div class="inspector-servers-list" style="display: flex; flex-direction: column; gap: 8px; margin-top: 8px;">
                    ${servers.length === 0 ? `
                        <div style="color: var(--text-muted); font-size: 12px; padding: 10px;">Direct stream handled via automated worker bypass.</div>
                    ` : servers.map((srv, sIdx) => `
                        <div class="inspector-server-item" style="background: rgba(0,0,0,0.3); border: 1px solid rgba(255,255,255,0.06); border-radius: 8px; padding: 10px 12px;">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                                <div style="display: flex; align-items: center; gap: 6px;">
                                    <span class="chip ${sIdx === 0 ? 'best' : 'quality'}" style="font-size: 9px;">Server #${sIdx + 1}</span>
                                    <strong style="font-size: 12px; color: #fff;">${escapeHtml(srv.server_name || srv.server_type || 'Direct Stream')}</strong>
                                </div>
                                <span style="font-size: 11px; color: var(--accent-emerald); font-weight: 600;">${escapeHtml(srv.file_size || fileSize)}</span>
                            </div>
                            <div class="inspector-url-box">
                                <code>${escapeHtml(srv.download_url)}</code>
                                <button class="btn-copy-url" onclick="copyInspectorLink('${escapeHtml(srv.download_url).replace(/'/g, "\\'")}', this)">Copy Stream Link</button>
                            </div>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
        } catch (err) {
            bodyEl.innerHTML = `
                <div style="text-align: center; padding: 30px; color: var(--accent-rose);">
                    Failed to inspect: ${escapeHtml(err.message)}
                </div>
            `;
        }
    }, { lockKey: `inspect-${requestId}` });
}

function closeStreamInspector() {
    const modal = document.getElementById('streamInspectorModal');
    if (modal) modal.classList.add('hidden');
}

function copyInspectorLink(text, btnElement) {
    if (!text) return;
    navigator.clipboard.writeText(text).then(() => {
        if (btnElement) {
            const orig = btnElement.innerHTML;
            btnElement.innerHTML = `${tablerIcon('check', 12)} Copied!`;
            btnElement.style.color = 'var(--accent-emerald)';
            setTimeout(() => {
                btnElement.innerHTML = orig;
                btnElement.style.color = '';
            }, 1800);
        }
        showToast('Link copied to clipboard', 'success');
    }).catch(() => {
        showToast('Could not copy link to clipboard', 'error');
    });
}

// ==========================================================================
// REAL-TIME SCRAPER STAGE-BY-STAGE PREVIEW MONITOR
// ==========================================================================
let scraperMonitorStartTime = 0;
let scraperMonitorTimerInterval = null;

const SCRAPER_STAGES = [
    { num: 1, title: 'Multi-Source Search & Query Normalization', desc: 'Stripping noise, generating search variants across HDHub4u, Vegamovies & Modlist' },
    { num: 2, title: 'Portal Mirror Discovery & Pingora Index', desc: 'Querying high-speed cluster with automated failover routing' },
    { num: 3, title: '0s Mediator & Fast Gateway Bypass', desc: 'Instant 0ms base64/rot13 extraction across GreenMotors, HBLinks & HubCloud' },
    { num: 4, title: 'Quality Packaging & Format Matrix', desc: 'Categorizing 4K UHD, 1080p FHD, 720p HD streams and batch season episodes' },
    { num: 5, title: 'Direct 10Gbps CDN Stream Readiness', desc: 'Verifying Google Video CDN, Pixeldrain API, and Cloudflare Workers endpoints' },
];

function openScraperLiveMonitor(queryTitle) {
    const modal = document.getElementById('scraperLiveMonitorModal');
    const titleEl = document.getElementById('scraperLiveMonitorTitle');
    const subEl = document.getElementById('scraperLiveMonitorSubtitle');
    const bodyEl = document.getElementById('scraperLiveMonitorBody');
    const timerEl = document.getElementById('scraperLiveMonitorTotalTimer');
    if (!modal || !bodyEl) return;

    modal.classList.remove('hidden');
    scraperMonitorStartTime = Date.now();
    const qTitle = queryTitle || downloadPickerState.searchQuery || downloadPickerState.title || 'Media';
    if (titleEl) titleEl.textContent = `Scraper Pipeline: ${qTitle}`;
    if (subEl) subEl.textContent = 'Live stage-by-stage measurement across scraper search, bypass, and direct streams';

    if (timerEl) {
        timerEl.textContent = '0 ms';
        if (scraperMonitorTimerInterval) clearInterval(scraperMonitorTimerInterval);
        scraperMonitorTimerInterval = setInterval(() => {
            const elapsed = Date.now() - scraperMonitorStartTime;
            timerEl.textContent = `${elapsed} ms`;
        }, 100);
    }

    bodyEl.innerHTML = SCRAPER_STAGES.map(stg => `
        <div class="stage-step-card ${stg.num === 1 ? 'active' : 'pending'}" id="scraperStageCard-${stg.num}">
            <div class="stage-step-header">
                <div style="display: flex; align-items: center; gap: 8px;">
                    <span class="stage-step-num" id="scraperStageNum-${stg.num}">${stg.num}</span>
                    <div>
                        <strong style="font-size: 13px; color: #fff;">${escapeHtml(stg.title)}</strong>
                        <div style="font-size: 11.5px; color: var(--text-muted); margin-top: 1px;" id="scraperStageDesc-${stg.num}">${escapeHtml(stg.desc)}</div>
                    </div>
                </div>
                <div style="display: flex; align-items: center; gap: 8px;">
                    <span class="stage-timer-badge" id="scraperStageTimer-${stg.num}">--</span>
                    <span class="stage-status-badge ${stg.num === 1 ? 'active' : 'pending'}" id="scraperStageBadge-${stg.num}">${stg.num === 1 ? 'Processing...' : 'Waiting'}</span>
                </div>
            </div>
            <div class="stage-preview-details hidden" id="scraperStageDetails-${stg.num}" style="margin-top: 8px; font-size: 12px; color: var(--text-secondary); background: rgba(0,0,0,0.25); border-radius: 6px; padding: 8px 10px; font-family: monospace;"></div>
        </div>
    `).join('');
}

function updateScraperStage(stageNum, status, details = '', latencyMs = null) {
    const card = document.getElementById(`scraperStageCard-${stageNum}`);
    const badge = document.getElementById(`scraperStageBadge-${stageNum}`);
    const timer = document.getElementById(`scraperStageTimer-${stageNum}`);
    const detailsEl = document.getElementById(`scraperStageDetails-${stageNum}`);

    if (card) {
        card.className = `stage-step-card ${status}`;
    }
    if (badge) {
        badge.className = `stage-status-badge ${status}`;
        badge.innerHTML = status === 'completed'
            ? `${tablerIcon('check', 11)} Ready`
            : status === 'active'
            ? `${tablerIcon('bolt', 11)} Active`
            : status === 'failed'
            ? `${tablerIcon('x', 11)} Failed`
            : 'Waiting';
    }
    if (timer && latencyMs !== null) {
        timer.textContent = `${latencyMs} ms`;
    }
    if (detailsEl) {
        if (details) {
            detailsEl.textContent = details;
            detailsEl.classList.remove('hidden');
        } else {
            detailsEl.classList.add('hidden');
        }
    }

    if (status === 'completed' && stageNum === 5) {
        if (scraperMonitorTimerInterval) {
            clearInterval(scraperMonitorTimerInterval);
            scraperMonitorTimerInterval = null;
        }
    }
}

function closeScraperLiveMonitor() {
    const modal = document.getElementById('scraperLiveMonitorModal');
    if (modal) modal.classList.add('hidden');
    if (scraperMonitorTimerInterval) {
        clearInterval(scraperMonitorTimerInterval);
        scraperMonitorTimerInterval = null;
    }
}

// ==========================================================================
// AUTH & LOGOUT
// ==========================================================================
async function logoutUser() {
    try {
        await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
        location.href = '/login';
    } catch {
        location.href = '/login';
    }
}

// ==========================================================================
// INITIALIZATION
// ==========================================================================
document.addEventListener('DOMContentLoaded', () => {
    const chatInput = document.getElementById('chatInput');
    if (chatInput) {
        chatInput.addEventListener('input', () => {
            chatInput.style.height = 'auto';
            chatInput.style.height = Math.min(chatInput.scrollHeight, 140) + 'px';
        });

        chatInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendChatMessage();
            }
        });
    }

    const studioInput = document.getElementById('studioSearchInput');
    if (studioInput) {
        studioInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') performStudioSearch();
        });
    }

    if ('scrollRestoration' in history) {
        history.scrollRestoration = 'manual';
    }

    const viewReleasesEl = document.getElementById('view-releases');
    if (viewReleasesEl) {
        viewReleasesEl.addEventListener('scroll', handleReleasesScroll, { passive: true });
    }

    const initialView = window.__INITIAL_VIEW__ || getViewForPath(window.location.pathname);
    switchView(initialView, false);

    // Auto-search if ?search= is passed in URL query (e.g. redirected from /request Download action)
    try {
        const urlParams = new URLSearchParams(window.location.search);
        const searchQuery = urlParams.get('search') || urlParams.get('q');
        const flickRequestId = urlParams.get('flickRequestId') || urlParams.get('flick_id');
        const requestedMediaId = urlParams.get('requestId') || urlParams.get('req_id');

        if (flickRequestId) {
            sessionStorage.setItem('pendingFlickRequestId', flickRequestId);
            state.pendingFlickRequestId = flickRequestId;
        }
        if (requestedMediaId) {
            sessionStorage.setItem('pendingRequestedMediaId', requestedMediaId);
            state.pendingRequestedMediaId = requestedMediaId;
        }
    } catch (urlErr) {
        console.warn('[SEARCH URL QUERY NOTICE]:', urlErr);
    }

    initWebSocket();
    resumeScheduledLibraryDeletions();
});

// ==========================================================================
// TRAILER POPUP MODAL
// ==========================================================================
let currentTrailerKey = null;

async function openTrailerModal(title, trailerKey, tmdbId, mediaType, event) {
    if (event) {
        event.stopPropagation();
        event.preventDefault();
    }

    const modal = document.getElementById('trailerModal');
    const titleEl = document.getElementById('trailerModalTitle');
    const playerBox = document.getElementById('trailerPlayerBox');
    if (!modal || !playerBox) return;

    if (titleEl) {
        titleEl.innerHTML = `
            <svg class="tabler-icon" viewBox="0 0 24 24" style="width:16px;height:16px;color:#ef4444;display:inline-block;vertical-align:middle;margin-right:4px;"><path d="M2 8a4 4 0 0 1 4 -4h12a4 4 0 0 1 4 4v8a4 4 0 0 1 -4 4h-12a4 4 0 0 1 -4 -4v-8z"/><path d="M10 9l5 3l-5 3z"/></svg>
            <span>${escapeHtml(title)} — Official Trailer</span>
        `;
    }

    playerBox.innerHTML = `
        <div style="color: var(--text-muted); font-size: 13px; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 8px;">
            <div class="spinner"></div>
            <div>Loading trailer...</div>
        </div>
    `;

    modal.classList.add('active');

    let key = trailerKey;
    if (!key && tmdbId) {
        try {
            const res = await fetch(`/api/releases/trailer?tmdbId=${tmdbId}&type=${mediaType || 'movie'}`, { credentials: 'include' });
            const data = await res.json();
            key = data.trailerKey;
        } catch {}
    }

    if (key) {
        currentTrailerKey = key;
        playerBox.innerHTML = `
            <iframe 
                src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(key)}?autoplay=1&rel=0&modestbranding=1" 
                title="${escapeHtml(title)} Trailer"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" 
                allowfullscreen>
            </iframe>
        `;
    } else {
        playerBox.innerHTML = `
            <div style="color: var(--text-muted); font-size: 13.5px; text-align: center; padding: 40px 20px;">
                <div style="margin-bottom: 8px; display: inline-flex; color: var(--text-secondary);">${tablerIcon('movie', 32)}</div>
                <div style="color: #fff; font-weight: 600; margin-bottom: 4px;">No Official Trailer Available</div>
                <div style="font-size: 12px; margin-bottom: 16px;">We couldn't retrieve a verified trailer for this title yet.</div>
                <a href="https://www.youtube.com/results?search_query=${encodeURIComponent(title + ' trailer')}" target="_blank" rel="noopener noreferrer" class="btn-header primary" style="display: inline-flex; text-decoration: none;">
                    Search on YouTube
                </a>
            </div>
        `;
    }
}

function closeTrailerModal() {
    const modal = document.getElementById('trailerModal');
    const playerBox = document.getElementById('trailerPlayerBox');
    if (modal) modal.classList.remove('active');
    if (playerBox) playerBox.innerHTML = '';
    currentTrailerKey = null;
}

function handleTrailerBackdropClick(e) {
    if (e.target && e.target.id === 'trailerModal') {
        closeTrailerModal();
    }
}

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        closeTrailerModal();
        closePickerFormatsModal();
        closeStreamInspector();
        closeScraperLiveMonitor();
    }
});

// Expose handlers globally for inline HTML buttons
window.triggerSpecificFormatDownload = triggerSpecificFormatDownload;
window.handleQuickPrompt = handleQuickPrompt;
window.handleChatAction = handleChatAction;
window.setJellyfinFilter = setJellyfinFilter;
window.setReleasesTypeFilter = setReleasesTypeFilter;
window.setReleasesIndustryFilter = setReleasesIndustryFilter;
window.openTrailerModal = openTrailerModal;
window.closeTrailerModal = closeTrailerModal;
window.handleTrailerBackdropClick = handleTrailerBackdropClick;
window.openDownloadPicker = openDownloadPicker;
window.closeDownloadPicker = closeDownloadPicker;
window.triggerPickerCustomSearch = triggerPickerCustomSearch;
window.selectScraperRelease = selectScraperRelease;
window.handlePickerReleaseClick = handlePickerReleaseClick;
window.handleDrawerFormatClick = handleDrawerFormatClick;
window.retrySelectScraperRelease = retrySelectScraperRelease;
window.closePickerFormatsModal = closePickerFormatsModal;
window.playPickerTrailer = playPickerTrailer;
window.openStreamInspector = openStreamInspector;
window.closeStreamInspector = closeStreamInspector;
window.copyInspectorLink = copyInspectorLink;
window.openScraperLiveMonitor = openScraperLiveMonitor;
window.updateScraperStage = updateScraperStage;
window.closeScraperLiveMonitor = closeScraperLiveMonitor;


// ==========================================================================
// TRENDING & POPULAR OTT MEDIA MODULE
// ==========================================================================

const trendingState = {
    windowFilter: '3m', // '3m' (default), '12m', '10y'
    typeFilter: 'all',   // 'all', 'movie', 'series'
    industryFilter: 'all', // 'all', 'bollywood', 'tollywood', 'south', 'hollywood', 'k-drama'
    searchQuery: '',
    page: 1,
    total: 0,
    totalPages: 1,
    items: [],
};

const popularState = {
    windowFilter: '3m', // '3m' (default), '12m', '10y'
    typeFilter: 'all',   // 'all', 'movie', 'series'
    industryFilter: 'all', // 'all', 'bollywood', 'tollywood', 'south', 'hollywood', 'k-drama'
    searchQuery: '',
    page: 1,
    total: 0,
    totalPages: 1,
    items: [],
};

let trendingSearchTimer = null;
let popularSearchTimer = null;

function renderMediaCard(item) {
    return buildKobraReleaseCard(item, { showInLibraryAction: true });
}

// ─── TRENDING CONTROLLERS ───

function setTrendingWindowFilter(win) {
    trendingState.windowFilter = win;
    trendingState.page = 1;

    document.querySelectorAll('#view-trending .window-pill').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.window === win);
    });

    loadTrendingMedia(1, true);
}

function setTrendingTypeFilter(type) {
    trendingState.typeFilter = type;
    trendingState.page = 1;

    document.querySelectorAll('#view-trending .jf-tab-btn').forEach(btn => btn.classList.remove('active'));
    if (type === 'all') document.getElementById('trendTabAll')?.classList.add('active');
    else if (type === 'movie') document.getElementById('trendTabMovie')?.classList.add('active');
    else if (type === 'series') document.getElementById('trendTabSeries')?.classList.add('active');

    loadTrendingMedia(1, true);
}

function setTrendingIndustryFilter(ind) {
    trendingState.industryFilter = ind;
    trendingState.page = 1;

    document.querySelectorAll('#view-trending .rel-industry-pill').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.industry === ind);
    });

    loadTrendingMedia(1, true);
}

function handleTrendingSearch(val) {
    if (trendingSearchTimer) clearTimeout(trendingSearchTimer);
    trendingSearchTimer = setTimeout(() => {
        trendingState.searchQuery = (val || '').trim();
        trendingState.page = 1;
        loadTrendingMedia(1, false);
    }, 300);
}

async function loadTrendingMedia(page = 1, updateUrl = true, btnEl = null) {
    trendingState.page = page;
    const grid = document.getElementById('trendingGrid');
    if (!grid) return;

    return withButtonLoading(btnEl, 'Refreshing...', async () => {
        grid.innerHTML = `
            <div style="grid-column: 1 / -1; text-align: center; padding: 50px 20px; color: var(--text-muted);">
                <div class="spinner" style="margin: 0 auto 12px;"></div>
            <div>Discovering trending OTT media (${trendingState.windowFilter})...</div>
        </div>
    `;

    try {
        const queryParams = new URLSearchParams({
            window: trendingState.windowFilter,
            type: trendingState.typeFilter,
            industry: trendingState.industryFilter,
            page: String(page),
            search: trendingState.searchQuery,
        });

        const res = await fetch(`/api/trending?${queryParams.toString()}`, { credentials: 'include' });
        const data = await res.json();
        if (!res.ok || data?.success === false || (data?.error && !Array.isArray(data?.items))) {
            throw new Error(data?.error || data?.message || `Failed to load trending media (HTTP ${res.status})`);
        }

        trendingState.items = data.items || [];
        trendingState.total = data.pagination?.total || 0;
        trendingState.totalPages = data.pagination?.totalPages || 1;

        const countBadge = document.getElementById('trendCountAll');
        if (countBadge) countBadge.textContent = trendingState.total || '0';

        if (trendingState.items.length === 0) {
            grid.innerHTML = `
                <div style="grid-column: 1 / -1; text-align: center; padding: 60px 20px; color: var(--text-muted);">
                    <div style="font-size: 15px; font-weight: 600; color: #fff; margin-bottom: 4px;">No trending media found</div>
                    <div style="font-size: 12.5px;">Try switching the time window (3m, 12m, 10y) or resetting industry filters.</div>
                </div>
            `;
            renderTrendingPagination();
            return;
        }

        grid.innerHTML = trendingState.items.map(renderMediaCard).join('');
        renderTrendingPagination();
        } catch (err) {
            grid.innerHTML = `
                <div style="grid-column: 1 / -1; text-align: center; padding: 40px; color: var(--accent-rose);">
                    <div>Failed to load trending media: ${escapeHtml(err.message)}</div>
                    <button class="btn-header" style="margin-top: 10px;" onclick="loadTrendingMedia(1, true, this)">Retry</button>
                </div>
            `;
        }
    }, { lockKey: 'load-trending' });
}

function renderTrendingPagination() {
    const bar = document.getElementById('trendingPaginationBar');
    if (!bar) return;

    if (trendingState.totalPages <= 1) {
        bar.style.display = 'none';
        return;
    }

    bar.style.display = 'flex';
    const cur = trendingState.page;
    const total = trendingState.totalPages;

    let pageBtnsHtml = '';
    const maxVisible = 5;
    let startPage = Math.max(1, cur - Math.floor(maxVisible / 2));
    let endPage = Math.min(total, startPage + maxVisible - 1);
    if (endPage - startPage + 1 < maxVisible) {
        startPage = Math.max(1, endPage - maxVisible + 1);
    }

    for (let p = startPage; p <= endPage; p++) {
        pageBtnsHtml += `
            <button class="btn-page ${p === cur ? 'active' : ''}" style="${p === cur ? 'background: #ec4899; color: #fff; font-weight: 700; border-color: #ec4899;' : ''}" onclick="loadTrendingMedia(${p}, true)">${p}</button>
        `;
    }

    bar.innerHTML = `
        <button class="btn-page ${cur <= 1 ? 'disabled' : ''}" onclick="loadTrendingMedia(${cur - 1}, true)" ${cur <= 1 ? 'disabled' : ''}>Previous</button>
        <div class="page-numbers-wrap" style="display: flex; gap: 4px; align-items: center; flex-wrap: wrap; justify-content: center;">
            ${pageBtnsHtml}
        </div>
        <button class="btn-page ${cur >= total ? 'disabled' : ''}" onclick="loadTrendingMedia(${cur + 1}, true)" ${cur >= total ? 'disabled' : ''}>Next</button>
        <span class="page-indicator" style="font-size: 12px; color: var(--text-muted); margin: 0 4px;">Page ${cur} of ${total} (${trendingState.total} titles)</span>
    `;
}

// ─── POPULAR CONTROLLERS ───

function setPopularWindowFilter(win) {
    popularState.windowFilter = win;
    popularState.page = 1;

    document.querySelectorAll('#view-popular .window-pill').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.window === win);
    });

    loadPopularMedia(1, true);
}

function setPopularTypeFilter(type) {
    popularState.typeFilter = type;
    popularState.page = 1;

    document.querySelectorAll('#view-popular .jf-tab-btn').forEach(btn => btn.classList.remove('active'));
    if (type === 'all') document.getElementById('popTabAll')?.classList.add('active');
    else if (type === 'movie') document.getElementById('popTabMovie')?.classList.add('active');
    else if (type === 'series') document.getElementById('popTabSeries')?.classList.add('active');

    loadPopularMedia(1, true);
}

function setPopularIndustryFilter(ind) {
    popularState.industryFilter = ind;
    popularState.page = 1;

    document.querySelectorAll('#view-popular .rel-industry-pill').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.industry === ind);
    });

    loadPopularMedia(1, true);
}

function handlePopularSearch(val) {
    if (popularSearchTimer) clearTimeout(popularSearchTimer);
    popularSearchTimer = setTimeout(() => {
        popularState.searchQuery = (val || '').trim();
        popularState.page = 1;
        loadPopularMedia(1, false);
    }, 300);
}

async function loadPopularMedia(page = 1, updateUrl = true, btnEl = null) {
    popularState.page = page;
    const grid = document.getElementById('popularGrid');
    if (!grid) return;

    return withButtonLoading(btnEl, 'Refreshing...', async () => {
        grid.innerHTML = `
            <div style="grid-column: 1 / -1; text-align: center; padding: 50px 20px; color: var(--text-muted);">
                <div class="spinner" style="margin: 0 auto 12px;"></div>
                <div>Discovering popular OTT media (${popularState.windowFilter})...</div>
        </div>
    `;

    try {
        const queryParams = new URLSearchParams({
            window: popularState.windowFilter,
            type: popularState.typeFilter,
            industry: popularState.industryFilter,
            page: String(page),
            search: popularState.searchQuery,
        });

        const res = await fetch(`/api/popular?${queryParams.toString()}`, { credentials: 'include' });
        const data = await res.json();
        if (!res.ok || data?.success === false || (data?.error && !Array.isArray(data?.items))) {
            throw new Error(data?.error || data?.message || `Failed to load popular media (HTTP ${res.status})`);
        }

        popularState.items = data.items || [];
        popularState.total = data.pagination?.total || 0;
        popularState.totalPages = data.pagination?.totalPages || 1;

        const countBadge = document.getElementById('popCountAll');
        if (countBadge) countBadge.textContent = popularState.total || '0';

        if (popularState.items.length === 0) {
            grid.innerHTML = `
                <div style="grid-column: 1 / -1; text-align: center; padding: 60px 20px; color: var(--text-muted);">
                    <div style="font-size: 15px; font-weight: 600; color: #fff; margin-bottom: 4px;">No popular media found</div>
                    <div style="font-size: 12.5px;">Try switching the time window (3m, 12m, 10y) or resetting industry filters.</div>
                </div>
            `;
            renderPopularPagination();
            return;
        }

        grid.innerHTML = popularState.items.map(renderMediaCard).join('');
        renderPopularPagination();
        } catch (err) {
            grid.innerHTML = `
                <div style="grid-column: 1 / -1; text-align: center; padding: 40px; color: var(--accent-rose);">
                    <div>Failed to load popular media: ${escapeHtml(err.message)}</div>
                    <button class="btn-header" style="margin-top: 10px;" onclick="loadPopularMedia(1, true, this)">Retry</button>
                </div>
            `;
        }
    }, { lockKey: 'load-popular' });
}

function renderPopularPagination() {
    const bar = document.getElementById('popularPaginationBar');
    if (!bar) return;

    if (popularState.totalPages <= 1) {
        bar.style.display = 'none';
        return;
    }

    bar.style.display = 'flex';
    const cur = popularState.page;
    const total = popularState.totalPages;

    let pageBtnsHtml = '';
    const maxVisible = 5;
    let startPage = Math.max(1, cur - Math.floor(maxVisible / 2));
    let endPage = Math.min(total, startPage + maxVisible - 1);
    if (endPage - startPage + 1 < maxVisible) {
        startPage = Math.max(1, endPage - maxVisible + 1);
    }

    for (let p = startPage; p <= endPage; p++) {
        pageBtnsHtml += `
            <button class="btn-page ${p === cur ? 'active' : ''}" style="${p === cur ? 'background: #f59e0b; color: #fff; font-weight: 700; border-color: #f59e0b;' : ''}" onclick="loadPopularMedia(${p}, true)">${p}</button>
        `;
    }

    bar.innerHTML = `
        <button class="btn-page ${cur <= 1 ? 'disabled' : ''}" onclick="loadPopularMedia(${cur - 1}, true)" ${cur <= 1 ? 'disabled' : ''}>Previous</button>
        <div class="page-numbers-wrap" style="display: flex; gap: 4px; align-items: center; flex-wrap: wrap; justify-content: center;">
            ${pageBtnsHtml}
        </div>
        <button class="btn-page ${cur >= total ? 'disabled' : ''}" onclick="loadPopularMedia(${cur + 1}, true)" ${cur >= total ? 'disabled' : ''}>Next</button>
        <span class="page-indicator" style="font-size: 12px; color: var(--text-muted); margin: 0 4px;">Page ${cur} of ${total} (${popularState.total} titles)</span>
    `;
}

window.setTrendingWindowFilter = setTrendingWindowFilter;
window.setTrendingTypeFilter = setTrendingTypeFilter;
window.setTrendingIndustryFilter = setTrendingIndustryFilter;
window.handleTrendingSearch = handleTrendingSearch;
window.loadTrendingMedia = loadTrendingMedia;

window.setPopularWindowFilter = setPopularWindowFilter;
window.setPopularTypeFilter = setPopularTypeFilter;
window.setPopularIndustryFilter = setPopularIndustryFilter;
window.handlePopularSearch = handlePopularSearch;
window.loadPopularMedia = loadPopularMedia;

// ==========================================================================
// MEDIA MOVER MODULE
// ==========================================================================
let pendingMediaItems = [];
let mediaStatusPollTimer = null;
let wasMoveRunning = false;

function isApiSuccessful(res) {
    if (!res) return false;
    if (res.success === true) return true;
    if (res.status === 'ok') return true;
    if (Array.isArray(res.items) || Array.isArray(res.history) || res.stats) return true;
    if (res.is_active !== undefined) return true;
    return false;
}

function updateMoveAllButtonState() {
    const btn = document.getElementById('btnMoveAllMedia');
    if (!btn) return;
    const hasPending = pendingMediaItems && pendingMediaItems.length > 0;

    if (hasActiveDownloadJobs) {
        btn.disabled = true;
        btn.style.opacity = '0.45';
        btn.style.cursor = 'not-allowed';
        btn.style.filter = 'grayscale(1)';
        btn.title = 'Downloads in progress in Download Station. Move is locked until downloads finish.';
    } else if (!hasPending) {
        btn.disabled = true;
        btn.style.opacity = '0.45';
        btn.style.cursor = 'not-allowed';
        btn.style.filter = 'grayscale(1)';
        btn.title = 'No pending downloads awaiting library ingest.';
    } else {
        btn.disabled = false;
        btn.style.opacity = '1';
        btn.style.cursor = 'pointer';
        btn.style.filter = 'none';
        btn.title = 'Move all pending completed media to Jellyfin library';
    }
}

async function scanPendingMedia(btnEl = null) {
    return withButtonLoading(btnEl, 'Scanning...', async () => {
        fetchQueueStats();
        const tbody = document.getElementById('pendingMediaTableBody');
        if (tbody) {
            tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding: 25px; color: var(--text-muted);"><div class="spinner" style="margin: 0 auto 8px;"></div>Analyzing pending downloads...</td></tr>`;
        }

        const data = await safeApiFetch('/api/media/analyze');
        if (!isApiSuccessful(data)) {
            if (tbody) tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding: 20px; color: var(--accent-rose);">${escapeHtml(data?.error || data?.message || 'Failed to scan media directory')}</td></tr>`;
            updateMoveAllButtonState();
            return;
        }

        pendingMediaItems = data.items || [];
        const moviesCount = pendingMediaItems.filter(i => (i.type || i.media_type) === 'movie').length;
        const showsCount = pendingMediaItems.filter(i => {
            const t = i.type || i.media_type;
            return t === 'series_batch' || t === 'batch_zip' || t === 'episode' || t === 'series_episode';
        }).length;

        // Update metrics
        const pendingCountEl = document.getElementById('metricMediaPendingCount');
        if (pendingCountEl) pendingCountEl.textContent = pendingMediaItems.length;
        const moviesCountEl = document.getElementById('metricMediaMoviesCount');
        if (moviesCountEl) moviesCountEl.textContent = moviesCount;
        const showsCountEl = document.getElementById('metricMediaShowsCount');
        if (showsCountEl) showsCountEl.textContent = showsCount;
        const totalSizeEl = document.getElementById('metricMediaTotalSize');
        if (totalSizeEl) totalSizeEl.textContent = data.total_size_str || data.summary?.total_size_formatted || '0 MB';

        // Update sidebar badge
        const badge = document.getElementById('pendingMediaBadge');
        if (badge) {
            badge.textContent = pendingMediaItems.length;
            badge.style.display = pendingMediaItems.length > 0 ? 'inline-block' : 'none';
        }

        renderPendingMediaTable();
        updateMoveAllButtonState();
    }, { lockKey: 'media-scan-pending' });
}

function renderPendingMediaTable() {
    const tbody = document.getElementById('pendingMediaTableBody');
    if (!tbody) return;

    if (!pendingMediaItems || pendingMediaItems.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding: 25px; color: var(--text-muted);">No pending media awaiting ingest. All completed files are moved to Jellyfin!</td></tr>`;
        updateMoveAllButtonState();
        return;
    }

    tbody.innerHTML = pendingMediaItems.map((item) => {
        let typeBadge = '';
        const t = item.type || item.media_type;
        if (t === 'movie') {
            typeBadge = `<span class="chip quality" style="background: rgba(59, 130, 246, 0.18); color: #60a5fa; border-color: rgba(59, 130, 246, 0.35);">Movie</span>`;
        } else if (t === 'batch_zip' || t === 'series_batch') {
            typeBadge = `<span class="chip quality" style="background: rgba(245, 158, 11, 0.18); color: #fbbf24; border-color: rgba(245, 158, 11, 0.35);">Season Batch ZIP (${item.season_folder || 'Season'})</span>`;
        } else {
            typeBadge = `<span class="chip quality" style="background: rgba(16, 185, 129, 0.18); color: #34d399; border-color: rgba(16, 185, 129, 0.35);">TV Episode (${item.season_folder || 'Episode'})</span>`;
        }

        let matchBadge = '';
        if (item.matched_existing_show) {
            matchBadge = `<span class="chip" style="background: rgba(16, 185, 129, 0.15); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.35); font-size: 10.5px; margin-right: 6px;">Matched Library Show: ${escapeHtml(item.library_show_folder || item.matched_show_folder)}</span>`;
        } else if (t !== 'movie') {
            matchBadge = `<span class="chip" style="background: rgba(59, 130, 246, 0.15); color: #60a5fa; border: 1px solid rgba(59, 130, 246, 0.35); font-size: 10.5px; margin-right: 6px;">New Show Folder</span>`;
        }

        const safeItemJson = encodeURIComponent(JSON.stringify(item));
        const previewPath = item.dest_folder || item.dest_rel_preview || item.dest_path;
        const sizeStr = item.file_size_str || item.size_formatted || 'Unknown';

        return `
            <tr>
                <td>
                    <div style="font-weight: 600; color: #fff; font-size: 13px;">${escapeHtml(item.file_name)}</div>
                    <div style="font-size: 11px; color: var(--text-muted); margin-top: 2px;">Title: ${escapeHtml(item.title || item.file_name)}</div>
                </td>
                <td>${typeBadge}</td>
                <td class="tabular-nums" style="font-size: 12px; color: var(--text-secondary);">${escapeHtml(sizeStr)}</td>
                <td>
                    <div style="font-size: 12px; display: flex; align-items: center; flex-wrap: wrap; gap: 4px;">
                        ${matchBadge}
                        <span style="font-family: monospace; font-size: 11.5px; color: var(--text-secondary);">${escapeHtml(previewPath)}</span>
                    </div>
                </td>
                <td style="text-align: right;">
                    <button class="btn-header primary" onclick="moveMediaItem('${safeItemJson}', this)" ${hasActiveDownloadJobs ? 'disabled style="opacity:0.4;cursor:not-allowed;"' : ''} style="padding: 4px 10px; font-size: 11.5px; display: inline-flex; align-items: center; gap: 4px;">
                        <svg class="tabler-icon" viewBox="0 0 24 24" style="width:13px;height:13px;"><path d="M7 11l5 5l5 -5"/><path d="M12 4l0 12"/></svg>
                        Move
                    </button>
                </td>
            </tr>
        `;
    }).join('');
    updateMoveAllButtonState();
}

async function moveMediaItem(encodedItem, btnEl = null) {
    if (hasActiveDownloadJobs) {
        showToast('Cannot move media: Downloads are currently in progress in Download Station. Please wait until they finish.', 'warning');
        return;
    }
    return withButtonLoading(btnEl, 'Moving...', async () => {
        try {
            const item = JSON.parse(decodeURIComponent(encodedItem));
            showToast(`Queueing move for "${item.file_name}"...`, 'info');
            const res = await safeApiFetch('/api/media/move', {
                method: 'POST',
                body: JSON.stringify({ items: [item] })
            });
            if (isApiSuccessful(res)) {
                showToast(res.message || 'Transfer queued safely', 'success');
                startMediaStatusPolling();
            } else {
                showToast(res?.error || res?.message || 'Failed to queue move', 'error');
            }
        } catch (e) {
            showToast(e.message || 'Error parsing media item', 'error');
        }
    }, { lockKey: `move-item-${encodedItem.slice(0, 64)}` });
}

async function moveAllPendingMedia(btnEl = null) {
    if (hasActiveDownloadJobs) {
        showToast('Cannot move media: Downloads are currently in progress in Download Station. Please wait until they finish.', 'warning');
        return;
    }
    if (!pendingMediaItems || pendingMediaItems.length === 0) {
        showToast('No pending media files to move', 'info');
        return;
    }
    return withButtonLoading(btnEl, 'Queueing...', async () => {
        showToast(`Queueing safe move for all ${pendingMediaItems.length} items...`, 'info');
        const res = await safeApiFetch('/api/media/move', {
            method: 'POST',
            body: JSON.stringify({ items: pendingMediaItems })
        });
        if (isApiSuccessful(res)) {
            showToast(res.message || 'All items queued for background move', 'success');
            startMediaStatusPolling();
        } else {
            showToast(res?.error || res?.message || 'Failed to queue moves', 'error');
        }
    }, { lockKey: 'move-all-media' });
}

function startMediaStatusPolling() {
    if (mediaStatusPollTimer) clearInterval(mediaStatusPollTimer);
    loadMediaStatus();
    mediaStatusPollTimer = setInterval(loadMediaStatus, 1000);
}

async function loadMediaStatus() {
    const data = await safeApiFetch('/api/media/status');
    if (!data) return;

    // Handles both flat status object and wrapped { status: { ... } }
    const status = data.is_active !== undefined ? data : (data.status && typeof data.status === 'object' ? data.status : data);
    const card = document.getElementById('activeMoveCard');
    const isRunning = !!status.is_active;

    if (isRunning) {
        wasMoveRunning = true;
        if (card) {
            card.style.display = 'block';
            const fileNameEl = document.getElementById('activeMoveFileName');
            if (fileNameEl) fileNameEl.textContent = status.current_item || 'Processing transfer...';
            const stageLabelEl = document.getElementById('activeMoveStageLabel');
            if (stageLabelEl) stageLabelEl.textContent = status.stage_label || 'Transferring with SHA-256 integrity check...';
            const speedEtaEl = document.getElementById('activeMoveSpeedEta');
            if (speedEtaEl) speedEtaEl.textContent = `${status.speed_mbps || 0} MB/s`;
            const stageChip = document.getElementById('activeMoveStageChip');
            if (stageChip) {
                stageChip.textContent = (status.stage || 'Copying').toUpperCase();
            }
            const bar = document.getElementById('activeMoveProgressBar');
            if (bar) {
                bar.style.width = `${Math.min(100, Math.max(0, status.progress || 0))}%`;
            }
        }
    } else {
        if (card) card.style.display = 'none';
        if (wasMoveRunning) {
            wasMoveRunning = false;
            showToast('Media transfer and SHA-256 verification complete!', 'success');
            scanPendingMedia();
            loadMediaHistory();
        }
        if (mediaStatusPollTimer && !isRunning) {
            clearInterval(mediaStatusPollTimer);
            mediaStatusPollTimer = null;
        }
    }
}

async function loadMediaHistory(btnEl = null) {
    return withButtonLoading(btnEl, 'Loading...', async () => {
        const tbody = document.getElementById('mediaHistoryTableBody');
        if (tbody) {
            tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding: 20px; color: var(--text-muted);"><div class="spinner" style="margin: 0 auto 8px;"></div>Loading audit history...</td></tr>`;
        }

        const data = await safeApiFetch('/api/media/history');
        if (!isApiSuccessful(data) || !Array.isArray(data.history)) {
            if (tbody) tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding: 20px; color: var(--text-muted);">No history records found.</td></tr>`;
            return;
        }

        // Soft filter: Only display logs completed within the last 1 hour without deleting DB records
        const oneHourAgo = Date.now() - 60 * 60 * 1000;
        const recentHistory = data.history.filter(row => {
            const timeStr = row.completed_at || row.created_at;
            if (!timeStr) return true;
            const time = new Date(timeStr).getTime();
            return !isNaN(time) && time >= oneHourAgo;
        });

        if (recentHistory.length === 0) {
            if (tbody) tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding: 25px; color: var(--text-muted);">No media moves in the last 1 hour. Earlier records are preserved in audit storage.</td></tr>`;
            return;
        }

        if (tbody) {
            tbody.innerHTML = recentHistory.map(row => {
                const hash = row.source_sha256 || row.destination_sha256 || '';
                const hashShort = hash ? `${hash.substring(0, 8)}...${hash.substring(hash.length - 6)}` : 'Verified';
                const isVerified = row.status === 'moved' || row.status === 'verified';
                const statusBadge = isVerified ?
                    `<span class="chip quality" style="background: rgba(16, 185, 129, 0.18); color: #34d399; border-color: rgba(16, 185, 129, 0.35);">SHA-256 Verified</span>` :
                    `<span class="chip quality" style="background: rgba(245, 158, 11, 0.18); color: #fbbf24; border-color: rgba(245, 158, 11, 0.35);">${escapeHtml(row.status)}</span>`;

                const dateStr = row.completed_at || row.created_at || '';
                const formattedDate = dateStr ? new Date(dateStr).toLocaleString() : '-';
                const srcName = row.source_name || (row.source_path ? row.source_path.split('/').pop() : '') || row.source_path;
                const dstName = row.destination_path ? row.destination_path.replace('/media/library/', '') : '';

                return `
                    <tr>
                        <td style="font-family: monospace; font-size: 12px; max-width: 220px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${escapeHtml(row.source_path)}">${escapeHtml(srcName)}</td>
                        <td style="font-family: monospace; font-size: 12px; color: var(--text-secondary); max-width: 250px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${escapeHtml(row.destination_path)}">${escapeHtml(dstName || row.destination_path)}</td>
                        <td style="font-family: monospace; font-size: 11px; color: var(--text-muted);" title="${escapeHtml(hash)}">${escapeHtml(hashShort)}</td>
                        <td>${statusBadge}</td>
                        <td style="font-size: 12px; color: var(--text-muted);">${escapeHtml(formattedDate)}</td>
                    </tr>
                `;
            }).join('');
        }
    }, { lockKey: 'media-load-history' });
}

// ==========================================================================
// LIBRARY OPTIMIZER MODULE
// ==========================================================================
let unoptimizedMediaItems = [];
let optimizerPollTimer = null;

function renderOptimizerQueue(jobs) {
    const queueTbody = document.getElementById('optimizerQueueTableBody');
    if (!queueTbody) return;
    jobs = jobs || [];
    if (jobs.length === 0) {
        queueTbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding: 20px; color: var(--text-muted);">No optimization jobs in queue.</td></tr>`;
        return;
    }
    queueTbody.innerHTML = jobs.map(job => {
        const origMb = Math.round((job.original_size || 0) / (1024 * 1024));
        const origStr = origMb > 1024 ? `${(origMb / 1024).toFixed(1)} GB` : `${origMb} MB`;
        const outMb = job.output_size ? Math.round(job.output_size / (1024 * 1024)) : null;
        const outStr = outMb ? (outMb > 1024 ? `${(outMb / 1024).toFixed(1)} GB` : `${outMb} MB`) : '-';
        const isPreserved = job.status === 'completed' && job.output_size && job.original_size && job.output_size >= job.original_size;

        let statusColor = '#94a3b8';
        let displayStatus = job.status || 'queued';
        if (job.status === 'completed') {
            statusColor = '#34d399';
            displayStatus = 'Completed';
        } else if (['running', 'renamed', 'output_verified', 'verified'].includes(job.status)) {
            statusColor = '#60a5fa';
            displayStatus = 'Transcoding';
        } else if (job.status === 'queued') {
            statusColor = '#fbbf24';
            displayStatus = 'Queued';
        } else if (job.status === 'failed') {
            statusColor = '#f87171';
            displayStatus = 'Failed';
        }

        const progressPct = Math.round(job.progress || 0);
        const isActive = ['running', 'queued', 'renamed', 'output_verified', 'verified'].includes(job.status);

        return `
            <tr>
                <td>
                    <div style="font-weight: 500; font-size: 12.5px; color: #fff; max-width: 250px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${escapeHtml(job.source_path)}">${escapeHtml(job.source_path.split('/').pop() || job.source_path)}</div>
                    ${job.error && job.status === 'failed' ? `<div style="font-size: 11px; color: var(--accent-rose); margin-top: 2px;">${escapeHtml(job.error)}</div>` : ''}
                </td>
                <td>
                    <div style="display: flex; align-items: center; gap: 6px;">
                        <div style="height: 5px; width: 60px; background: var(--bg-surface-elevated); border-radius: 2px; overflow: hidden;">
                            <div style="height: 100%; width: ${progressPct}%; background: ${statusColor};"></div>
                        </div>
                        <span class="tabular-nums" style="font-size: 11.5px; color: var(--text-secondary);">${progressPct}%</span>
                    </div>
                </td>
                <td class="tabular-nums" style="font-size: 12px; color: var(--text-secondary);">${escapeHtml(origStr)}</td>
                <td class="tabular-nums" style="font-size: 12px; color: ${job.status === 'completed' ? '#34d399' : 'var(--text-muted)'};">${escapeHtml(outStr)}${isPreserved ? ' <span style="font-size: 10.5px; color: var(--text-secondary); font-weight: normal;">(Preserved)</span>' : ''}</td>
                <td>
                    <span class="chip quality" style="color: ${statusColor}; border-color: ${statusColor}40;">${escapeHtml(displayStatus)}</span>
                </td>
                <td style="text-align: right;">
                    ${isActive ? 
                        `<button class="btn-header" onclick="cancelOptimizerJob('${job.id}', this)" style="color: var(--accent-rose); padding: 3px 8px; font-size: 11px;">Cancel</button>` : 
                        `<button class="btn-header" onclick="cancelOptimizerJob('${job.id}', this)" style="color: var(--text-muted); padding: 3px 8px; font-size: 11px;">Remove</button>`}
                </td>
            </tr>
        `;
    }).join('');
}

async function loadOptimizerData(btnEl = null) {
    return withButtonLoading(btnEl, 'Loading...', async () => {
        const unoptTbody = document.getElementById('unoptimizedTableBody');

        const data = await safeApiFetch('/api/optimize/list');
        if (!isApiSuccessful(data)) {
            if (unoptTbody) unoptTbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding: 20px; color: var(--accent-rose);">${escapeHtml(data?.error || data?.message || 'Failed to load library optimization data')}</td></tr>`;
            return;
        }

        const totalFiles = data.stats?.total_files ?? data.total_videos ?? 0;
        const optFiles = data.stats?.already_optimised ?? data.already_optimised_count ?? 0;
        const needsOptFiles = data.stats?.not_optimised ?? data.not_optimised_count ?? 0;
        const jobs = data.jobs || [];
        const activeJobs = data.stats?.active_jobs ?? jobs.filter(j => ['queued', 'running', 'renamed', 'output_verified', 'verified'].includes(j.status)).length;

        // Update metrics
        const totalEl = document.getElementById('metricOptTotalScanned');
        if (totalEl) totalEl.textContent = totalFiles;
        const optEl = document.getElementById('metricOptOptimizedCount');
        if (optEl) optEl.textContent = optFiles;
        const needsOptEl = document.getElementById('metricOptNeedsOptCount');
        if (needsOptEl) needsOptEl.textContent = needsOptFiles;
        const queueEl = document.getElementById('metricOptQueueCount');
        if (queueEl) queueEl.textContent = activeJobs;

        const optBadge = document.getElementById('optimizerPendingBadge');
        if (optBadge) {
            optBadge.textContent = needsOptFiles;
            optBadge.style.display = needsOptFiles > 0 ? 'inline-block' : 'none';
        }

        unoptimizedMediaItems = data.not_optimised || [];

        // Render unoptimized candidates
        if (unoptTbody) {
            if (unoptimizedMediaItems.length === 0) {
                unoptTbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding: 25px; color: var(--accent-emerald);">All media files in your library are already 720p or HEVC encoded!</td></tr>`;
            } else {
                unoptTbody.innerHTML = unoptimizedMediaItems.map(item => {
                    const height = item.height ? `${item.height}p` : 'Unknown';
                    const sizeMb = Math.round((item.size || 0) / (1024 * 1024));
                    const sizeStr = item.size_str || (sizeMb > 1024 ? `${(sizeMb / 1024).toFixed(1)} GB` : `${sizeMb} MB`);
                    const isAlreadyQueued = (data.active_by_path && !!data.active_by_path[item.path]) ||
                                            (item.job_status && !['completed', 'failed'].includes(item.job_status));

                    return `
                        <tr>
                            <td>
                                <div style="font-weight: 600; color: #fff; font-size: 13px;">${escapeHtml(item.relative_path || item.relative || item.path.split('/').pop())}</div>
                            </td>
                            <td><span class="chip quality" style="background: rgba(239, 68, 68, 0.18); color: #f87171; border-color: rgba(239, 68, 68, 0.35);">${escapeHtml(height)}</span></td>
                            <td><span style="font-family: monospace; font-size: 12px; color: var(--text-secondary);">${escapeHtml(item.codec || 'video')}</span></td>
                            <td class="tabular-nums" style="font-size: 12px;">${escapeHtml(sizeStr)}</td>
                            <td>
                                ${isAlreadyQueued ? 
                                    `<span class="chip quality" style="background: rgba(245, 158, 11, 0.18); color: #fbbf24; border-color: rgba(245, 158, 11, 0.35);">Queued / Running</span>` : 
                                    `<span class="chip quality" style="background: rgba(100, 116, 139, 0.18); color: #94a3b8; border-color: rgba(100, 116, 139, 0.35);">Candidate</span>`}
                            </td>
                            <td style="text-align: right;">
                                ${isAlreadyQueued ? 
                                    `<button class="btn-header" disabled style="opacity: 0.5;">In Queue</button>` : 
                                    `<button class="btn-header primary" onclick="queueOptimization('${encodeURIComponent(item.path)}', this)" style="padding: 4px 10px; font-size: 11.5px; display: inline-flex; align-items: center; gap: 4px;">
                                        <svg class="tabler-icon" viewBox="0 0 24 24" style="width:13px;height:13px;"><path d="M13 3l0 7l6 0l-8 11l0 -7l-6 0l8 -11"/></svg>
                                        Optimize
                                    </button>`}
                            </td>
                        </tr>
                    `;
                }).join('');
            }
        }

        renderOptimizerQueue(jobs);

        if (activeJobs > 0 && !optimizerPollTimer) {
            startOptimizerPolling();
        }
    }, { lockKey: 'opt-load-data' });
}

async function triggerOptimizerScan(btnEl = null) {
    return withButtonLoading(btnEl, 'Scanning...', async () => {
        showToast('Triggering library scan in background...', 'info');
        const res = await safeApiFetch('/api/optimize/scan', { method: 'POST' });
        if (isApiSuccessful(res)) {
            showToast(res.message || 'Library scan started', 'success');
            startOptimizerPolling();
        } else {
            showToast(res?.error || res?.message || 'Failed to start library scan', 'error');
        }
    }, { lockKey: 'opt-scan' });
}

async function queueOptimization(encodedPath, btnEl = null) {
    return withButtonLoading(btnEl, 'Queueing...', async () => {
        try {
            const path = decodeURIComponent(encodedPath);
            showToast('Adding to FFmpeg transcode queue...', 'info');
            const res = await safeApiFetch('/api/optimize/queue', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ paths: [path], files: [path] })
            });
            if (isApiSuccessful(res)) {
                showToast(res.message || 'Queued for 720p H.264 optimization', 'success');
                await loadOptimizerData();
                startOptimizerPolling();
            } else {
                showToast(res?.error || res?.message || 'Failed to queue file', 'error');
            }
        } catch (e) {
            showToast(e.message, 'error');
        }
    }, { lockKey: `opt-queue-${encodedPath.slice(0, 64)}` });
}

async function queueAllUnoptimized(btnEl = null) {
    if (!unoptimizedMediaItems || unoptimizedMediaItems.length === 0) {
        showToast('No unoptimized files to queue', 'info');
        return;
    }
    return withButtonLoading(btnEl, 'Queueing...', async () => {
        const paths = unoptimizedMediaItems.map(i => i.path);
        showToast(`Queueing ${paths.length} files for background optimization...`, 'info');
        const res = await safeApiFetch('/api/optimize/queue', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ paths: paths, files: paths })
        });
        if (isApiSuccessful(res)) {
            showToast(res.message || `Queued ${paths.length} files`, 'success');
            await loadOptimizerData();
            startOptimizerPolling();
        } else {
            showToast(res?.error || res?.message || 'Failed to queue files', 'error');
        }
    }, { lockKey: 'opt-queue-all' });
}

async function cancelOptimizerJob(jobId, btnEl = null) {
    return withButtonLoading(btnEl, 'Updating...', async () => {
        const res = await safeApiFetch(`/api/optimize/cancel/${encodeURIComponent(jobId)}`, { method: 'POST' });
        if (isApiSuccessful(res)) {
            showToast(res.message || 'Job cancelled', 'info');
            await loadOptimizerData();
        } else {
            showToast(res?.error || res?.message || 'Failed to cancel job', 'error');
        }
    }, { lockKey: `opt-cancel-${jobId}` });
}

async function clearOptimizerHistory(btnEl = null) {
    return withButtonLoading(btnEl, 'Clearing...', async () => {
        const res = await safeApiFetch('/api/optimize/clear-history', { method: 'POST' });
        if (isApiSuccessful(res)) {
            showToast('Optimization history cleared', 'success');
            await loadOptimizerData();
        }
    }, { lockKey: 'opt-clear-hist' });
}

function startOptimizerPolling() {
    if (optimizerPollTimer) clearInterval(optimizerPollTimer);
    loadOptimizerStatus();
    optimizerPollTimer = setInterval(loadOptimizerStatus, 2000);
}

async function loadOptimizerStatus() {
    const data = await safeApiFetch('/api/optimize/status');
    if (!data) return;

    const banner = document.getElementById('optimizerScannerBanner');
    const status = data.scan_status;
    const isScanning = !!(status && status.is_scanning);

    if (isScanning) {
        if (banner) banner.style.display = 'block';
        const txt = document.getElementById('scannerStatusText');
        if (txt) txt.textContent = status.current_file ? `Scanning: ${status.current_file}` : 'Discovering library files...';
        const pctEl = document.getElementById('scannerProgressPercent');
        if (pctEl) pctEl.textContent = `${status.percent || 0}%`;
        const bar = document.getElementById('scannerProgressBar');
        if (bar) bar.style.width = `${status.percent || 0}%`;
    } else {
        if (banner) banner.style.display = 'none';
    }

    if (Array.isArray(data.jobs)) {
        renderOptimizerQueue(data.jobs);
        const activeCount = data.jobs.filter(j => ['queued', 'running', 'renamed', 'output_verified', 'verified'].includes(j.status)).length;
        const queueEl = document.getElementById('metricOptQueueCount');
        if (queueEl) queueEl.textContent = activeCount;

        if (!isScanning && activeCount === 0 && optimizerPollTimer) {
            clearInterval(optimizerPollTimer);
            optimizerPollTimer = null;
            loadOptimizerData();
        }
    } else if (!isScanning && optimizerPollTimer) {
        clearInterval(optimizerPollTimer);
        optimizerPollTimer = null;
    }
}

// Expose Download Station & Stream Inspector globals for inline onclick
window.loadDownloadHistory = loadDownloadHistory;
window.pauseDownload = pauseDownload;
window.resumeDownload = resumeDownload;
window.retryDownload = retryDownload;
window.cancelDownload = cancelDownload;
window.clearFailedDownloads = clearFailedDownloads;
window.clearAllDownloads = clearAllDownloads;
window.openStreamInspector = openStreamInspector;

// Expose Media Mover & Optimizer globals for inline onclick
window.scanPendingMedia = scanPendingMedia;
window.moveMediaItem = moveMediaItem;
window.moveAllPendingMedia = moveAllPendingMedia;
window.updateMoveAllButtonState = updateMoveAllButtonState;
window.loadMediaHistory = loadMediaHistory;
window.loadOptimizerData = loadOptimizerData;
window.triggerOptimizerScan = triggerOptimizerScan;
window.queueOptimization = queueOptimization;
window.queueAllUnoptimized = queueAllUnoptimized;
window.cancelOptimizerJob = cancelOptimizerJob;
window.clearOptimizerHistory = clearOptimizerHistory;

// Expose New Request Modal globals
window.openNewRequestModal = openNewRequestModal;
window.closeNewRequestModal = closeNewRequestModal;
window.toggleRequestYearField = toggleRequestYearField;
window.handleNewRequestSubmit = handleNewRequestSubmit;

// Expose Admin Library Cleanup & 10s Cancellation globals
window.deleteJellyfinCardFromDisk = deleteJellyfinCardFromDisk;
window.loadAdminLibraryCleanup = loadAdminLibraryCleanup;
window.loadAdminPhysicalRemoval = loadAdminPhysicalRemoval;
window.loadModRemovalRequestsPage = loadModRemovalRequestsPage;
window.renderCleanupImgFallback = renderCleanupImgFallback;
window.createRemovalShareLink = createRemovalShareLink;
window.copyRemovalShareUrl = copyRemovalShareUrl;
window.deleteRemovalShare = deleteRemovalShare;
window.togglePendingRequestCard = togglePendingRequestCard;
window.toggleSelectAllPendingCards = toggleSelectAllPendingCards;
window.approveSelectedDeletionRequests = approveSelectedDeletionRequests;
window.rejectSelectedDeletionRequests = rejectSelectedDeletionRequests;
window.approveDeletionRequestsByIds = approveDeletionRequestsByIds;
window.rejectDeletionRequestsByIds = rejectDeletionRequestsByIds;
window.setCleanupTypeFilter = setCleanupTypeFilter;
window.toggleCleanupCardSelection = toggleCleanupCardSelection;
window.toggleSelectVisibleCleanupItems = toggleSelectVisibleCleanupItems;
window.renderAdminPhysicalLibraryCards = renderAdminPhysicalLibraryCards;
window.deleteSelectedPhysicalItems = deleteSelectedPhysicalItems;
window.deletePhysicalItemsByIndices = deletePhysicalItemsByIndices;
window.cancelScheduledLibraryBatch = cancelScheduledLibraryBatch;


