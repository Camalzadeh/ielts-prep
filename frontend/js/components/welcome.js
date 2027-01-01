// First start: a short welcome, and "first steps" on the dashboard until the learner has done something.
import { api } from '../api.js';
import { h, esc, icon, modal, toast } from '../ui.js';
import { state, refreshState } from '../state.js';
import { navigate } from '../app.js';

const BANDS = ['5', '5.5', '6', '6.5', '7', '7.5', '8', '8.5', '9'];

export async function maybeWelcome() {
  const s = state.settings;
  if (!('onboarded' in s) || s.onboarded === '1') return;
  const stats = await api.get('/api/stats').catch(() => null);
  const used = stats && ['listening_attempts', 'reading_attempts', 'writing_submissions', 'speaking_sessions'].some((k) => stats.counts?.[k]);
  if (used || (s.user_name || '').trim() || !stats) {       // not a new learner: never ask
    if (stats) api.put('/api/settings', { onboarded: '1' }).catch(() => {});
    return;
  }
  const name = h('input', { class: 'input', type: 'text', maxlength: '60', placeholder: 'e.g. Alex', autocomplete: 'off' });
  const target = h('select', { class: 'select' }, ...BANDS.map((b) => h('option', { value: b, selected: b === '7' }, b)));
  const date = h('input', { class: 'input', type: 'date' });
  const body = h('div', { class: 'stack welcome' },
    h('p', { class: 'muted', style: { margin: 0 } }, 'Everything you do is saved on this computer. No account, no subscription.'),
    h('label', { class: 'field' }, h('span', null, 'Your name'), name),
    h('div', { class: 'grid grid-2', style: { gap: '12px' } },
      h('label', { class: 'field' }, h('span', null, 'Band you want'), target),
      h('label', { class: 'field' }, h('span', null, 'Exam date (if you know it)'), date)));
  const v = await modal({ title: 'Welcome to IELTS Prep', body, actions: [{ label: 'Skip', value: null }, { label: 'Start', kind: 'primary', value: 'go' }] });
  const save = { onboarded: '1' };
  if (v === 'go') Object.assign(save, { user_name: name.value.trim(), target_band: target.value, ...(date.value ? { exam_date: date.value } : {}) });
  try { Object.assign(state.settings, await api.put('/api/settings', save) || save); refreshState(); } catch (e) { toast(e.message, 'error'); }
  if (v === 'go' && /^#?\/?$/.test(location.hash)) navigate('#/', { replace: true });
}

/** Dashboard: what to do first. Empty once the learner has results. */
export function gettingStarted(counts) {
  const any = (counts.listening_attempts || 0) + (counts.reading_attempts || 0) + (counts.writing_submissions || 0) + (counts.speaking_sessions || 0);
  const wrap = h('div');
  if (any) return wrap;
  const go = (href, ic, title, text) => `<a class="card start-card" href="${href}"><span class="m-icon">${icon(ic)}</span><b>${esc(title)}</b><span>${esc(text)}</span></a>`;
  wrap.append(h('div', { class: 'start-grid', html:
    go('#/writing', 'writing', 'Write an essay', 'With or without a time limit. Mark it yourself afterwards.')
    + go('#/speaking', 'speaking', 'Record your speaking', 'Answer real questions, listen back and read what you said.')
    + go('#/mock', 'mock', 'Full mock exam', 'All four parts in a row, with an overall band at the end.') }));
  return wrap;
}
