// Settings: AI provider + availability, CLI overrides, content reimport, theme.
import { api } from '../api.js';
import { h, esc, icon, toast, asList, confirmDialog } from '../ui.js';
import { state, setProvider, onStateChange, setTheme, themePref, refreshState } from '../state.js';
import { setTitle } from '../app.js';
import { loadAssistSettings } from '../components/assist.js';
import { editExam } from '../components/exam.js';

export async function render(root) {
  setTitle('Settings');
  root.replaceChildren(h('div', { class: 'page-head' }, h('div', null, h('h1', null, 'Settings'), h('p', null, 'Your details, study options and appearance.'))));
  const col = h('div', { class: 'stack', style: { maxWidth: '900px' } });
  root.append(col);

  // ------------------------------------------------ profile
  const nameInput = h('input', { class: 'input', type: 'text', id: 'user_name', placeholder: 'e.g. Alex' });
  api.get('/api/settings').then((s) => { nameInput.value = s.user_name || ''; }).catch(() => {});
  col.append(h('section', { class: 'card card-pad' },
    h('h2', { style: { margin: 0 } }, 'Your name'),
    h('p', { class: 'small muted' }, 'Shown on the dashboard.'),
    h('div', { class: 'row', style: { gap: '10px', marginTop: '8px' } }, nameInput,
      h('button', { class: 'btn sm', type: 'button', onclick: async () => {
        try { await api.put('/api/settings', { user_name: nameInput.value.trim() }); toast('Name saved.', 'good'); }
        catch (e) { toast(e.message, 'error'); }
      } }, 'Save'))));

  // ------------------------------------------------ my exam
  const examLine = h('p', { class: 'small', style: { margin: '8px 0 0' } });
  const drawExam = (st) => {
    examLine.textContent = st.exam_date
      ? `${new Date(`${st.exam_date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · ${st.exam_date_kind === 'predicted' ? 'predicted date' : 'booked'} · target band ${st.target_band || 7}`
      : `No exam date set · target band ${st.target_band || 7}`;
  };
  api.get('/api/settings').then(drawExam).catch(() => {});
  col.append(h('section', { class: 'card card-pad' },
    h('h2', { style: { margin: 0 } }, 'My exam'),
    h('p', { class: 'small muted' }, 'Your IELTS exam date, exact (booked) or predicted, and your target band. The dashboard shows a countdown, your readiness per skill and a plan for the days left.'),
    examLine,
    h('button', { class: 'btn sm', type: 'button', style: { marginTop: '10px' }, onclick: async () => { if (await editExam()) api.get('/api/settings').then(drawExam); } }, 'Set exam date & target')));

  // ------------------------------------------------ test module
  const gtToggle = h('input', { type: 'checkbox' });
  api.get('/api/settings').then((s) => { gtToggle.checked = s.show_general_training === '1'; }).catch(() => {});
  gtToggle.addEventListener('change', async () => {
    try { await api.put('/api/settings', { show_general_training: gtToggle.checked ? '1' : '0' }); toast('Saved.', 'good'); }
    catch (e) { toast(e.message, 'error'); }
  });
  col.append(h('section', { class: 'card card-pad' },
    h('h2', { style: { margin: 0 } }, 'General Training reading'),
    h('p', { class: 'small muted' }, 'The library has Academic and General Training reading tests. General Training is hidden unless you switch it on here; tests you already started or submitted always stay, with their results. Mock exams always use Academic tests.'),
    h('label', { class: 'switch', style: { marginTop: '8px' } }, gtToggle, 'Show General Training reading tests')));

  // ------------------------------------------------ study assistant
  const mockToggle = h('input', { type: 'checkbox' });
  api.get('/api/settings').then((s) => { mockToggle.checked = s.assist_in_mock === '1'; }).catch(() => {});
  mockToggle.addEventListener('change', async () => {
    try { await api.put('/api/settings', { assist_in_mock: mockToggle.checked ? '1' : '0' }); await loadAssistSettings(); toast('Saved.', 'good'); }
    catch (e) { toast(e.message, 'error'); }
  });
  col.append(h('section', { class: 'card card-pad' },
    h('h2', { style: { margin: 0 } }, 'Study assistant'),
    h('p', { class: 'small muted' }, 'The Help button (Alt+H) opens the rules for the section you are practising, the vocabulary list and a translator; selecting any text offers a translation (Google Translate, free). In mock exams it is off, like in the real exam, unless you allow it here.'),
    h('label', { class: 'switch', style: { marginTop: '8px' } }, mockToggle, 'Allow the assistant during mock exams')));

  // ------------------------------------------------ appearance
  const themeCard = h('section', { class: 'card card-pad' });
  const cur = themePref();
  const seg = h('div', { class: 'provider-switch', role: 'group', 'aria-label': 'Theme' });
  const drawSeg = (val) => seg.replaceChildren(...[['light', 'Light'], ['dark', 'Dark'], ['system', 'System']].map(([k, l]) =>
    h('button', { type: 'button', 'aria-pressed': String(val === k), onclick: () => { setTheme(k); drawSeg(k); } }, l)));
  drawSeg(cur);
  themeCard.append(h('h2', null, 'Appearance'), h('div', { class: 'row' }, h('span', { class: 'small muted' }, 'Theme'), seg));
  col.append(themeCard);

  // ------------------------------------------------ AI provider
  const aiCard = h('section', { class: 'card card-pad' });
  col.append(aiCard);
  let providers = state.providers;
  const drawAi = () => {
    aiCard.replaceChildren(
      h('div', { class: 'row between' }, h('div', null, h('h2', { style: { margin: 0 } }, 'AI tutor (optional)'),
        h('p', { class: 'small muted', style: { margin: '2px 0 0' } }, 'The app works fully without it. If one of these AI tools is installed and signed in on this computer, it can also explain your mistakes and mark your writing and speaking.')),
        h('button', { class: 'btn sm', type: 'button', html: `${icon('refresh')} Re-check`, onclick: refresh })),
    );
    const grid = h('div', { class: 'grid grid-2', style: { marginTop: '14px' }, role: 'radiogroup', 'aria-label': 'Default AI provider' });
    for (const p of providers) {
      const sel = state.provider === p.id;
      const card = h('label', { class: 'card card-pad', style: { cursor: 'pointer', borderColor: sel ? 'var(--accent)' : '', boxShadow: sel ? 'var(--focus)' : '' } });
      card.innerHTML = `<div class="row between"><div class="row"><input type="radio" name="prov" value="${esc(p.id)}" ${sel ? 'checked' : ''}>
          <b>${esc(p.name || p.id)}</b></div>
          ${p.available === true ? '<span class="badge good">Available</span>' : p.available === false ? '<span class="badge bad">Not found</span>' : '<span class="badge">Unknown</span>'}</div>
        <div class="small muted" style="margin-top:8px">${p.version ? `Version: <span class="mono">${esc(p.version)}</span><br>` : ''}${p.path ? `Path: <span class="mono" style="word-break:break-all">${esc(p.path)}</span>` : 'Executable not found on PATH.'}</div>
        ${p.error ? `<div class="small" style="color:var(--bad);margin-top:6px;white-space:pre-wrap">${esc(p.error)}</div>` : ''}
        ${p.available === false && p.install ? `<div class="small" style="margin-top:8px"><b>To add it:</b> ${esc(p.install)} Then press Re-check — it appears in the header once found.</div>` : ''}`;
      card.querySelector('input').addEventListener('change', () => { setProvider(p.id); });
      grid.append(card);
    }
    const on = h('input', { type: 'checkbox', checked: state.settings.ai_enabled !== '0' });
    on.addEventListener('change', async () => {
      try { await api.put('/api/settings', { ai_enabled: on.checked ? '1' : '0' }); state.settings.ai_enabled = on.checked ? '1' : '0'; refreshState(); }
      catch (e) { toast(e.message, 'error'); }
    });
    aiCard.append(grid, h('label', { class: 'switch', style: { marginTop: '12px' } }, on, 'Show AI buttons when a tool is installed'));
  };
  async function refresh() {
    try {
      providers = asList(await api.get('/api/ai/providers', { refresh: 'true' }));
      state.providers = providers;
      drawAi();
      toast('Provider availability refreshed.');
    } catch (e) { toast(e.message, 'error'); }
  }
  drawAi();
  const unsub = onStateChange(() => { if (aiCard.isConnected) { providers = state.providers; drawAi(); } });

  // ------------------------------------------------ CLI overrides
  const cliCard = h('details', { class: 'card card-pad ai-only' });
  col.append(cliCard);
  try {
    const s = await api.get('/api/settings');
    cliCard.append(h('summary', null, 'Advanced: AI command line'),
      h('p', { class: 'small muted' }, 'Optional. Executable path and command template (JSON list of arguments; placeholders {exe}, {instruction} = prompt as an argument, otherwise it is sent on stdin, {prompt_file}, {output_file} = file the CLI writes its answer to) for each provider. Leave empty to use the defaults. Permission-bypassing flags are rejected by the server.'));
    for (const p of state.providers) {
      const exeKey = `ai_exe_${p.id}`, cmdKey = `ai_cmd_${p.id}`;
      const exe = h('input', { class: 'input mono', type: 'text', value: s[exeKey] || '', placeholder: p.path || 'auto-detect', id: exeKey });
      const cmd = h('input', { class: 'input mono', type: 'text', value: s[cmdKey] || '', placeholder: 'empty = built-in default', id: cmdKey });
      const save = h('button', { class: 'btn sm', type: 'button', onclick: async () => {
        const body = { [exeKey]: exe.value.trim() || null, [cmdKey]: cmd.value.trim() || null };
        try { await api.put('/api/settings', body); toast(`${p.name || p.id} settings saved.`, 'good'); refresh(); }
        catch (e) { toast(e.message, 'error'); }
      } }, 'Save');
      cliCard.append(h('div', { class: 'card card-pad', style: { background: 'var(--surface-2)', marginTop: '10px' } },
        h('b', null, p.name || p.id),
        h('div', { class: 'grid grid-2', style: { marginTop: '8px', gap: '10px' } },
          h('div', { class: 'field' }, h('label', { for: exeKey }, 'Executable'), exe),
          h('div', { class: 'field' }, h('label', { for: cmdKey }, 'Command (JSON list)'), cmd)),
        h('div', { class: 'row', style: { marginTop: '10px' } }, save)));
    }
  } catch (e) {
    cliCard.append(h('summary', null, 'Advanced: AI command line'), h('p', { class: 'small muted' }, `Settings unavailable: ${e.message}`));
  }

  // ------------------------------------------------ about
  const aboutVer = h('p', { class: 'small muted', style: { margin: '2px 0 12px' } }, '');
  const aboutCard = h('section', { class: 'card card-pad' }, h('h2', { style: { margin: 0 } }, 'IELTS Prep'), aboutVer,
    h('div', { class: 'row' },
      h('a', { class: 'btn', href: 'https://camalzadeh.github.io/ielts-prep/', target: '_blank', rel: 'noopener', html: `${icon('download')} Guide & updates` }),
      h('button', { class: 'btn', type: 'button', html: `${icon('x')} Quit the app`, onclick: async () => {
        if (!(await confirmDialog('Quit IELTS Prep?', '<p>The app keeps running quietly in the background after its window is closed, so it opens faster. This turns it off completely.</p>', 'Quit'))) return;
        await api.post('/api/admin/shutdown').catch(() => {});
        document.body.innerHTML = '<div class="empty" style="margin-top:20vh"><h3>IELTS Prep is closed</h3><p>You can close this window. Open it again from the IELTS Prep icon.</p></div>';
        window.close();
      } }, )),
    h('p', { class: 'small muted', style: { margin: '12px 0 0' } }, 'To update, download the new version from the website and install it over this one. Your results stay.'));

  // ------------------------------------------------ content
  const contentCard = h('details', { class: 'card card-pad' });
  col.append(contentCard);
  const statusBox = h('div', { class: 'small muted', style: { marginTop: '10px' } });
  const reBtn = h('button', { class: 'btn primary', type: 'button', html: `${icon('refresh')} Reimport content` });
  contentCard.append(h('summary', null, 'Advanced: content and database'),
    h('p', { class: 'small muted' }, 'Reads the study material into the database again. Your attempts and history are kept.'),
    reBtn, statusBox);
  let pollT = 0;
  const loadStatus = async () => {
    try {
      const st = await api.get('/api/admin/status');
      const c = st.counts || {};
      const imp = st.import || {};
      aboutVer.textContent = `Version ${st.version || '?'}`;
      statusBox.innerHTML = `
        <div class="grid grid-4" style="gap:8px;margin-bottom:10px">${Object.entries(c).map(([k, v]) => `<div style="background:var(--surface-2);border:1px solid var(--border);border-radius:8px;padding:6px 10px"><div class="small muted">${esc(k.replace(/_/g, ' '))}</div><b>${esc(typeof v === 'object' ? JSON.stringify(v) : v)}</b></div>`).join('')}</div>
        ${imp.running ? '<span class="badge warn">Import running…</span>' : imp.finished_at ? `Last import: ${esc(imp.finished_at)}` : ''}
        ${imp.error ? `<div style="color:var(--bad)">${esc(imp.error)}</div>` : ''}
        ${st.transcriber ? `<div style="margin-top:6px">Transcriber: <span class="mono">${esc(typeof st.transcriber === 'object' ? JSON.stringify(st.transcriber) : st.transcriber)}</span></div>` : ''}
        ${st.db_path ? `<div>Database: <span class="mono">${esc(st.db_path)}</span></div>` : ''}`;
      clearTimeout(pollT);
      if (imp.running && statusBox.isConnected) pollT = setTimeout(loadStatus, 1500);
      reBtn.disabled = !!imp.running;
    } catch (e) {
      statusBox.textContent = `Status unavailable: ${e.message}`;
    }
  };
  reBtn.addEventListener('click', async () => {
    reBtn.disabled = true;
    try { await api.post('/api/admin/reimport'); toast('Reimport started.'); setTimeout(loadStatus, 400); }
    catch (e) { toast(e.message, 'error'); reBtn.disabled = false; }
  });
  loadStatus();

  col.append(aboutCard);

  return () => { unsub(); clearTimeout(pollT); };
}
