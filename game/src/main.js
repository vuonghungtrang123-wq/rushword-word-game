// RUSHWORD wiring: screens, timer, keyboard/mouse input and scoring.
// Also supports ?shot=start|play|end&seed=N, which renders a fixed state
// so the maker's screenshots are reproducible.
//
// How a round works: 90 seconds, 7 letters from one hidden 7-letter key
// word. Type or tap letters to spell words of 3+ letters from the rack.
// Every valid word in a row raises the combo (up to ×5); a wrong word
// resets it. The last 15 seconds are RUSH: double points. Spell the hidden
// 7-letter key word for +500 and a fresh rack.

import {
  ROUND_SECONDS,
  RUSH_SECONDS,
  KEY_WORD_BONUS,
  dealRack,
  mulberry32,
  scoreWord,
  validateWord,
} from './game.js';
import * as render from './render.js';
import * as audio from './audio.js';

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || '7');

const state = {
  screen: 'start',
  rack: null,
  current: '',
  used: [],
  found: new Map(),
  score: 0,
  combo: 1,
  bestCombo: 1,
  bestWord: '',
  timeLeft: ROUND_SECONDS,
  deadline: 0,
  timerId: 0,
  guesses: 0,
  correct: 0,
  keyFound: false,
  best: Number(localStorage.getItem('rushword-best') || '0'),
};

function newRack(rand) {
  state.rack = dealRack(rand);
  state.current = '';
  state.used = new Array(7).fill(false);
}

function startRound() {
  const rand = shot ? mulberry32(seed) : mulberry32((Date.now() ^ 0x9e3779b9) >>> 0);
  newRack(rand);
  state.found = new Map();
  state.score = 0;
  state.combo = 1;
  state.bestCombo = 1;
  state.bestWord = '';
  state.guesses = 0;
  state.correct = 0;
  state.keyFound = false;
  state.timeLeft = ROUND_SECONDS;
  state.screen = 'play';
  render.showScreen('play');
  render.renderRack(state.rack.letters, state.used);
  render.renderCurrent('');
  render.renderFound(state);
  render.renderStats(state);
  render.flash('Find words from the 7 letters — go!', 'info');
  state.deadline = Date.now() + ROUND_SECONDS * 1000;
  clearInterval(state.timerId);
  state.timerId = setInterval(tick, 100);
}

function tick() {
  state.timeLeft = Math.max(0, (state.deadline - Date.now()) / 1000);
  if (state.timeLeft <= 10 && state.timeLeft > 0 && Math.ceil(state.timeLeft) !== Math.ceil(state.timeLeft + 0.1)) {
    audio.playTick();
  }
  render.renderStats(state);
  if (state.timeLeft <= 0) endRound();
}

function endRound() {
  clearInterval(state.timerId);
  state.screen = 'end';
  state.accuracy = state.guesses === 0 ? 100 : Math.round((state.correct / state.guesses) * 100);
  if (state.score > state.best) {
    state.best = state.score;
    localStorage.setItem('rushword-best', String(state.best));
  }
  render.setBest(state.best);
  render.renderEnd(state);
  render.showScreen('end');
  audio.playEnd();
}

function addLetter(ch) {
  if (state.screen !== 'play') return;
  const idx = state.rack.letters.findIndex((l, i) => l === ch && !state.used[i]);
  if (idx === -1) return;
  state.used[idx] = true;
  state.current += ch;
  render.renderRack(state.rack.letters, state.used);
  render.renderCurrent(state.current);
}

function removeLetter() {
  if (state.screen !== 'play' || state.current === '') return;
  const ch = state.current[state.current.length - 1];
  state.current = state.current.slice(0, -1);
  const idx = state.used.lastIndexOf(true);
  // Free the most recently used tile holding that letter.
  for (let i = state.used.length - 1; i >= 0; i--) {
    if (state.used[i] && state.rack.letters[i] === ch) {
      state.used[i] = false;
      break;
    }
  }
  void idx;
  render.renderRack(state.rack.letters, state.used);
  render.renderCurrent(state.current);
}

function clearCurrent() {
  if (state.screen !== 'play') return;
  state.current = '';
  state.used = new Array(7).fill(false);
  render.renderRack(state.rack.letters, state.used);
  render.renderCurrent('');
}

