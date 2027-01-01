'use strict';

const http = require('http');
const net = require('net');
const { setTimeout: sleep } = require('timers/promises');
const { width } = require('./copies');
const { samePath } = require('./folders');

const SUBTITLE_SEARCH = 10153;
const TOAST = 'Window.IsVisible(10107)';
const INFO_PAGE = 12003; // Kodi's id for the video information window.

const VIDEOS = 10025; // Kodi's id for the window that lists videos and their folders.
const VIDEO_PLAYLIST = 1;
const EVENT_PORT = 9090; // Fixed in Kodi, unless changed in advancedsettings.xml.

const toTime = seconds => ({
  hours: Math.floor(seconds / 3600), minutes: Math.floor(seconds / 60) % 60, seconds: Math.floor(seconds) % 60, milliseconds: 0,
});
const toSeconds = t => (t ? t.hours * 3600 + t.minutes * 60 + t.seconds : 0);

/** An error that means that nothing answered, as when Kodi is closed. */
const unreachable = message => Object.assign(new Error(message), { unreachable: true });

/** Minimal client for Kodi's JSON-RPC API over HTTP. */
class KodiClient {

  constructor({ host, port = 8080, username = '', password = '', timeout = 8000, eventPort = EVENT_PORT }) {
    this.host = host;
    this.port = Number(port);
    this.username = username || '';
    this.password = password || '';
    this.timeout = timeout;
    this.eventPort = eventPort;
    this.id = 0;
  }

  call(method, params = {}) {
    const body = JSON.stringify({ jsonrpc: '2.0', id: ++this.id, method, params });
    const headers = {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(body),
    };
    if (this.username || this.password) {
      headers.Authorization = `Basic ${Buffer.from(`${this.username}:${this.password}`).toString('base64')}`;
    }

    return new Promise((resolve, reject) => {
      const req = http.request({
        host: this.host, port: this.port, path: '/jsonrpc', method: 'POST', headers,
      }, res => {
        const chunks = [];
        res.on('data', chunk => chunks.push(chunk));
        res.on('error', reject);
        res.on('end', () => {
          if (res.statusCode === 401) return reject(new Error('Kodi rejected the username or password'));
          if (res.statusCode !== 200) return reject(new Error(`Kodi answered with HTTP ${res.statusCode}`));
          let reply;
          try {
            reply = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          } catch (err) {
            return reject(new Error('Kodi sent an answer that is not valid JSON'));
          }
          if (reply.error) return reject(new Error(`Kodi: ${reply.error.message} (${method})`));
          return resolve(reply.result);
        });
      });
      // A hard deadline: a socket timeout alone never fires on a slow trickle.
      const timer = setTimeout(() => req.destroy(unreachable(`Nothing answered in time at ${this.host}. Is Kodi running, and is the IP address right?`)), this.timeout);
      req.on('close', () => clearTimeout(timer));
      req.on('error', err => {
        if (err.code === 'ECONNREFUSED') {
          return reject(unreachable('Kodi refused the connection. Is control via HTTP turned on, and is the port right?'));
        }
        if (['EHOSTUNREACH', 'ENETUNREACH', 'EHOSTDOWN', 'ENOTFOUND', 'EAI_AGAIN'].includes(err.code)) {
          return reject(unreachable(`Nothing answers at ${this.host}. Check the IP address`));
        }
        return reject(err);
      });
      req.end(body);
    });
  }

  ping() {
    return this.call('JSONRPC.Ping');
  }

  async getMovies() {
    const result = await this.call('VideoLibrary.GetMovies', {
      properties: ['title', 'originaltitle', 'year', 'genre', 'director', 'runtime', 'playcount', 'lastplayed', 'dateadded', 'resume',
        'rating', 'ratings', 'uniqueid', 'file'],
      sort: { method: 'title', order: 'ascending', ignorearticle: true },
    });
    return result.movies || [];
  }

  async getShows() {
    const result = await this.call('VideoLibrary.GetTVShows', {
      properties: ['title', 'originaltitle', 'year', 'genre', 'episode', 'watchedepisodes'],
      sort: { method: 'title', order: 'ascending', ignorearticle: true },
    });
    return result.tvshows || [];
  }

  async getEpisodes(tvshowid) {
    const result = await this.call('VideoLibrary.GetEpisodes', {
      tvshowid: Number(tvshowid),
      properties: ['title', 'season', 'episode', 'playcount', 'resume'],
      sort: { method: 'episode', order: 'ascending' },
    });
    return (result.episodes || []).sort((a, b) => a.season - b.season || a.episode - b.episode);
  }

