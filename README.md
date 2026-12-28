# homey-app-kodi

A Homey app for searching your Kodi library and starting movies and episodes.

## What it does

Flow actions:

- **Play a movie**: search by title, genre, year or director, and resume or start over
- **Play a movie by title**: takes text, so it works with tags. It fails rather than guesses if several titles match
- **Play the next episode of a series**
- **Play an episode**
- **Stop playback**
- **Show a notification**

Flow triggers: a title started playing, and playback stopped.

The device also has play/pause, next, previous, volume, mute and what is playing now.

## Install

Requires a Homey Pro or Homey Pro mini, and [Node.js](https://nodejs.org) on your computer.

```sh
npm install --global homey
git clone https://github.com/Lonestarrk/homey-app-kodi
cd homey-app-kodi
homey login
homey select
homey app install
```

In Kodi, go to Settings > Services > Control and turn on "Allow remote control via HTTP". Set a username and a
password there. Then add the Kodi device in the Homey app with Kodi's IP address, port, username and password.
Give Kodi a fixed IP address in your router, or update the address in the device settings when it changes.

The password is stored in the device settings on your Homey, and is sent to Kodi over plain HTTP on your own network.

## Development

`npm test` runs the tests against a fake Kodi server. `homey app validate` checks the manifest.
`app.json` is generated from `.homeycompose` and `drivers/*/`, so do not edit it by hand.

This project is not affiliated with Kodi or Homey.
