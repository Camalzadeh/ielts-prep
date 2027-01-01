// "Mark my work": the learner's own band for an essay or a speaking session. Either a known band (from a teacher, a
// course, an online checker) or a mark for each of the four official criteria, from which the server works out the band.
import { api } from '../api.js';
import { h, esc, icon, toast, modal, fmtBand } from '../ui.js';

const BANDS = Array.from({ length: 13 }, (_, i) => 3 + i / 2);   // 3.0 … 9.0
const LEVELS = [4, 5, 6, 7, 8, 9];

// What each level looks like, in plain words (a summary for self-marking, not the official descriptor text).
const TASK1 = { key: 'task', label: 'Task achievement', ask: 'Did you report what the chart or diagram shows?', levels: {
  4: 'Important features are missing or wrong; the details are confusing.',
  5: 'The main points are there, but there is no clear overview, or details are listed without comparing them.',
  6: 'There is an overview and the key features are chosen, though some details are inaccurate or missing.',
  7: 'A clear overview; the key trends and differences are highlighted with the right figures.',
  8: 'All key features are well chosen and illustrated; nothing important is missing.',
  9: 'Every requirement is fully met, clearly and precisely.' } };
const TASK2 = { key: 'task', label: 'Task response', ask: 'Did you answer every part of the question, with reasons?', levels: {
  4: 'The answer is off the topic in places, or the opinion is hard to find.',
  5: 'Only part of the question is answered, or the ideas are stated without support.',
  6: 'All parts are answered and there is a position, but some ideas are general or not developed.',
  7: 'A clear position all the way through; the main ideas are extended and supported.',
  8: 'A full, well-developed answer with relevant, well-supported ideas.',
  9: 'A complete and convincing answer; every idea is fully developed.' } };
const COHERENCE = { key: 'coherence', label: 'Coherence & cohesion', ask: 'Is it easy to follow from paragraph to paragraph?', levels: {
  4: 'The ideas are in no clear order; paragraphs are missing or confusing.',
  5: 'Some order, but the links are missing, repeated or used wrongly.',
  6: 'The order is clear and links are used, sometimes mechanically.',
  7: 'Each paragraph has one clear main idea; a good range of links.',
  8: 'The reader follows without effort; paragraphs are well managed.',
  9: 'The links are so natural that nobody notices them.' } };
const LEX_W = { key: 'lexical', label: 'Vocabulary', ask: 'How wide and how exact are your words?', levels: {
  4: 'Basic words, often repeated; spelling mistakes make it hard to read.',
  5: 'Just enough words for the task; noticeable spelling and word-form mistakes.',
  6: 'Enough range for the topic; some wrong word choices, but the meaning is clear.',
  7: 'Some less common words and natural collocations; only occasional mistakes.',
  8: 'A wide range used skilfully; mistakes are rare.',
  9: 'Precise and natural everywhere.' } };
const GRAMMAR = { key: 'grammar', label: 'Grammar', ask: 'How varied and how correct are your sentences?', levels: {
  4: 'Mostly short sentences; mistakes are frequent.',
  5: 'Complex sentences are tried but usually contain mistakes.',
  6: 'A mix of simple and complex sentences; some mistakes, but they rarely confuse.',
  7: 'A variety of structures; many sentences have no mistakes.',
  8: 'A wide range; most sentences have no mistakes.',
  9: 'Full range, correct apart from rare slips.' } };
const CRITERIA = {
  writing1: [TASK1, COHERENCE, LEX_W, GRAMMAR],
  writing2: [TASK2, COHERENCE, LEX_W, GRAMMAR],
  speaking: [
    { key: 'fluency', label: 'Fluency & coherence', ask: 'Listen back: do you keep going without long stops?', levels: {
      4: 'Long pauses before most answers; simple, broken sentences.',
      5: 'You keep going, but with repetition, self-correction or slow speech.',
      6: 'You speak at length, sometimes losing the thread or hesitating.',
      7: 'You speak at length without much effort; only some hesitation.',
      8: 'Fluent; you stop to think about ideas, hardly ever about language.',
      9: 'Effortless and fully developed answers.' } },
    { key: 'lexical', label: 'Vocabulary', ask: 'Could you say what you meant, on any topic?', levels: {
      4: 'Fine for familiar topics only; you often cannot find the word.',
      5: 'You manage different topics with limited, repeated words.',
      6: 'Enough words to discuss topics at length; you can paraphrase.',
      7: 'Some idiomatic and less common words; you paraphrase well.',
      8: 'A wide vocabulary used flexibly and precisely.',
      9: 'Precise and idiomatic in every topic.' } },
    GRAMMAR,
    { key: 'pronunciation', label: 'Pronunciation', ask: 'Would a stranger understand you the first time?', levels: {
      4: 'Often hard to understand; many sounds are wrong.',
      5: 'Usually understandable, but the listener has to work.',
      6: 'Generally clear; single words are sometimes unclear.',
      7: 'Clear all the time, with good stress and rhythm in most sentences.',
      8: 'Easy to understand throughout; the accent hardly matters.',
      9: 'Effortless to understand, with full control of stress and intonation.' } }],
};

const urlOf = (kind, id) => kind === 'writing' ? `/api/writing/submissions/${id}/self-score` : `/api/speaking/sessions/${id}/self-score`;