  async getRecentEpisodes(max) {
    const result = await this.call('VideoLibrary.GetRecentlyAddedEpisodes', {
      properties: ['title', 'showtitle', 'season', 'episode'], limits: { start: 0, end: max },
    });
    return result.episodes || [];
  }

  async setPlaycount(movieids, playcount, lastplayed) {
    const details = lastplayed ? { playcount, lastplayed } : { playcount };
    for (const movieid of movieids) await this.call('VideoLibrary.SetMovieDetails', { movieid, ...details });
  }

  /**
   * Looks for new files, in the whole library or in one folder. Without dialogs, Kodi does it in the background and
   * answers at once. Folders that are excluded from library updates are skipped without an error, even when asked for.
   */
  scanLibrary(directory) {
    return this.call('VideoLibrary.Scan', { ...(directory ? { directory } : {}), showdialogs: false });
  }

  async isScanning() {
    const flag = 'Library.IsScanningVideo';
    return Boolean((await this.call('XBMC.GetInfoBooleans', { booleans: [flag] }))[flag]);
  }

  /**
   * Runs `start` and tells whether Kodi began to update the library: true, false, or null if that is not known. An
   * update can be over in a few milliseconds, so only Kodi's own event is proof that none began.
   */
  async seesScan(start, wait = 2000) {
    let seen = false;
    let done = false;
    let listening = false;
    let text = '';
    const socket = net.connect(this.eventPort, this.host);
    socket.setEncoding('utf8');
    socket.on('data', data => {
      text = (text + data).slice(-4000);
      if (text.includes('VideoLibrary.OnScanStarted')) seen = true;
    });
    socket.on('close', () => { listening = false; });
    try {
      await Promise.race([
        new Promise(resolve => {
          socket.on('connect', () => { listening = true; resolve(); });
          socket.on('error', resolve);
        }),
        sleep(1000),
      ]);
      const poll = async () => {
        while (!seen && !done) {
          if (await this.isScanning().catch(() => false)) seen = true;
          await sleep(50);
        }
      };
      poll();
      await start();
      for (const end = Date.now() + wait; !seen && Date.now() < end;) await sleep(50);
      if (seen) return true;
      return listening ? false : null;
    } finally {
      done = true;
      socket.destroy();
    }
  }

  /** The folders in a folder, or Kodi's video sources. */
  async getFolders(directory) {
    if (directory) {
      const { files } = await this.call('Files.GetDirectory', { directory, media: 'files' });
      return (files || []).filter(f => f.filetype === 'directory');
    }
    const { sources } = await this.call('Files.GetSources', { media: 'video' });
    return (sources || []).filter(s => !/^(addons|plugin|pvr|upnp):/i.test(s.file));
  }

  async getLabels(labels) {
    const info = await this.call('XBMC.GetInfoLabels', { labels });
    return labels.map(label => info[label]);
  }

  /** Waits until Kodi shows this folder in the label. */
  async showsFolder(label, directory, polls) {
    for (let i = 0; i < polls; i++) {
      await sleep(250);
      if (samePath((await this.getLabels([label]))[0], directory)) return true;
    }
    return false;
  }

  openFolder(directory) {
    return this.call('GUI.ActivateWindow', { window: 'videos', parameters: [directory] });
  }

  /** Going up from a source selects it. For a folder inside one, Kodi only does that if its address is in lower case. */
  async selectSource(directory) {
    await this.openFolder(directory);
    if (!await this.showsFolder('Container.FolderPath', directory, 14)) return false;
    await this.call('Input.ExecuteAction', { action: 'parentdir' });
    return this.showsFolder('ListItem.FolderPath', directory, 10);
  }

