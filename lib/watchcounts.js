'use strict';

const { normalize } = require('./search');

// Movies are recognised by IMDb id, or else by title and year, because Kodi gives a moved movie a new id.
const imdbOf = movie => (movie.uniqueid || {}).imdb || movie.imdb || '';
const keyOf = movie => `${normalize(movie.title)} ${movie.year || ''}`;

/** The entry in the backup for a movie, or undefined. */
function findEntry(backup, movie) {
  const imdb = imdbOf(movie);
  return (imdb && backup.find(e => e.imdb === imdb))
    || backup.find(e => keyOf(e) === keyOf(movie) && (!imdb || !e.imdb));
}

const entryFor = movie => ({
  title: movie.title, year: movie.year || 0, imdb: imdbOf(movie), count: movie.playcount, last: movie.lastplayed || '',
});

/** Adds the counts in the library. An older, higher count is kept, since Kodi forgets the count of a moved movie. */
function mergeBackup(backup, movies) {
  const merged = backup.slice();
  for (const movie of movies) {
    if (!(movie.playcount > 0)) continue;
    const old = findEntry(merged, movie);
    const entry = entryFor(movie);
    if (!old) {
      merged.push(entry);
      continue;
    }
    entry.count = Math.max(entry.count, old.count);
    if (old.last > entry.last) entry.last = old.last;
    entry.imdb = entry.imdb || old.imdb;
    merged[merged.indexOf(old)] = entry;
  }
  return merged;
}

/** The movies that have a lower count in the library than in the backup. */
function toRestore(backup, movies) {
  return movies.map(movie => ({ movie, entry: findEntry(backup, movie) }))
    .filter(({ movie, entry }) => entry && entry.count > (movie.playcount || 0));
}

/** A count that was set on purpose replaces the one in the backup, also when it is lower. */
function replaceCount(backup, movie, count) {
  const old = findEntry(backup, movie);
  if (!old) return backup;
  return count > 0 ? backup.map(e => (e === old ? { ...e, count } : e)) : backup.filter(e => e !== old);
}

module.exports = { mergeBackup, toRestore, replaceCount };
