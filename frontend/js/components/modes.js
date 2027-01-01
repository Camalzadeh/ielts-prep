// "Practice" or "Exam": how a test or an essay is taken.
import { h, icon } from '../ui.js';

/** Two cards, one of them selected. opts: { mode, practice, exam (one line each), onPick(mode) } */
export function modeSwitch({ mode, practice, exam, onPick }) {
  const card = (key, label, text, ic) => h('button', {
    type: 'button', class: 'mode-opt', 'aria-pressed': String(mode === key), onclick: () => { if (mode !== key) onPick(key); },
  }, h('span', { class: 'mode-opt-icon', html: icon(ic) }), h('span', null, h('b', null, label), h('span', null, text)));
  return h('div', { class: 'mode-switch', role: 'group', 'aria-label': 'How do you want to do it?' },
    card('practice', 'Practice', practice, 'learn'), card('exam', 'Exam', exam, 'clock'));
}

/** A start page for an essay: the question and the two modes. */
export function modePicker({ title, text, practice, exam, back, onPick }) {
  const card = h('div', { class: 'card' },
    h('h1', null, title),
    h('div', { class: 'mode-prompt' }, text),
    modeSwitch({ mode: null, practice, exam, onPick }),
    h('div', { class: 'row', style: { marginTop: '16px' } }, h('a', { class: 'btn ghost', href: back }, 'Back')));
  return h('div', { class: 'player' }, h('div', { class: 'pl-body' }, h('div', { class: 'pl-intro' }, card)));
}