  /** Moves to a folder in the list, whatever view the skin has. */
  async selectFolder(directory, parent) {
    await this.openFolder(parent);
    if (!await this.showsFolder('Container.FolderPath', parent, 14)) return false;
    const rows = [];
    for (let empty = false; !empty && rows.length < 5000;) {
      const labels = [...Array(250).keys()].map(n => `Container.ListItemAbsolute(${rows.length + n}).FolderPath`);
      const found = (await this.getLabels(labels)).filter(Boolean);
      rows.push(...found);
      empty = found.length < labels.length;
    }
    const target = rows.findIndex(row => samePath(row, directory));
    if (target < 0) return false;
    const position = async () => rows.indexOf((await this.getLabels(['ListItem.FolderPath']))[0]);
    // Returns the new position, once the screen has followed.
    const press = async (action, times = 1) => {
      for (let i = 0; i < times; i++) await this.call('Input.ExecuteAction', { action });
      await sleep(100);
      return position();
    };

    let at = await position();
    // Letter by letter while it brings the selection closer, and then row by row.
    for (let i = 0; i < 40 && at !== target; i++) {
      const next = await press(at < target ? 'nextletter' : 'prevletter');
      const closer = Math.abs(target - next) < Math.abs(target - at);
      at = next;
      if (!closer) break;
    }
    for (let i = 0; i < 12 && at !== target; i++) {
      const next = await press(at < target ? 'down' : 'up');
      const step = Math.abs(next - at);
      const left = Math.abs(target - next);
      // In a view with columns, down moves a whole row.
      if (step && left >= step) at = await press(next < target ? 'down' : 'up', Math.floor(left / step));
      else if (left) at = await press(next < target ? 'right' : 'left', step ? left : 1);
      else at = next;
    }
    return this.showsFolder('ListItem.FolderPath', directory, 2);
  }

  /**
   * Scans a folder the way Kodi's own menu does, which includes excluded folders. That only works for the folder that is
   * selected on the screen. `parent` is the folder it is in, or null for a source. Returns false, without scanning, if the
   * folder could not be selected.
   */
  async scanOnScreen(directory, parent) {
    await this.closeInfoPage();
    if (!await (parent ? this.selectFolder(directory, parent) : this.selectSource(directory))) return false;
    const { currentwindow } = await this.call('GUI.GetProperties', { properties: ['currentwindow'] });
    if (currentwindow.id !== VIDEOS) return false;
    await this.call('Input.ExecuteAction', { action: 'scanitem' });
    await this.call('Input.Home');
    return true;
  }

  /** Removes entries whose files are gone. */
  cleanLibrary() {
    return this.call('VideoLibrary.Clean', { showdialogs: false });
  }

  /** Shows a short text on top of whatever is on the screen. */
  async notify(title, message, { image, seconds = 5 } = {}) {
    await this.call('GUI.ShowNotification', {
      title, message, displaytime: seconds * 1000, ...(image ? { image } : {}),
    });
  }

  /** For a missing file Kodi answers with an error, or with an empty name and no size. */
  async fileExists(file) {
    try {
      const { filedetails } = await this.call('Files.GetFileDetails', { file, media: 'files', properties: ['size'] });
      return Boolean(filedetails.label || filedetails.size);
    } catch (err) {
      return false;
    }
  }

  /** The id of the copy with the highest resolution whose file exists. */
  async bestCopy(movieids) {
    if (movieids.length < 2) return movieids[0];
    const copies = (await Promise.all(movieids.map(movieid => (
      this.call('VideoLibrary.GetMovieDetails', { movieid, properties: ['file', 'streamdetails'] })
        .then(result => result.moviedetails, () => null)
    )))).filter(Boolean).sort((a, b) => width(b) - width(a) || b.movieid - a.movieid);
    for (const { file, movieid } of copies) {
      if (await this.fileExists(file)) return movieid;
    }
    return copies.length ? copies[0].movieid : movieids[0];
  }

  async getPoster(movieid) {
    const { moviedetails } = await this.call('VideoLibrary.GetMovieDetails', { movieid, properties: ['art'] });
    return (moviedetails.art || {}).poster;
  }

  async isInfoPageOpen() {
    const { currentwindow } = await this.call('GUI.GetProperties', { properties: ['currentwindow'] });
    return currentwindow.id === INFO_PAGE;
  }

  /** An open information page stays on top of whatever is played or shown next. */
  async closeInfoPage() {
    if (!await this.isInfoPageOpen()) return;
    await this.call('Input.Back');
    await sleep(500);
  }

  /** Opens a movie's information page. Returns false if it did not come up. */
  async openInfoPage(movieid) {
    await this.closeInfoPage();
    await this.call('GUI.ActivateWindow', {
      window: 'videos', parameters: [`videodb://movies/titles/${movieid}?showinfo=true`, 'return'],
    });
    for (let i = 0; i < 10; i++) {
      await sleep(250);
      if (await this.isInfoPageOpen()) return true;
    }
    return false;
  }

  async open(item, resume) {
    this.start = {};
    await this.closeInfoPage();
    return this.call('Player.Open', { item, options: { resume } });
  }

  playMovie(movieid, resume = true) {
    return this.open({ movieid: Number(movieid) }, resume);
  }

  playEpisode(episodeid, resume = true) {
    return this.open({ episodeid: Number(episodeid) }, resume);
  }

