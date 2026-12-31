'use strict';

const Homey = require('homey');
const KodiClient = require('../../lib/KodiClient');

module.exports = class KodiDriver extends Homey.Driver {

  async onInit() {
    const { flow } = this.homey;
    const showSearch = (query, args) => args.device.searchShows(query);

    // Homey refuses to run a device's cards while the device is unavailable, as it is when Kodi is closed. So this card
    // belongs to the app, and finds the device itself.
    const startKodi = flow.getActionCard('start_kodi');
    startKodi.registerArgumentAutocompleteListener('kodi', async query => this.getDevices()
      .map(device => ({ id: device.getData().id, name: device.getName() }))
      .filter(({ name }) => name.toLowerCase().includes(query.toLowerCase())));
    startKodi.registerRunListener(async ({ kodi }) => {
      const device = this.getDevices().find(d => d.getData().id === kodi.id);
      if (!device) throw new Error(this.homey.__('no_device'));
      await device.startKodi();
    });

    const playMovie = flow.getActionCard('play_movie');
    playMovie.registerArgumentAutocompleteListener('movie', (query, args) => args.device.searchMovies(query));
    playMovie.registerRunListener(args => args.device.playMovie(args.movie.id, args.start !== 'beginning'));

    const playByTitle = flow.getActionCard('play_movie_by_title');
    playByTitle.registerRunListener(args => args.device.playMovieByTitle(args.title));

    flow.getActionCard('show_movie_by_title').registerRunListener(args => args.device.showMovieByTitle(args.title));
    flow.getActionCard('find_movies').registerRunListener(args => args.device.findMovies(args.query, args.max));
    flow.getActionCard('all_movies').registerRunListener(({ device }) => device.allMovies());
    flow.getActionCard('all_shows').registerRunListener(({ device }) => device.allShows());
    flow.getActionCard('recently_added')
      .registerRunListener(args => args.device.recentlyAdded(args.kind, args.max));
    flow.getActionCard('mark_movie')
      .registerRunListener(args => args.device.markMovie(args.title, args.state !== 'unwatched'));
    flow.getActionCard('set_watch_count').registerRunListener(args => args.device.setWatchCount(args.title, args.count));
    flow.getActionCard('back_up_watch_counts').registerRunListener(({ device }) => device.backUpWatchCounts());
    flow.getActionCard('restore_watch_counts').registerRunListener(({ device }) => device.restoreWatchCounts());
    flow.getActionCard('scan_library').registerRunListener(({ device }) => device.scanLibrary());
    const scanFolder = flow.getActionCard('scan_folder');
    scanFolder.registerArgumentAutocompleteListener('folder', (query, args) => args.device.searchFolders(query));
    scanFolder.registerRunListener(args => args.device.scanFolder(args.folder, args.how === 'screen'));
    flow.getActionCard('clean_library').registerRunListener(({ device }) => device.kodi.cleanLibrary());
    flow.getActionCard('favorite_movies').registerRunListener(args => args.device.favoriteMovies(args.show));
    flow.getActionCard('suggest_movie').registerRunListener(args => args.device.suggestMovie(args));
    flow.getActionCard('play_suggested_movie').registerRunListener(args => args.device.playSuggestedMovie());

    const playNext = flow.getActionCard('play_next_episode');
    playNext.registerArgumentAutocompleteListener('show', showSearch);
    playNext.registerRunListener(args => args.device.playNextEpisode(args.show.id));

    flow.getActionCard('play_next_episode_by_name')
      .registerRunListener(args => args.device.playNextEpisodeByName(args.name));

    const playEpisode = flow.getActionCard('play_episode');
    playEpisode.registerArgumentAutocompleteListener('show', showSearch);
    playEpisode.registerArgumentAutocompleteListener('episode', async (query, args) => (
      args.show && args.show.id ? args.device.searchEpisodes(args.show.id, query) : []
    ));
    playEpisode.registerRunListener(args => args.device.playEpisode(args.episode.id));

    flow.getActionCard('save_playlist')
      .registerRunListener(args => args.device.savePlaylist(args.name, args.show, args.episodes));
    flow.getActionCard('play_playlist')
      .registerRunListener(args => args.device.playPlaylist(args.name, args.start === 'beginning'));
    flow.getActionCard('list_playlists').registerRunListener(async ({ device }) => device.listPlaylists());
    flow.getActionCard('delete_playlist').registerRunListener(args => args.device.deletePlaylist(args.name));

    flow.getActionCard('skip_chapter')
      .registerRunListener(args => args.device.skipChapter(args.direction !== 'previous'));
    flow.getActionCard('skip_minutes')
      .registerRunListener(args => args.device.skip(args.minutes * (args.direction === 'back' ? -60 : 60)));
    flow.getActionCard('download_subtitle').registerRunListener(({ device }) => device.showSwedishSubtitle());
    flow.getActionCard('another_subtitle')
      .registerRunListener(({ device }) => device.showSwedishSubtitle({ another: true }));
    flow.getActionCard('subtitles_off')
      .registerRunListener(({ device }) => device.kodi.control('Player.SetSubtitle', { subtitle: 'off' }));
    flow.getActionCard('stop').registerRunListener(args => args.device.stop());
    flow.getActionCard('show_notification').registerRunListener(args => args.device.notify(args.message));
  }

  async onPair(session) {
    session.setHandler('discover', async () => {
      const results = this.homey.discovery.getStrategy('kodi').getDiscoveryResults();
      return Object.values(results).map(({ name, address, port }) => ({ name: name || 'Kodi', host: address, port }));
    });

    session.setHandler('connect', async input => {
      const settings = {
        host: String(input.host || '').trim(),
        port: Number(input.port) || 8080,
        username: String(input.username || ''),
        password: String(input.password || ''),
      };
      if (!settings.host) throw new Error(this.homey.__('pair.missing_host'));
      await new KodiClient(settings).ping();
      return {
        name: 'Kodi',
        data: { id: `${settings.host}:${settings.port}` },
        settings,
      };
    });
  }

};
