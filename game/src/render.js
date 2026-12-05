// RUSHWORD rendering: builds and updates the DOM for the three screens
// (start, play, end) and the rack, timer, score, combo and word list.

const $ = (id) => document.getElementById(id);

export function showScreen(name) {
  for (const s of ['start', 'play', 'end']) {
    $(`screen-${s}`).classList.toggle('hidden', s !== name);
  }
}

export function renderRack(letters, used) {
  const rack = $('rack');
  rack.innerHTML = '';
  letters.forEach((ch, i) => {
    const tile = document.createElement('button');
    tile.className = 'tile' + (used[i] ? ' used' : '');
    tile.textContent = ch.toUpperCase();
    tile.dataset.index = String(i);
    tile.setAttribute('aria-label', `letter ${ch}`);
    rack.appendChild(tile);
  });
}

export function renderCurrent(word) {
  $('current-word').textContent = word === '' ? 'Type or tap letters…' : word.toUpperCase();
  $('current-word').classList.toggle('empty', word === '');
}

export function renderStats(state) {
  $('score').textContent = String(state.score);
  $('combo').textContent = state.combo > 1 ? `COMBO ×${state.combo}` : 'COMBO ×1';
  $('combo').classList.toggle('hot', state.combo >= 3);
  $('found-count').textContent = `${state.found.size} / ${state.rack.total} words`;
  const left = Math.max(0, Math.ceil(state.timeLeft));
  const mm = Math.floor(left / 60);
  const ss = String(left % 60).padStart(2, '0');
  $('timer').textContent = `${mm}:${ss}`;
  $('timer').classList.toggle('rush', state.timeLeft <= 15 && state.timeLeft > 0);
  $('timer-bar').style.width = `${(state.timeLeft / 90) * 100}%`;
  $('timer-bar').classList.toggle('rush', state.timeLeft <= 15 && state.timeLeft > 0);
  $('key-hint').textContent = state.keyFound
    ? '★ Key word found — fresh letters dealt!'
    : `Find the hidden 7-letter word for +${500}!`;
}

export function renderFound(state) {
  const list = $('found-list');
  list.innerHTML = '';
  const entries = [...state.found.entries()].sort((a, b) => b[1] - a[1]);
  for (const [word, pts] of entries) {
    const li = document.createElement('li');
    const w = document.createElement('span');
    w.textContent = word.toUpperCase();
    const p = document.createElement('span');
    p.className = 'pts';
    p.textContent = `+${pts}`;
    li.append(w, p);
    list.appendChild(li);
  }
  if (entries.length === 0) {
    const li = document.createElement('li');
    li.className = 'none';
    li.textContent = 'No words yet — your first word starts the combo!';
    list.appendChild(li);
  }
}

export function flash(message, kind) {
  const el = $('feedback');
  el.textContent = message;
  el.className = `feedback ${kind}`;
  el.classList.remove('pop');
  void el.offsetWidth; // restart the pop animation
  el.classList.add('pop');
}

export function renderEnd(state) {
  $('final-score').textContent = String(state.score);
  $('end-words').textContent = String(state.found.size);
  $('end-best-combo').textContent = `×${state.bestCombo}`;
  $('end-best-word').textContent = state.bestWord ? state.bestWord.toUpperCase() : '—';
  $('end-accuracy').textContent = `${state.accuracy}%`;
  $('end-key').textContent = state.keyFound ? 'YES ★' : 'not this time';
}

export function setBest(score) {
  $('best-score').textContent = String(score);
  const end = $('best-score-end');
  if (end) end.textContent = String(score);
}
