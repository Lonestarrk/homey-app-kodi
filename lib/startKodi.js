'use strict';

const IN_FRONT = "dumpsys activity activities | grep -i ResumedActivity | grep -q 'org.xbmc.kodi/'";
const WAIT = `n=0; while [ $n -lt 3 ]; do sleep 0.7; if ${IN_FRONT}; then echo KODI_STARTED; exit; fi; n=$((n+1)); done`;

/**
 * Wakes the screen and ends Android's screensaver, which is all the wakeup key does. Kodi is only started if it is not
 * in front, so that nothing is interrupted in it. Android may say that it started Kodi without doing it, so the result is
 * what is on the screen afterwards: the last line is KODI_OPEN, KODI_STARTED or KODI_MISSING.
 */
const START_KODI = [
  'input keyevent KEYCODE_WAKEUP',
  'sleep 0.7',
  `if ${IN_FRONT}; then echo KODI_OPEN; exit; fi`,
  'am start -a android.intent.action.MAIN -c android.intent.category.LEANBACK_LAUNCHER -n org.xbmc.kodi/.Splash 2>&1',
  WAIT,
  'monkey -p org.xbmc.kodi -c android.intent.category.LEANBACK_LAUNCHER 1 2>&1',
  WAIT,
  'dumpsys activity activities | grep -i ResumedActivity',
  'echo KODI_MISSING',
].join('; ');

module.exports = { START_KODI };
