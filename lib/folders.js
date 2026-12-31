'use strict';

const same = (a, b) => a.toLowerCase() === b.toLowerCase();

/** An address without a username and password. */
const withoutLogin = path => path.replace(/^(\w+:\/\/)[^/]*@/, '$1');

/** Whether two addresses are the same folder. Kodi sometimes leaves out the login or the last slash. */
const samePath = (a, b) => [a, b].map(p => withoutLogin(p || '').replace(/[\\/]+$/, '')).every((p, i, all) => p && p === all[0]);

/**
 * Finds folders for text such as "Movies/4K/a": the folders in Movies/4K with an "a" in the name. `list` gives the
 * folders in a folder, or the sources without one. Each result has the names on the way to it, as `trail`.
 */
async function browse(list, query) {
  let rest = String(query || '').trimStart();
  let folders = await list();
  let trail = [];
  let here = null;
  for (;;) {
    // The longest name first, since the name of a source may have a slash in it.
    const text = rest;
    const inside = folders.filter(f => same(text.slice(0, f.label.length + 1), `${f.label}/`))
      .sort((a, b) => b.label.length - a.label.length)[0];
    if (!inside) break;
    trail = [...trail, inside.label];
    here = { ...inside, trail };
    rest = rest.slice(inside.label.length + 1);
    folders = await list(inside.file);
  }
  const wanted = rest.trim().toLowerCase();
  const found = folders.filter(f => f.label.toLowerCase().includes(wanted)).map(f => ({ ...f, trail: [...trail, f.label] }));
  return here && !wanted ? [here, ...found] : found;
}

/** The address of the folder that these names lead to, or null if it is gone. */
async function resolve(list, trail) {
  let folder = null;
  for (const name of trail) {
    folder = (await list(folder ? folder.file : undefined)).find(f => f.label === name);
    if (!folder) return null;
  }
  return folder && folder.file;
}

module.exports = { browse, resolve, samePath, withoutLogin };
