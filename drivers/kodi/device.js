'use strict';

const Homey = require('homey');
const KodiClient = require('../../lib/KodiClient');
const { search, findOne, nextEpisode } = require('../../lib/search');

const POLL_INTERVAL = 5000;
const LIBRARY_TTL = 5 * 60 * 1000;
const MAX_RESULTS = 50;

module.exports = class KodiDevice extends Homey.Device {

  async onInit() {
    this.cache = {};
    this.lastKey = undefined;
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
    this.cache = {};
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
    return this.cached('movies', () => this.kodi.getMovies());
  }

  shows() {
    return this.cached('shows', () => this.kodi.getShows());
  }

  async searchMovies(query) {
    return search(await this.movies(), query).slice(0, MAX_RESULTS).map(movie => ({
      id: String(movie.movieid),
      name: movie.year ? `${movie.title} (${movie.year})` : movie.title,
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

  // --- Playback ---

  async playMovie(id, resume) {
    await this.kodi.playMovie(id, resume);
    this.schedulePoll(1500);
  }

  async playMovieByTitle(title) {
    await this.playMovie(findOne(await this.movies(), title).movieid, true);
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

  async setPlaying(play) {
    await this.kodi.control('Player.PlayPause', { play });
  }

  async stop() {
    await this.kodi.control('Player.Stop');
    this.schedulePoll(500);
  }

  async notify(message) {
    await this.kodi.call('GUI.ShowNotification', { title: 'Homey', message });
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

    const previous = this.lastKey;
    this.lastKey = state.key;
    // On the first poll after a start, whatever is playing is not news.
    if (previous === undefined || previous === state.key) return;
    if (state.active) {
      await this.homey.flow.getDeviceTriggerCard('playback_started').trigger(this, { title: state.title || '' });
    } else {
      await this.homey.flow.getDeviceTriggerCard('playback_stopped').trigger(this);
    }
  }

};
