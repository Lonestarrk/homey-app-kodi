'use strict';

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const { execFileSync } = require('child_process');
const crypto = require('crypto');
const http = require('http');
const net = require('net');
const Module = require('module');

// Stand-in for the "homey" module, which only exists on a Homey.
class Base { log() {} error(e) { throw e; } }
const load = Module._load;
Module._load = (name, ...rest) => (name === 'homey' ? { App: Base, Driver: Base, Device: Base } : load(name, ...rest));
const KodiClient = require('../lib/KodiClient');
const adb = require('../lib/AdbClient');
const { START_KODI } = require('../lib/startKodi');
const { nextEpisode, findOne, search } = require('../lib/search');
const { parseEpisodes } = require('../lib/playlists');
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

let server; let settings; let calls; let playing; let page; let pageWorks; let shows; let gone; let emptyDetails; let subs; let nas;
/** The rows Kodi shows for a folder: the one to go up, and its folders. */
const nasRows = () => (nas.shown ? [nas.shown.replace(/[^/]+\/$/, ''), ...nas.folders[nas.shown].map(name => `${nas.shown}${name}/`)] : []);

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
  'Playlist.Clear': () => 'OK',
  'Playlist.Add': () => 'OK',
  'Player.Stop': () => 'OK',
  'Player.Seek': () => 'OK',
  'Player.SetSubtitle': () => 'OK',
  'Input.ExecuteAction': ({ action }) => {
    const rows = nasRows();
    const at = rows.indexOf(nas.selected);
    const last = rows.length - 1;
    const letter = (row = '//') => row.split('/').slice(-2)[0].charAt(0);
    const moves = {
      down: at + nas.columns, up: at - nas.columns, right: at + 1, left: at - 1,
      nextletter: rows.findIndex((row, i) => i > at && letter(row) !== letter(rows[at])),
      prevletter: rows.findIndex(row => letter(row) === letter(rows[Math.max(at - 1, 0)])),
    };
    // Kodi selects a source when it goes up from it, but not a folder inside one.
    if (action === 'parentdir') nas.selected = nas.shown;
    else if (action in moves && !nas.stuck) nas.selected = rows[Math.min(Math.max(moves[action], 0), last)];
    return 'OK';
  },
  'Input.Back': () => {
    if (subs.open) subs.open = false;
    else page = null;
    return 'OK';
  },
  'GUI.GetProperties': () => ({ currentwindow: { id: (subs.open && 10153) || (page ? 12003 : nas.shown ? 10025 : 10000) } }),
  'GUI.ActivateWindow': ({ window, parameters }) => {
    if (parameters && parameters[0].startsWith('smb:')) { [nas.shown] = parameters; [nas.selected] = nasRows(); return 'OK'; }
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
  'Files.GetSources': () => ({ sources: [
    { label: 'Movies', file: 'smb://nas/movies/' }, { label: 'TV/Kids', file: 'smb://nas/kids/' }, { label: 'Add-ons', file: 'addons://sources/video/' },
  ] }),
  'Files.GetDirectory': ({ directory }) => {
    if (!nas.folders[directory]) throw new Error('Invalid params.');
    return { files: [...nas.folders[directory].map(label => ({ label, file: `${directory}${label}/`, filetype: 'directory' })),
      { label: 'a.mkv', file: `${directory}a.mkv`, filetype: 'file' }] };
  },
  'Input.Home': () => { nas.shown = null; return 'OK'; },
  'XBMC.GetInfoLabels': ({ labels }) => {
    if (labels[0] === 'Container.FolderPath') return { [labels[0]]: nas.shown };
    if (labels[0] === 'ListItem.FolderPath') return { [labels[0]]: nas.selected };
    if (labels[0].startsWith('Container.ListItemAbsolute')) {
      return Object.fromEntries(labels.map(label => [label, nasRows()[/\d+/.exec(label)[0]] || '']));
    }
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
  'XBMC.GetInfoBooleans': ({ booleans }) => ({ [booleans[0]]: booleans[0].startsWith('Library.') ? nas.scanning : subs.failed }),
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
  nas = { scanning: false, shown: null, selected: '', stuck: false, columns: 1, folders: { 'smb://nas/movies/': ['4K', 'Old'], 'smb://nas/movies/4K/': ['New'], 'smb://nas/movies/4K/New/': [] } };
  subs = { service: true, works: true, languages: ['English'], results: [['Swedish', 'A'], ['Swedish', 'A'], ['English', 'B'], ['Swedish', 'C']], loaded: [], picked: [] };
  shows = [{ tvshowid: 7, title: 'Breaking Bad', episode: 3, watchedepisodes: 1 }];
});

