'use strict';

const { normalize } = require('./search');

/** "smb://nas/Movies/Heat (1995).mkv" becomes "Heat (1995)". */
const fileName = file => String(file || '').split(/[\\/]/).pop().replace(/\.[^.]*$/, '');

const imdbId = movie => (movie.uniqueid || {}).imdb;

/**
 * Turns the copies of a movie into one, and gives movies without a title their file name.
 * `copies` holds the ids. The library's order is kept.
 */
function mergeCopies(movies) {
  const groups = new Map();
  const merged = [];
  for (const raw of movies) {
    const movie = { ...raw, title: raw.title || fileName(raw.file), copies: [raw.movieid] };
    const key = `${normalize(movie.title)} ${movie.year}`;
    const group = groups.get(key) || [];
    groups.set(key, group);
    const same = raw.title && raw.year
      && group.find(m => !imdbId(m) || !imdbId(movie) || imdbId(m) === imdbId(movie));
    if (!same) {
      group.push(movie);
      merged.push(movie);
      continue;
    }
    same.copies.push(raw.movieid);
    same.playcount = Math.max(same.playcount || 0, raw.playcount || 0);
    if (String(raw.lastplayed || '') > String(same.lastplayed || '')) same.lastplayed = raw.lastplayed;
    if (String(raw.dateadded || '') > String(same.dateadded || '')) same.dateadded = raw.dateadded;
    same.ratings = { ...raw.ratings, ...same.ratings };
    same.uniqueid = { ...raw.uniqueid, ...same.uniqueid };
  }
  return merged;
}

/** The width in pixels, from Kodi or else guessed from the file name. */
function width({ streamdetails, file }) {
  const video = ((streamdetails || {}).video || [])[0];
  if (video && video.width) return video.width;
  const [, uhd, hd, half] = /(2160p|4k|uhd)|(1080[pi])|(720p)/i.exec(fileName(file)) || [];
  return (uhd && 3840) || (hd && 1920) || (half && 1280) || 0;
}

module.exports = { mergeCopies, width };
