'use strict';

const crypto = require('crypto');
const net = require('net');
const { promisify } = require('util');

const CNXN = 0x4e584e43;
const AUTH = 0x48545541;
const OPEN = 0x4e45504f;
const OKAY = 0x59414b4f;
const WRTE = 0x45545257;
const CLSE = 0x45534c43;
const VERSION = 0x01000000;
const MAX_DATA = 4096;
const TOKEN = 1;
const SIGNATURE = 2;
const PUBLIC_KEY = 3;
const SHA1_PREFIX = Buffer.from('3021300906052b0e03021a05000414', 'hex');

const failure = (code, message) => Object.assign(new Error(message), { code });

const packet = (command, arg0, arg1, data = Buffer.alloc(0)) => {
  const header = Buffer.alloc(24);
  const checksum = data.reduce((sum, byte) => sum + byte, 0);
  [command, arg0, arg1, data.length, checksum >>> 0, (command ^ 0xffffffff) >>> 0]
    .forEach((value, i) => header.writeUInt32LE(value, i * 4));
  return Buffer.concat([header, data]);
};

const generateKey = async () => (await promisify(crypto.generateKeyPair)('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
})).privateKey;

/** The public key in Android's own format: the modulus with precomputed values for Montgomery multiplication. */
const publicKey = privateKey => {
  const { n, e } = crypto.createPublicKey(privateKey).export({ format: 'jwk' });
  const modulus = BigInt(`0x${Buffer.from(n, 'base64url').toString('hex')}`);
  const word = 1n << 32n;
  let inverse = 1n;
  for (let i = 0; i < 5; i++) inverse = (inverse * (2n - modulus * inverse)) & (word - 1n);
  const littleEndian = value => Buffer.from(value.toString(16).padStart(512, '0'), 'hex').reverse();
  const key = Buffer.alloc(524);
  key.writeUInt32LE(64, 0);
  key.writeUInt32LE(Number((word - inverse) % word), 4);
  littleEndian(modulus).copy(key, 8);
  littleEndian((1n << 4096n) % modulus).copy(key, 264);
  key.writeUInt32LE(Buffer.from(e, 'base64url').readUIntBE(0, 3), 520);
  return Buffer.from(`${key.toString('base64')} homey@kodi\0`);
};

// ADB signs the token as if it were a SHA-1 digest, so crypto.sign, which would hash it first, does not fit.
const sign = (privateKey, token) => crypto.privateEncrypt(
  { key: privateKey, padding: crypto.constants.RSA_PKCS1_PADDING }, Buffer.concat([SHA1_PREFIX, token]),
);

/**
 * Runs one shell command on an Android device with network debugging turned on, and gives what it printed.
 * `onApproval` is called if the person has to approve the key on the TV, which may take as long as `approvalTime`.
 */
const shell = ({
  host, port = 5555, key, timeout = 8000, approvalTime = 60000, onApproval = () => {},
}, command) => new Promise((resolve, reject) => {
  const socket = net.connect({ host, port });
  const output = [];
  let received = Buffer.alloc(0);
  let signed = false;
  let timer;

  const finish = (err, result) => {
    clearTimeout(timer);
    socket.destroy();
    if (err) reject(err);
    else resolve(result);
  };
  const limit = (time, code) => {
    clearTimeout(timer);
    timer = setTimeout(() => finish(failure(code, `ADB: no answer from ${host}`)), time);
  };

  const handle = (type, arg0, arg1, data) => {
    if (type === AUTH && arg0 === TOKEN) {
      if (!signed) {
        signed = true;
        socket.write(packet(AUTH, SIGNATURE, 0, sign(key, data)));
      } else {
        limit(approvalTime, 'ADB_NOT_APPROVED');
        onApproval();
        socket.write(packet(AUTH, PUBLIC_KEY, 0, publicKey(key)));
      }
    } else if (type === CNXN) {
      limit(timeout, 'ADB_UNREACHABLE');
      socket.write(packet(OPEN, 1, 0, Buffer.from(`shell:${command}\0`)));
    } else if (type === WRTE) {
      output.push(data);
      socket.write(packet(OKAY, 1, arg0));
    } else if (type === CLSE) {
      finish(null, Buffer.concat(output).toString('utf8'));
    } else if (type !== OKAY) {
      finish(failure('ADB_UNREACHABLE', `ADB: unexpected answer from ${host}`));
    }
  };

  limit(timeout, 'ADB_UNREACHABLE');
  socket.on('connect', () => socket.write(packet(CNXN, VERSION, MAX_DATA, Buffer.from('host::\0'))));
  socket.on('error', err => finish(failure('ADB_UNREACHABLE', err.message)));
  socket.on('close', () => finish(failure('ADB_UNREACHABLE', `ADB: ${host} closed the connection`)));
  socket.on('data', chunk => {
    received = Buffer.concat([received, chunk]);
    while (received.length >= 24 && !socket.destroyed) {
      const length = received.readUInt32LE(12);
      if (received.length < 24 + length) return;
      const [type, arg0, arg1] = [0, 4, 8].map(offset => received.readUInt32LE(offset));
      const data = received.subarray(24, 24 + length);
      received = received.subarray(24 + length);
      handle(type, arg0, arg1, data);
    }
  });
});

module.exports = { shell, generateKey, publicKey };
