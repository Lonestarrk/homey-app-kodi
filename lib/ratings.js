'use strict';

const https = require('https');

/** Rating names used by Kodi's scrapers. Only the critics' score counts as Rotten Tomatoes. */
const KODI_NAMES = {
  rottentomatoes: ['tomatometerallcritics', 'rottentomatoes', 'tomatometer'],
  imdb: ['imdb'],
  tmdb: ['themoviedb', 'tmdb'],
  metacritic: ['metacritic'],
};
const OMDB_NAMES = {
  'Rotten Tomatoes': 'rottentomatoes',
  'Internet Movie Database': 'imdb',
  Metacritic: 'metacritic',
};

/** Kodi stores ratings as 0-10, but some scrapers write 0-100. */
function toPercent(value) {
  const number = Number(value);
  if (!(number > 0)) return null;
  return Math.round(number > 10 ? number : number * 10);
}

/** The scores Kodi has for a movie, in percent, by source. */
function fromKodi(movie) {
  const scores = {};
  for (const [source, names] of Object.entries(KODI_NAMES)) {
    for (const name of names) {
      const percent = toPercent(((movie.ratings || {})[name] || {}).rating);
      if (percent) {
        scores[source] = percent;
        break;
      }
    }
  }
  return scores;
}

/** A movie's score from one source, or for "any" the average of all known sources. */
function scoreFor(movie, scores, source) {
  if (source !== 'any') return scores[source] || null;
  const known = Object.values(scores);
  if (!known.length) return toPercent(movie.rating);
  return Math.round(known.reduce((sum, x) => sum + x, 0) / known.length);
}

function parseOmdb(reply) {
  const scores = {};
  for (const { Source, Value } of reply.Ratings || []) {
    const [, value, scale] = /^([\d.]+)(%|\/10|\/100)$/.exec(Value) || [];
    if (OMDB_NAMES[Source] && Number(value) > 0) {
      scores[OMDB_NAMES[Source]] = Math.round(scale === '/10' ? value * 10 : Number(value));
    }
  }
  return scores;
}

/** Looks up ratings at omdbapi.com. A movie OMDb does not know has no scores. */
class OmdbClient {

  constructor(key, { request = https.get, timeout = 4000 } = {}) {
    this.key = key;
    this.request = request;
    this.timeout = timeout;
  }

  async lookup(movie) {
    const query = new URLSearchParams({ apikey: this.key, type: 'movie' });
    const imdbId = (movie.uniqueid || {}).imdb;
    if (imdbId) {
      query.set('i', imdbId);
    } else {
      query.set('t', movie.originaltitle || movie.title);
      if (movie.year) query.set('y', movie.year);
    }
    const { status, body } = await this.get(`https://www.omdbapi.com/?${query}`);
    let reply;
    try {
      reply = JSON.parse(body);
    } catch (err) {
      throw new Error(`OMDb answered with HTTP ${status}`);
    }
    if (status !== 200) throw new Error(`OMDb: ${reply.Error || `HTTP ${status}`}`);
    return reply.Response === 'False' ? {} : parseOmdb(reply);
  }

  get(url) {
    return new Promise((resolve, reject) => {
      const req = this.request(url, res => {
        const chunks = [];
        res.on('data', chunk => chunks.push(chunk));
        res.on('error', reject);
        res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString('utf8') }));
      });
      const timer = setTimeout(() => req.destroy(new Error('OMDb did not answer in time')), this.timeout);
      req.on('close', () => clearTimeout(timer));
      req.on('error', reject);
    });
  }

}

module.exports = { fromKodi, scoreFor, parseOmdb, OmdbClient };
