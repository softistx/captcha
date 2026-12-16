/**
 * The solver, as the source of a Web Worker.
 *
 * It is a string, not a module, so the browser entry has no import and needs
 * no bundler setting: `solve` turns it into a Blob URL. It is plain ES2015
 * with no reference to this package, and hashes the same bytes the server
 * does: `SHA-256(utf8(salt) + decimal nonce)`.
 *
 * SHA-256 is written out (a synchronous one-block compression over
 * preallocated typed arrays) because `crypto.subtle.digest` is asynchronous
 * and costs a promise per hash, about ten times slower in a tight loop. The
 * spec checks it against WebCrypto and against `verify`.
 *
 * Protocol: the worker receives `{ salt, difficulty }` and answers
 * `{ nonce }`. Cancelling is `worker.terminate()`.
 */
export const SOLVER_SOURCE = `'use strict';
var K = new Uint32Array(64);
var H0 = new Int32Array(8);
(function () {
	var n = 2;
	var c = 0;
	while (c < 64) {
		var prime = true;
		for (var i = 2; i * i <= n; i++) {
			if (n % i === 0) {
				prime = false;
				break;
			}
		}
		if (prime) {
			if (c < 8) H0[c] = Math.floor((Math.sqrt(n) % 1) * 4294967296);
			K[c] = Math.floor((Math.cbrt(n) % 1) * 4294967296);
			c++;
		}
		n++;
	}
})();
var w = new Int32Array(64);
var h = new Int32Array(8);

function block(buf, off) {
	for (var i = 0; i < 16; i++) {
		var j = off + i * 4;
		w[i] = (buf[j] << 24) | (buf[j + 1] << 16) | (buf[j + 2] << 8) | buf[j + 3];
	}
	for (var t = 16; t < 64; t++) {
		var x = w[t - 15];
		var y = w[t - 2];
		var s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
		var s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
		w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
	}
	var a = h[0], b = h[1], c = h[2], d = h[3];
	var e = h[4], f = h[5], g = h[6], hh = h[7];
	for (var r = 0; r < 64; r++) {
		var S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
		var ch = (e & f) ^ (~e & g);
		var t1 = (hh + S1 + ch + K[r] + w[r]) | 0;
		var S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
		var mj = (a & b) ^ (a & c) ^ (b & c);
		var t2 = (S0 + mj) | 0;
		hh = g; g = f; f = e; e = (d + t1) | 0;
		d = c; c = b; b = a; a = (t1 + t2) | 0;
	}
	h[0] = (h[0] + a) | 0; h[1] = (h[1] + b) | 0;
	h[2] = (h[2] + c) | 0; h[3] = (h[3] + d) | 0;
	h[4] = (h[4] + e) | 0; h[5] = (h[5] + f) | 0;
	h[6] = (h[6] + g) | 0; h[7] = (h[7] + hh) | 0;
}

function solve(salt, difficulty) {
	var prefix = new TextEncoder().encode(salt);
	var digits = [48];
	var buf = null;
	var blocks = 0;
	var length = 0;
	var words = difficulty >>> 5;
	var rest = difficulty & 31;
	for (;;) {
		if (length !== prefix.length + digits.length) {
			length = prefix.length + digits.length;
			blocks = (length + 9 + 63) >> 6;
			buf = new Uint8Array(blocks * 64);
			buf.set(prefix, 0);
			buf[length] = 0x80;
			var bits = length * 8;
			buf[blocks * 64 - 1] = bits & 255;
			buf[blocks * 64 - 2] = (bits >>> 8) & 255;
			buf[blocks * 64 - 3] = (bits >>> 16) & 255;
			buf[blocks * 64 - 4] = (bits >>> 24) & 255;
		}
		for (var i = 0; i < digits.length; i++) buf[prefix.length + i] = digits[i];
		for (var k = 0; k < 8; k++) h[k] = H0[k];
		for (var b = 0; b < blocks; b++) block(buf, b * 64);
		var good = true;
		for (var z = 0; z < words; z++) {
			if (h[z] !== 0) {
				good = false;
				break;
			}
		}
		if (good && rest > 0 && h[words] >>> (32 - rest) !== 0) good = false;
		if (good) return String.fromCharCode.apply(null, digits);
		var p = digits.length - 1;
		while (p >= 0 && digits[p] === 57) {
			digits[p] = 48;
			p--;
		}
		if (p >= 0) digits[p]++;
		else digits.unshift(49);
	}
}

self.onmessage = function (event) {
	var data = event.data;
	self.postMessage({ nonce: solve(String(data.salt), data.difficulty | 0) });
};
`;
