(() => {
  /* ---------- categories ---------- */
  const CATS = [
    { id: 'opening', label: 'Pagbubukas', en: 'Opening & Welcome', emoji: '🎺', color: '#f97316' },
    { id: 'applause', label: 'Palakpakan', en: 'Applause & Cheers', emoji: '👏', color: '#ca8a04' },
    { id: 'games', label: 'Laro at Paligsahan', en: 'Games & Contests', emoji: '🎮', color: '#0d9488' },
    { id: 'winners', label: 'Panalo at Parangal', en: 'Winners & Awards', emoji: '🏆', color: '#db2777' },
    { id: 'funny', label: 'Nakakatawa', en: 'Funny & Playful', emoji: '😄', color: '#8b5cf6' },
    { id: 'magic', label: 'Mahika at Sorpresa', en: 'Magic & Surprise', emoji: '✨', color: '#4f46e5' },
    { id: 'nature', label: 'Kalikasan at Hayop', en: 'Nature & Animals', emoji: '🐦', color: '#16a34a' },
    { id: 'transitions', label: 'Paglipat at Anunsyo', en: 'Transitions & Announcements', emoji: '🔔', color: '#475569' },
    { id: 'party', label: 'Selebrasyon', en: 'Party & Celebration', emoji: '🎊', color: '#ef4444' },
    { id: 'closing', label: 'Pagtatapos', en: 'Closing & Goodbye', emoji: '👋', color: '#0284c7' },
    { id: 'custom', label: 'Sarili Kong Tunog', en: 'My Sounds', emoji: '🎵', color: '#b45309' },
  ];
  const CAT = Object.fromEntries(CATS.map((c) => [c.id, c]));
  const EMOJIS = ['🎵', '📣', '🎤', '👏', '🥁', '😂', '🎉', '⭐', '🔔', '💥', '🐶', '🎈', '❤️', '🙌'];

  /* ---------- state ---------- */
  const LS = {
    get(k, d) { try { const v = localStorage.getItem('sb_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('sb_' + k, JSON.stringify(v)); } catch (e) {} },
  };
  let favs = LS.get('favs', []);
  const settings = Object.assign({ instantTouch: true, volume: 80 }, LS.get('settings', {}));
  const sounds = new Map();      // id -> metadata for every pad
  const customRecs = new Map();  // id -> stored record (custom sounds)
  SYNTH.sounds.forEach((s) => sounds.set(s.id, { id: s.id, cat: s.cat, emoji: s.emoji, name: s.name, hint: s.hint, dur: s.dur }));

  const $ = (s) => document.querySelector(s);
  const board = $('#board'), nav = $('#catNav'), search = $('#search');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (d) => (d ? (d < 10 ? d.toFixed(1).replace('.0', '') : Math.round(d)) + 's' : '…');
  const padsOf = (id) => document.querySelectorAll(`.pad[data-id="${CSS.escape(id)}"]`);
  const saveSettings = () => LS.set('settings', settings);

  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2400);
  }

  /* ---------- rendering ---------- */
  function padHTML(s, key) {
    const c = CAT[s.cat] || CAT.custom;
    const custom = customRecs.has(s.id);
    const on = favs.includes(s.id);
    return `<div class="pad-wrap" data-id="${esc(s.id)}" data-text="${esc((s.name + ' ' + (s.hint || '') + ' ' + c.label + ' ' + c.en).toLowerCase())}">
      <button class="pad${Engine.has(s.id) ? '' : ' loading'}" data-id="${esc(s.id)}" style="--c:${c.color}">
        <span class="emo">${esc(s.emoji || '🎵')}</span>
        <span class="nm">${esc(s.name)}</span>
        <span class="hint">${esc(s.hint || '')}</span>
        <span class="meta"><span class="dur">${fmt(s.dur)}</span>${custom ? '<span class="mine">sarili</span>' : ''}${key ? `<kbd>${key}</kbd>` : ''}</span>
        <span class="prog"></span>
      </button>
      <button class="fav${on ? ' on' : ''}" data-fav="${esc(s.id)}" title="${on ? 'Alisin sa paborito' : 'Idagdag sa paborito'}" aria-label="Paborito">★</button>
      ${custom ? `<button class="edit" data-edit="${esc(s.id)}" title="I-edit" aria-label="I-edit">✎</button>` : ''}
    </div>`;
  }

  function render() {
    favs = favs.filter((id) => sounds.has(id));
    const favColor = '#f59e0b';
    nav.innerHTML = `<button class="chip" data-go="favorites" style="--c:${favColor}">⭐ Paborito</button>` +
      CATS.map((c) => `<button class="chip" data-go="${c.id}" style="--c:${c.color}">${c.emoji} ${esc(c.label)}</button>`).join('');

    const favList = favs.map((id) => sounds.get(id));
    let html = `<section class="cat" id="cat-favorites" style="--c:${favColor}">
      <div class="cat-head"><h2>⭐ Mga Paborito</h2><span class="en">Favorites · shortcut keys 1–0</span><span class="count">${favList.length}</span></div>
      ${favList.length ? `<div class="grid">${favList.map((s, i) => padHTML(s, i < 10 ? String((i + 1) % 10) : '')).join('')}</div>`
        : `<div class="empty">Pindutin ang <b>★</b> sa kahit anong tunog para mailagay dito. Ang unang 10 ay may shortcut keys <kbd>1</kbd>–<kbd>0</kbd>.</div>`}
    </section>`;

    for (const c of CATS) {
      const list = [...sounds.values()].filter((s) => s.cat === c.id);
      html += `<section class="cat" id="cat-${c.id}" data-cat="${c.id}" style="--c:${c.color}">
        <div class="cat-head"><h2>${c.emoji} ${esc(c.label)}</h2><span class="en">${esc(c.en)}</span><span class="count">${list.length} tunog</span></div>
        ${list.length ? `<div class="grid">${list.map((s) => padHTML(s)).join('')}</div>` : ''}
        ${c.id === 'custom' ? `<div class="empty" style="margin-top:${list.length ? 10 : 0}px">
            Idagdag ang sarili mong sound effects (MP3/WAV) o i-record ang boses mo, hal. <i>"Palakpakan natin sila!"</i><br>
            <button class="btn add" data-open-add>＋ Magdagdag ng Tunog</button></div>` : ''}
      </section>`;
    }
    board.innerHTML = html;
    // keep "playing" look for sounds that are still playing
    sounds.forEach((s, id) => { if (Engine.isPlaying(id)) padsOf(id).forEach((p) => { p.style.setProperty('--d', '0.01s'); p.classList.add('playing'); }); });
    applySearch();
  }

  function markReady(id) {
    const s = sounds.get(id);
    if (s) s.dur = Engine.duration(id) || s.dur;
    padsOf(id).forEach((p) => {
      p.classList.remove('loading');
      const d = p.querySelector('.dur'); if (d && s) d.textContent = fmt(s.dur);
    });
  }

  function applySearch() {
    const q = search.value.trim().toLowerCase();
    document.querySelectorAll('section.cat').forEach((sec) => {
      let shown = 0;
      sec.querySelectorAll('.pad-wrap').forEach((w) => {
        const ok = !q || w.dataset.text.includes(q);
        w.hidden = !ok; if (ok) shown++;
      });
      sec.hidden = !!q && shown === 0;
    });
  }

  /* ---------- playing ---------- */
  function trigger(id) {
    if (!Engine.has(id)) return;
    const s = sounds.get(id);
    if (Engine.isPlaying(id) && (s.dur || 0) >= 3) { Engine.stop(id); return; } // long sounds: press again = stop
    const d = Engine.play(id); // sound starts here; visuals come after
    padsOf(id).forEach((p) => {
      p.style.setProperty('--d', d + 's');
      p.classList.remove('playing'); void p.offsetWidth; p.classList.add('playing');
      p.classList.toggle('long', d >= 3);
    });
  }
  Engine.onEnd = (id) => padsOf(id).forEach((p) => p.classList.remove('playing'));
  Engine.onChange = () => document.body.classList.toggle('any-playing', Engine.anyPlaying());

  // Pointer handling: fire on pointer DOWN (no click delay).
  let pend = null;
  board.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.fav, .edit')) return;
    const pad = e.target.closest('.pad');
    if (!pad) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.pointerType === 'touch' && !settings.instantTouch) {
      pend = { id: pad.dataset.id, x: e.clientX, y: e.clientY, pid: e.pointerId };
      return;
    }
    trigger(pad.dataset.id);
  });
  board.addEventListener('pointermove', (e) => {
    if (pend && e.pointerId === pend.pid && Math.hypot(e.clientX - pend.x, e.clientY - pend.y) > 12) pend = null;
  });
  board.addEventListener('pointerup', (e) => { if (pend && e.pointerId === pend.pid) trigger(pend.id); pend = null; });
  board.addEventListener('pointercancel', () => { pend = null; });
  board.addEventListener('contextmenu', (e) => { if (e.target.closest('.pad')) e.preventDefault(); });
  board.addEventListener('click', (e) => {
    const fav = e.target.closest('.fav'); if (fav) { toggleFav(fav.dataset.fav); return; }
    const ed = e.target.closest('.edit'); if (ed) { openEdit(ed.dataset.edit); return; }
    if (e.target.closest('[data-open-add]')) { openAdd('custom'); return; }
    const pad = e.target.closest('.pad');
    if (pad && e.detail === 0) trigger(pad.dataset.id); // keyboard Enter on a focused pad
  });

  nav.addEventListener('click', (e) => {
    const b = e.target.closest('[data-go]'); if (!b) return;
    if (search.value) { search.value = ''; applySearch(); }
    document.getElementById('cat-' + b.dataset.go).scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  function toggleFav(id) {
    const i = favs.indexOf(id);
    if (i >= 0) favs.splice(i, 1); else favs.push(id);
    LS.set('favs', favs);
    const y = window.scrollY;
    render();
    window.scrollTo(0, y);
    toast(i >= 0 ? 'Inalis sa Paborito' : `★ Idinagdag sa Paborito${favs.length <= 10 ? ' (key ' + (favs.length % 10) + ')' : ''}`);
  }

  /* ---------- keyboard ---------- */
  document.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t && t.closest && t.closest('input, textarea, select, [contenteditable="true"]')) {
      if (e.key === 'Escape' && t.blur) t.blur();
      if (e.key === 'Enter' && t.id === 'title') { e.preventDefault(); t.blur(); }
      return;
    }
    if (document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape' || e.key === ' ') { e.preventDefault(); Engine.stopAll(); return; }
    if (e.key === '/') { e.preventDefault(); search.focus(); return; }
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const i = '1234567890'.indexOf(e.key);
    if (i >= 0 && favs[i]) { e.preventDefault(); trigger(favs[i]); }
  });

  /* ---------- header controls ---------- */
  const vol = $('#volume'), volVal = $('#volVal');
  vol.value = settings.volume; volVal.textContent = settings.volume + '%';
  vol.addEventListener('input', () => {
    settings.volume = +vol.value; volVal.textContent = vol.value + '%';
    Engine.setVolume(Math.pow(settings.volume / 100, 1.6)); saveSettings();
  });
  $('#stopAll').addEventListener('pointerdown', () => Engine.stopAll());
  $('#stopAll').addEventListener('click', (e) => { if (e.detail === 0) Engine.stopAll(); });
  search.addEventListener('input', applySearch);
  const title = $('#title');
  title.textContent = LS.get('title', 'Event Soundboard');
  document.title = title.textContent;
  title.addEventListener('blur', () => {
    const v = title.textContent.trim() || 'Event Soundboard';
    title.textContent = v; document.title = v; LS.set('title', v);
  });

  /* ---------- custom sounds: shared helpers ---------- */
  const catOptions = (sel) => CATS.map((c) => `<option value="${c.id}"${c.id === sel ? ' selected' : ''}>${c.emoji} ${esc(c.label)}</option>`).join('');
  const newId = () => 'c_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  async function saveCustom({ name, emoji, cat, data, mime }) {
    const buf = await Engine.decode(data); // throws if not a playable audio file
    const rec = { id: newId(), name: name || 'Bagong tunog', emoji: emoji || '🎵', cat: CAT[cat] ? cat : 'custom', vol: 1, data, mime: mime || '', created: Date.now() };
    await Store.put(rec);
    customRecs.set(rec.id, rec);
    Engine.setBuffer(rec.id, buf, rec.vol);
    sounds.set(rec.id, { id: rec.id, cat: rec.cat, emoji: rec.emoji, name: rec.name, hint: 'Sariling tunog', dur: buf.duration });
    return rec;
  }

  function showAdded(recs) {
    render();
    if (!recs.length) return;
    const first = recs[0];
    document.getElementById('cat-' + first.cat).scrollIntoView({ behavior: 'smooth', block: 'start' });
    recs.forEach((r) => padsOf(r.id).forEach((p) => p.classList.add('flash')));
  }

  async function addFiles(files, cat, emoji) {
    const msg = $('#addMsg');
    const list = [...files];
    const added = [], failed = [];
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      msg.className = 'msg'; msg.textContent = `Idinadagdag… ${i + 1}/${list.length}`;
      try {
        const data = await f.arrayBuffer();
        added.push(await saveCustom({ name: f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 40), emoji, cat, data, mime: f.type }));
      } catch (e) { console.error(e); failed.push(f.name); }
    }
    if (failed.length) { msg.className = 'msg err'; msg.textContent = `Hindi mabasa: ${failed.join(', ')}. Subukan ang MP3 o WAV.`; }
    else msg.textContent = '';
    if (added.length) {
      if (!failed.length) $('#addDlg').close();
      showAdded(added);
      toast(`✅ ${added.length} tunog ang naidagdag`);
    }
  }

  /* ---------- add dialog ---------- */
  const addDlg = $('#addDlg');
  function openAdd(cat = 'custom') {
    $('#addCat').innerHTML = catOptions(cat);
    $('#addMsg').textContent = '';
    addDlg.showModal();
  }
  $('#addBtn').addEventListener('click', () => openAdd('custom'));
  $('#emojiPick').innerHTML = EMOJIS.map((e) => `<button type="button">${e}</button>`).join('');
  $('#emojiPick').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) $('#addEmoji').value = b.textContent; });
  addDlg.querySelectorAll('.tab').forEach((tab) => tab.addEventListener('click', () => {
    addDlg.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t === tab));
    addDlg.querySelectorAll('.pane').forEach((p) => { p.hidden = p.dataset.pane !== tab.dataset.tab; });
  }));
  const fileInput = $('#fileInput'), dropZone = $('#dropZone');
  fileInput.addEventListener('change', () => {
    if (fileInput.files.length) addFiles(fileInput.files, $('#addCat').value, $('#addEmoji').value.trim());
    fileInput.value = '';
  });
  ['dragenter', 'dragover'].forEach((ev) => dropZone.addEventListener(ev, (e) => { e.preventDefault(); dropZone.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => dropZone.addEventListener(ev, () => dropZone.classList.remove('over')));
  dropZone.addEventListener('drop', (e) => {
    e.preventDefault(); e.stopPropagation();
    if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files, $('#addCat').value, $('#addEmoji').value.trim());
  });

  // Drop audio files anywhere on the page
  let dragDepth = 0;
  const hasFiles = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  window.addEventListener('dragenter', (e) => { if (hasFiles(e) && !addDlg.open) { dragDepth++; document.body.classList.add('dragging'); } });
  window.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; document.body.classList.remove('dragging'); } });
  window.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
  window.addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault(); dragDepth = 0; document.body.classList.remove('dragging');
    if (addDlg.open) return;
    addFiles(e.dataTransfer.files, 'custom', '🎵');
  });

  /* ---------- voice recording ---------- */
  let recorder = null, recStream = null, recChunks = [], recTimer = null, recData = null, recMime = '';
  const recBtn = $('#recBtn');
  const PREVIEW_ID = '__preview__';
  recBtn.addEventListener('click', async () => {
    if (recorder && recorder.state === 'recording') { recorder.stop(); return; }
    const msg = $('#addMsg'); msg.textContent = '';
    try {
      recStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
    } catch (e) {
      msg.className = 'msg err'; msg.textContent = 'Walang access sa mikropono. Payagan ang microphone sa browser (icon sa address bar).';
      return;
    }
    recChunks = []; recorder = new MediaRecorder(recStream);
    recorder.ondataavailable = (e) => { if (e.data.size) recChunks.push(e.data); };
    recorder.onstop = async () => {
      clearInterval(recTimer); recBtn.classList.remove('on'); recBtn.textContent = '●';
      recStream.getTracks().forEach((t) => t.stop());
      recMime = recorder.mimeType;
      const blob = new Blob(recChunks, { type: recMime });
      recData = await blob.arrayBuffer();
      try {
        const buf = await Engine.decode(recData);
        Engine.setBuffer(PREVIEW_ID, buf, 1);
        $('#recResult').hidden = false; $('#recName').focus();
        $('#recHelp').textContent = 'Tapos na! Pakinggan, lagyan ng pangalan, tapos i-save. (Pindutin ang pula para ulitin.)';
      } catch (e) { msg.className = 'msg err'; msg.textContent = 'Hindi na-save ang recording. Subukan ulit.'; }
    };
    recorder.start();
    recBtn.classList.add('on'); recBtn.textContent = '■';
    $('#recResult').hidden = true;
    $('#recHelp').textContent = 'Nagre-record… Pindutin para ihinto.';
    const t0 = Date.now();
    recTimer = setInterval(() => {
      const s = Math.floor((Date.now() - t0) / 1000);
      $('#recTime').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
      if (s >= 60) recorder.stop();
    }, 250);
  });
  $('#recPreview').addEventListener('click', () => Engine.play(PREVIEW_ID));
  $('#recSave').addEventListener('click', async () => {
    if (!recData) return;
    try {
      const rec = await saveCustom({ name: $('#recName').value.trim() || 'Recording', emoji: $('#addEmoji').value.trim() || '🎤', cat: $('#addCat').value, data: recData, mime: recMime });
      Engine.remove(PREVIEW_ID); recData = null;
      $('#recResult').hidden = true; $('#recName').value = ''; $('#recTime').textContent = '0:00';
      $('#recHelp').textContent = 'Pindutin ang pula para mag-record. Pindutin ulit para ihinto.';
      addDlg.close(); showAdded([rec]); toast('✅ Na-save ang recording');
    } catch (e) { const m = $('#addMsg'); m.className = 'msg err'; m.textContent = 'Hindi ma-save. Subukan ulit.'; }
  });
  addDlg.addEventListener('close', () => { if (recorder && recorder.state === 'recording') recorder.stop(); });

  /* ---------- edit dialog ---------- */
  const editDlg = $('#editDlg');
  let editing = null;
  function openEdit(id) {
    const r = customRecs.get(id); if (!r) return;
    editing = id;
    $('#edName').value = r.name; $('#edEmoji').value = r.emoji;
    $('#edCat').innerHTML = catOptions(r.cat);
    $('#edVol').value = Math.round((r.vol || 1) * 100); $('#edVolVal').textContent = $('#edVol').value + '%';
    $('#edDelete').textContent = '🗑 Burahin'; $('#edDelete').dataset.armed = '';
    editDlg.showModal();
  }
  $('#edVol').addEventListener('input', () => {
    $('#edVolVal').textContent = $('#edVol').value + '%';
    if (editing) Engine.setGain(editing, $('#edVol').value / 100);
  });
  $('#edPreview').addEventListener('click', () => editing && trigger(editing));
  $('#edSave').addEventListener('click', async () => {
    const r = customRecs.get(editing); if (!r) return;
    r.name = $('#edName').value.trim() || r.name;
    r.emoji = $('#edEmoji').value.trim() || '🎵';
    r.cat = $('#edCat').value; r.vol = $('#edVol').value / 100;
    await Store.put(r);
    Engine.setGain(r.id, r.vol);
    Object.assign(sounds.get(r.id), { name: r.name, emoji: r.emoji, cat: r.cat });
    editDlg.close(); render(); toast('✅ Na-save');
  });
  $('#edDelete').addEventListener('click', async (e) => {
    const b = e.currentTarget;
    if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'Sigurado? Pindutin ulit'; return; }
    const id = editing;
    await Store.del(id);
    Engine.remove(id); customRecs.delete(id); sounds.delete(id);
    favs = favs.filter((f) => f !== id); LS.set('favs', favs);
    editDlg.close(); render(); toast('🗑 Nabura ang tunog');
  });
  editDlg.addEventListener('close', () => {
    const r = customRecs.get(editing);
    if (r) Engine.setGain(r.id, r.vol || 1); // undo unsaved volume preview
    editing = null;
  });

  /* ---------- settings / backup ---------- */
  const menuDlg = $('#menuDlg');
  $('#menuBtn').addEventListener('click', () => { $('#instantTouch').checked = settings.instantTouch; $('#menuMsg').textContent = ''; menuDlg.showModal(); });
  $('#instantTouch').addEventListener('change', (e) => { settings.instantTouch = e.target.checked; saveSettings(); });

  const abToB64 = (ab) => new Promise((res) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result).split(',')[1] || '');
    fr.readAsDataURL(new Blob([ab]));
  });
  const b64ToAb = (b) => { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; };

  $('#exportBtn').addEventListener('click', async () => {
    const msg = $('#menuMsg');
    if (!customRecs.size) { msg.className = 'msg err'; msg.textContent = 'Wala pang sariling tunog na ma-e-export.'; return; }
    msg.className = 'msg'; msg.textContent = 'Inihahanda…';
    const list = [];
    for (const r of customRecs.values()) list.push(Object.assign({}, r, { data: await abToB64(r.data) }));
    const blob = new Blob([JSON.stringify({ app: 'event-soundboard', version: 1, favs, title: LS.get('title', ''), sounds: list })], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'soundboard-backup.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    msg.className = 'msg ok'; msg.textContent = `✅ Na-export ang ${list.length} tunog (soundboard-backup.json)`;
  });
  $('#importBtn').addEventListener('click', () => $('#importFile').click());
  $('#importFile').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    const msg = $('#menuMsg');
    try {
      const j = JSON.parse(await f.text());
      if (!j || !Array.isArray(j.sounds)) throw new Error('bad file');
      let n = 0;
      for (const s of j.sounds) {
        const data = b64ToAb(s.data);
        const rec = Object.assign({}, s, { data, id: customRecs.has(s.id) ? newId() : (s.id || newId()) });
        if (!CAT[rec.cat]) rec.cat = 'custom';
        const buf = await Engine.decode(data);
        await Store.put(rec);
        customRecs.set(rec.id, rec);
        Engine.setBuffer(rec.id, buf, rec.vol || 1);
        sounds.set(rec.id, { id: rec.id, cat: rec.cat, emoji: rec.emoji, name: rec.name, hint: 'Sariling tunog', dur: buf.duration });
        n++;
      }
      if (Array.isArray(j.favs)) { j.favs.forEach((id) => { if (sounds.has(id) && !favs.includes(id)) favs.push(id); }); LS.set('favs', favs); }
      render();
      msg.className = 'msg ok'; msg.textContent = `✅ Na-import ang ${n} tunog`;
    } catch (err) {
      console.error(err);
      msg.className = 'msg err'; msg.textContent = 'Hindi mabasa ang backup file.';
    }
  });

  /* ---------- boot: pre-render everything, then "Simulan" ---------- */
  Engine.create();
  Engine.setVolume(Math.pow(settings.volume / 100, 1.6));
  document.addEventListener('pointerdown', () => Engine.resume(), { capture: true });
  document.addEventListener('keydown', () => Engine.resume(), { capture: true });

  const startBtn = $('#startBtn'), loadBar = $('#loadBar'), loadText = $('#loadText');
  // yield to the browser without setTimeout (which is throttled in background tabs)
  const frame = () => new Promise((r) => { const ch = new MessageChannel(); ch.port1.onmessage = () => r(); ch.port2.postMessage(0); });

  (async () => {
    let recs = [];
    try { recs = await Store.all(); } catch (e) { console.warn('IndexedDB unavailable', e); }
    recs.sort((a, b) => (a.created || 0) - (b.created || 0));
    recs.forEach((r) => {
      customRecs.set(r.id, r);
      sounds.set(r.id, { id: r.id, cat: CAT[r.cat] ? r.cat : 'custom', emoji: r.emoji, name: r.name, hint: 'Sariling tunog', dur: 0 });
    });
    render();

    const total = SYNTH.sounds.length + recs.length;
    let done = 0;
    const step = () => {
      done++;
      loadBar.style.width = (done / total * 100) + '%';
      loadText.textContent = `Inihahanda ang mga tunog… ${done}/${total}`;
    };
    const BATCH = 6; // render several sounds at once (each OfflineAudioContext renders on its own thread)
    for (let i = 0; i < SYNTH.sounds.length; i += BATCH) {
      await Promise.all(SYNTH.sounds.slice(i, i + BATCH).map((def) =>
        Engine.loadSynth(def)
          .then(() => markReady(def.id))
          .catch((e) => console.error('render failed', def.id, e))
          .then(step)));
      await frame();
    }
    for (const r of recs) {
      try { Engine.setBuffer(r.id, await Engine.decode(r.data), r.vol || 1); markReady(r.id); } catch (e) { console.error('decode failed', r.name, e); }
      step();
    }
    loadText.textContent = `✅ Handa na ang ${total} tunog. Lahat ay naka-load na sa memory, kaya walang delay.`;
    startBtn.disabled = false;
    startBtn.textContent = '▶ Simulan';
    startBtn.focus();
  })();

  startBtn.addEventListener('click', () => {
    Engine.unlock();
    $('#loader').classList.add('hide');
  });
})();
