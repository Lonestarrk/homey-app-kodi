'use strict';

/** Lower-cases and strips accents and punctuation, so "Amélie" matches "amelie". */
function normalize(value) {
  return String(value === undefined || value === null ? '' : value)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function titleScore(item, query) {
  const titles = [item.title, item.originaltitle].filter(Boolean).map(normalize);
  if (titles.some(t => t === query)) return 4;
  if (titles.some(t => t.startsWith(query))) return 3;
  if (titles.some(t => ` ${t}`.includes(` ${query}`))) return 2;
  if (titles.some(t => t.includes(query))) return 1;
  return 0;
}

/**
 * Every word has to occur in the title, year, genre or director.
 * The best title matches come first; otherwise the library's order is kept.
 */
function search(items, rawQuery) {
  const query = normalize(rawQuery);
  if (!query) return items.slice();
  const words = query.split(' ');
  return items
    .map((item, index) => ({ item, index, score: titleScore(item, query) }))
    .filter(({ item, score }) => {
      if (score) return true;
      const text = normalize([
        item.title, item.originaltitle, item.year, ...(item.genre || []), ...(item.director || []),
      ].join(' '));
      return words.every(word => text.includes(word));
    })
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(({ item }) => item);
}

/** Finds one title. Throws when nothing matches or when the choice is unclear. */
function findOne(items, rawTitle) {
  const query = normalize(rawTitle);
  if (!query) throw new Error('No title was given');
  const scored = items.map(item => ({ item, score: titleScore(item, query) })).filter(x => x.score);
  if (!scored.length) throw new Error(`"${rawTitle}" is not in the Kodi library`);
  const best = Math.max(...scored.map(x => x.score));
  const matches = scored.filter(x => x.score === best).map(x => x.item);
  if (matches.length > 1) {
    const names = matches.slice(0, 5).map(m => (m.year ? `${m.title} (${m.year})` : m.title));
    throw new Error(`"${rawTitle}" matches several titles: ${names.join(', ')}`);
  }
  return matches[0];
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

module.exports = { normalize, search, findOne, nextEpisode };
