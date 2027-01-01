// Global app state: AI provider (persisted via /api/settings), provider availability, theme.
import { api } from './api.js';
import { store, toast } from './ui.js';

const listeners = new Set();

export const state = {
  provider: store.get('provider', 'claude'),
  providers: [
    { id: 'claude', name: 'Claude', available: null },
    { id: 'antigravity', name: 'Antigravity', available: null },
  ],
  settings: {},
};

/** AI features are shown only when an AI tool is installed here and not switched off in Settings. */
export function aiOn() {
  if (state.settings.ai_enabled === '0') return false;
  const known = state.providers.some((p) => p.available !== null && p.available !== undefined);
  return known ? state.providers.some((p) => p.available === true) : store.get('aiSeen', false);
}
function applyAi() {
  const on = aiOn();
  if (state.providers.some((p) => p.available !== null)) store.set('aiSeen', on);
  document.body.classList.toggle('no-ai', !on);
}

export function onStateChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit() { applyAi(); listeners.forEach((fn) => { try { fn(state); } catch (e) { console.warn(e); } }); }

export async function loadSettings() {
  try {
    const s = await api.get('/api/settings');
    state.settings = s || {};
    if (s && s.ai_provider) { state.provider = s.ai_provider; store.set('provider', s.ai_provider); }
  } catch (e) { console.warn('settings', e); }
  emit();
  try {
    const p = await api.get('/api/ai/providers');
    const list = Array.isArray(p) ? p : (p?.providers || []);
    if (list.length) state.providers = list;
  } catch (e) { console.warn('providers', e); }
  emit();
}

export async function setProvider(id) {
  if (state.provider === id) return;
  state.provider = id;
  store.set('provider', id);
  emit();
  try {
    await api.put('/api/settings', { ai_provider: id });
    state.settings.ai_provider = id;
  } catch (e) {
    toast(`Could not save provider: ${e.message}`, 'error');
  }
}

const SHORT = { claude: 'Claude', antigravity: 'Antigravity', codex: 'Codex' };
const BADGE = { claude: 'Claude', antigravity: 'AGY', codex: 'Codex' };

export function providerName(id) {
  const p = state.providers.find((x) => x.id === id);
  if (p) return p.name || id;
  return SHORT[id] || id || '?';
}
/** Short label for the header switch; tiny label for analysis badges. */
export function providerShort(id) { return SHORT[id] || providerName(id); }
export function providerBadge(id) { return BADGE[id] || id || '?'; }

/** Providers offered in the header: the ones installed here, plus the current choice. */
export function switchProviders() {
  return state.providers.filter((p) => p.available !== false || p.id === state.provider);
}

// ---------------------------------------------------------------- theme
export function currentTheme() {
  const t = document.documentElement.getAttribute('data-theme');
  if (t) return t;
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
export function refreshState() { emit(); }
export function setTheme(t) {
  if (t === 'system') {
    document.documentElement.removeAttribute('data-theme');
    try { localStorage.removeItem('ielts.theme'); } catch { /* ignore */ }
  } else {
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('ielts.theme', t); } catch { /* ignore */ }
  }
  emit();
  window.dispatchEvent(new CustomEvent('themechange'));
}
export function themePref() {
  try { return localStorage.getItem('ielts.theme') || 'system'; } catch { return 'system'; }
}
