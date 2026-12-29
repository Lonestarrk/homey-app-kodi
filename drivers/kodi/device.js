'use strict';

const Homey = require('homey');
const KodiClient = require('../../lib/KodiClient');
const { search, findOne, hasGenre, displayName, nextEpisode } = require('../../lib/search');
const { mergeCopies } = require('../../lib/copies');
const { fromKodi, scoreFor, OmdbClient } = require('../../lib/ratings');

const POLL_INTERVAL = 5000;
const LIBRARY_TTL = 5 * 60 * 1000;
const MAX_RESULTS = 50;
const FAVORITES = 20;
// A flow card has to finish within 10 seconds.
const LOOKUP_TIME = 5000;
// A movie that stops after this much of it was watched to the end; the rest is credits.
const FINISHED = 0.9;
const LOOKUPS_AT_ONCE = 5;
const MAX_LOOKUPS = 50;

const shuffle = list => list.map(item => [Math.random(), item]).sort((a, b) => a[0] - b[0]).map(x => x[1]);

module.exports = class KodiDevice extends Homey.Device {

  async onInit() {
    this.last = null;
    this.suggested = new Set();
    this.connect(this.getSettings());

    this.registerCapabilityListener('speaker_playing', play => this.setPlaying(play));
    this.registerCapabilityListener('speaker_next', () => this.kodi.control('Player.GoTo', { to: 'next' }));
    this.registerCapabilityListener('speaker_prev', () => this.kodi.control('Player.GoTo', { to: 'previous' }));
    this.registerCapabilityListener('volume_set', value => (
      this.kodi.call('Application.SetVolume', { volume: Math.round(value * 100) })
    ));
    this.registerCapabilityListener('volume_mute', mute => this.kodi.call('Application.SetMute', { mute }));

    this.schedulePoll(0);
  }

  async onUninit() {
    this.stopped = true;
    this.homey.clearTimeout(this.timer);
  }

  async onSettings({ newSettings }) {
    await new KodiClient(newSettings).ping();
    this.connect(newSettings);
  }

  connect(settings) {
    this.kodi = new KodiClient(settings);
    this.omdb = settings.omdb_key ? new OmdbClient(settings.omdb_key.trim()) : null;
    this.cache = {};
    this.lookups = new Map();
    this.suggestion = null;
  }

  // --- Library ---

  async cached(key, load) {
    const hit = this.cache[key];
    if (hit && Date.now() - hit.at < LIBRARY_TTL) return hit.items;
    const items = await load();
    this.cache[key] = { at: Date.now(), items };
    return items;
  }

  movies() {
    return this.cached('movies', async () => mergeCopies(await this.kodi.getMovies()));
  }

  /** The items, or an error that says so if the library has none. */
  async itemsOrFail(kind) {
    const items = await this[kind]();
    if (items.length) return items;
    delete this.cache[kind];
    throw new Error(this.homey.__(kind === 'shows' ? 'no_shows' : 'empty_library'));
  }

  /** Finds one title. The list may be a few minutes old, so a miss is checked against a fresh one. */
  async find(kind, title) {
    const cached = Boolean(this.cache[kind]);
    try {
      return findOne(await this.itemsOrFail(kind), title);
    } catch (err) {
      if (!err.notFound || !cached) throw err;
      delete this.cache[kind];
      return findOne(await this.itemsOrFail(kind), title);
    }
  }

  shows() {
    return this.cached('shows', () => this.kodi.getShows());
  }

  /** The id to use for a movie, which may be in the library more than once. */
  async bestCopy(movieid) {
    const movie = (await this.movies()).find(m => m.copies.includes(movieid));
    return this.kodi.bestCopy(movie ? movie.copies : [movieid]);
  }

  async searchMovies(query) {
    return search(await this.movies(), query).slice(0, MAX_RESULTS).map(movie => ({
      id: String(movie.movieid),
      name: displayName(movie),
      description: [
        (movie.genre || []).join(', '),
        movie.runtime ? `${Math.round(movie.runtime / 60)} min` : '',
        movie.playcount ? this.homey.__('watched') : '',
      ].filter(Boolean).join(' · '),
    }));
  }

  async searchShows(query) {
    return search(await this.shows(), query).slice(0, MAX_RESULTS).map(show => ({
      id: String(show.tvshowid),
      name: show.title,
      description: `${show.watchedepisodes}/${show.episode} ${this.homey.__('watched')}`,
    }));
  }

  async searchEpisodes(showId, query) {
    const episodes = (await this.kodi.getEpisodes(showId)).map(e => ({
      ...e, title: `${e.season}x${String(e.episode).padStart(2, '0')} ${e.title}`,
    }));
    return search(episodes, query).map(e => ({
      id: String(e.episodeid),
      name: e.title,
      description: e.playcount ? this.homey.__('watched') : '',
    }));
  }

  async findMovies(query, max) {
    const found = search(await this.itemsOrFail('movies'), query);
    const names = found.slice(0, Number(max) || 10).map(displayName);
    return { titles: names.join('\n'), first: names[0] || '', count: found.length };
  }

  /**
   * The whole library, read anew, with a line for each title. The fields always come in the same order,
   * and are left empty when Kodi does not know them.
   */
  async listAll(kind, fields) {
    delete this.cache[kind];
    const items = await this.itemsOrFail(kind);
    const line = item => [displayName(item), ...fields(item)].join(' | ').replace(/\s+/g, ' ').trim();
    return { list: items.map(line).join('\n'), count: items.length };
  }

  allMovies() {
    return this.listAll('movies', m => [
      (m.genre || []).join(', '), (m.director || []).join(', '), m.playcount ? this.homey.__('watched') : '',
    ]);
  }

  allShows() {
    return this.listAll('shows', s => [
      (s.genre || []).join(', '), `${s.watchedepisodes || 0}/${s.episode || 0} ${this.homey.__('watched_episodes')}`,
    ]);
  }

  /** What was added last, newest first. */
  async recentlyAdded(kind, max) {
    const limit = Number(max) || 10;
    if (kind === 'episodes') {
      const episodes = await this.kodi.getRecentEpisodes(limit);
      return {
        titles: episodes.map(e => `${e.showtitle} ${e.season}x${String(e.episode).padStart(2, '0')} ${e.title}`).join('\n'),
      };
    }
    delete this.cache.movies;
    const movies = (await this.itemsOrFail('movies')).slice()
      .sort((a, b) => String(b.dateadded || '').localeCompare(String(a.dateadded || '')));
    return { titles: movies.slice(0, limit).map(displayName).join('\n') };
  }

  /** Marks every copy of a movie. The number of viewings is kept if it is already watched. */
  async markMovie(title, watched) {
    delete this.cache.movies;
    const movie = await this.find('movies', title);
    if (Boolean(movie.playcount) === watched) return;
    await this.kodi.setPlaycount(movie.copies, watched ? 1 : 0);
    delete this.cache.movies;
  }

  /** The most watched movies, and how many times each has been watched. */
  async favoriteMovies(show) {
    delete this.cache.movies; // The counts change when a movie ends.
    const watched = (await this.itemsOrFail('movies')).filter(m => m.playcount > 0).sort((a, b) => (
      b.playcount - a.playcount || String(b.lastplayed || '').localeCompare(String(a.lastplayed || ''))
    ));
    if (!watched.length) throw new Error(this.homey.__('nothing_watched'));
    const top = watched.slice(0, FAVORITES);
    const lines = top.map(m => (
      `${displayName(m)}: ${m.playcount} ${this.homey.__(m.playcount === 1 ? 'time' : 'times')}`
    ));
    if (show === 'timeline') await this.addToTimeline(`${this.homey.__('favorites')}: ${lines.join(', ')}`);
    return { titles: top.map(displayName).join('\n'), movies: lines.join('\n') };
  }

  /** Opens the page of a movie on the TV, but not on top of something that is playing. */
  async showMovieByTitle(title) {
    const { movieid } = await this.find('movies', title);
    if (await this.kodi.getActivePlayer()) throw new Error(this.homey.__('is_playing'));
    const opened = await this.kodi.openInfoPage(await this.bestCopy(movieid));
    if (!opened) throw new Error(this.homey.__('page_not_opened'));
  }

  // --- Suggestions ---

  scores(movie) {
    return { ...this.lookups.get(movie.movieid), ...fromKodi(movie) };
  }

  /** Suggests a random unwatched movie that is rated well enough, and remembers it. */
  async suggestMovie({ genre, source = 'any', minimum = 0, show }) {
    const unwatched = shuffle((await this.itemsOrFail('movies')).filter(m => !m.playcount && hasGenre(m, genre)));
    if (!unwatched.length) throw new Error(this.homey.__('no_unwatched_movie'));

    // Suggest something new each time, until every match has been suggested.
    let pick = await this.pickMovie(unwatched.filter(m => !this.suggested.has(m.movieid)), source, minimum);
    if (!pick) {
      const again = unwatched.filter(m => this.suggested.has(m.movieid));
      again.forEach(m => this.suggested.delete(m.movieid));
      pick = await this.pickMovie(again, source, minimum);
    }
    if (!pick) {
      const rated = unwatched.some(m => scoreFor(m, this.scores(m), source));
      throw new Error(this.homey.__(rated ? 'no_good_movie' : 'no_ratings'));
    }

    this.suggested.add(pick.movieid);
    this.suggestion = pick;
    const rating = scoreFor(pick, this.scores(pick), source) || 0;
    // The suggestion is of use even if the TV is busy, so the card does not wait for this.
    if (show === 'tv') this.showing = this.showSuggestion(pick, rating).catch(err => this.error(err));
    return {
      title: displayName(pick),
      genre: (pick.genre || []).join(', '),
      runtime: Math.round((pick.runtime || 0) / 60),
      rating,
    };
  }

  /** Opens the movie's page, or shows a notification if something is playing or the page will not open. */
  async showSuggestion(movie, rating) {
    if (!await this.kodi.getActivePlayer()) {
      const opened = await this.bestCopy(movie.movieid).then(id => this.kodi.openInfoPage(id)).catch(() => false);
      if (opened) return;
    }
    const image = await this.kodi.getPoster(movie.movieid).catch(() => undefined);
    await this.kodi.notify(this.homey.__('suggestion'), displayName(movie) + (rating ? ` – ${rating} %` : ''), { image, seconds: 10 });
  }

  async addToTimeline(excerpt) {
    await this.homey.notifications.createNotification({ excerpt });
  }

  /** The first movie that is rated well enough. */
  async pickMovie(movies, source, minimum) {
    const isGood = m => !minimum || scoreFor(m, this.scores(m), source) >= minimum;
    const good = movies.find(isGood);
    if (good || !this.omdb || source === 'tmdb') return good;

    // Ask OMDb about movies without a rating, a few at a time, until one is good enough.
    const unknown = movies.filter(m => !this.lookups.has(m.movieid) && !scoreFor(m, this.scores(m), source))
      .slice(0, MAX_LOOKUPS);
    const deadline = Date.now() + LOOKUP_TIME;
    while (unknown.length && Date.now() < deadline) {
      const batch = unknown.splice(0, LOOKUPS_AT_ONCE);
      await Promise.all(batch.map(async m => this.lookups.set(m.movieid, await this.omdb.lookup(m))));
      const hit = batch.find(isGood);
      if (hit) return hit;
    }
    return undefined;
  }

  async playSuggestedMovie() {
    if (!this.suggestion) throw new Error(this.homey.__('no_suggestion'));
    await this.showing; // or its page could open on top of the movie
    await this.playMovie(this.suggestion.movieid, true);
  }

  // --- Playback ---

  async playMovie(id, resume) {
    await this.kodi.playMovie(await this.bestCopy(Number(id)), resume);
    this.schedulePoll(1500);
  }

  async playMovieByTitle(title) {
    await this.playMovie((await this.find('movies', title)).movieid, true);
  }

  async playEpisode(id) {
    await this.kodi.playEpisode(id, true);
    this.schedulePoll(1500);
  }

  async playNextEpisode(showId) {
    const episode = nextEpisode(await this.kodi.getEpisodes(showId));
    if (!episode) throw new Error(this.homey.__('no_unwatched'));
    await this.playEpisode(episode.episodeid);
  }

  async playNextEpisodeByName(name) {
    await this.playNextEpisode((await this.find('shows', name)).tvshowid);
  }

  async setPlaying(play) {
    await this.kodi.control('Player.PlayPause', { play });
  }

  async skipChapter(forward) {
    await this.kodi.skipChapter(forward);
    this.schedulePoll(1000);
  }

  /** Only on request, never by itself. A slow search goes on after the card has finished. */
  async showSwedishSubtitle({ another = false, wait = 8000 } = {}) {
    if (this.subtitleSearch) throw new Error('A subtitle search is already running');
    let late = false;
    this.subtitleSearch = (another ? this.kodi.downloadSwedishSubtitle() : this.kodi.showSwedishSubtitle())
      .catch(err => {
        if (!late) throw err;
        this.error(err);
        return this.kodi.notify('Homey', err.message).catch(() => {});
      })
      .finally(() => { this.subtitleSearch = null; });
    let timer;
    await Promise.race([
      this.subtitleSearch,
      new Promise(resolve => { timer = this.homey.setTimeout(() => { late = true; resolve(); }, wait); }),
    ]).finally(() => this.homey.clearTimeout(timer));
  }

  async skip(seconds) {
    await this.kodi.skip(Math.round(seconds));
    this.schedulePoll(1000);
  }

  async stop() {
    await this.kodi.control('Player.Stop');
    this.schedulePoll(500);
  }

  async notify(message) {
    await this.kodi.notify('Homey', message);
  }

  // --- State ---

  schedulePoll(delay) {
    if (this.stopped) return;
    this.homey.clearTimeout(this.timer);
    // The token makes a poll that was overtaken by a newer one stop rescheduling itself.
    const token = {};
    this.pollToken = token;
    this.timer = this.homey.setTimeout(async () => {
      await this.poll();
      if (this.pollToken === token) this.schedulePoll(POLL_INTERVAL);
    }, delay);
  }

  async poll() {
    let state;
    try {
      state = await this.kodi.getState();
    } catch (err) {
      if (!this.stopped) await this.setUnavailable(err.message).catch(this.error);
      return;
    }
    if (this.stopped) return;
    try {
      if (!this.getAvailable()) await this.setAvailable();
      await this.update(state);
    } catch (err) {
      this.error(err);
    }
  }

  async update(state) {
    await this.setCapabilityValue('volume_set', state.volume / 100);
    await this.setCapabilityValue('volume_mute', state.muted);
    await this.setCapabilityValue('speaker_playing', state.playing);
    await this.setCapabilityValue('speaker_track', state.title);
    await this.setCapabilityValue('speaker_artist', state.subtitle);
    await this.setCapabilityValue('speaker_duration', state.duration);
    await this.setCapabilityValue('speaker_position', state.position);

    const previous = this.last;
    this.last = { ...state, at: Date.now() };
    // On the first poll after a start, whatever is playing is not news.
    if (previous) await this.triggerChanges(previous, state);
  }

  async triggerChanges(previous, state) {
    const trigger = (id, { title }) => this.homey.flow.getDeviceTriggerCard(id).trigger(this, { title: title || '' });
    if (previous.key === state.key) {
      if (!state.active || previous.playing === state.playing) return;
      await trigger(state.playing ? 'playback_resumed' : 'playback_paused', state);
      return;
    }
    // If Kodi was away in between, nobody knows how the movie ended.
    const recent = Date.now() - previous.at < 6 * POLL_INTERVAL;
    if (previous.type === 'movie' && recent && previous.duration
      && previous.position >= FINISHED * previous.duration) await trigger('movie_finished', previous);
    if (state.active) {
      await trigger('playback_started', state);
      if (state.type === 'movie') await trigger('movie_started', state);
      if (state.type === 'episode') await trigger('episode_started', state);
    } else {
      await this.homey.flow.getDeviceTriggerCard('playback_stopped').trigger(this);
    }
  }

};
