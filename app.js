'use strict';

const Homey = require('homey');

module.exports = class KodiApp extends Homey.App {

  async onInit() {
    this.log('Kodi Library is running');
  }

};
