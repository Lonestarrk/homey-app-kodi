'use strict';

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const http = require('http');
const Module = require('module');

// Stand-in for the "homey" module, which only exists on a Homey.
class Base { log() {} error(e) { throw e; } }
const load = Module._load;
Module._load = (name, ...rest) => (name === 'homey' ? { App: Base, Driver: Base, Device: Base } : load(name, ...rest));
const KodiClient = require('../lib/KodiClient');
const { nextEpisode, findOne, search } = require('../lib/search');
const { fromKodi, scoreFor, parseOmdb, OmdbClient } = require('../lib/ratings');
const Device = require('../drivers/kodi/device');
const Driver = require('../drivers/kodi/driver');

let movies = [];
const library = [
  { movieid: 1, title: 'Alien', year: 1979, genre: ['Horror'], director: ['Ridley Scott'], runtime: 7020, playcount: 1 },
  { movieid: 2, title: 'Aliens', year: 1986, genre: ['Action'], director: ['James Cameron'], runtime: 8220, playcount: 0 },
  { movieid: 3, title: 'Amélie', year: 2001, genre: ['Comedy'], director: ['Jean-Pierre Jeunet'], runtime: 7320, playcount: 0 },
  { movieid: 4, title: 'Dune', year: 1984, genre: ['Sci-Fi'], director: [], runtime: 0, playcount: 0 },
  { movieid: 5, title: 'Dune', year: 2021, genre: ['Sci-Fi'], director: [], runtime: 0, playcount: 0 },
];
const episodes = [
  { episodeid: 12, title: 'Two', season: 1, episode: 2, playcount: 0 },
  { episodeid: 11, title: 'One', season: 1, episode: 1, playcount: 1 },
  { episodeid: 10, title: 'Special', season: 0, episode: 1, playcount: 0 },
];

let server; let settings; let calls; let playing; let page; let pageWorks; let shows; let gone; let emptyDetails; let subs;
const replies = {
  'JSONRPC.Ping': () => 'pong',
  'VideoLibrary.GetMovies': () => ({ movies }),
  'VideoLibrary.GetTVShows': () => ({ tvshows: shows }),
  'VideoLibrary.GetEpisodes': () => ({ episodes: episodes.slice() }),
  'VideoLibrary.GetRecentlyAddedEpisodes': ({ limits }) => ({ episodes: [
    { showtitle: 'Breaking Bad', season: 1, episode: 2, title: 'Two' }, { showtitle: 'Arrow', season: 2, episode: 11, title: 'X' },
  ].slice(0, limits.end) }),
  'VideoLibrary.SetMovieDetails': () => 'OK',
  'VideoLibrary.Scan': () => 'OK',
  'VideoLibrary.Clean': () => 'OK',
  'Player.Open': () => 'OK',
  'Player.Stop': () => 'OK',
  'Player.Seek': () => 'OK',
  'Player.SetSubtitle': () => 'OK',
  'Input.ExecuteAction': () => 'OK',
  'Input.Back': () => {
    if (subs.open) subs.open = false;
    else page = null;
    return 'OK';
  },
  'GUI.GetProperties': () => ({ currentwindow: { id: (subs.open && 10153) || (page ? 12003 : 10000) } }),
  'GUI.ActivateWindow': ({ window, parameters }) => {
    if (window === 'subtitlesearch') { Object.assign(subs, { open: true, row: 0, polls: 0 }); return 'OK'; }
    if (pageWorks && !page) page = parameters[0];
    return 'OK';
  },
  'GUI.ShowNotification': () => 'OK',
  'VideoLibrary.GetMovieDetails': ({ movieid }) => ({
    moviedetails: { ...movies.find(m => m.movieid === movieid), art: { poster: 'image://poster/' } },
  }),
  'Files.GetFileDetails': ({ file }) => {
    if (gone.includes(file) && !emptyDetails) throw new Error('Invalid params.');
    return { filedetails: gone.includes(file) ? { label: '', size: 0 } : { label: 'name.mkv', size: 9 } };
  },
  'Player.GetActivePlayers': () => (playing ? [{ playerid: 1, type: 'video' }] : []),
  'Application.GetProperties': () => ({ volume: 40, muted: false }),
  'Player.GetItem': () => ({ item: { id: 1, type: 'movie', title: 'Alien', year: 1979 } }),
  'Player.GetProperties': () => ({ speed: 1, time: { hours: 0, minutes: 1, seconds: 5 }, totaltime: { hours: 1, minutes: 57, seconds: 0 }, subtitles: subs.loaded, currentsubtitle: subs.loaded[0] || {}, subtitleenabled: true }),
  'Addons.GetAddons': () => (subs.service ? { addons: [{ addonid: 'service.subtitles.x' }] } : {}),
  'Settings.GetSettingValue': () => ({ value: subs.languages }),
  'Settings.SetSettingValue': ({ value }) => { subs.languages = value; return true; },
  'XBMC.GetInfoLabels': ({ labels }) => {
    subs.polls += 1;
    const searching = subs.polls < 2;
    return Object.fromEntries(labels.map(label => {
      const [, n, name] = /ListItemAbsolute\((\d+)\)\.(\w+)/.exec(label) || [];
      if (name) return [label, subs.results[n][name === 'Label' ? 0 : 1]];
      return [label, {
        'Container(120).NumItems': searching ? '' : String(subs.results.length),
        'Container(120).CurrentItem': String(subs.row + 1),
        'System.CurrentControlID': '120',
        'Control.GetLabel(140)': searching ? 'Söker' : 'Klart',
      }[label]];
    }));
  },
  'XBMC.GetInfoBooleans': ({ booleans }) => ({ [booleans[0]]: subs.failed }),
  'Input.Down': () => { subs.row += 1; return 'OK'; },
  'Input.Select': () => {
    subs.searchedIn = subs.languages;
    subs.open = false;
    subs.picked.push(subs.results[subs.row][1]);
    subs.failed = !subs.works;
    return 'OK';
  },
};

