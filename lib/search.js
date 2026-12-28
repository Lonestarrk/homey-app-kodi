'use strict';

const NUMERALS = { ii: '2', iii: '3', iv: '4', vi: '6', vii: '7', viii: '8', ix: '9' };
const LIST_LIMIT = 0.65; // How alike a misspelled title has to be to be listed...
const PLAY_LIMIT = 0.78; // ...and to be played without asking,
const PLAY_MARGIN = 0.08; // when no other title is nearly as alike.

/**
 * Lower-cases, strips accents and punctuation and writes sequel numbers as digits,
 * so "Amélie" matches "amelie" and "Rocky IV" matches "rocky 4".
 */
function normalize(value) {
  return String(value === undefined || value === null ? '' : value)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(' ')
    .map((word, i) => NUMERALS[word] || (i > 0 && { v: '5', x: '10' }[word]) || word)
    .join(' ');
}

const withoutArticle = text => text.replace(/^(the|a|an|den|det|en|ett) (?=.)/, '');
const titlesOf = item => [...new Set([item.title, item.originaltitle].filter(Boolean).map(normalize))];
const displayName = item => (item.year ? `${item.title} (${item.year})` : item.title);

/** The query as it stands, and without a trailing year if that is the item's year. */
function variants(item, query) {
  const suffix = ` ${item.year}`;
  return item.year && query.endsWith(suffix) ? [query, query.slice(0, -suffix.length)] : [query];
}

function titleScore(item, rawQuery) {
  const titles = titlesOf(item);
  return Math.max(...variants(item, rawQuery).map(query => {
    if (titles.some(t => t === query)) return 5;
    const short = withoutArticle(query);
    if (titles.some(t => withoutArticle(t) === short)) return 4;
    if (titles.some(t => withoutArticle(t).startsWith(short))) return 3;
    if (titles.some(t => ` ${t}`.includes(` ${query}`))) return 2;
    if (titles.some(t => t.includes(query))) return 1;
    return 0;
  }));
}

/** Edit distance where two swapped letters count as one mistake. */
function distance(a, b) {
  let before = [];
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + (same ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        row[j] = Math.min(row[j], before[j - 2] + 1);
      }
    }
    before = previous;
    previous = row;
  }
  return previous[b.length];
}

const ratio = (a, b) => 1 - distance(a, b) / Math.max(a.length, b.length, 1);

/** Spells letters that sound alike the same way. */
const sound = text => text.replace(/ph/g, 'f').replace(/[cq]/g, 'k').replace(/w/g, 'v')
  .replace(/z/g, 's').replace(/y/g, 'i').replace(/(.)\1+/g, '$1');

const alike = (a, b) => (a === b ? 1 : Math.max(ratio(a, b), ratio(sound(a), sound(b)) - 0.03));

function textLikeness(query, title) {
  const words = query.split(' ');
  const titleWords = title.split(' ');
  // Numbers are never typos: "Rocky 3" must not find "Rocky 4".
  if (words.some(w => /^\d+$/.test(w) && !titleWords.includes(w))) return 0;

  const whole = alike(query.replace(/ /g, ''), title.replace(/ /g, ''));
  // Part of a long title: every word is compared with the title word most like it.
  let sum = 0;
  let total = 0;
  for (const word of words) {
    const best = Math.max(...titleWords.map(t => (word.length < 4 ? Number(word === t) : alike(word, t))));
    sum += word.length * (best >= 0.5 ? best : 0);
    total += word.length;
  }
  return Math.max(whole, 0.92 * (sum / total));
}

/** How alike a misspelled or misheard title is, from 0 to 1. */
function likeness(item, rawQuery) {
  return Math.max(0, ...variants(item, rawQuery).flatMap(query => (
    titlesOf(item).map(title => textLikeness(withoutArticle(query), withoutArticle(title)))
  )));
}

function searchAlike(items, query) {
  return items
    .map((item, index) => ({ item, index, score: likeness(item, query) }))
    .filter(x => x.score >= LIST_LIMIT)
    .sort((a, b) => b.score - a.score || a.index - b.index);
}

/**
 * Every word has to occur in the title, year, genre or director.
 * The best title matches come first; otherwise the library's order is kept.
 * If nothing matches, the titles most like the query are returned.
 */
function search(items, rawQuery) {
  const query = normalize(rawQuery);
  if (!query) return items.slice();
  const words = query.split(' ');
  const found = items
    .map((item, index) => ({ item, index, score: titleScore(item, query) }))
    .filter(({ item, score }) => {
      if (score) return true;
      const text = normalize([
        item.title, item.originaltitle, item.year, ...(item.genre || []), ...(item.director || []),
      ].join(' '));
      return words.every(word => text.includes(word));
    })
    .sort((a, b) => b.score - a.score || a.index - b.index);
  return (found.length ? found : searchAlike(items, query)).map(({ item }) => item);
}

/**
 * Finds one title, also if it is slightly wrong. Throws when nothing matches or when
 * the choice is unclear; `notFound` is set on the error if there was no match at all.
 */
function findOne(items, rawTitle) {
  const query = normalize(rawTitle);
  if (!query) throw new Error('No title was given');
  const names = list => list.slice(0, 5).map(displayName).join(', ');

  const scored = items.map(item => ({ item, score: titleScore(item, query) })).filter(x => x.score);
  if (scored.length) {
    const best = Math.max(...scored.map(x => x.score));
    const matches = scored.filter(x => x.score === best).map(x => x.item);
    if (matches.length === 1) return matches[0];
    throw new Error(`"${rawTitle}" matches several titles: ${names(matches)}`);
  }

  const close = searchAlike(items, query);
  if (close.length && close[0].score >= PLAY_LIMIT
    && (close.length === 1 || close[0].score - close[1].score >= PLAY_MARGIN)) return close[0].item;
  const error = new Error(close.length
    ? `"${rawTitle}" is not in the Kodi library. Did you mean: ${names(close.map(x => x.item))}?`
    : `"${rawTitle}" is not in the Kodi library`);
  error.notFound = true;
  throw error;
}

/** True if one of the item's genres is the given one, allowing for small mistakes. */
function hasGenre(item, rawGenre) {
  const genre = normalize(rawGenre);
  return !genre || (item.genre || []).map(normalize).some(g => g.includes(genre) || alike(g, genre) >= 0.75);
}

/** The episode in progress, or else the first unwatched one after the last watched. */
function nextEpisode(episodes) {
  const regular = episodes.filter(e => e.season > 0);
  const list = regular.length ? regular : episodes;
  const inProgress = list.filter(e => e.resume && e.resume.position > 0);
  if (inProgress.length) return inProgress[inProgress.length - 1];
  let last = -1;
  list.forEach((e, i) => {
    if (e.playcount > 0) last = i;
  });
  return list.slice(last + 1).find(e => !e.playcount) || list.find(e => !e.playcount) || null;
}

module.exports = { normalize, search, findOne, hasGenre, displayName, nextEpisode };