function makeDevice(triggers = []) {
  const device = new Device();
  device.values = {};
  device.store = {};
  device.homey = {
    __: key => key,
    timeline: [],
    settings: { get: k => device.store[k], set: (k, v) => { device.store[k] = v; } },
    notifications: { createNotification: async n => { device.homey.timeline.push(n.excerpt); } },
    setTimeout: () => 0,
    clearTimeout: () => {},
    flow: { getDeviceTriggerCard: id => ({ trigger: async (d, tokens) => triggers.push([id, tokens]) }) },
  };
  Object.assign(device, {
    getSettings: () => settings,
    getStoreValue: k => device.store[k],
    setStoreValue: async (k, v) => { device.store[k] = JSON.parse(JSON.stringify(v)); },
    registerCapabilityListener: () => {},
    available: true,
    warning: null,
    getAvailable: () => device.available,
    setAvailable: async () => { device.available = true; },
    setUnavailable: async () => { device.available = false; },
    setWarning: async text => { device.warning = text; },
    unsetWarning: async () => { device.warning = null; },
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
  assert.deepStrictEqual(Object.keys(cards).sort(), [...actions.map(a => a.id), 'start_kodi'].sort());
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

test('sets, backs up and restores watch counts', async () => {
  const { cards } = await makeCards();
  const device = makeDevice();
  await device.onInit();
  const changes = () => calls.splice(0).filter(c => c.method === 'VideoLibrary.SetMovieDetails').map(c => c.params);
  const set = (title, count) => cards.set_watch_count.run({ device, title, count });
  const film = (movieid, title, playcount, extra) => ({ movieid, title, year: 2000, playcount, ...extra });
  const backUp = () => cards.back_up_watch_counts.run({ device });
  const restore = () => cards.restore_watch_counts.run({ device });

  await assert.rejects(restore(), /no_backup/);
  assert.deepStrictEqual(await set('Alien', 4), { movie: 'Alien (1979)', before: 1 });
  assert.deepStrictEqual(changes(), [{ movieid: 1, playcount: 4 }]);
  await assert.rejects(set('Alien', -1), /bad_count/);
  await assert.rejects(set('Alien', 1.5), /bad_count/);
  await assert.rejects(set('Dune', 2), /several titles/);

  const last = '2026-01-02 20:00:00';
  movies = [film(1, 'Seen', 5, { lastplayed: last }), film(2, 'Renamed', 3, { uniqueid: { imdb: 'tt2' } }), film(3, 'New', 0)];
  assert.deepStrictEqual(await backUp(), { list: 'Seen (2000) | 5\nRenamed (2000) | 3', count: 2 });

  // Moved and scanned again: new ids, and the counts are gone. One of them has been watched since.
  movies = [film(11, 'Seen', 1), film(12, 'Other name', 0, { uniqueid: { imdb: 'tt2' } }), film(13, 'New', 2),
    film(14, 'Seen', 0, { year: 1950 })];
  assert.strictEqual((await backUp()).count, 3, 'does not lose the old counts');
  changes();
  assert.deepStrictEqual(await restore(), { restored: 2, left: 0 });
  assert.deepStrictEqual(changes().sort((a, b) => a.movieid - b.movieid), [
    { movieid: 11, playcount: 5, lastplayed: last }, { movieid: 12, playcount: 3 },
  ]);

  // A count that is lowered on purpose stays low.
  await set('Other name', 0);
  await set('New', 1);
  movies = [film(12, 'Other name', 0, { uniqueid: { imdb: 'tt2' } }), film(13, 'New', 1)];
  assert.deepStrictEqual(await restore(), { restored: 0, left: 0 });

  // A large library takes several runs.
  movies = Array.from({ length: 12 }, (_, i) => film(i + 1, `Film number ${i}`, 2));
  await backUp();
  movies = movies.map(m => ({ ...m, playcount: 0 }));
  const { now } = Date;
  let time = 0;
  Date.now = () => { time += 60000; return time; };
  try {
    assert.deepStrictEqual(await restore(), { restored: 5, left: 7 });
  } finally {
    Date.now = now;
  }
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

test('browses to a folder and updates only that one', async () => {
  const { cards } = await makeCards();
  const device = makeDevice();
  await device.onInit();
  const find = query => cards.scan_folder.complete.folder(query, { device });
  const names = async query => (await find(query)).map(f => f.name);
  assert.deepStrictEqual(await names(''), ['Movies', 'TV/Kids']);
  assert.deepStrictEqual(await names('kid'), ['TV/Kids']);
  assert.deepStrictEqual(await names('movies/'), ['Movies', 'Movies/4K', 'Movies/Old']);
  assert.deepStrictEqual(await names('movies/4k/n'), ['Movies/4K/New']);
  await assert.rejects(names('tv/kids/'), /Invalid params/, 'the server is off');

  const [folder] = await find('Movies/4');
  assert.strictEqual(folder.description, 'smb://nas/movies/4K/');
  const scans = () => calls.filter(c => c.method === 'VideoLibrary.Scan' || (c.params || {}).action === 'scanitem').map(c => c.params);
  const scan = (how, f = folder) => cards.scan_folder.run({ device, folder: f, how });
  await scan('background');
  assert.deepStrictEqual(scans(), [{ directory: 'smb://nas/movies/4K/', showdialogs: false }]);

  calls = [];
  await assert.rejects(scan('background', { trail: ['Movies', 'Gone'] }), /folder_not_found/);
  await assert.rejects(scan('background', { trail: ['TV/Kids'] }), /folder_not_found/);
  nas.scanning = true;
  await assert.rejects(scan('background'), /is_scanning/);
  await assert.rejects(cards.scan_library.run({ device }), /is_scanning/);
  assert.deepStrictEqual(scans(), []);
});

test('tells whether Kodi started to update a folder', async t => {
  const { cards } = await makeCards();
  const device = makeDevice();
  await device.onInit();
  const sockets = new Set();
  const events = net.createServer(socket => { sockets.add(socket); socket.on('error', () => {}); });
  await new Promise(resolve => { events.listen(0, '127.0.0.1', resolve); });
  t.after(() => { sockets.forEach(socket => socket.destroy()); events.close(); });
  const scan = () => cards.scan_folder.run({ device, folder: { trail: ['Movies', '4K'] }, how: 'background' });

  device.kodi.eventPort = events.address().port;
  await assert.rejects(scan(), /scan_not_started/);

  const { scanLibrary } = device.kodi;
  device.kodi.scanLibrary = async directory => {
    await scanLibrary.call(device.kodi, directory);
    // Kodi's events can arrive in pieces.
    sockets.forEach(socket => socket.write('{"jsonrpc":"2.0","method":"VideoLibrary.OnSc'));
    setTimeout(() => sockets.forEach(socket => socket.write('anStarted"}')), 50);
  };
  assert.deepStrictEqual(await scan(), { result: 'scan_started' });
  device.kodi.scanLibrary = scanLibrary;

  device.kodi.eventPort = 1; // closed
  assert.deepStrictEqual(await scan(), { result: 'scan_unknown' });
  device.kodi.scanLibrary = async () => { nas.scanning = true; };
  assert.deepStrictEqual(await scan(), { result: 'scan_started' });
});

test('updates an excluded folder on the screen, but only if it is the one selected', async () => {
  const { cards } = await makeCards();
  const device = makeDevice();
  await device.onInit();
  const scan = (trail = ['Movies', '4K']) => cards.scan_folder.run({ device, folder: { trail }, how: 'screen' });
  const actions = () => calls.filter(c => c.method === 'Input.ExecuteAction').map(c => c.params.action);
  await scan();
  assert.strictEqual(actions().pop(), 'scanitem');
  assert.strictEqual(nas.selected, 'smb://nas/movies/4K/');
  assert.strictEqual(calls.filter(c => c.method.startsWith('Input.')).pop().method, 'Input.Home');
  assert.ok(!calls.some(c => c.method === 'VideoLibrary.Scan'));

  calls = [];
  await scan(['Movies']);
  assert.deepStrictEqual(actions(), ['parentdir', 'scanitem'], 'a source');

  // Many folders, in a list and in a view with columns.
  nas.folders['smb://nas/movies/'] = [...Array(300).keys()].map(n => `${'ABCDEF'[Math.floor(n / 50)]}${n}`);
  for (const [columns, name] of [[1, 'C120'], [7, 'C120'], [7, 'F299'], [7, 'A0']]) {
    nas.columns = columns;
    nas.folders[`smb://nas/movies/${name}/`] = [];
    await scan(['Movies', name]);
    assert.strictEqual(nas.selected, `smb://nas/movies/${name}/`);
    assert.strictEqual(actions().pop(), 'scanitem');
  }

  calls = [];
  nas.stuck = true;
  await assert.rejects(scan(['Movies', 'C120']), /folder_not_shown/);
  assert.ok(!actions().includes('scanitem'));

  calls = [];
  playing = true;
  await assert.rejects(scan(), /is_playing_scan/);
  assert.deepStrictEqual(actions(), []);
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

test('reads lists of episodes', () => {
  const lib = [[1, 1], [1, 2], [1, 3], [2, 1], [2, 2], [3, 1]].map(([season, episode]) => ({ season, episode }));
  const read = text => parseEpisodes(text, lib).join(' ');
  assert.strictEqual(read('1x10, 1x13-16, 18; S02E01'), '1x10 1x13 1x14 1x15 1x16 1x18 2x01');
  assert.strictEqual(read('1x2 – 2x1, s3'), '1x02 1x03 2x01 3x01');
  assert.strictEqual(read('s01e01-e02 1x01'), '1x01 1x02');
  assert.strictEqual(read('2x1\n1x1'), '2x01 1x01');
  for (const bad of ['', 'ten', '5', '1x5-2', '1x1-9999', '2x1-1x1', 's9']) assert.throws(() => read(bad), Error, bad);
});

test('saves several playlists, and goes on where each was left', async () => {
  const { cards } = await makeCards();
  const device = makeDevice();
  await device.onInit();
  const all = [1, 2, 3, 4].map(n => ({ episodeid: 20 + n, title: `E${n}`, season: 1, episode: n, playcount: 1 }));
  const { 'VideoLibrary.GetEpisodes': getEpisodes, 'Player.GetItem': getItem } = replies;
  replies['VideoLibrary.GetEpisodes'] = () => ({ episodes: all.slice() });
  const save = (name, list) => cards.save_playlist.run({ device, name, show: 'breaking bad', episodes: list });
  const play = (name, start = 'continue') => cards.play_playlist.run({ device, name, start });
  const added = () => calls.filter(c => c.method === 'Playlist.Add').pop().params.item.map(i => i.episodeid);
  const watch = (episode, position) => device.followPlaylist({
    episode: { show: 'Breaking Bad', season: 1, episode }, position, duration: 100,
  });
  try {
    await assert.rejects(play('Best'), /no_playlists/);
    assert.deepStrictEqual(await save('Best', '1x1, 1x3-5'), { count: 4, missing: '1x05' });
    await save('Other', '1x2, 1x4');
    await assert.rejects(save(' ', '1x1'), /no_playlist_name/);
    await assert.rejects(save('None', '7x1'), /no_playlist_episodes/);

    // Everything is watched already, so it starts from the top.
    assert.deepStrictEqual(await play('best'), { episode: 'Breaking Bad 1x01 E1' });
    assert.deepStrictEqual(added(), [21, 23, 24]);
    assert.deepStrictEqual(opened().pop(), { item: { playlistid: 1, position: 0 } });
    await watch(1, 95);
    await watch(3, 40);
    await watch(2, 40); // not in the list
    all[2].resume = { position: 40 };
    playing = true;
    replies['Player.GetItem'] = () => ({ item: { id: 23, type: 'episode', showtitle: 'Breaking Bad', season: 1, episode: 3 } });
    await play('Best');
    await device.resuming;
    assert.strictEqual(opened().pop().item.position, 1);
    assert.deepStrictEqual(calls.filter(c => c.method === 'Player.Seek').pop().params.value.time,
      { hours: 0, minutes: 0, seconds: 40, milliseconds: 0 });

    await play('Other');
    assert.deepStrictEqual(added(), [22, 24]);
    await watch(4, 95);
    assert.strictEqual((await cards.list_playlists.run({ device })).list,
      'Best | Breaking Bad | 1x01, 1x03, 1x04, 1x05 | 1x03\nOther | Breaking Bad | 1x02, 1x04 | ');
    await play('Other'); // finished, so it starts over
    assert.strictEqual(opened().pop().item.position, 0);

    await save('best', '1x3, 1x4, 1x5'); // keeps the place
    await play('Best');
    await device.resuming;
    assert.strictEqual(opened().pop().item.position, 0);
    await watch(4, 95);
    await assert.rejects(play('Best'), /rest_missing/);
    await play('Best', 'beginning');
    await device.poll();
    assert.strictEqual(device.store.playlists.find(p => p.name === 'best').next, '1x03');

    await cards.delete_playlist.run({ device, name: 'Other' });
    assert.strictEqual((await cards.list_playlists.run({ device })).count, 1);
    await assert.rejects(play('Zzz'), /playlist_not_found: best/);
  } finally {
    Object.assign(replies, { 'VideoLibrary.GetEpisodes': getEpisodes, 'Player.GetItem': getItem });
  }
});

test('a new playlist starts after the last watched episode in it', async () => {
  const device = makeDevice();
  await device.onInit();
  replies['VideoLibrary.GetEpisodes'] = () => ({ episodes: episodes.slice() });
  await device.savePlaylist('New', 'Breaking Bad', '1x1-2');
  await device.playPlaylist('New');
  assert.strictEqual(opened()[0].item.position, 1);
});

/** Android's side of ADB, which checks the key as the real one does. */
const makeAndroid = async ({ approved, output = 'Starting: Intent\nKODI_STARTED\n', approves = true }) => {
  const seen = { commands: [], asked: 0, connections: 0 };
  const word = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); return b; };
  const code = name => Buffer.from(name).readUInt32LE(0);
  const token = crypto.randomBytes(20);
  const sockets = [];
  const android = net.createServer(socket => {
    seen.connections += 1;
    sockets.push(socket);
    const send = (name, a, b, data = Buffer.alloc(0)) => {
      const bytes = Buffer.concat([word(code(name)), word(a), word(b), word(data.length), word(0), word(~code(name)), data]);
      socket.write(bytes.subarray(0, 10)); // in pieces, as on a network
      setTimeout(() => socket.destroyed || socket.write(bytes.subarray(10)), 2);
    };
    socket.on('error', () => {});
    let buffer = Buffer.alloc(0);
    socket.on('data', chunk => {
      buffer = Buffer.concat([buffer, chunk]);
      while (buffer.length >= 24 && buffer.length >= 24 + buffer.readUInt32LE(12)) {
        const name = buffer.toString('latin1', 0, 4);
        const arg0 = buffer.readUInt32LE(4);
        const data = buffer.subarray(24, 24 + buffer.readUInt32LE(12));
        assert.strictEqual(buffer.readUInt32LE(16), data.reduce((x, y) => x + y, 0));
        buffer = buffer.subarray(24 + data.length);
        if (name === 'CNXN') send('AUTH', 1, 0, token);
        if (name === 'AUTH' && arg0 === 2) {
          const plain = approved && crypto.publicDecrypt(approved, data);
          if (plain && plain.subarray(-20).equals(token)) send('CNXN', 0x01000000, 4096, Buffer.from('device::\0'));
          else send('AUTH', 1, 0, token);
        }
        if (name === 'AUTH' && arg0 === 3) {
          seen.asked += 1;
          if (approves) send('CNXN', 0x01000000, 4096, Buffer.from('device::\0'));
        }
        if (name === 'OPEN') {
          seen.commands.push(data.toString());
          send('OKAY', 9, 1);
          setTimeout(() => send('WRTE', 9, 1, Buffer.from(output)), 10);
        }
        if (name === 'OKAY') send('CLSE', 9, 1);
      }
    });
  });
  await new Promise(resolve => android.listen(0, '127.0.0.1', resolve));
  return { seen, port: android.address().port, close: () => android.close(), drop: () => sockets.forEach(s => s.destroy()) };
};

const makeStarter = async android => {
  const { driver, cards } = await makeCards();
  const device = makeDevice();
  await device.onInit();
  Object.assign(device, { adbPort: android.port, getData: () => ({ id: 'a' }), getName: () => 'Kodi', getAvailable: () => false });
  driver.getDevices = () => [device];
  const [kodi] = await cards.start_kodi.complete.kodi('ko');
  return { device, run: () => cards.start_kodi.run({ kodi }), cards };
};

test('a closed Kodi is a warning, and the cards say what to do', async () => {
  const { cards } = await makeCards();
  const device = makeDevice();
  await device.onInit();
  const open = settings;
  const play = () => cards.play_movie_by_title.run({ device, title: 'Alien' });
  await device.poll();
  device.values.speaker_playing = true;

  const free = net.createServer();
  await new Promise(resolve => free.listen(0, '127.0.0.1', resolve));
  const { port } = free.address();
  await new Promise(resolve => free.close(resolve));
  settings = { ...open, port };
  try {
    device.connect(settings);
    await assert.rejects(play(), /^Error: kodi_closed$/); // before the device has noticed
    await device.poll();
    assert.strictEqual(device.warning, 'kodi_closed');
    assert.strictEqual(device.available, true);
    assert.strictEqual(device.values.speaker_playing, true);
    await assert.rejects(play(), /^Error: kodi_closed$/);
    await device.poll();
    await device.poll();
    assert.strictEqual(device.values.speaker_playing, false);

    // Kodi is open again, and the card works before the next poll.
    settings = open;
    device.connect(settings);
    await play();
    assert.strictEqual(opened().length, 1);
    await device.poll();
    assert.strictEqual(device.warning, null);

    settings = { ...open, password: 'wrong' };
    device.connect(settings);
    await device.poll();
    assert.strictEqual(device.available, false);
    assert.strictEqual(device.warning, null);
  } finally {
    settings = open;
  }
});

test('starts Kodi with an approved key, although the device is unavailable', async () => {
  const key = await adb.generateKey();
  const android = await makeAndroid({ approved: crypto.createPublicKey(key) });
  const { device, run, cards } = await makeStarter(android);
  device.store.adb_key = key;
  await run();
  assert.strictEqual(android.seen.asked, 0);
  assert.match(android.seen.commands[0], /^shell:input keyevent KEYCODE_WAKEUP;.*am start .*org\.xbmc\.kodi\/\.Splash/);
  assert.ok(!calls.some(c => c.method === 'Input.ExecuteAction'));
  await assert.rejects(cards.start_kodi.run({ kodi: { id: 'gone' } }), /no_device/);
  android.close();
});

test('asks for approval once, and keeps the key', async () => {
  const android = await makeAndroid({ output: 'KODI_OPEN\n' });
  const { device, run } = await makeStarter(android);
  await run();
  assert.strictEqual(android.seen.asked, 1);
  assert.match(device.store.adb_key, /BEGIN PRIVATE KEY/);
  const key = device.store.adb_key;
  await run();
  assert.strictEqual(device.store.adb_key, key);
  assert.deepStrictEqual(calls.filter(c => c.method === 'Input.ExecuteAction').map(c => c.params.action), ['noop', 'noop']);
  android.close();
});

test('says what is wrong when Kodi cannot be started', async () => {
  const failing = await makeAndroid({ output: 'Error type 3\nKODI_MISSING\n' });
  await assert.rejects((await makeStarter(failing)).run(), /kodi_not_started \(Error type 3\)/);
  failing.close();
  await assert.rejects((await makeStarter(failing)).run(), /adb_unreachable/);

  // Nobody has answered on the TV yet: the card gives up, and a second run waits for the same question.
  const waiting = await makeAndroid({ approves: false });
  const { device } = await makeStarter(waiting);
  device.store.adb_key = await adb.generateKey();
  device.homey.setTimeout = setTimeout;
  device.homey.clearTimeout = clearTimeout;
  await assert.rejects(device.startKodi(300), /adb_approve/);
  await assert.rejects(device.startKodi(50), /adb_approve/);
  assert.strictEqual(waiting.seen.connections, 1);
  await device.onUninit();
  waiting.drop();
  waiting.close();
});

test('believes what is on the screen, not that Android says it started Kodi', () => {
  // The commands of Android, where Kodi comes to the front after the given one.
  const run = works => execFileSync('sh', ['-c', `
    f=$(mktemp); echo com.android.tv.settings/.Main > $f; [ ${works} = open ] && echo org.xbmc.kodi/.Main > $f
    input() { :; }; sleep() { :; }
    dumpsys() { echo "  mResumedActivity: ActivityRecord{1 u0 $(cat $f) t5}"; }
    am() { echo Starting; [ ${works} = am ] && echo org.xbmc.kodi/.Splash > $f; }
    monkey() { echo Events; [ ${works} = monkey ] && echo org.xbmc.kodi/.Splash > $f; }
    ${START_KODI}`]).toString().trim().split('\n');
  assert.deepStrictEqual(run('open'), ['KODI_OPEN']);
  assert.deepStrictEqual(run('am'), ['Starting', 'KODI_STARTED']);
  assert.deepStrictEqual(run('monkey'), ['Starting', 'Events', 'KODI_STARTED']);
  const failed = run('none');
  assert.strictEqual(failed.pop(), 'KODI_MISSING');
  assert.match(failed.pop(), /com\.android\.tv\.settings/);
});
