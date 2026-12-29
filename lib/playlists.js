'use strict';

const MAX_RANGE = 200;

const code = ({ season, episode }) => `${season}x${String(episode).padStart(2, '0')}`;

/**
 * Reads episodes written as "1x10, 1x13-16, s02e01, 2x15-3x02, s4". A number without a season belongs to the
 * season before it. Returns their codes in the order given, once each. Only whole seasons and ranges that cross
 * seasons depend on which episodes the library has.
 */
function parseEpisodes(text, library) {
  const codes = [];
  let season;
  const fail = part => { throw new Error(`"${part}" is not an episode. Write for example 1x10, 1x13-16, s2`); };
  const parts = String(text || '').toLowerCase().replace(/\s*[-–—]\s*/g, '-').split(/[\s,;]+/).filter(Boolean);
  for (const part of parts) {
    const whole = /^s(\d+)$/.exec(part);
    if (whole) {
      season = Number(whole[1]);
      const found = library.filter(e => e.season === season);
      if (!found.length) throw new Error(`Season ${season} is not in the Kodi library`);
      codes.push(...found.map(code));
      continue;
    }
    const match = /^(?:s?(\d+)[xe])?(\d+)(?:-(?:s?(\d+)[xe]|e)?(\d+))?$/.exec(part);
    if (!match) fail(part);
    const [first, last] = [Number(match[2]), Number(match[4] || match[2])];
    if (match[1]) season = Number(match[1]);
    if (season === undefined) fail(part);
    const lastSeason = match[3] ? Number(match[3]) : season;
    if (lastSeason === season) {
      if (last < first || last - first > MAX_RANGE) fail(part);
      for (let episode = first; episode <= last; episode++) codes.push(code({ season, episode }));
    } else {
      if (lastSeason < season) fail(part);
      const from = season;
      codes.push(...library.filter(e => (
        (e.season > from || (e.season === from && e.episode >= first))
        && (e.season < lastSeason || (e.season === lastSeason && e.episode <= last))
      )).map(code));
      season = lastSeason;
    }
  }
  if (!codes.length) throw new Error('No episodes were given');
  return [...new Set(codes)];
}

module.exports = { code, parseEpisodes };
