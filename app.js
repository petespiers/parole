/* =========================================================
   Parole — Italian word dictionary PWA
   ========================================================= */
(() => {
  'use strict';

  const DATA_URL = 'words.json';

  // inline SVG star used for favourite toggles — identical on every device,
  // unlike the ★/☆ text glyphs which depend on the system font
  const STAR_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="12 2.5 14.9 8.6 21.5 9.5 16.7 14.1 17.9 20.7 12 17.5 6.1 20.7 7.3 14.1 2.5 9.5 9.1 8.6"/></svg>';
  const SPEAKER_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';
  const TRASH_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>';
  const LS = {
    fav:   'parole.favourites',
    theme: 'parole.theme',
    pos:   'parole.position',
    kind:  'parole.kind',
    reveal: 'parole.revealMode',
    data:  'parole.lastGoodData',
    custom:'parole.customPhrases',
  };

  const state = {
    all: [],
    view: [],
    pos: 0,
    revealed: false, // global mode: true = English shown on every word
    favourites: new Set(),
    kind: 'All',
    favOnly: false,
    query: '',
    listView: false,
    custom: [],   // words added by the user via the ＋ button
  };

  /* ---------- tiny DOM helpers ---------- */
  const $ = (id) => document.getElementById(id);
    const el = {
    count: $('count'), chips: $('chips'), search: $('search'), searchbar: $('searchbar'),
    card: $('card'), list: $('list'), empty: $('empty'),
    stage: $('stage'), controls: document.querySelector('.controls'),   // ← new
    chipKind: $('chipKind'), italian: $('italian'), english: $('english'),
    wordMeta: $('wordMeta'),
    notes: $('notes'), reveal: $('reveal'),
    btnReveal: $('btnReveal'), btnPrev: $('btnPrev'), btnNext: $('btnNext'),
    btnFav: $('btnFav'), btnFavFilter: $('btnFavFilter'), btnShuffle: $('btnShuffle'),
    btnView: $('btnView'), btnSearch: $('btnSearch'),
    btnSpeakIt: $('btnSpeakIt'),
    btnEditCustom: $('btnEditCustom'),
    btnDeleteCustom: $('btnDeleteCustom'),
    btnTenses: $('btnTenses'), conj: $('conjugations'),
    btnAbout: $('btnAbout'), btnAboutClose: $('btnAboutClose'), aboutBackdrop: $('aboutBackdrop'),
    btnAdd: $('btnAdd'), addBackdrop: $('addBackdrop'), btnAddClose: $('btnAddClose'),
    addTitle: $('addTitle'),
    addItalian: $('addItalian'), addEnglish: $('addEnglish'), addNotes: $('addNotes'),
    btnAddDiscard: $('btnAddDiscard'), btnAddSave: $('btnAddSave'),
    toast: $('toast'),
  };


  /* ---------- persistence ---------- */
  const load = (key, fallback) => {
    try { const v = localStorage.getItem(key); return v === null ? fallback : JSON.parse(v); }
    catch { return fallback; }
  };
  const save = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };

  /* ---------- data loading ---------- */
  async function loadWords() {
    // 1. network (authoritative — this is the file you edit)
    try {
      const res = await fetch(`${DATA_URL}?v=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        const words = normalise(json);
        if (words.length) {
          state.all = words;
          save(LS.data, json);          // offline safety copy
          return;
        }
      }
      throw new Error(`HTTP ${res.status}`);
    } catch (err) {
      // 2. cached copy kept in localStorage from a previous successful load
      const cached = load(LS.data, null);
      if (cached) {
        state.all = normalise(cached);
        toast('Offline — showing last saved words.');
        return;
      }
      toast(`Could not load ${DATA_URL}. Check the file is valid JSON.`);
      state.all = [];
    }
  }

  // part-of-speech labels shown on the chips and the card
  const POS_LABEL = {
    noun: 'Noun', verb: 'Verb', adjective: 'Adjective', adverb: 'Adverb',
    pronoun: 'Pronoun', preposition: 'Preposition', conjunction: 'Conjunction',
    interjection: 'Interjection', article: 'Article', number: 'Number', other: 'Other',
  };
  const kindOf = (p) => POS_LABEL[String(p.pos || '').toLowerCase()] || 'Other';

  function normalise(json) {
    const raw = Array.isArray(json) ? json : (json.words || json.phrases || []);
    return raw
      .filter(p => p && (p.italian || p.english))
      .map((p, i) => ({
        id:       String(p.id ?? `w${i}-${slug(p.italian || p.english)}`),
        kind:     kindOf(p),
        italian:  String(p.italian ?? ''),
        english:  String(p.english ?? ''),
        article:  String(p.article ?? ''),
        gender:   String(p.gender ?? ''),
        plural:   String(p.plural ?? ''),
        notes:    String(p.notes ?? ''),
        tags:     Array.isArray(p.tags) ? p.tags.map(String) : [],
        conjugations: (p.conjugations && typeof p.conjugations === 'object') ? p.conjugations : null,
      }));
  }

  const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24);

  // all conjugated forms of a verb, flattened to one string for the search haystack
  const conjugationText = (p) => {
    if (!p.conjugations) return '';
    return Object.values(p.conjugations)
      .map(t => Object.values(t.forms || {}).join(' '))
      .join(' ');
  };

  /* ---------- filtering ---------- */
  // The chip row is deliberately fixed: "All", "Verbs" (when the data
  // contains verbs) and "My Words" (user-added words). Other parts of
  // speech no longer get a chip — they are shown in the notes field on
  // the card instead, and can still be found via search.
  function kinds() {
    const chips = [{ label: 'All', kind: 'All' }];
    if (state.all.some(p => p.kind === 'Verb')) chips.push({ label: 'Verbs', kind: 'Verb' });
    if (state.all.some(p => p.kind === 'My Words')) chips.push({ label: 'My Words', kind: 'My Words' });
    return chips;
  }

  function rebuildView() {
    const q = state.query.trim().toLowerCase();
    state.view = state.all.filter(p => {
      if (state.favOnly && !state.favourites.has(p.id)) return false;
      if (state.kind !== 'All' && p.kind !== state.kind) return false;
      if (q) {
        const hay = `${p.italian} ${p.english} ${p.plural} ${p.notes} ${p.kind} ${p.tags.join(' ')} ${conjugationText(p)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    state.pos = Math.min(Math.max(0, state.pos), Math.max(0, state.view.length - 1));
    render();
  }

  /* ---------- rendering ---------- */
  function render() {
    const n = state.view.length;
    const showList = state.listView && n > 0;
    const p = state.view[state.pos];
    // the counter is hidden in list view and while a conjugation table is open
    const tensesOpen = !!(p && p.conjugations && Object.keys(p.conjugations).length && tensesFor === p.id);

    el.count.textContent = n ? `${state.pos + 1} / ${n}` : '0';
    el.count.hidden = showList || tensesOpen;
    el.empty.hidden = n > 0;

    el.card.hidden = showList || n === 0;
    el.list.hidden = !showList;
    el.controls.hidden = showList;          // ‹ › and the reveal button don't apply here

    el.btnView.setAttribute('aria-pressed', String(showList));
    el.btnView.disabled = n === 0;

    renderChips();
    el.btnFavFilter.setAttribute('aria-pressed', String(state.favOnly));

    if (showList) renderList();
    else renderCard();
  }


  function renderChips() {
    el.chips.textContent = '';
    kinds().forEach(({ label, kind }) => {
      const b = document.createElement('button');
      b.className = 'chip';
      b.textContent = label;
      b.setAttribute('aria-pressed', String(kind === state.kind));
      b.addEventListener('click', () => {
        state.kind = kind;
        state.pos = 0;
        save(LS.kind, kind);
        rebuildView();
        // the chips are rebuilt by render(), so centre the newly selected one
        centerChip();
      });
      el.chips.appendChild(b);
    });
  }

  // centre the selected chip in the scrollable row; does nothing
  // when all chips fit on screen. Pass smooth=false to jump instantly.
  function centerChip(smooth = true) {
    const c = el.chips;
    const active = c.querySelector('[aria-pressed="true"]');
    if (!active) return;
    const max = c.scrollWidth - c.clientWidth;
    if (max <= 0) return;   // everything fits, nothing to scroll
    const target = c.scrollLeft
      + (active.getBoundingClientRect().left - c.getBoundingClientRect().left)
      - (c.clientWidth - active.offsetWidth) / 2;
    c.scrollTo({ left: Math.max(0, Math.min(max, target)), behavior: smooth ? 'smooth' : 'auto' });
  }

  // one-line grammar summary for the card: gender, article and plural form
  function metaLine(p) {
    const bits = [];
    if (p.gender) bits.push(p.gender === 'm' ? 'masculine' : 'feminine');
    if (p.article) bits.push(p.article);
    if (p.plural) bits.push(`plural ${p.plural}`);
    return bits.join(' · ');
  }

  function renderCard() {
    const p = state.view[state.pos];
    if (!p) return;

    el.chipKind.textContent = p.kind;
    el.italian.textContent = p.italian;
    el.english.textContent = p.english;

    // article / gender / plural, e.g. "masculine · il · plural i libri"
    const meta = metaLine(p);
    el.wordMeta.textContent = meta;
    el.wordMeta.hidden = !meta;

    // parts of speech no longer have chips (apart from Verbs), so the
    // word's kind is stated in the notes field instead, e.g.
    // "Adjective · Informal". User-added words keep their own kind label
    // ("My Words") out of the notes.
    const posNote = p.kind === 'My Words' ? '' : p.kind;
    const noteText = posNote && p.notes ? `${posNote} · ${p.notes}` : (posNote || p.notes);
    el.notes.textContent = noteText;
    el.notes.hidden = !noteText;

    el.reveal.hidden = !state.revealed;
    el.btnReveal.textContent = state.revealed ? 'Hide translation' : 'Show translation';

    // only user-added words can be edited or deleted from the card
    el.btnEditCustom.hidden = !p.custom;
    el.btnDeleteCustom.hidden = !p.custom;

    renderConjugations(p);

    const isFav = state.favourites.has(p.id);
    // the star's filled/outline look is driven by CSS on [aria-pressed]
    el.btnFav.setAttribute('aria-pressed', String(isFav));

    document.documentElement.lang = 'it';
    save(LS.pos, state.pos);
  }

  /* ---------- conjugations ---------- */
  // id of the verb whose conjugation table is currently expanded.
  // Whenever the card changes to a different word (arrows, swipe, shuffle,
  // chip switch, search, list-view tap...), the table is shut down and
  // the button reset — including when the user navigates back to the same verb.
  let tensesFor = null;
  let lastCardId = null;
  const PERSON_ORDER = ['io', 'tu', 'lui', 'noi', 'voi', 'loro'];

  function renderConjugations(p) {
    if (p.id !== lastCardId) {
      tensesFor = null;      // left the previous card: collapse + reset button
      lastCardId = p.id;
    }
    const has = !!(p.conjugations && Object.keys(p.conjugations).length);
    el.btnTenses.hidden = !has;
    const open = has && tensesFor === p.id;
    el.btnTenses.textContent = open ? 'Hide tenses' : 'Show tenses';
    el.btnTenses.setAttribute('aria-pressed', String(open));
    el.conj.hidden = !open;
    el.conj.textContent = '';
    if (!open) return;

    Object.entries(p.conjugations).forEach(([key, tense]) => {
      const block = document.createElement('div');
      block.className = 'conj-tense';

      const head = document.createElement('div');
      head.className = 'conj-head';
      const name = document.createElement('span');
      name.className = 'conj-name';
      name.textContent = tense.label || key;
      head.appendChild(name);
      if (tense.en) {
        const en = document.createElement('span');
        en.className = 'conj-en';
        en.textContent = tense.en;
        head.appendChild(en);
      }
      const speakBtn = document.createElement('button');
      speakBtn.className = 'conj-speak';
      speakBtn.innerHTML = SPEAKER_SVG;
      speakBtn.setAttribute('aria-label', `Speak ${tense.label || key}`);
      speakBtn.addEventListener('click', () => {
        speak(Object.values(tense.forms || {}).join(', '), 'it-IT');
      });
      head.appendChild(speakBtn);

      const grid = document.createElement('div');
      grid.className = 'conj-grid';
      Object.keys(tense.forms || {})
        .sort((a, b) => PERSON_ORDER.indexOf(a) - PERSON_ORDER.indexOf(b))
        .forEach(pr => {
          const pl = document.createElement('span');
          pl.className = 'conj-person';
          pl.textContent = pr;
          const fm = document.createElement('span');
          fm.className = 'conj-form';
          fm.lang = 'it';
          fm.textContent = tense.forms[pr];
          grid.append(pl, fm);
        });

      block.append(head, grid);
      el.conj.appendChild(block);
    });
  }

  function renderList() {
    el.list.textContent = '';
    state.view.forEach((p, i) => {
      const row = document.createElement('button');
      row.className = 'list-item';

      const text = document.createElement('div');
      const it = document.createElement('div');
      it.className = 'li-it'; it.lang = 'it'; it.textContent = p.italian;
      const en = document.createElement('div');
      en.className = 'li-en'; en.lang = 'en'; en.textContent = p.english;
      text.append(it, en);

      const actions = document.createElement('div');
      actions.className = 'li-actions';

      const star = document.createElement('span');
      star.className = 'li-star' + (state.favourites.has(p.id) ? ' on' : '');
      star.innerHTML = STAR_SVG;
      star.setAttribute('role', 'button');
      star.setAttribute('tabindex', '0');
      star.setAttribute('aria-pressed', String(state.favourites.has(p.id)));
      star.setAttribute('aria-label', 'Toggle favourite');
      const syncStar = () => {
        const on = state.favourites.has(p.id);
        star.classList.toggle('on', on);
        star.setAttribute('aria-pressed', String(on));
      };
      const starActivate = (e) => {
        e.stopPropagation();
        toggleFavFor(p);
        syncStar();
        if (state.favOnly) rebuildView();
      };
      star.addEventListener('click', starActivate);
      star.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); starActivate(e); }
      });
      actions.appendChild(star);

      if (p.custom) {
        const del = document.createElement('span');
        del.className = 'li-del';
        del.innerHTML = TRASH_SVG;
        del.setAttribute('role', 'button');
        del.setAttribute('tabindex', '0');
        del.setAttribute('aria-label', 'Delete custom word');
        const delActivate = (e) => {
          e.stopPropagation();
          deleteCustomPhrase(p);
        };
        del.addEventListener('click', delActivate);
        del.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); delActivate(e); }
        });
        actions.appendChild(del);
      }

      row.append(text, actions);
      row.addEventListener('click', () => {
        state.pos = i;
        state.listView = false;
        render();
      });
      el.list.appendChild(row);
    });
  }

  /* ---------- actions ---------- */
  const toggleReveal = () => {
    state.revealed = !state.revealed;
    save(LS.reveal, state.revealed);
    renderCard();
  };

  const go = (delta) => {
    if (!state.view.length) return;
    state.pos = (state.pos + delta + state.view.length) % state.view.length;
    render();   // state.revealed is deliberately left untouched
  };


  let shuffleFlashTimer;
  function shuffle() {
    for (let i = state.view.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [state.view[i], state.view[j]] = [state.view[j], state.view[i]];
    }
    state.pos = 0;
    render();
    // brief green flash on the shuffle icon as feedback (matches the other topbar icons)
    el.btnShuffle.classList.add('flash-accent');
    clearTimeout(shuffleFlashTimer);
    shuffleFlashTimer = setTimeout(() => el.btnShuffle.classList.remove('flash-accent'), 500);
  }


  function toggleFavFor(p) {
    state.favourites.has(p.id) ? state.favourites.delete(p.id) : state.favourites.add(p.id);
    save(LS.fav, [...state.favourites]);
  }

  // remove a user-added word from the My Words group
  function deleteCustomPhrase(p) {
    if (!p || !p.custom) return;
    state.custom = state.custom.filter(c => c.id !== p.id);
    save(LS.custom, state.custom);
    state.all = state.all.filter(x => x.id !== p.id);
    if (state.favourites.delete(p.id)) save(LS.fav, [...state.favourites]);
    rebuildView();   // clamps state.pos if the list shrank
  }

  function toggleFavourite() {
    const p = state.view[state.pos];
    if (!p) return;
    toggleFavFor(p);
    if (state.favOnly) rebuildView(); else renderCard();
  }

  /* ---------- speech ---------- */
  const warnedLangs = new Set();

  // NOTE: iOS mutes speechSynthesis whenever the Ring/Silent switch is set to
  // silent — the voice follows the ringer audio route, and no web-accessible
  // setting can move it to the media route (verified on device: HTMLAudio and
  // Web Audio tones play from the speaker in silent mode, speechSynthesis does
  // not; a silent-audio keep-alive loop and navigator.audioSession.type =
  // "playback" were both tried and neither helps). Headphones and iPads (no
  // switch) are unaffected. See speech-test.html for the diagnostic page.
  function speak(text, lang) {
    if (!text || !('speechSynthesis' in window)) return;
    // iOS Safari can drop an utterance spoken immediately after cancel(),
    // so only cancel when something is actually playing or queued
    if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();
    // iOS sometimes leaves the synthesizer paused (e.g. after the page was
    // backgrounded); resume() from the tap un-sticks it
    speechSynthesis.resume();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    u.rate = 0.9;
    // read the voice list fresh on every call: getVoices() is often empty
    // until the engine loads voices asynchronously, and some environments
    // never fire voiceschanged, so a boot-time cache can stay empty forever
    const voices = speechSynthesis.getVoices();
    const base = lang.split('-')[0].toLowerCase();
    const voice = voices.find(v => v.lang.toLowerCase() === lang.toLowerCase())
                 || voices.find(v => v.lang.toLowerCase().replace('_', '-').startsWith(base));
    if (voice) {
      u.voice = voice;
    } else if (voices.length && !warnedLangs.has(base)) {
      // voices are loaded but none match this language — genuinely missing,
      // so the engine will fall back (usually to an English voice)
      warnedLangs.add(base);
      toast(`No ${base === 'it' ? 'Italian' : base} voice installed — speech will use the default voice.`);
    }
    // voices.length === 0 just means the engine hasn't loaded them yet;
    // u.lang still guides routing, so speak without warning
    speechSynthesis.speak(u);
  }

  let toastTimer;
  function toast(msg) {
    el.toast.textContent = msg;
    el.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.toast.hidden = true; }, 2600);
  }

  /* ---------- events ---------- */
  el.btnReveal.addEventListener('click', toggleReveal);
  el.btnPrev.addEventListener('click', () => go(-1));
  el.btnNext.addEventListener('click', () => go(1));
  el.btnFav.addEventListener('click', toggleFavourite);
  el.btnSpeakIt.addEventListener('click', () => speak(state.view[state.pos]?.italian, 'it-IT'));
  el.btnEditCustom.addEventListener('click', () => openEdit(state.view[state.pos]));
  el.btnDeleteCustom.addEventListener('click', () => deleteCustomPhrase(state.view[state.pos]));
  el.btnTenses.addEventListener('click', () => {
    const id = state.view[state.pos]?.id;
    tensesFor = (tensesFor === id) ? null : id;
    render();   // full render so the counter visibility stays in sync
  });

  el.btnFavFilter.addEventListener('click', () => {
    state.favOnly = !state.favOnly;
    state.pos = 0;
    rebuildView();
  });

  el.btnShuffle.addEventListener('click', shuffle);

  el.btnView.addEventListener('click', () => {
    state.listView = !state.listView;
    tensesFor = null;   // leaving the card counts as navigating away: reset the table
    render();
    el.stage.scrollTop = 0;
  });


  let searchPrev = null;
  el.btnSearch.addEventListener('click', () => {
    el.searchbar.hidden = !el.searchbar.hidden;
    el.btnSearch.setAttribute('aria-pressed', String(!el.searchbar.hidden));
    if (!el.searchbar.hidden) {
      // remember where we were so closing the search restores it
      searchPrev = { kind: state.kind, listView: state.listView };
      // searching always spans the whole dictionary, not just one part of speech
      state.kind = 'All';
      save(LS.kind, 'All');
      // show the filtered word list as you type
      state.listView = true;
      state.pos = 0;
      rebuildView();
      // jump the chip row back to the All chip
      centerChip(false);
      el.stage.scrollTop = 0;
      el.search.focus();
    } else {
      el.search.value = '';
      state.query = '';
      state.pos = 0;
      // restore the part of speech and view mode from before the search
      if (searchPrev) {
        state.kind = searchPrev.kind;
        state.listView = searchPrev.listView;
        save(LS.kind, state.kind);
        searchPrev = null;
      }
      rebuildView();
      // jump the chip row back to the restored selection
      centerChip(false);
    }
  });

  let searchTimer;
  el.search.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.query = el.search.value;
      state.pos = 0;
      rebuildView();
    }, 140);
  });

  // mouse wheel / vertical trackpad scroll moves the chips sideways
  el.chips.addEventListener('wheel', (e) => {
    if (e.deltaX === 0 && e.deltaY !== 0) {
      e.preventDefault();
      el.chips.scrollLeft += e.deltaY;
    }
  }, { passive: false });

  /* ---------- about overlay ---------- */
  const openAbout = () => {
    el.aboutBackdrop.hidden = false;
    // always start at the top, even if it was scrolled last time
    el.aboutBackdrop.querySelector('.about-body').scrollTop = 0;
    el.btnAboutClose.focus();
  };
  const closeAbout = () => { el.aboutBackdrop.hidden = true; el.btnAbout.focus(); };
  el.btnAbout.addEventListener('click', openAbout);
  el.btnAboutClose.addEventListener('click', closeAbout);

  /* ---------- add-custom-word modal ---------- */
  // id of the custom word currently being edited (null = adding a new one)
  let editingId = null;

  function openAdd() {
    editingId = null;
    el.addTitle.textContent = 'Add a Custom Word';
    el.btnAddSave.textContent = 'Save word';
    clearAddForm();
    el.addBackdrop.hidden = false;
    // clear any leftover error flash: animations replay when the modal
    // becomes visible again, so the class must be removed on open
    el.addItalian.classList.remove('flash-error');
    // revert all fields to their original size each time the modal opens
    [el.addItalian, el.addEnglish, el.addNotes].forEach((ta) => { ta.style.height = ''; autoGrow(ta); });
    // always start at the top, even if it was scrolled last time
    el.addBackdrop.querySelector('.about-body').scrollTop = 0;
    el.addItalian.focus();
  }

  function closeAdd() {
    el.addBackdrop.hidden = true;
    el.btnAdd.focus();
  }

  function clearAddForm() {
    el.addItalian.value = '';
    el.addEnglish.value = '';
    el.addNotes.value = '';
  }

  // The Italian / English fields are textareas (Chrome never autofills
  // textareas, so no autofill icons appear). Block Enter so words
  // stay on a single line.
  [el.addItalian, el.addEnglish].forEach((ta) => {
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });
  });

  // All three fields auto-grow as text fills them (and shrink back as
  // text is deleted)
  function autoGrow(ta) {
    ta.style.height = 'auto';
    ta.style.height = ta.scrollHeight + 'px';
  }
  [el.addItalian, el.addEnglish, el.addNotes].forEach((ta) => {
    ta.addEventListener('input', () => autoGrow(ta));
  });

  // flash a field's background red to cue invalid input
  function flashError(ta) {
    ta.classList.remove('flash-error');
    void ta.offsetWidth;   // force reflow so the animation restarts
    ta.classList.add('flash-error');
  }

  // open the modal pre-filled with an existing custom word for editing
  function openEdit(p) {
    if (!p || !p.custom) return;
    editingId = p.id;
    el.addTitle.textContent = 'Edit Word';
    el.btnAddSave.textContent = 'Save changes';
    el.addItalian.value = p.italian;
    el.addEnglish.value = p.english;
    el.addNotes.value = p.notes || '';
    el.addBackdrop.hidden = false;
    // clear any leftover error flash: animations replay when the modal
    // becomes visible again, so the class must be removed on open
    el.addItalian.classList.remove('flash-error');
    // revert all fields to their original size each time the modal opens
    [el.addItalian, el.addEnglish, el.addNotes].forEach((ta) => { ta.style.height = ''; autoGrow(ta); });
    // always start at the top, even if it was scrolled last time
    el.addBackdrop.querySelector('.about-body').scrollTop = 0;
    el.addItalian.focus();
  }

  function saveCustomPhrase() {
    const italian = el.addItalian.value.replace(/[\r\n]+/g, ' ').trim();
    if (!italian) { flashError(el.addItalian); return; }   // cue + ignore invalid input

    // editing an existing custom phrase: update it in place
    if (editingId) {
      const p = state.custom.find(c => c.id === editingId);
      if (p) {
        p.italian = italian;
        p.english = el.addEnglish.value.replace(/[\r\n]+/g, ' ').trim();
        p.notes = el.addNotes.value.trim();
        save(LS.custom, state.custom);
        editingId = null;
        rebuildView();
        // keep the edited word on screen
        const idx = state.view.indexOf(p);
        if (idx >= 0) { state.pos = idx; render(); }
        clearAddForm();
        closeAdd();
        return;
      }
      editingId = null;   // word vanished (e.g. deleted elsewhere) — fall through to add
    }

    const kind = 'My Words';   // user-added words always live in their own group
    const phrase = {
      id: `custom_${Date.now()}`,
      kind,
      italian,
      english: el.addEnglish.value.replace(/[\r\n]+/g, ' ').trim(),
      notes: el.addNotes.value.trim(),
      tags: [],
      conjugations: null,
      custom: true,   // marks user-added words so they can be exported later
    };
    state.custom.push(phrase);
    save(LS.custom, state.custom);
    state.all.push(phrase);
    // switch to the My Words group so the new word is on screen
    state.kind = kind;
    state.pos = 0;
    save(LS.kind, kind);
    rebuildView();
    // display the newly added word itself (it sits at the end of the
    // My Words view); if a search or favourites filter hides it, keep the
    // clamped position from rebuildView
    const idx = state.view.indexOf(phrase);
    if (idx >= 0) { state.pos = idx; render(); }
    // jump straight to the My Words chip (no smooth scroll — it feels jarring here)
    centerChip(false);
    clearAddForm();
    closeAdd();
  }

  el.btnAdd.addEventListener('click', openAdd);
  el.btnAddClose.addEventListener('click', closeAdd);
  el.btnAddSave.addEventListener('click', saveCustomPhrase);
  el.btnAddDiscard.addEventListener('click', () => { clearAddForm(); closeAdd(); });

  // tap the card body to reveal
  el.card.addEventListener('click', (e) => {
    if (e.target.closest('button')) return;
    toggleReveal();
  });

  // swipe left / right
  let tx = 0, ty = 0;
  el.card.addEventListener('touchstart', (e) => {
    tx = e.changedTouches[0].clientX; ty = e.changedTouches[0].clientY;
  }, { passive: true });
  el.card.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - tx;
    const dy = e.changedTouches[0].clientY - ty;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
  }, { passive: true });

  // hardware keyboard / bluetooth remote
  document.addEventListener('keydown', (e) => {
    // while a modal is open it can only be closed with its buttons,
    // so no keys reach the app behind it
    if (!el.addBackdrop.hidden) return;
    if (!el.aboutBackdrop.hidden) return;
    if (e.target === el.search && e.key !== 'Escape') return;
    switch (e.key) {
      case ' ': case 'Enter': e.preventDefault(); toggleReveal(); break;
      // preventDefault stops the browser also scrolling the focused container
      // (e.g. the chips) when navigating words with the arrow keys
      case 'ArrowRight': case 'PageDown': e.preventDefault(); go(1); break;
      case 'ArrowLeft':  case 'PageUp':   e.preventDefault(); go(-1); break;
      case 'f': toggleFavourite(); break;
      case 's': shuffle(); break;
      case 'Escape':
        el.search.value = ''; state.query = ''; rebuildView(); break;
    }
  });

  /* ---------- boot ---------- */
  (async function init() {
    // theme
    const theme = load(LS.theme, 'dark');
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name=theme-color]')
            .setAttribute('content', theme === 'dark' ? '#0e1116' : '#f4f5f7');

    state.favourites = new Set(load(LS.fav, []));
    state.revealed   = load(LS.reveal, false) === true;
    // user-added words always live in their own group
    state.custom = normalise(load(LS.custom, [])).map(p => ({
      ...p,
      kind: 'My Words',
      custom: true,
    }));
    state.kind = load(LS.kind, 'All');

    await loadWords();

    // user-added words ride along with the master data set
    state.all.push(...state.custom);

    // if the saved filter no longer exists in the data (e.g. parts of speech were
    // renamed or merged), fall back to 'All' instead of showing an empty view
    if (state.kind !== 'All' && !state.all.some(p => p.kind === state.kind)) {
      state.kind = 'All';
      save(LS.kind, 'All');
    }

    // restore last position only if it still exists in the current data
    const savedPos = load(LS.pos, 0);
    state.pos = Number.isInteger(savedPos) ? savedPos : 0;

    rebuildView();

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  })();
})();
