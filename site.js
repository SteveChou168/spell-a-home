// The first page of the app, playable: spell a word on the wheel and the thing it names is mended.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const D = JSON.parse($('#data').textContent);
  const T = D.t;
  const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]);
  const hero = $('#hero');
  const inView = { hero: true };

  // ---- sound: nothing is fetched before the button is pressed
  const music = $('#sound');
  let on = false, tune = null, ctx = null;
  const bgm = {};
  const track = (name) => (bgm[name] ??= Object.assign(new Audio(D.assets + 'sound/' + name + '.mp3'), { loop: name !== 'purr', volume: name === 'purr' ? 0.8 : 0.5 }));
  const mood = () => (hero.classList.contains('done') ? 'sunny_morning' : 'rainy_cottage');
  function playTune() {
    const next = track(mood());
    if (tune && tune !== next) tune.pause();
    tune = next;
    tune.play().catch(() => setSound(false));
  }
  function setSound(v) {
    on = v;
    music.setAttribute('aria-pressed', v);
    music.textContent = D.sound[v ? 1 : 0];
    if (v) { ctx ??= new (window.AudioContext || window.webkitAudioContext)(); ctx.resume(); playTune(); } else { tune?.pause(); bgm.purr?.pause(); }
  }
  music.addEventListener('click', () => setSound(!on));
  document.addEventListener('visibilitychange', () => { if (on) document.hidden ? tune.pause() : playTune(); });
  // A small wooden pluck, and a run of them when something is mended.
  function pluck(freq, at = 0, loud = 0.16) {
    if (!on) return;
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.5);
  }
  const SCALE = [392, 440, 523, 587, 659, 784, 880, 1047];
  function say(word) {
    if (!('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(word);
    u.lang = 'en-US'; u.rate = 0.85;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  }

  // ---- spelling
  const wheel = $('#wheel'), line = $('#line'), blanks = $('#blanks'), told = $('#told');
  const mended = new Set();
  let thing = null, tiles = [], path = [], given = 0, swiping = false, moved = false, wait = 0;
  const parts = { ask: $('.ask'), fixed: $('#fixed'), finish: $('#finish') };
  const show = (name) => {
    parts.ask.hidden = blanks.hidden = wheel.hidden = name !== 'spell';
    parts.fixed.hidden = name !== 'fixed'; parts.finish.hidden = name !== 'finish';
  };
  const word = () => thing.word.toUpperCase();

  function choose(t) {
    thing = t; path = []; given = 0; clearTimeout(wait);
    $$('.pin').forEach((p) => p.classList.toggle('now', p.dataset.word === t.word));
    $('#clue').textContent = t.clue;
    $$('.tile', wheel).forEach((b) => b.remove());
    // Shuffle until the wheel does not simply read as the answer.
    const letters = [...word()];
    let mix;
    do { mix = letters.map((l) => [Math.random(), l]).sort((a, b) => a[0] - b[0]).map((x) => x[1]); } while (mix.join('') === word());
    tiles = mix.map((letter, i) => {
      const a = (i / mix.length) * 2 * Math.PI - Math.PI / 2;
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'tile'; b.textContent = letter;
      const tile = { letter, x: 50 + 37 * Math.cos(a), y: 50 + 37 * Math.sin(a), b };
      b.style.left = tile.x + '%'; b.style.top = tile.y + '%';
      b.addEventListener('pointerdown', (e) => start(e, tile));
      b.addEventListener('click', (e) => { if (e.detail === 0) tap(tile); });
      wheel.append(b);
      return tile;
    });
    show('spell'); draw();
  }

  function draw(live) {
    const w = word();
    blanks.replaceChildren(...[...w].map((_, i) => {
      const el = document.createElement('i');
      const l = path[i]?.letter;
      if (l) { el.textContent = l; el.className = i < given ? 'set given' : 'set'; }
      return el;
    }));
    tiles.forEach((t) => { const i = path.indexOf(t); t.b.classList.toggle('on', i >= given); t.b.classList.toggle('used', i >= 0 && i < given); });
    const pts = path.slice(given).map((t) => t.x + ',' + t.y);
    if (live && pts.length) pts.push(live);
    line.setAttribute('points', pts.length > 1 ? pts.join(' ') : '');
  }
  const clear = () => { path = path.slice(0, given); draw(); };
  function add(t) {
    if (path.includes(t) || path.length >= tiles.length) return false;
    path.push(t); pluck(SCALE[path.length - 1]); draw();
    return true;
  }
  function tap(t) {
    if (wait) return;
    if (path[path.length - 1] === t && path.length > given) { path.pop(); draw(); return; }
    if (add(t) && path.length === tiles.length) judge();
  }
  function judge() {
    if (path.map((t) => t.letter).join('') === word()) return mend();
    blanks.classList.remove('bad'); void blanks.offsetWidth; blanks.classList.add('bad');
    told.textContent = T.wrong; pluck(196, 0, 0.12); pluck(165, 0.12, 0.12);
    wait = setTimeout(() => { wait = 0; clear(); }, 450);
  }
  const at = (e) => { const r = wheel.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 100, (e.clientY - r.top) / r.height * 100]; };
  function start(e, t) {
    if (wait || e.button) return;
    e.preventDefault(); if (t.b.hasPointerCapture(e.pointerId)) t.b.releasePointerCapture(e.pointerId);
    swiping = true; moved = false; tap(t);
  }
  addEventListener('pointermove', (e) => {
    if (!swiping || wait) return;
    const [x, y] = at(e);
    const hit = tiles.find((t) => Math.hypot(t.x - x, t.y - y) < 12);
    const n = path.length;
    // Sliding back over the letter before undoes the last one.
    if (hit && n > given + 1 && hit === path[n - 2]) { path.pop(); moved = true; } else if (hit && add(hit)) {
      moved = true;
      if (path.length === tiles.length) { swiping = false; return judge(); }
    }
    draw(x + ',' + y);
  });
  const stop = () => { if (!swiping) return; swiping = false; if (moved) clear(); else draw(); };
  addEventListener('pointerup', stop); addEventListener('pointercancel', stop);
  addEventListener('keydown', (e) => {
    if (!inView.hero || !thing || parts.ask.hidden || wait || e.ctrlKey || e.metaKey || e.altKey || e.target.matches('input')) return;
    if (e.key === 'Backspace' && path.length > given) { path.pop(); draw(); e.preventDefault(); return; }
    const t = /^[a-z]$/i.test(e.key) && tiles.find((x) => x.letter === e.key.toUpperCase() && !path.includes(x));
    if (t && add(t) && path.length === tiles.length) judge();
  });

  $('#hear').addEventListener('click', () => say(thing.word));
  $('#hint').addEventListener('click', () => {
    if (wait) return;
    path = path.slice(0, given);
    const t = tiles.find((x) => x.letter === word()[given] && !path.includes(x));
    path.push(t); given += 1; pluck(SCALE[given]); draw();
    if (given === tiles.length) mend();
  });

  // ---- mending
  const piece = (w) => $('.piece[data-word="' + w + '"]', hero);
  const picture = (w, n) => D.assets + 'home/' + w + n + '.webp';
  function mend() {
    mended.add(thing.word);
    piece(thing.word).classList.add('on');
    $('.pin[data-word="' + thing.word + '"]').hidden = true;
    hero.style.setProperty('--lit', mended.size);
    told.textContent = thing.told;
    [523, 659, 784, 1047].forEach((f, i) => pluck(f, i * 0.09));
    if (on) setTimeout(say, 500, thing.word);
    const now = thing.word;
    $('#styles').replaceChildren(...T.styles.map((name, n) => {
      const b = document.createElement('button');
      b.type = 'button'; b.setAttribute('aria-pressed', n === 0);
      const img = new Image(); img.src = picture(now, n); img.alt = '';
      b.append(img, name);
      b.addEventListener('click', () => { piece(now).src = picture(now, n); pluck(SCALE[n + 3]); $$('#styles button').forEach((x) => x.setAttribute('aria-pressed', x === b)); });
      return b;
    }));
    const left = D.things.length - mended.size;
    $('#next').textContent = left ? T.next + (D.wide ? '（' + fill(T.left, { n: left }) + '）' : ' (' + fill(T.left, { n: left }) + ')') : T.last;
    show('fixed');
  }
  $('#next').addEventListener('click', () => {
    const next = D.things.find((t) => !mended.has(t.word));
    if (next) { told.textContent = T.start; return choose(next); }
    hero.classList.add('done'); told.textContent = D.end.split('\n').pop(); show('finish');
    if (on) playTune();
  });
  $('#again').addEventListener('click', () => {
    mended.clear(); hero.classList.remove('done'); hero.style.setProperty('--lit', 0); told.textContent = T.start;
    D.things.forEach((t) => { piece(t.word).classList.remove('on'); piece(t.word).src = picture(t.word, 0); });
    $$('.pin').forEach((p) => { p.hidden = false; }); choose(D.things[1]);
    if (on) playTune();
  });
  $$('.pin').forEach((p) => p.addEventListener('click', () => choose(D.things.find((t) => t.word === p.dataset.word))));
  choose(D.things.find((t) => t.word === 'lantern'));

  // ---- rain on the picture: less of it with each thing mended, none when the house is lit
  const rain = $('#rain'), g = rain.getContext('2d');
  const drops = Array.from({ length: 110 }, () => ({ x: Math.random() * 1.2, y: Math.random(), v: 0.9 + Math.random() * 0.7 }));
  let last = 0;
  function frame(t) {
    requestAnimationFrame(frame);
    if (!inView.hero || document.hidden) { last = t; return; }
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    const n = rain.clientWidth, d = Math.min(2, devicePixelRatio || 1);
    if (rain.width !== Math.round(n * d)) rain.width = rain.height = Math.round(n * d);
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, n, n);
    const count = Math.round(drops.length * (1 - mended.size / D.things.length));
    if (!count) return;
    g.strokeStyle = '#d6ecff66'; g.lineWidth = 1.2; g.beginPath();
    for (let i = 0; i < count; i++) {
      const p = drops[i];
      p.y += p.v * dt; p.x -= p.v * dt * 0.14;
      if (p.y > 1) { p.y = -0.06; p.x = Math.random() * 1.2; }
      g.moveTo(p.x * n, p.y * n); g.lineTo((p.x - 0.0065) * n, (p.y + 0.046) * n);
    }
    g.stroke();
  }
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) requestAnimationFrame(frame);

  // ---- the other rooms
  const tabs = $$('[role="tab"]');
  const load = (room) => $$('.piece[data-src]', room).forEach((i) => { i.src = i.dataset.src; i.removeAttribute('data-src'); });
  function open(tab, focus) {
    tabs.forEach((t) => { const me = t === tab; t.setAttribute('aria-selected', me); t.tabIndex = me ? 0 : -1; const r = document.getElementById(t.getAttribute('aria-controls')); r.hidden = !me; if (me) load(r); });
    const strip = tab.parentElement;
    strip.scrollTo({ left: tab.offsetLeft - strip.offsetLeft - (strip.clientWidth - tab.offsetWidth) / 2, behavior: 'smooth' });
    if (focus) tab.focus();
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => open(t));
    t.addEventListener('keydown', (e) => { const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (k) open(tabs[(i + k + tabs.length) % tabs.length], true); });
  });
  $$('.room').forEach((room) => {
    const words = $$('.words button', room), all = $('.all', room);
    if (!all) return;
    const set = (b, v) => { b.setAttribute('aria-pressed', v); $('.piece[data-word="' + b.dataset.word + '"]', room).classList.toggle('on', v); };
    const full = () => words.every((b) => b.getAttribute('aria-pressed') === 'true');
    const label = () => { all.textContent = full() ? D.rooms.reset : D.rooms.all; };
    words.forEach((b, i) => b.addEventListener('click', () => { const v = b.getAttribute('aria-pressed') !== 'true'; set(b, v); if (v) { say(b.dataset.word); pluck(SCALE[i + 2]); } label(); }));
    all.addEventListener('click', () => { const v = !full(); words.forEach((b, i) => setTimeout(() => { set(b, v); if (v) pluck(SCALE[i + 2]); label(); }, v ? i * 260 : 0)); });
  });

  // ---- the cat
  const name = $('#catname');
  $$('[data-act]').forEach((b) => b.addEventListener('click', () => {
    const [id, , text] = D.cat.acts.find((x) => x[0] === b.dataset.act);
    $('#catpose').src = D.assets + 'cat/' + id + '.webp';
    $('#catsay').textContent = fill(text, { n: (name.value.trim() || D.cat.none).replace(/[\w.!?]$/, D.zh ? '$& ' : '$&') });
    if (on && id === 'come') { const p = track('purr'); p.currentTime = 0; p.play().catch(() => {}); }
  }));

  // ---- what is on the screen
  const seen = new IntersectionObserver((list) => {
    for (const e of list) { inView[e.target.id] = e.isIntersecting; if (e.target.id === 'rooms' && e.isIntersecting) load($('.room:not([hidden])')); }
    $('.dock').classList.toggle('on', !inView.play && !inView.take && !inView.end);
  });
  ['hero', 'play', 'take', 'rooms', 'end'].forEach((id) => seen.observe(document.getElementById(id)));
  $$('.menu, .langs').forEach((box) => {
    $$('a', box).forEach((x) => x.addEventListener('click', () => { box.open = false; }));
    document.addEventListener('click', (e) => { if (!box.contains(e.target)) box.open = false; });
    box.addEventListener('keydown', (e) => { if (e.key === 'Escape' && box.open) { box.open = false; $('summary', box).focus(); } });
  });
  $('.film video')?.addEventListener('play', () => { if (on) setSound(false); });
})();
