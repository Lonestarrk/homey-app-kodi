'use strict';

const Homey = require('homey');
const KodiClient = require('../../lib/KodiClient');

module.exports = class KodiDriver extends Homey.Driver {

  async onInit() {
    const { flow } = this.homey;
    const showSearch = (query, args) => args.device.searchShows(query);

    // Every card of the device says what to do if Kodi is closed.
    const deviceCard = id => {
      const card = flow.getActionCard(id);
      return {
        registerArgumentAutocompleteListener: (name, listener) => card.registerArgumentAutocompleteListener(name, listener),
        registerRunListener: run => card.registerRunListener(args => args.device.withKodi(() => run(args))),
      };
    };

    // Homey refuses to run a device's cards while the device is unavailable. So this card belongs to the app, and finds
    // the device itself.
    const startKodi = flow.getActionCard('start_kodi');
    startKodi.registerArgumentAutocompleteListener('kodi', async query => this.getDevices()
      .map(device => ({ id: device.getData().id, name: device.getName() }))
      .filter(({ name }) => name.toLowerCase().includes(query.toLowerCase())));
    startKodi.registerRunListener(async ({ kodi }) => {
      const device = this.getDevices().find(d => d.getData().id === kodi.id);
      if (!device) throw new Error(this.homey.__('no_device'));
      await device.startKodi();
    });

    const playMovie = deviceCard('play_movie');
    playMovie.registerArgumentAutocompleteListener('movie', (query, args) => args.device.searchMovies(query));
    playMovie.registerRunListener(args => args.device.playMovie(args.movie.id, args.start !== 'beginning'));

    const playByTitle = deviceCard('play_movie_by_title');
    playByTitle.registerRunListener(args => args.device.playMovieByTitle(args.title));

    deviceCard('show_movie_by_title').registerRunListener(args => args.device.showMovieByTitle(args.title));
    deviceCard('find_movies').registerRunListener(args => args.device.findMovies(args.query, args.max));
    deviceCard('all_movies').registerRunListener(({ device }) => device.allMovies());
    deviceCard('all_shows').registerRunListener(({ device }) => device.allShows());
    deviceCard('recently_added')
      .registerRunListener(args => args.device.recentlyAdded(args.kind, args.max));
    deviceCard('mark_movie')
      .registerRunListener(args => args.device.markMovie(args.title, args.state !== 'unwatched'));
    deviceCard('set_watch_count').registerRunListener(args => args.device.setWatchCount(args.title, args.count));
    deviceCard('back_up_watch_counts').registerRunListener(({ device }) => device.backUpWatchCounts());
    deviceCard('restore_watch_counts').registerRunListener(({ device }) => device.restoreWatchCounts());
    deviceCard('scan_library').registerRunListener(({ device }) => device.scanLibrary());
    const scanFolder = deviceCard('scan_folder');
    scanFolder.registerArgumentAutocompleteListener('folder', (query, args) => args.device.searchFolders(query));
    scanFolder.registerRunListener(args => args.device.scanFolder(args.folder, args.how === 'screen'));
    deviceCard('clean_library').registerRunListener(({ device }) => device.kodi.cleanLibrary());
    deviceCard('favorite_movies').registerRunListener(args => args.device.favoriteMovies(args.show));
    deviceCard('suggest_movie').registerRunListener(args => args.device.suggestMovie(args));
    deviceCard('play_suggested_movie').registerRunListener(args => args.device.playSuggestedMovie());

    const playNext = deviceCard('play_next_episode');
    playNext.registerArgumentAutocompleteListener('show', showSearch);
    playNext.registerRunListener(args => args.device.playNextEpisode(args.show.id));

    deviceCard('play_next_episode_by_name')
      .registerRunListener(args => args.device.playNextEpisodeByName(args.name));

    const playEpisode = deviceCard('play_episode');
    playEpisode.registerArgumentAutocompleteListener('show', showSearch);
    playEpisode.registerArgumentAutocompleteListener('episode', async (query, args) => (
      args.show && args.show.id ? args.device.searchEpisodes(args.show.id, query) : []
    ));
    playEpisode.registerRunListener(args => args.device.playEpisode(args.episode.id));

    deviceCard('save_playlist')
      .registerRunListener(args => args.device.savePlaylist(args.name, args.show, args.episodes));
    deviceCard('play_playlist')
      .registerRunListener(args => args.device.playPlaylist(args.name, args.start === 'beginning'));
    deviceCard('list_playlists').registerRunListener(async ({ device }) => device.listPlaylists());
    deviceCard('delete_playlist').registerRunListener(args => args.device.deletePlaylist(args.name));

    deviceCard('skip_chapter')
      .registerRunListener(args => args.device.skipChapter(args.direction !== 'previous'));
    deviceCard('skip_minutes')
      .registerRunListener(args => args.device.skip(args.minutes * (args.direction === 'back' ? -60 : 60)));
    deviceCard('download_subtitle').registerRunListener(({ device }) => device.showSwedishSubtitle());
    deviceCard('another_subtitle')
      .registerRunListener(({ device }) => device.showSwedishSubtitle({ another: true }));
    deviceCard('subtitles_off')
      .registerRunListener(({ device }) => device.kodi.control('Player.SetSubtitle', { subtitle: 'off' }));
    deviceCard('stop').registerRunListener(args => args.device.stop());
    deviceCard('show_notification').registerRunListener(args => args.device.notify(args.message));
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