before(async () => {
  server = http.createServer((req, res) => {
    const expected = `Basic ${Buffer.from('kodi:s3cret').toString('base64')}`;
    if (req.headers.authorization !== expected) { res.statusCode = 401; return res.end(); }
    let body = '';
    req.on('data', d => { body += d; });
    req.on('end', () => {
      const { id, method, params } = JSON.parse(body);
      calls.push({ method, params });
      const reply = replies[method];
      const answer = {};
      try {
        if (!reply) throw new Error('Method not found.');
        answer.result = reply(params);
      } catch (error) {
        answer.error = { message: error.message };
      }
      res.end(JSON.stringify({ id, ...answer }));
    });
    return undefined;
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  settings = { host: '127.0.0.1', port: server.address().port, username: 'kodi', password: 's3cret' };
});
after(() => server.close());
beforeEach(() => { calls = []; playing = false; movies = library; page = null; pageWorks = true; gone = []; emptyDetails = false;
  subs = { service: true, works: true, languages: ['English'], results: [['Swedish', 'A'], ['Swedish', 'A'], ['English', 'B'], ['Swedish', 'C']], loaded: [], picked: [] };
  shows = [{ tvshowid: 7, title: 'Breaking Bad', episode: 3, watchedepisodes: 1 }];
});

function makeDevice(triggers = []) {
  const device = new Device();
  device.values = {};
  device.homey = {
    __: key => key,
    timeline: [],
    notifications: { createNotification: async n => { device.homey.timeline.push(n.excerpt); } },
    setTimeout: () => 0,
    clearTimeout: () => {},
    flow: { getDeviceTriggerCard: id => ({ trigger: async (d, tokens) => triggers.push([id, tokens]) }) },
  };
  Object.assign(device, {
    getSettings: () => settings,
    registerCapabilityListener: () => {},
    getAvailable: () => true,
    setCapabilityValue: async (k, v) => { device.values[k] = v; },
  });
  return device;
}

async function makeCards() {
  const cards = {};
  const driver = new Driver();
  driver.homey = {
    __: key => key,
    flow: {
      getActionCard: id => {
        cards[id] = { complete: {} };
        const card = {
          registerArgumentAutocompleteListener(name, fn) { cards[id].complete[name] = fn; return card; },
          registerRunListener(fn) { cards[id].run = fn; return card; },
        };
        return card;
      },
    },
  };
  await driver.onInit();
  return { driver, cards };
}

const opened = () => calls.filter(c => c.method === 'Player.Open').map(c => c.params);

test('every action in the manifest has a run listener', async () => {
  const { cards } = await makeCards();
  const { actions } = require('../drivers/kodi/driver.flow.compose.json');
  assert.deepStrictEqual(Object.keys(cards).sort(), actions.map(a => a.id).sort());
  for (const a of actions) {
    assert.ok(cards[a.id].run);
    const names = (a.args || []).filter(x => x.type === 'autocomplete').map(x => x.name);
    assert.deepStrictEqual(Object.keys(cards[a.id].complete), names);
  }
});

test('searches by title, accent, genre, year and director, then plays the pick', async () => {
  const { cards } = await makeCards();
  const device = makeDevice();
  await device.onInit();
  const find = async q => (await cards.play_movie.complete.movie(q, { device })).map(m => Number(m.id));
  assert.deepStrictEqual(await find('alien'), [1, 2]);
  assert.deepStrictEqual(await find('amelie'), [3]);
  assert.deepStrictEqual(await find('horror'), [1]);
  assert.deepStrictEqual(await find('dune 2021'), [5]);
  assert.deepStrictEqual(await find('cameron'), [2]);
  assert.strictEqual((await find('')).length, 5);
  assert.strictEqual(calls.filter(c => c.method === 'VideoLibrary.GetMovies').length, 1);

  await cards.play_movie.run({ device, movie: { id: '3' }, start: 'resume' });
  await cards.play_movie.run({ device, movie: { id: '3' }, start: 'beginning' });
  assert.deepStrictEqual(opened(), [
    { item: { movieid: 3 }, options: { resume: true } },
    { item: { movieid: 3 }, options: { resume: false } },
  ]);
});

test('plays by title but refuses to guess', async () => {
  const { cards } = await makeCards();
  const device = makeDevice();
  await device.onInit();
  const play = title => cards.play_movie_by_title.run({ device, title });
  await play('Alien');
  assert.strictEqual(opened()[0].item.movieid, 1);
  await assert.rejects(play('Dune'), /several titles: Dune \(1984\), Dune \(2021\)/);
  await assert.rejects(play('Heat'), /not in the Kodi library/);
  assert.strictEqual(opened().length, 1);
});

test('plays the next unwatched episode and skips specials', async () => {
  const { cards } = await makeCards();
  const device = makeDevice();
  await device.onInit();
  await cards.play_next_episode.run({ device, show: { id: '7' } });
  assert.strictEqual(opened()[0].item.episodeid, 12);
  assert.strictEqual(nextEpisode([{ season: 1, episode: 1, playcount: 1 }]), null);
});

test('reports state and triggers flows on changes only', async () => {
  const triggers = [];
  const device = makeDevice(triggers);
  await device.onInit();
  await device.poll();
  assert.deepStrictEqual(triggers, []);
  playing = true;
  await device.poll();
  await device.poll();
  assert.strictEqual(device.values.speaker_track, 'Alien');
  assert.strictEqual(device.values.speaker_position, 65);
  assert.strictEqual(device.values.volume_set, 0.4);
  playing = false;
  await device.poll();
  assert.deepStrictEqual(triggers, [
    ['playback_started', { title: 'Alien' }], ['movie_started', { title: 'Alien' }], ['playback_stopped', undefined],
  ]);
});

test('triggers flows for pauses and for movies that end', async () => {
  const triggers = [];
  const device = makeDevice(triggers);
  await device.onInit();
  const idle = { active: false, playing: false, title: null, key: null, position: 0, duration: 0, volume: 1 };
  const movie = { ...idle, active: true, playing: true, title: 'Alien', type: 'movie', key: 'movie:1', position: 10, duration: 100 };
  const run = async (...states) => {
    triggers.length = 0;
    device.last = null;
    for (const state of states) await device.update(state);
    return triggers.map(([id]) => id);
  };
  assert.deepStrictEqual(await run(movie, { ...movie, playing: false }, { ...movie, playing: false }, movie),
    ['playback_paused', 'playback_resumed']);
  assert.deepStrictEqual(await run(movie, idle), ['playback_stopped'], 'stopped early');
  const end = { ...movie, position: 95 };
  assert.deepStrictEqual(await run(end, idle), ['movie_finished', 'playback_stopped']);
  assert.deepStrictEqual(triggers[0][1], { title: 'Alien' });
  const episode = { ...end, type: 'episode', key: 'episode:1' };
  assert.deepStrictEqual(await run(episode, idle), ['playback_stopped']);
  assert.deepStrictEqual(await run(end, episode), ['movie_finished', 'playback_started', 'episode_started']);
  assert.deepStrictEqual(triggers[2][1], { title: 'Alien' });
  const next = { ...episode, key: 'episode:2' };
  assert.deepStrictEqual(await run(idle, episode, next),
    ['playback_started', 'episode_started', 'playback_started', 'episode_started']);
  assert.deepStrictEqual(await run(idle, movie), ['playback_started', 'movie_started']);

  await run(end);
  device.last.at -= 3600 * 1000;
  await device.update(idle);
  assert.deepStrictEqual(triggers.map(([id]) => id), ['playback_stopped'], 'Kodi was away');

  const ids = require('../drivers/kodi/driver.flow.compose.json').triggers.map(t => t.id);
  assert.deepStrictEqual(ids.sort(), [
    'episode_started', 'movie_finished', 'movie_started', 'playback_paused', 'playback_resumed', 'playback_started', 'playback_stopped',
  ]);
});

test('lists what was added last', async () => {
  const { cards } = await makeCards();
  const device = makeDevice();
  await device.onInit();
  movies = [
    { movieid: 1, title: 'Old', year: 2000, dateadded: '2020-01-01 10:00:00' },
    { movieid: 2, title: 'New', year: 2001, dateadded: '2026-01-01 10:00:00' },
    { movieid: 3, title: 'Unknown', year: 2002 },
    { movieid: 4, title: 'Old', year: 2000, dateadded: '2026-02-01 10:00:00' },
  ];
  const recent = (kind, max) => cards.recently_added.run({ device, kind, max });
  assert.deepStrictEqual(await recent('movies', 2), { titles: 'Old (2000)\nNew (2001)' }, 'a new copy counts');
  assert.deepStrictEqual(await recent('episodes', 5), { titles: 'Breaking Bad 1x02 Two\nArrow 2x11 X' });
  assert.strictEqual((await recent('episodes', 1)).titles, 'Breaking Bad 1x02 Two');
});

test('marks movies, and updates and cleans the library', async () => {
  const { cards } = await makeCards();
  const device = makeDevice();
  await device.onInit();
  const changes = () => calls.filter(c => c.method === 'VideoLibrary.SetMovieDetails').map(c => c.params);
  const mark = (title, state) => cards.mark_movie.run({ device, title, state });
  await mark('Alien', 'watched');
  assert.deepStrictEqual(changes(), [], 'already watched, so the count is kept');
  await mark('Alien', 'unwatched');
  assert.deepStrictEqual(changes(), [{ movieid: 1, playcount: 0 }]);
  await assert.rejects(mark('Dune', 'watched'), /several titles/);
  movies = [{ movieid: 8, title: 'Heat', year: 1995 }, { movieid: 9, title: 'Heat', year: 1995 }];
  await mark('Heat', 'watched');
  assert.deepStrictEqual(changes().slice(1), [{ movieid: 8, playcount: 1 }, { movieid: 9, playcount: 1 }], 'every copy');

  await cards.scan_library.run({ device });
  await cards.clean_library.run({ device });
  assert.deepStrictEqual(calls.slice(-2).map(c => [c.method, c.params]), [
    ['VideoLibrary.Scan', { showdialogs: false }], ['VideoLibrary.Clean', { showdialogs: false }],
  ]);
});

test('pairing checks the connection', async () => {
  const { driver } = await makeCards();
  const handlers = {};
  driver.homey.discovery = { getStrategy: () => ({ getDiscoveryResults: () => ({
    a: { id: 'a', name: 'Living room', address: '10.0.0.5', port: 8080, txt: { uuid: 'a' } },
  }) }) };
  await driver.onPair({ setHandler: (name, fn) => { handlers[name] = fn; } });
  const { connect } = handlers;
  assert.deepStrictEqual(await handlers.discover(), [{ name: 'Living room', host: '10.0.0.5', port: 8080 }]);
  await assert.rejects(connect({ ...settings, host: 'no-such-host.invalid' }), /Nothing answers at no-such-host.invalid/);
  const device = await connect({ ...settings, port: String(settings.port) });
  assert.strictEqual(device.settings.port, settings.port);
  await assert.rejects(connect({ ...settings, password: 'wrong' }), /username or password/);
  await assert.rejects(connect({ host: '' }), /missing_host/);
});

test('fails clearly when nothing is playing or a method is missing', async () => {
  const kodi = new KodiClient(settings);
  await assert.rejects(kodi.control('Player.Stop'), /Nothing is playing/);
  await assert.rejects(kodi.call('No.Such'), /Method not found/);
});

test('finds titles that are slightly wrong, but does not guess', () => {
  const list = [
    'The Matrix', 'The Matrix Reloaded', 'Interstellar', 'Rocky', 'Rocky IV', 'Beat', 'Shrek', 'Blade Runner 2049',
    'The Lord of the Rings: The Fellowship of the Ring', 'The Lord of the Rings: The Two Towers',
  ].map((title, i) => ({ movieid: i, title, year: 1990 + i }));
  const found = query => findOne(list, query).title;
  assert.strictEqual(found('matrix'), 'The Matrix');
  assert.strictEqual(found('Intersteler'), 'Interstellar');
  assert.strictEqual(found('inter stellar'), 'Interstellar');
  assert.strictEqual(found('Schrek'), 'Shrek');
  assert.strictEqual(found('rocky 4'), 'Rocky IV');
  assert.strictEqual(found('blade runer 2049'), 'Blade Runner 2049');
  assert.strictEqual(found('lord of the rings felowship'), 'The Lord of the Rings: The Fellowship of the Ring');
  assert.throws(() => found('rocky 3'), /not in the Kodi library/);
  assert.throws(() => found('Heat'), /Did you mean: Beat/);
  assert.throws(() => found('lord of the rings'), /several titles/);
  assert.deepStrictEqual(search(list, 'intrestellar').map(m => m.title), ['Interstellar']);
  assert.strictEqual(findOne(library, 'Dune (2021)').movieid, 5);
});

test('opens the information page of a movie', async () => {
  const { cards } = await makeCards();
  const device = makeDevice();
  await device.onInit();
  const show = title => cards.show_movie_by_title.run({ device, title });
  await show('Amelie');
  assert.match(page, /titles\/3\?showinfo=true/);
  await show('Aliens');
  assert.match(page, /titles\/2\?/, 'replaces the open page');
  await assert.rejects(show('Dune'), /several titles/);
  await assert.rejects(show('Heat'), /not in the Kodi library/);
  assert.match(page, /titles\/2\?/);

  page = null;
  playing = true;
  await assert.rejects(show('Alien'), /is_playing/);
  assert.strictEqual(page, null);
  playing = false;
  pageWorks = false;
  await assert.rejects(show('Alien'), /page_not_opened/);
  assert.deepStrictEqual(opened(), [], 'nothing is played');
});

test('lists movies', async () => {
  const { cards } = await makeCards();
  const device = makeDevice();
  await device.onInit();
  const list = (query, max) => cards.find_movies.run({ device, query, max });
  assert.deepStrictEqual(await list('alien', 1), { titles: 'Alien (1979)', first: 'Alien (1979)', count: 2 });
  assert.deepStrictEqual(await list('dune', 10), { titles: 'Dune (1984)\nDune (2021)', first: 'Dune (1984)', count: 2 });
  assert.strictEqual((await list(undefined, 3)).titles, 'Alien (1979)\nAliens (1986)\nAmélie (2001)');
  assert.deepStrictEqual(await list('qqqq', 10), { titles: '', first: '', count: 0 });
});

test('lists the whole library, movies and series apart', async () => {
  const { cards } = await makeCards();
  const device = makeDevice();
  await device.onInit();
  const asked = method => calls.filter(c => c.method === `VideoLibrary.${method}`).length;
  const all = await cards.all_movies.run({ device });
  assert.strictEqual(all.count, 5);
  assert.deepStrictEqual(all.list.split('\n').slice(0, 2), [
    'Alien (1979) | Horror | Ridley Scott | watched', 'Aliens (1986) | Action | James Cameron |',
  ]);
  assert.strictEqual(asked('GetTVShows'), 0, 'series are not read for movies');

  shows = [{ tvshowid: 7, title: 'Breaking\nBad', year: 2008, genre: ['Drama', 'Crime'], episode: 3, watchedepisodes: 1 }];
  assert.deepStrictEqual(await cards.all_shows.run({ device }), {
    list: 'Breaking Bad (2008) | Drama, Crime | 1/3 watched_episodes', count: 1,
  });
  assert.strictEqual(asked('GetMovies'), 1, 'movies are not read for series');

  movies = Array.from({ length: 1500 }, (_, i) => ({ movieid: i, title: `Movie ${i}`, year: 2000 }));
  const many = await cards.all_movies.run({ device });
  assert.strictEqual(many.count, 1500, 'read anew, and without a limit');
  assert.strictEqual(many.list.split('\n').length, 1500);
  movies = [];
  shows = [];
  await assert.rejects(cards.all_movies.run({ device }), /empty_library/);
  await assert.rejects(cards.all_shows.run({ device }), /no_shows/);
});

test('finds a movie that was just added, and reports an empty library', async () => {
  const device = makeDevice();
  await device.onInit();
  movies = [];
  await assert.rejects(device.playMovieByTitle('Heat'), /empty_library/);
  movies = library;
  await assert.rejects(device.playMovieByTitle('Heat'), /not in the Kodi library/);
  movies = [...library, { movieid: 9, title: 'Heat', year: 1995 }];
  await device.playMovieByTitle('Heat');
  assert.strictEqual(opened()[0].item.movieid, 9);
});

const rated = [
  { movieid: 1, title: 'Seen', year: 2000, genre: ['Drama'], playcount: 1, ratings: { imdb: { rating: 9.5 } } },
  { movieid: 2, title: 'Good', year: 2001, genre: ['Drama'], runtime: 6000, playcount: 0, ratings: { imdb: { rating: 8.1 } } },
  { movieid: 3, title: 'Bad', year: 2002, genre: ['Drama'], playcount: 0, ratings: { imdb: { rating: 4 } } },
  { movieid: 4, title: 'Space', year: 2003, genre: ['Science Fiction'], playcount: 0, ratings: { imdb: { rating: 8.5 } } },
];

test('reads ratings from Kodi and OMDb', async () => {
  const movie = { rating: 6.6, ratings: { imdb: { rating: 7.5 }, tomatometerallcritics: { rating: 93 }, tomatometerallaudience: { rating: 10 }, metacritic: { rating: 0 } } };
  assert.deepStrictEqual(fromKodi(movie), { rottentomatoes: 93, imdb: 75 });
  assert.strictEqual(scoreFor(movie, fromKodi(movie), 'any'), 84);
  assert.strictEqual(scoreFor(movie, {}, 'any'), 66);
  assert.strictEqual(scoreFor(movie, {}, 'imdb'), null);
  assert.deepStrictEqual(parseOmdb({ Ratings: [
    { Source: 'Internet Movie Database', Value: '8.0/10' },
    { Source: 'Rotten Tomatoes', Value: '93%' },
    { Source: 'Metacritic', Value: 'N/A' },
  ] }), { imdb: 80, rottentomatoes: 93 });

  const urls = [];
  const omdb = new OmdbClient('k');
  omdb.get = async url => { urls.push(new URL(url)); return { status: 200, body: '{"Response":"False","Error":"Movie not found!"}' }; };
  assert.deepStrictEqual(await omdb.lookup({ title: 'A & B', year: 1999 }), {});
  await omdb.lookup({ title: 'A', uniqueid: { imdb: 'tt1' } });
  assert.strictEqual(urls[0].searchParams.get('t'), 'A & B');
  assert.strictEqual(urls[1].searchParams.get('i'), 'tt1');
  omdb.get = async () => ({ status: 401, body: '{"Error":"Invalid API key!"}' });
  await assert.rejects(omdb.lookup({ title: 'A' }), /Invalid API key/);
});

test('suggests unwatched movies with good ratings and plays the suggestion', async () => {
  movies = rated;
  const { cards } = await makeCards();
  const device = makeDevice();
  await device.onInit();
  const suggest = args => cards.suggest_movie.run({ device, source: 'imdb', minimum: 80, ...args });
  await assert.rejects(cards.play_suggested_movie.run({ device }), /no_suggestion/);
  const first = await suggest();
  const second = await suggest();
  assert.deepStrictEqual([first.title, second.title].sort(), ['Good (2001)', 'Space (2003)']);
  assert.strictEqual((await suggest({ genre: 'drama' })).title, 'Good (2001)');
  assert.deepStrictEqual(await suggest({ genre: 'dramma' }), { title: 'Good (2001)', genre: 'Drama', runtime: 100, rating: 81 });
  await cards.play_suggested_movie.run({ device });
  assert.strictEqual(opened()[0].item.movieid, 2);
  await assert.rejects(suggest({ genre: 'western' }), /no_unwatched_movie/);
  await assert.rejects(suggest({ minimum: 99 }), /no_good_movie/);
  assert.strictEqual(device.omdb, null);
  await assert.rejects(suggest({ source: 'rottentomatoes' }), /no_ratings/);
});

test('looks up missing ratings once when there is an OMDb key', async () => {
  movies = rated;
  const device = makeDevice();
  device.getSettings = () => ({ ...settings, omdb_key: 'k' });
  await device.onInit();
  const asked = [];
  device.omdb.lookup = async m => { asked.push(m.movieid); return m.movieid === 3 ? { rottentomatoes: 91 } : {}; };
  const choice = { source: 'rottentomatoes', minimum: 90 };
  assert.strictEqual((await device.suggestMovie(choice)).title, 'Bad (2002)');
  assert.strictEqual((await device.suggestMovie(choice)).rating, 91);
  assert.deepStrictEqual(asked.sort(), [2, 3, 4]);
});

test('changes chapter', async () => {
  const { cards } = await makeCards();
  const device = makeDevice();
  await device.onInit();
  await assert.rejects(cards.skip_chapter.run({ device, direction: 'next' }), /Nothing is playing/);
  playing = true;
  await cards.skip_chapter.run({ device, direction: 'next' });
  await cards.skip_chapter.run({ device, direction: 'previous' });
  assert.deepStrictEqual(calls.filter(c => c.method === 'Input.ExecuteAction').map(c => c.params.action),
    ['chapterorbigstepforward', 'chapterorbigstepback']);
});

test('lists the most watched movies with the number of times', async () => {
  const movie = (title, playcount, lastplayed) => ({ title, year: 2000, playcount, lastplayed });
  movies = [
    movie('Once', 1, '2026-01-01 20:00:00'), movie('Old', 3, '2020-01-01 20:00:00'),
    movie('Never', 0, ''), movie('New', 3, '2026-02-01 20:00:00'),
  ];
  const { cards } = await makeCards();
  const device = makeDevice();
  await device.onInit();
  const favorites = () => cards.favorite_movies.run({ device });
  assert.deepStrictEqual(await favorites(), {
    titles: 'New (2000)\nOld (2000)\nOnce (2000)',
    movies: 'New (2000): 3 times\nOld (2000): 3 times\nOnce (2000): 1 time',
  });
  movies = [movie('Once', 4, '2026-03-01 20:00:00'), ...movies.slice(1)];
  assert.strictEqual((await favorites()).movies.split('\n')[0], 'Once (2000): 4 times');
  movies = Array.from({ length: 25 }, (_, i) => movie(`M${i}`, i + 1, ''));
  const top = (await favorites()).titles.split('\n');
  assert.deepStrictEqual([top.length, top[0], top[19]], [20, 'M24 (2000)', 'M5 (2000)']);
  movies = [movie('Never', 0, '')];
  await assert.rejects(favorites(), /nothing_watched/);
});

test('shows a suggestion on the TV only when asked to', async () => {
  movies = rated.slice(1, 2);
  const device = makeDevice();
  await device.onInit();
  const notices = () => calls.filter(c => c.method === 'GUI.ShowNotification').map(c => c.params);
  const suggest = async show => { await device.suggestMovie({ source: 'imdb', show }); await device.showing; };

  await suggest(undefined);
  await suggest('no');
  assert.ok(!calls.some(c => c.method.startsWith('GUI.')));

  await suggest('tv');
  assert.strictEqual(page, 'videodb://movies/titles/2?showinfo=true');
  page = 'an earlier movie';
  await suggest('tv');
  assert.strictEqual(page, 'videodb://movies/titles/2?showinfo=true');
  assert.deepStrictEqual(notices(), []);

  await device.playSuggestedMovie();
  assert.strictEqual(page, null);
  assert.strictEqual(opened().length, 1);

  const notice = { title: 'suggestion', message: 'Good (2001) – 81 %', displaytime: 10000, image: 'image://poster/' };
  page = null;
  playing = true;
  await suggest('tv');
  assert.strictEqual(page, null);
  playing = false;
  pageWorks = false;
  await suggest('tv');
  assert.deepStrictEqual(notices(), [notice, notice]);
});

test('puts favorites in the timeline only when asked to', async () => {
  const device = makeDevice();
  await device.onInit();
  await device.favoriteMovies();
  assert.deepStrictEqual(device.homey.timeline, []);
  await device.favoriteMovies('timeline');
  assert.deepStrictEqual(device.homey.timeline, ['favorites: Alien (1979): 1 time']);
});

test('plays the next episode of a series by name', async () => {
  const { cards } = await makeCards();
  const device = makeDevice();
  await device.onInit();
  const play = name => cards.play_next_episode_by_name.run({ device, name });
  await play('Brakeing Bad');
  assert.strictEqual(opened()[0].item.episodeid, 12);
  shows = [...shows, { tvshowid: 8, title: 'Shameless', year: 2004 }, { tvshowid: 9, title: 'Shameless', year: 2011 }];
  await assert.rejects(play('Shameless'), /several titles: Shameless \(2004\), Shameless \(2011\)/);
  replies['VideoLibrary.GetEpisodes'] = () => ({ episodes: [{ season: 1, episode: 1, playcount: 1 }] });
  await assert.rejects(play('breaking bad'), /no_unwatched/);
  shows = [];
  device.cache = {};
  await assert.rejects(play('breaking bad'), /no_shows/);
});

test('treats copies as one movie and plays the best one that exists', async () => {
  const copy = (movieid, width, playcount, extra) => ({
    movieid, title: 'Avatar', year: 2009, playcount, file: `smb://nas/${movieid}.mkv`, streamdetails: { video: width ? [{ width }] : [] }, ...extra,
  });
  movies = [copy(1, 1280, 3), copy(2, 3840, 0), copy(3, 1920, 1), { ...copy(4, 1920, 0), title: 'Heat', year: 1995 }];
  const device = makeDevice();
  await device.onInit();
  const play = async () => { await device.playMovieByTitle('avatar'); return opened().pop().item.movieid; };
  assert.strictEqual(await play(), 2);
  gone = ['smb://nas/2.mkv'];
  assert.strictEqual(await play(), 3);
  emptyDetails = true;
  assert.strictEqual(await play(), 3, 'the other way Kodi reports a missing file');
  gone = [1, 2, 3].map(id => `smb://nas/${id}.mkv`);
  assert.strictEqual(await play(), 2, 'Kodi may show its own error');
  gone = [];
  await device.playMovie('1', true);
  assert.strictEqual(opened().pop().item.movieid, 2, 'also when a copy was picked from the list');

  assert.strictEqual((await device.findMovies('', 10)).titles, 'Avatar (2009)\nHeat (1995)');
  assert.strictEqual((await device.favoriteMovies()).movies, 'Avatar (2009): 3 times');
  assert.strictEqual((await device.suggestMovie({})).title, 'Heat (1995)');
  assert.strictEqual((await device.suggestMovie({})).title, 'Heat (1995)');

  movies = [copy(1, 0, 0, { file: '/a/Avatar.1080p.mkv' }), copy(2, 0, 0, { file: '/a/Avatar.2160p.mkv' }), copy(3, 0, 0)];
  device.cache = {};
  assert.strictEqual(await play(), 2, 'resolution from the file name');
  movies = [copy(1, 1, 0, { uniqueid: { imdb: 'tt1' } }), copy(2, 1, 0, { uniqueid: { imdb: 'tt2' } })];
  device.cache = {};
  assert.strictEqual((await device.findMovies('', 10)).count, 2, 'different movies');
});

test('names a movie without a title after its file', async () => {
  movies = [{ movieid: 1, title: '', year: 0, file: 'smb://nas/Movies/Summer.at.the.lake.mkv' }, ...library];
  const device = makeDevice();
  await device.onInit();
  assert.strictEqual((await device.findMovies('', 1)).first, 'Summer.at.the.lake');
  await device.playMovieByTitle('summer at the lake');
  assert.strictEqual(opened()[0].item.movieid, 1);
});

test('skips by time, but not past the end', async () => {
  const { cards } = await makeCards();
  const device = makeDevice();
  await device.onInit();
  const skip = (minutes, direction) => cards.skip_minutes.run({ device, minutes, direction });
  await assert.rejects(skip(5, 'forward'), /Nothing is playing/);
  playing = true; // at 0:01:05 of 1:57:00
  await skip(5, 'forward');
  await skip(65.5, 'forward');
  await skip(5, 'back');
  await assert.rejects(skip(116, 'forward'), /not that much left/);
  assert.deepStrictEqual(calls.filter(c => c.method === 'Player.Seek').map(c => {
    const { hours, minutes, seconds } = c.params.value.time;
    return [hours, minutes, seconds];
  }), [[0, 6, 5], [1, 6, 35], [0, 0, 0]]);
});

test('downloads a Swedish subtitle only when asked', async () => {
  const { cards } = await makeCards();
  const device = makeDevice();
  await device.onInit();
  const download = () => cards.download_subtitle.run({ device });
  await assert.rejects(download(), /Nothing is playing/);
  await device.playMovieByTitle('amelie');
  playing = true;
  await device.poll();
  assert.ok(!calls.some(c => c.params && c.params.window === 'subtitlesearch'), 'not by itself');

  const done = download();
  await assert.rejects(download(), /already running/);
  await done;
  assert.deepStrictEqual(subs.searchedIn, ['Swedish']);
  assert.deepStrictEqual(subs.languages, ['English']);

  const searches = () => calls.filter(c => c.params && c.params.window === 'subtitlesearch').length;
  const chosen = () => calls.filter(c => c.method === 'Player.SetSubtitle').map(c => c.params);
  assert.strictEqual(searches(), 1);
  assert.deepStrictEqual(chosen(), []);
  subs.service = false;
  subs.loaded = [
    { index: 0, language: 'eng' }, { index: 1, language: 'swe', isforced: true },
    { index: 2, language: 'swe', isimpaired: true }, { index: 3, language: 'swe' },
  ];
  await download();
  assert.deepStrictEqual(chosen(), [{ playerid: 1, subtitle: 3, enable: true }], 'the one in the file');
  assert.strictEqual(searches(), 1, 'no search');

  subs.service = true;
  subs.loaded = subs.loaded.slice(0, 2);
  await download();
  assert.strictEqual(searches(), 2, 'a forced one is not enough');
});

test('says why no subtitle was downloaded, and cleans up', async () => {
  const device = makeDevice();
  await device.onInit();
  playing = true;
  subs.service = false;
  await assert.rejects(device.showSwedishSubtitle(), /No subtitle service/);
  subs.service = true;
  for (const results of [[], [['English', 'A']]]) {
    subs.results = results;
    await assert.rejects(device.showSwedishSubtitle(), /No Swedish subtitle/);
    assert.strictEqual(subs.open, false);
    assert.deepStrictEqual(subs.languages, ['English']);
  }

  // A failure after the card has finished is shown on the TV.
  device.homey.setTimeout = callback => setTimeout(callback, 50);
  const logged = [];
  device.error = err => logged.push(err.message);
  await device.showSwedishSubtitle({ wait: 50 });
  await device.subtitleSearch;
  assert.ok(calls.some(c => c.method === 'GUI.ShowNotification' && /No Swedish/.test(c.params.message)));
  assert.deepStrictEqual(logged, ['No Swedish subtitle was found']);

  subs.results = [['Swedish', 'A']];
  subs.works = false;
  device.homey.setTimeout = () => 0;
  await assert.rejects(device.showSwedishSubtitle(), /could not download/);
});

test('tries another subtitle until all have been tried', async () => {
  const { cards } = await makeCards();
  const device = makeDevice();
  await device.onInit();
  const another = () => cards.another_subtitle.run({ device });
  await assert.rejects(another(), /Nothing is playing/);
  playing = true;
  await cards.download_subtitle.run({ device });
  const rows = [subs.row];
  await another();
  rows.push(subs.row);
  await another();
  rows.push(subs.row);
  assert.deepStrictEqual(subs.picked, ['A', 'A', 'C']);
  assert.deepStrictEqual(rows, [0, 1, 3], 'also when two have the same name');
  await assert.rejects(another(), /No other Swedish/);
  await another();
  assert.strictEqual(subs.row, 0, 'starts over');
});

test('turns off subtitles', async () => {
  const { cards } = await makeCards();
  const device = makeDevice();
  await device.onInit();
  await assert.rejects(cards.subtitles_off.run({ device }), /Nothing is playing/);
  playing = true;
  await cards.subtitles_off.run({ device });
  assert.deepStrictEqual(calls.pop().params, { playerid: 1, subtitle: 'off' });
});
