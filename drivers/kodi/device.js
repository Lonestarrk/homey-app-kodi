'use strict';

const Homey = require('homey');
const KodiClient = require('../../lib/KodiClient');
const adb = require('../../lib/AdbClient');
const { START_KODI } = require('../../lib/startKodi');
const { normalize, search, findOne, hasGenre, displayName, nextEpisode } = require('../../lib/search');
const { mergeCopies } = require('../../lib/copies');
const { browse, resolve, withoutLogin } = require('../../lib/folders');
const { mergeBackup, toRestore, replaceCount } = require('../../lib/watchcounts');
const { code, parseEpisodes } = require('../../lib/playlists');
const { fromKodi, scoreFor, OmdbClient } = require('../../lib/ratings');

const POLL_INTERVAL = 5000;
const LIBRARY_TTL = 5 * 60 * 1000;
const MAX_RESULTS = 50;
const FAVORITES = 20;
// A flow card has to finish within 10 seconds.
const LOOKUP_TIME = 5000;
// A movie that stops after this much of it was watched to the end; the rest is credits.
const FINISHED = 0.9;
const RESTORE_TIME = 6000;
const RESTORES_AT_ONCE = 5;
const LOOKUPS_AT_ONCE = 5;
const MAX_LOOKUPS = 50;

// How long the card waits for Android. Approving Homey on the TV may take longer, and then goes on in the background.
const START_TIME = 8500;

// How long a card waits for a Kodi that did not answer last time. A sleeping device does not answer at all.
const CLOSED_TIME = 3000;
// Missing one answer may be the network. After this many in a row, nothing is playing.
const MISSES = 3;

const shuffle = list => list.map(item => [Math.random(), item]).sort((a, b) => a[0] - b[0]).map(x => x[1]);

