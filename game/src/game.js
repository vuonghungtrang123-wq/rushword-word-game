// RUSHWORD core logic: rack building, word validation and scoring.
// Pure functions only — no DOM, no timers — so the rules are easy to test.
//
// The twist: every round deals you 7 letters taken from one hidden 7-letter
// "key word". Every word you find must be built from those letters. Find the
// key word itself and you score a JACKPOT, the rack burns away and a fresh
// set of 7 letters is dealt, all inside the same 90 seconds.

import { WORDS, WORD_SET } from './words.js';

export const ROUND_SECONDS = 90;
export const RUSH_SECONDS = 15; // last 15s: double points
export const MIN_WORD_LEN = 3;
export const RACK_SIZE = 7;
export const KEY_WORD_BONUS = 500;
export const MAX_COMBO = 5;

/** Small deterministic RNG (mulberry32) so screenshot modes can be seeded. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleInPlace(items, rand) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

/** Letter multiset of a word, as counts[26]. */
export function letterCounts(word) {
  const counts = new Array(26).fill(0);
  for (const ch of word) counts[ch.charCodeAt(0) - 97]++;
  return counts;
}

/** True when `word` can be built from the rack's letters. */
export function canForm(word, rackCounts) {
  const need = letterCounts(word);
  for (let i = 0; i < 26; i++) if (need[i] > rackCounts[i]) return false;
  return true;
}

/** Every dictionary word buildable from this rack (the rack's hidden words). */
export function subwordsOf(rackLetters) {
  const counts = letterCounts(rackLetters.join(''));
  const out = [];
  for (const w of WORDS) {
    if (w.length > RACK_SIZE) continue;
    if (canForm(w, counts)) out.push(w);
  }
  return out;
}

/**
 * Deal a rack: pick a 7-letter dictionary word with at least 20 hidden
 * subwords (so a round always has plenty to find), then shuffle its letters.
 * Falls back to a known-rich word after a bounded number of tries.
 */
export function dealRack(rand) {
  const seven = WORDS.filter((w) => w.length === RACK_SIZE);
  for (let attempt = 0; attempt < 60; attempt++) {
    const key = seven[Math.floor(rand() * seven.length)];
    const letters = key.split('');
    const subs = subwordsOf(letters);
    if (subs.length >= 20) {
      shuffleInPlace(letters, rand);
      return { key, letters, total: subs.length, subwords: subs };
    }
  }
  const letters = 'details'.split('');
  shuffleInPlace(letters, rand);
  return { key: 'details', letters, total: subwordsOf(letters).length, subwords: subwordsOf(letters) };
}

/** Points for a word of `len` letters at combo `combo` (1..5), rush doubles. */
export function scoreWord(len, combo, rush) {
  const base = (len - MIN_WORD_LEN + 1) * (len - MIN_WORD_LEN + 1) * 10;
  const mult = Math.min(Math.max(combo, 1), MAX_COMBO) * (rush ? 2 : 1);
  return base * mult;
}

/** Check a typed word against the rack, the dictionary and what's found. */
export function validateWord(word, rack) {
  if (word.length < MIN_WORD_LEN) return { ok: false, reason: 'too short — 3 letters minimum' };
  if (!canForm(word, letterCounts(rack.letters.join('')))) {
    return { ok: false, reason: 'uses letters not in your rack' };
  }
  if (!WORD_SET.has(word)) return { ok: false, reason: 'not in the dictionary' };
  return { ok: true };
}