/** Card on an essay / speaking page. opts: { kind: 'writing'|'speaking', task, id, item } */
export function selfScoreCard({ kind, task, id, item }) {
  const list = CRITERIA[kind === 'writing' ? `writing${task}` : 'speaking'];
  const el = h('section', { class: 'card card-pad self-score', 'aria-label': 'My mark' });
  let cur = { band: item.self_band, criteria: item.self_criteria };
  const put = async (body, msg) => {
    try {
      const r = await api.put(urlOf(kind, id), body);
      cur = { band: r.self_band, criteria: r.self_criteria };
      draw();
      toast(msg, 'good');
    } catch (e) { toast(e.message, 'error'); }
  };
  async function edit() {
    const r = await askScore(list, cur, kind);
    if (r) put(r, 'Your mark is saved and counts in your progress.');
  }
  function draw() {
    const has = cur.band != null;
    el.replaceChildren(h('div', { class: 'row between', style: { gap: '14px' } },
      h('div', { class: 'row', style: { gap: '14px', flex: '1', minWidth: '260px' } },
        h('span', { class: `self-band${has ? '' : ' none'}` }, has ? fmtBand(cur.band) : '?'),
        h('div', { style: { flex: '1' } }, h('h2', { style: { margin: 0 } }, has ? 'My mark' : 'Mark my work'),
          h('p', { class: 'small muted', style: { margin: '2px 0 0' } }, has
            ? (cur.criteria ? list.map((c) => `${c.label} ${cur.criteria[c.key]}`).join(' · ') : 'The band you entered.')
            : 'Enter a band you already know, or answer four short questions and get one. It counts in your progress and mock exams.'))),
      h('div', { class: 'row' },
        h('button', { class: `btn ${has ? '' : 'primary'}`, type: 'button', html: `${icon('check')} ${has ? 'Change' : 'Mark my work'}`, onclick: edit }),
        has ? h('button', { class: 'btn ghost', type: 'button', onclick: () => put({}, 'Mark removed.') }, 'Remove') : null)));
  }
  draw();
  return el;
}

async function askScore(list, cur, kind) {
  const picked = { ...(cur.criteria || {}) };
  let tab = cur.band != null && !cur.criteria ? 'band' : 'guide';
  let band = cur.band != null && !cur.criteria ? Number(cur.band) : null;
  const body = h('div', { class: 'stack' });
  const result = h('div', { class: 'self-result', 'aria-live': 'polite' });
  const tabs = h('div', { class: 'provider-switch', role: 'group', 'aria-label': 'How to mark' });
  const pane = h('div');
  const full = () => list.every((c) => picked[c.key]);
  const preview = () => {
    const n = list.filter((c) => picked[c.key]).length;
    const avg = list.reduce((s, c) => s + (picked[c.key] || 0), 0) / list.length;
    const b = tab === 'band' ? band : n === list.length ? Math.floor(avg * 2 + 0.5) / 2 : null;
    result.innerHTML = b != null ? `Band <b>${esc(fmtBand(b))}</b>` : tab === 'band' ? 'Choose a band.' : `${n} of ${list.length} answered`;
  };
  const draw = () => {
    tabs.replaceChildren(...[['guide', 'Help me work it out'], ['band', 'I know my band']].map(([k, l]) =>
      h('button', { type: 'button', 'aria-pressed': String(tab === k), onclick: () => { tab = k; draw(); } }, l)));
    if (tab === 'band') {
      pane.replaceChildren(h('p', { class: 'small muted' }, 'For example from a teacher, a course or an online checker.'),
        h('div', { class: 'band-grid', role: 'group', 'aria-label': 'Band' }, ...BANDS.map((b) =>
          h('button', { type: 'button', class: 'chip', 'aria-pressed': String(band === b), onclick: () => { band = b; draw(); } }, fmtBand(b)))));
    } else {
      pane.replaceChildren(h('p', { class: 'small muted' }, kind === 'speaking'
        ? 'Listen to your recordings first. For each question choose the description that fits best; if you are between two, take the lower one.'
        : 'Read your essay again first. For each question choose the description that fits best; if you are between two, take the lower one.'),
      ...list.map((c) => h('div', { class: 'crit' },
        h('div', null, h('b', null, c.label), ' ', h('span', { class: 'small muted' }, c.ask)),
        h('div', { class: 'crit-levels', role: 'group', 'aria-label': c.label }, ...LEVELS.map((l) =>
          h('button', { type: 'button', class: 'chip', title: c.levels[l], 'aria-pressed': String(Number(picked[c.key]) === l),
            onclick: (e) => { picked[c.key] = l; const box = e.target.closest('.crit');
              box.querySelectorAll('.chip').forEach((b) => b.setAttribute('aria-pressed', String(b === e.target)));
              box.querySelector('.crit-text').textContent = c.levels[l]; preview(); } }, String(l)))),
        h('div', { class: 'crit-text small' }, picked[c.key] ? c.levels[Math.round(picked[c.key])] || '' : 'Choose 4–9 to see what it means.'))));
    }
    preview();
  };
  draw();
  body.append(tabs, pane, result);
  const v = await modal({ title: 'Mark my work', body, wide: true,
    actions: [{ label: 'Cancel', value: null }, { label: 'Save my mark', kind: 'primary', value: 'save' }] });
  if (v !== 'save') return null;
  if (tab === 'band') { if (band == null) { toast('Choose a band first.'); return null; } return { band }; }
  if (!full()) { toast('Answer all four questions to get a band.'); return null; }
  return { criteria: Object.fromEntries(list.map((c) => [c.key, Number(picked[c.key])])) };
}
