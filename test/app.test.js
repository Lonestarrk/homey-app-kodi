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
const { nextEpisode } = require('../lib/search');
const Device = require('../drivers/kodi/device');
const Driver = require('../drivers/kodi/driver');

const movies = [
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

let server; let settings; let calls; let playing;
const replies = {
  'JSONRPC.Ping': () => 'pong',
  'VideoLibrary.GetMovies': () => ({ movies }),
  'VideoLibrary.GetTVShows': () => ({ tvshows: [{ tvshowid: 7, title: 'Show', episode: 3, watchedepisodes: 1 }] }),
  'VideoLibrary.GetEpisodes': () => ({ episodes: episodes.slice() }),
  'Player.Open': () => 'OK',
  'Player.Stop': () => 'OK',
  'Player.GetActivePlayers': () => (playing ? [{ playerid: 1, type: 'video' }] : []),
  'Application.GetProperties': () => ({ volume: 40, muted: false }),
  'Player.GetItem': () => ({ item: { id: 1, type: 'movie', title: 'Alien', year: 1979 } }),
  'Player.GetProperties': () => ({ speed: 1, time: { hours: 0, minutes: 1, seconds: 5 }, totaltime: { hours: 1, minutes: 57, seconds: 0 } }),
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
      res.end(JSON.stringify(reply ? { id, result: reply() } : { id, error: { message: 'Method not found.' } }));
    });
    return undefined;
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  settings = { host: '127.0.0.1', port: server.address().port, username: 'kodi', password: 's3cret' };
});
after(() => server.close());
beforeEach(() => { calls = []; playing = false; });

function makeDevice(triggers = []) {
  const device = new Device();
  device.values = {};
  device.homey = {
    __: key => key,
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
  assert.deepStrictEqual(triggers, [['playback_started', { title: 'Alien' }], ['playback_stopped', undefined]]);
});

test('pairing checks the connection', async () => {
  const { driver } = await makeCards();
  let connect;
  await driver.onPair({ setHandler: (name, fn) => { connect = fn; } });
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