module.exports = class KodiDevice extends Homey.Device {

  async onInit() {
    this.last = null;
    this.suggested = new Set();
    this.connect(this.getSettings());

    const onSet = (capability, set) => (
      this.registerCapabilityListener(capability, value => this.withKodi(() => set(value)))
    );
    onSet('speaker_playing', play => this.setPlaying(play));
    onSet('speaker_next', () => this.kodi.control('Player.GoTo', { to: 'next' }));
    onSet('speaker_prev', () => this.kodi.control('Player.GoTo', { to: 'previous' }));
    onSet('volume_set', value => (
      this.kodi.call('Application.SetVolume', { volume: Math.round(value * 100) })
    ));
    onSet('volume_mute', mute => this.kodi.call('Application.SetMute', { mute }));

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

  /** Runs something that needs Kodi, or fails with what to do if Kodi is closed. */
  async withKodi(run) {
    try {
      if (this.closed) {
        await new KodiClient({ ...this.getSettings(), timeout: CLOSED_TIME }).ping();
        this.schedulePoll(0);
      }
      return await run();
    } catch (err) {
      throw err.unreachable ? new Error(this.homey.__('kodi_closed')) : err;
    }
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
    await this.saveCount(movie, watched ? 1 : 0);
  }

  /** Sets how many times a movie has been watched, for every copy of it. */
  async setWatchCount(title, count) {
    const times = Number(count);
    if (!Number.isInteger(times) || times < 0) throw new Error(this.homey.__('bad_count'));
    delete this.cache.movies;
    const movie = await this.find('movies', title);
    await this.saveCount(movie, times);
    return { movie: displayName(movie), before: movie.playcount || 0 };
  }

  async saveCount(movie, count) {
    await this.kodi.setPlaycount(movie.copies, count);
    delete this.cache.movies;
    const backup = this.watchCounts();
    const changed = replaceCount(backup, movie, count);
    if (changed !== backup) await this.setStoreValue('watch_counts', changed);
  }

  watchCounts() {
    return this.getStoreValue('watch_counts') || [];
  }

  /** Saves the counts on the Homey, where they survive that movies are moved and scanned again. */
  async backUpWatchCounts() {
    delete this.cache.movies;
    const backup = mergeBackup(this.watchCounts(), await this.itemsOrFail('movies'));
    if (!backup.length) throw new Error(this.homey.__('nothing_watched'));
    await this.setStoreValue('watch_counts', backup);
    const lines = backup.slice().sort((a, b) => b.count - a.count).map(e => `${displayName(e)} | ${e.count}`);
    return { list: lines.join('\n'), count: backup.length };
  }

  /** Raises the counts that are lower than in the backup. What there is no time for is left for the next run. */
  async restoreWatchCounts() {
    const backup = this.watchCounts();
    if (!backup.length) throw new Error(this.homey.__('no_backup'));
    delete this.cache.movies;
    const end = Date.now() + RESTORE_TIME;
    const lost = toRestore(backup, await this.itemsOrFail('movies'));
    let restored = 0;
    try {
      while (restored < lost.length && (restored === 0 || Date.now() < end)) {
        const batch = lost.slice(restored, restored + RESTORES_AT_ONCE);
        await Promise.all(batch.map(({ movie, entry }) => (
          this.kodi.setPlaycount(movie.copies, entry.count, entry.last > (movie.lastplayed || '') ? entry.last : '')
        )));
        restored += batch.length;
      }
    } finally {
      delete this.cache.movies;
    }
    return { restored, left: lost.length - restored };
  }

  // --- Updating the library ---

  /** Kodi stops an update that is running if it is asked for another. */
  async failIfScanning() {
    if (await this.kodi.isScanning()) throw new Error(this.homey.__('is_scanning'));
  }

  async scanLibrary() {
    await this.failIfScanning();
    await this.kodi.scanLibrary();
  }

  async searchFolders(query) {
    const found = await browse(directory => this.kodi.getFolders(directory), query);
    return found.slice(0, MAX_RESULTS).map(({ trail, file }) => ({
      id: trail.join('/'), name: trail.join('/'), description: withoutLogin(file), trail,
    }));
  }

  /** Looks for new files in one folder. Only a scan on the screen includes folders that are excluded from updates. */
  async scanFolder({ trail }, onScreen) {
    if (onScreen && await this.kodi.getActivePlayer()) throw new Error(this.homey.__('is_playing_scan'));
    await this.failIfScanning();
    const list = path => this.kodi.getFolders(path);
    const directory = await resolve(list, trail);
    if (!directory) throw new Error(this.homey.__('folder_not_found'));
    // Kodi says nothing about a folder it cannot reach, for example because the server is off.
    await this.kodi.getFolders(directory).catch(err => {
      this.log(err.message);
      throw new Error(this.homey.__('folder_not_found'));
    });
    const parent = onScreen && trail.length > 1 ? await resolve(list, trail.slice(0, -1)) : null;
    const started = await this.kodi.seesScan(async () => {
      if (!onScreen) await this.kodi.scanLibrary(directory);
      else if (!await this.kodi.scanOnScreen(directory, parent)) throw new Error(this.homey.__('folder_not_shown'));
    });
    if (started === false) throw new Error(this.homey.__('scan_not_started'));
    return { result: this.homey.__(started ? 'scan_started' : 'scan_unknown') };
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

  // --- Starting Kodi on Android ---

  /** The key that Android remembers this Homey by. */
  async adbKey() {
    let key = this.homey.settings.get('adb_key');
    if (!key) {
      key = await adb.generateKey();
      this.homey.settings.set('adb_key', key);
    }
    return key;
  }

  /** Starts Kodi, or only wakes the screen if it is open. A start that waits for approval on the TV is not repeated. */
  async startKodi(wait = START_TIME) {
    let approving = false;
    let late = false;
    if (!this.starting) {
      this.starting = this.launch().finally(() => { this.starting = null; });
    }
    this.onApproval = () => { approving = true; };
    if (this.waitingForApproval) approving = true;
    let timer;
    await Promise.race([
      this.starting.catch(err => {
        if (!late) throw err;
        this.log(err.message);
      }),
      new Promise((resolve, reject) => {
        timer = this.homey.setTimeout(() => {
          late = true;
          reject(new Error(this.homey.__(approving ? 'adb_approve' : 'adb_unreachable')));
        }, wait);
      }),
    ]).finally(() => this.homey.clearTimeout(timer));
  }

  async launch() {
    const { host } = this.getSettings();
    let output;
    try {
      output = await adb.shell({
        host,
        port: this.adbPort,
        key: await this.adbKey(),
        onApproval: () => {
          this.waitingForApproval = true;
          this.onApproval();
        },
      }, START_KODI);
    } catch (err) {
      this.log(err.message);
      throw new Error(this.homey.__(err.code === 'ADB_NOT_APPROVED' ? 'adb_approve' : 'adb_unreachable'));
    } finally {
      this.waitingForApproval = false;
    }
    const lines = output.split('\n').map(line => line.trim()).filter(Boolean);
    const result = lines.pop();
    if (result !== 'KODI_OPEN' && result !== 'KODI_STARTED') {
      this.log(output);
      throw new Error(`${this.homey.__('kodi_not_started')} (${lines.join(' / ').slice(-600) || result || '-'})`);
    }
    // Ends Kodi's own screensaver, and does nothing if there is none.
    if (result === 'KODI_OPEN') await this.kodi.call('Input.ExecuteAction', { action: 'noop' }).catch(() => {});
    this.schedulePoll(1000);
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

  // --- Playlists ---
  // Kept on the Homey, since Kodi cannot save playlists over JSON-RPC. Episodes are kept by number, because
  // their ids change when Kodi refreshes them. `next` is the episode to go on with, or '' after the last one.

  playlists() {
    return this.getStoreValue('playlists') || [];
  }

  findPlaylist(name) {
    const playlists = this.playlists();
    if (!playlists.length) throw new Error(this.homey.__('no_playlists'));
    try {
      return findOne(playlists.map(p => ({ title: p.name, playlist: p })), name).playlist;
    } catch (err) {
      if (!err.notFound) throw err;
      throw new Error(`${this.homey.__('playlist_not_found')}: ${playlists.map(p => p.name).join(', ')}`);
    }
  }

  /** Saves a playlist, in place of one with the same name. */
  async savePlaylist(rawName, showName, text) {
    const name = String(rawName || '').trim();
    if (!normalize(name)) throw new Error(this.homey.__('no_playlist_name'));
    const show = await this.find('shows', showName);
    const library = await this.kodi.getEpisodes(show.tvshowid);
    const episodes = parseEpisodes(text, library);
    const existing = new Set(library.map(code));
    const missing = episodes.filter(e => !existing.has(e));
    if (missing.length === episodes.length) throw new Error(this.homey.__('no_playlist_episodes'));

    const playlists = this.playlists();
    const playlist = { name, show: displayName(show), title: show.title, episodes };
    const same = p => normalize(p.name) === normalize(name);
    const old = playlists.find(same);
    // Changing a list does not lose the place in it.
    if (old && old.show === playlist.show && episodes.includes(old.next)) playlist.next = old.next;
    await this.setStoreValue('playlists', [...playlists.filter(p => !same(p)), playlist]);
    return { count: episodes.length, missing: missing.join(', ') };
  }

  async deletePlaylist(name) {
    const { name: found } = this.findPlaylist(name);
    await this.setStoreValue('playlists', this.playlists().filter(p => p.name !== found));
  }

  listPlaylists() {
    const playlists = this.playlists();
    const line = p => [p.name, p.show, p.episodes.join(', '), p.next || ''].join(' | ');
    return { list: playlists.map(line).join('\n'), count: playlists.length };
  }

  /** Plays a playlist from where it was left. The first time, that is after the last watched episode in it. */
  async playPlaylist(name, fromBeginning) {
    const playlist = this.findPlaylist(name);
    const show = await this.find('shows', playlist.show);
    const library = new Map((await this.kodi.getEpisodes(show.tvshowid)).map(e => [code(e), e]));
    const queue = playlist.episodes.filter(e => library.has(e));
    if (!queue.length) throw new Error(this.homey.__('no_playlist_episodes'));

    let start = 0;
    if (!fromBeginning && playlist.next) {
      const rest = playlist.episodes.slice(playlist.episodes.indexOf(playlist.next));
      start = queue.findIndex(e => rest.includes(e));
      if (start < 0) throw new Error(this.homey.__('rest_missing'));
    } else if (!fromBeginning && playlist.next === undefined) {
      const episode = nextEpisode(queue.map(e => library.get(e)));
      if (episode) start = queue.indexOf(code(episode));
    }

    const episode = library.get(queue[start]);
    await this.kodi.playEpisodes(queue.map(e => library.get(e).episodeid), start);
    await this.setStoreValue('active_playlist', playlist.name);
    await this.setNext(playlist.name, queue[start]);
    const position = !fromBeginning && episode.resume ? episode.resume.position : 0;
    // A disk may take long to start, so the card does not wait for this.
    if (position > 0) this.resuming = this.kodi.resumeEpisode(episode.episodeid, position).catch(err => this.error(err));
    this.schedulePoll(1500);
    return { episode: `${playlist.title} ${queue[start]} ${episode.title}` };
  }

  async setNext(name, next) {
    const playlists = this.playlists();
    const playlist = playlists.find(p => p.name === name);
    if (!playlist || playlist.next === next) return;
    await this.setStoreValue('playlists', playlists.map(p => (p === playlist ? { ...p, next } : p)));
  }

  /** Remembers how far the playlist that was started last has come. */
  async followPlaylist({ episode, position, duration }) {
    if (!episode || !duration) return;
    const name = this.getStoreValue('active_playlist');
    const playlist = name && this.playlists().find(p => p.name === name);
    if (!playlist || playlist.title !== episode.show) return;
    const index = playlist.episodes.indexOf(code(episode));
    if (index < 0) return;
    await this.setNext(name, playlist.episodes[position >= FINISHED * duration ? index + 1 : index] || '');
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
      if (this.stopped) return;
      if (err.unreachable) await this.showClosed().catch(this.error);
      else await this.setUnavailable(err.message).catch(this.error);
      return;
    }
    if (this.stopped) return;
    try {
      if (!this.getAvailable()) await this.setAvailable();
      if (this.closed !== false) await this.unsetWarning();
      this.closed = false;
      this.misses = 0;
      await this.update(state);
    } catch (err) {
      this.error(err);
    }
  }

  /**
   * A closed Kodi is a warning on the device. If the device were unavailable, Homey would refuse its cards with a message
   * of its own, and nobody would be told how to start Kodi.
   */
  async showClosed() {
    this.misses = (this.misses || 0) + 1;
    if (!this.closed) {
      this.closed = true;
      if (!this.getAvailable()) await this.setAvailable();
      await this.setWarning(this.homey.__('kodi_closed'));
    }
    if (this.misses === MISSES) await this.setCapabilityValue('speaker_playing', false);
  }

  async update(state) {
    await this.setCapabilityValue('volume_set', state.volume / 100);
    await this.setCapabilityValue('volume_mute', state.muted);
    await this.setCapabilityValue('speaker_playing', state.playing);
    await this.setCapabilityValue('speaker_track', state.title);
    await this.setCapabilityValue('speaker_artist', state.subtitle);
    await this.setCapabilityValue('speaker_duration', state.duration);
    await this.setCapabilityValue('speaker_position', state.position);

    await this.followPlaylist(state);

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