function submitWord() {
  if (state.screen !== 'play' || state.current === '') return;
  const word = state.current;
  state.guesses++;
  const check = validateWord(word, state.rack);
  if (!check.ok) {
    state.combo = 1;
    render.flash(`✗ ${check.reason}`, 'bad');
    audio.playInvalid();
    render.renderStats(state);
    clearCurrent();
    return;
  }
  if (state.found.has(word)) {
    state.combo = 1;
    render.flash(`"${word.toUpperCase()}" already found`, 'bad');
    audio.playInvalid();
    render.renderStats(state);
    clearCurrent();
    return;
  }
  const rush = state.timeLeft <= RUSH_SECONDS;
  const pts = scoreWord(word.length, state.combo, rush);
  state.found.set(word, pts);
  state.score += pts;
  state.correct++;
  if (word.length > (state.bestWord || '').length) state.bestWord = word;
  const isKey = word === state.rack.key;
  if (isKey) {
    state.score += KEY_WORD_BONUS;
    state.keyFound = true;
    render.flash(`★ KEY WORD! +${KEY_WORD_BONUS} — fresh letters!`, 'key');
    audio.playKeyWord();
  } else {
    render.flash(`+${pts} — nice!`, 'good');
    audio.playValid();
  }
  state.combo = Math.min(state.combo + 1, 5);
  state.bestCombo = Math.max(state.bestCombo, state.combo);
  if (isKey) {
    const rand = mulberry32((Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0);
    newRack(rand);
    render.renderRack(state.rack.letters, state.used);
  } else {
    clearCurrent();
  }
  render.renderFound(state);
  render.renderStats(state);
}

// ---- input ----

document.addEventListener('keydown', (e) => {
  if (state.screen === 'start' && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    startRound();
    return;
  }
  if (state.screen === 'end' && e.key === 'Enter') {
    e.preventDefault();
    startRound();
    return;
  }
  if (state.screen !== 'play') return;
  if (/^[a-zA-Z]$/.test(e.key)) addLetter(e.key.toLowerCase());
  else if (e.key === 'Backspace') {
    e.preventDefault();
    removeLetter();
  } else if (e.key === 'Enter') submitWord();
  else if (e.key === 'Escape') clearCurrent();
});

document.getElementById('rack').addEventListener('click', (e) => {
  const tile = e.target.closest('.tile');
  if (!tile || tile.classList.contains('used')) return;
  addLetter(state.rack.letters[Number(tile.dataset.index)]);
});
document.getElementById('btn-submit').addEventListener('click', submitWord);
document.getElementById('btn-clear').addEventListener('click', clearCurrent);
document.getElementById('btn-shuffle').addEventListener('click', () => {
  if (state.screen !== 'play') return;
  const rand = mulberry32((Date.now() ^ 0x51ab) >>> 0);
  const letters = [...state.rack.letters];
  for (let i = letters.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [letters[i], letters[j]] = [letters[j], letters[i]];
  }
  state.rack.letters = letters;
  state.used = new Array(7).fill(false);
  state.current = '';
  render.renderRack(state.rack.letters, state.used);
  render.renderCurrent('');
});
document.getElementById('btn-start').addEventListener('click', startRound);
document.getElementById('btn-again').addEventListener('click', startRound);
document.getElementById('btn-how').addEventListener('click', () => {
  document.getElementById('howto').classList.toggle('hidden');
});
document.getElementById('btn-mute').addEventListener('click', (e) => {
  audio.setMuted(!audio.isMuted());
  e.target.textContent = audio.isMuted() ? '🔇 Sound off' : '🔊 Sound on';
});

// ---- screenshot modes (?shot=...) ----

function demoState() {
  // A fixed, lively mid-round state for the cover screenshot.
  const rand = mulberry32(seed);
  newRack(rand);
  // Force the well-known rich rack DETAILS so the words read clearly.
  state.rack = { key: 'details', letters: 'details'.split(''), total: 68, subwords: [] };
  const demo = [
    ['details', 750],
    ['tales', 90],
    ['tides', 90],
    ['deal', 40],
    ['seat', 40],
    ['list', 40],
    ['late', 40],
    ['salt', 40],
  ];
  for (const [w, p] of demo) state.found.set(w, p);
  state.score = 1130;
  state.combo = 3;
  state.bestCombo = 3;
  state.bestWord = 'details';
  state.timeLeft = 47;
  state.keyFound = true;
  state.screen = 'play';
  render.showScreen('play');
  // Mark the tiles of the demo current word as used (s, t, a of DETAILS).
  state.used = [false, false, true, true, false, false, true];
  render.renderRack(state.rack.letters, state.used);
  render.renderCurrent('sta');
  render.renderFound(state);
  render.renderStats(state);
  render.flash('+90 — nice!', 'good');
}

function demoEnd() {
  demoState();
  clearInterval(state.timerId);
  state.screen = 'end';
  state.accuracy = 82;
  render.renderEnd(state);
  render.showScreen('end');
}

render.setBest(state.best);
if (shot === 'play') demoState();
else if (shot === 'end') demoEnd();
else render.showScreen('start');
