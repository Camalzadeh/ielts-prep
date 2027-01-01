// Listening / Reading tests that are taken on their publisher's website: open the test there, then add the score here.
import { api } from '../api.js';
import { clearStats } from './progress.js';
import { h, icon, toast, modal, fmtBand } from '../ui.js';

const BANDS = Array.from({ length: 15 }, (_, i) => 2 + i / 2);   // 2.0 … 9.0

export function openTestLink(test, cls = 'btn primary sm') {
  return h('a', { class: cls, href: test.source_url, target: '_blank', rel: 'noopener', title: 'Opens the test on engnovate.com', html: `${icon('arrowRight')} Open test` });
}

/** Ask for the score of a finished test and save it. Resolves with { id, band } or null. */
export async function addScore(test, { mockId } = {}) {
  let tab = 'raw', band = null;
  const raw = h('input', { class: 'input', type: 'number', min: '0', max: '40', step: '1', inputmode: 'numeric', 'aria-label': 'Correct answers out of 40', placeholder: '0–40' });
  const tabs = h('div', { class: 'provider-switch', role: 'group', 'aria-label': 'What do you have?' });
  const pane = h('div');
  const draw = () => {
    tabs.replaceChildren(...[['raw', 'Correct answers'], ['band', 'Band']].map(([k, l]) =>
      h('button', { type: 'button', 'aria-pressed': String(tab === k), onclick: () => { tab = k; draw(); } }, l)));
    pane.replaceChildren(tab === 'raw'
      ? h('label', { class: 'field' }, h('span', { class: 'small muted' }, 'How many of the 40 answers were correct? The app works out the band.'), raw)
      : h('div', { class: 'band-grid', role: 'group', 'aria-label': 'Band' }, ...BANDS.map((b) =>
        h('button', { type: 'button', class: 'chip', 'aria-pressed': String(band === b), onclick: () => { band = b; draw(); } }, fmtBand(b)))));
  };
  draw();
  const v = await modal({ title: 'Add my score', body: h('div', { class: 'stack' }, h('b', null, test.title), tabs, pane),
    actions: [{ label: 'Cancel', value: null }, { label: 'Save', kind: 'primary', value: 'save' }] });
  if (v !== 'save') return null;
  const body = { test_id: test.id, mock_id: mockId || undefined };
  if (tab === 'raw') {
    const n = Number(raw.value);
    if (raw.value === '' || !Number.isInteger(n) || n < 0 || n > 40) { toast('Enter a whole number from 0 to 40.', 'error'); return null; }
    body.raw_score = n;
  } else {
    if (band == null) { toast('Choose a band first.', 'error'); return null; }
    body.band = band;
  }
  try {
    const r = await api.post('/api/attempts/manual', body);
    clearStats();
    toast(`Saved: band ${fmtBand(r.band)}`, 'good');
    return r;
  } catch (e) { toast(e.message, 'error'); return null; }
}