  /** Replaces Kodi's video queue with these episodes, and plays from the given position in it. */
  async playEpisodes(episodeids, position = 0) {
    this.start = {};
    await this.closeInfoPage();
    await this.call('Playlist.Clear', { playlistid: VIDEO_PLAYLIST });
    await this.call('Playlist.Add', { playlistid: VIDEO_PLAYLIST, item: episodeids.map(episodeid => ({ episodeid })) });
    await this.call('Player.Open', { item: { playlistid: VIDEO_PLAYLIST, position } });
  }

  /** Kodi ignores the resume option for a queue, so this waits for the episode to start and goes to the time itself. */
  async resumeEpisode(episodeid, seconds) {
    const start = this.start;
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      if (this.start !== start) return; // something else was started meanwhile
      const player = await this.getActivePlayer();
      if (player) {
        const { playerid } = player;
        const { item } = await this.call('Player.GetItem', { playerid });
        const { totaltime } = await this.call('Player.GetProperties', { playerid, properties: ['totaltime'] });
        if (item.type === 'episode' && item.id === episodeid && toSeconds(totaltime) > seconds) {
          await this.call('Player.Seek', { playerid, value: { time: toTime(seconds) } });
          return;
        }
      }
    }
  }

  async getActivePlayer() {
    const players = await this.call('Player.GetActivePlayers');
    return players.find(p => p.type === 'video') || players[0] || null;
  }

  /** Runs a player method on the active player, or fails if nothing is playing. */
  async control(method, params = {}) {
    const player = await this.getActivePlayer();
    if (!player) throw new Error('Nothing is playing in Kodi');
    return this.call(method, { playerid: player.playerid, ...params });
  }

  /** Goes to the next or previous chapter, or takes a big step if the video has no chapters. */
  async skipChapter(forward) {
    if (!await this.getActivePlayer()) throw new Error('Nothing is playing in Kodi');
    return this.call('Input.ExecuteAction', { action: forward ? 'chapterorbigstepforward' : 'chapterorbigstepback' });
  }

  /** Skips forward, or back if the number is negative. Never past the end, which would stop the video. */
  async skip(seconds) {
    const player = await this.getActivePlayer();
    if (!player) throw new Error('Nothing is playing in Kodi');
    const { playerid } = player;
    const { time, totaltime } = await this.call('Player.GetProperties', { playerid, properties: ['time', 'totaltime'] });
    const target = Math.max(0, toSeconds(time) + seconds);
    if (target >= toSeconds(totaltime)) throw new Error('There is not that much left to skip');
    await this.call('Player.Seek', { playerid, value: { time: toTime(target) } });
  }

  /** Turns on the Swedish subtitle of what is playing, or else downloads one. */
  async showSwedishSubtitle() {
    const player = await this.getActivePlayer();
    if (!player) throw new Error('Nothing is playing in Kodi');
    const { playerid } = player;
    const { subtitles } = await this.call('Player.GetProperties', { playerid, properties: ['subtitles'] });
    // Forced subtitles cover only some lines.
    const swedish = subtitles.filter(s => s.language === 'swe' && !s.isforced);
    const existing = swedish.find(s => !s.isimpaired) || swedish[0];
    if (!existing) return this.downloadSwedishSubtitle();
    return this.call('Player.SetSubtitle', { playerid, subtitle: existing.index, enable: true });
  }

  /**
   * Downloads the first Swedish subtitle that has not been tried for what is playing, through Kodi's own search.
   * Kodi can only search in its window, so it is shown on the TV meanwhile.
   */
  async downloadSwedishSubtitle() {
    const player = await this.getActivePlayer();
    if (!player) throw new Error('Nothing is playing in Kodi');
    const { item } = await this.call('Player.GetItem', { playerid: player.playerid, properties: ['file'] });
    if (!this.tried || this.tried.file !== item.file) this.tried = { file: item.file, subtitles: new Set() };

    const { addons } = await this.call('Addons.GetAddons', { type: 'xbmc.subtitle.module', enabled: true });
    if (!addons || !addons.length) throw new Error('No subtitle service is installed in Kodi');

    const setting = 'subtitles.languages';
    const { value: languages } = await this.call('Settings.GetSettingValue', { setting });
    await this.call('Settings.SetSettingValue', { setting, value: ['Swedish'] });
    try {
      await this.call('GUI.ActivateWindow', { window: 'subtitlesearch' });
      await this.pickSubtitle(await this.waitForSubtitles());
    } finally {
      await this.call('Settings.SetSettingValue', { setting, value: languages });
      if (await this.isSubtitleSearchOpen()) await this.call('Input.Back');
    }
  }

  async isSubtitleSearchOpen() {
    const { currentwindow } = await this.call('GUI.GetProperties', { properties: ['currentwindow'] });
    return currentwindow.id === SUBTITLE_SEARCH;
  }

  /** Waits for the search, and returns how many results there are. */
  async waitForSubtitles() {
    const COUNT = 'Container(120).NumItems';
    const FOCUS = 'System.CurrentControlID';
    const STATUS = 'Control.GetLabel(140)';
    let searching; // the status text during the search, in Kodi's language
    let opened = false;
    let empty = 0;
    for (let i = 0; i < 60 && empty < 3; i++) {
      await sleep(500);
      const open = await this.isSubtitleSearchOpen();
      if (opened && !open) throw new Error('The subtitle search was closed');
      opened = open;
      if (open) {
        const info = await this.call('XBMC.GetInfoLabels', { labels: [COUNT, FOCUS, STATUS] });
        searching = searching || info[STATUS];
        if (Number(info[COUNT]) > 0) {
          if (info[FOCUS] === '120') return Number(info[COUNT]);
        } else if (info[STATUS] !== searching) {
          empty += 1;
        }
      }
    }
    throw new Error('No Swedish subtitle was found');
  }

  /** Chooses the first Swedish result that has not been tried, and waits for it. */
  async pickSubtitle(count) {
    const label = (n, name) => `Container(120).ListItemAbsolute(${n}).${name}`;
    const rows = [...Array(Math.min(count, 50)).keys()];
    const info = await this.call('XBMC.GetInfoLabels', {
      labels: rows.flatMap(n => [label(n, 'Label'), label(n, 'Label2')]),
    });
    // Several results can have the same release name, so their order tells them apart.
    const names = rows.map(n => info[label(n, 'Label2')]);
    const id = n => `${names[n]} ${names.slice(0, n).filter(name => name === names[n]).length}`;
    const swedish = rows.filter(n => info[label(n, 'Label')] === 'Swedish');
    if (!swedish.length) throw new Error('No Swedish subtitle was found');
    const row = swedish.find(n => !this.tried.subtitles.has(id(n)));
    if (row === undefined) {
      this.tried.subtitles.clear();
      throw new Error('No other Swedish subtitle was found');
    }

    for (let n = 0; n < row; n++) await this.call('Input.Down');
    await sleep(300);
    const CURRENT = 'Container(120).CurrentItem';
    const { [CURRENT]: current } = await this.call('XBMC.GetInfoLabels', { labels: [CURRENT] });
    if (Number(current) !== row + 1) throw new Error('The subtitle could not be selected in Kodi');
    this.tried.subtitles.add(id(row));
    await this.call('Input.Select');

    // The window closes also when the download fails, and then Kodi shows a message.
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      const { [TOAST]: failed } = await this.call('XBMC.GetInfoBooleans', { booleans: [TOAST] });
      if (failed) break;
      if (!await this.isSubtitleSearchOpen()) return;
    }
    throw new Error('Kodi could not download the subtitle');
  }

  async getState() {
    const app = await this.call('Application.GetProperties', { properties: ['volume', 'muted'] });
    const state = {
      volume: app.volume, muted: app.muted, active: false, playing: false, key: null,
      title: null, subtitle: null, position: 0, duration: 0,
    };
    const player = await this.getActivePlayer();
    if (!player) return state;

    const [{ item }, props] = await Promise.all([
      this.call('Player.GetItem', {
        playerid: player.playerid,
        properties: ['title', 'showtitle', 'season', 'episode', 'year', 'artist'],
      }),
      this.call('Player.GetProperties', {
        playerid: player.playerid, properties: ['speed', 'time', 'totaltime'],
      }),
    ]);
    state.active = true;
    state.playing = props.speed !== 0;
    state.title = item.title || item.label || null;
    state.type = item.type;
    if (item.type === 'episode') state.episode = { show: item.showtitle, season: item.season, episode: item.episode };
    state.key = `${item.type}:${item.id === undefined ? state.title : item.id}`;
    state.position = toSeconds(props.time);
    state.duration = toSeconds(props.totaltime);
    if (item.showtitle) state.subtitle = `${item.showtitle} ${item.season}x${String(item.episode).padStart(2, '0')}`;
    else if (item.artist && item.artist.length) state.subtitle = item.artist.join(', ');
    else if (item.year) state.subtitle = String(item.year);
    return state;
  }

}

module.exports = KodiClient;
