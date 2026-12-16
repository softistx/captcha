import { describe, expect, test } from 'bun:test';
import { createChallenge } from './challenge';
import { toBase64Url, utf8 } from './encoding';
import { findBadNonce, findNonce, SECRET } from './solve.fixtures';
import { memoryReplayStore, type ReplayStore } from './store';
import { verify } from './verify';

const NOW = 1_800_000_000_000;

async function issued(
	options: { difficulty?: number; scope?: string; ttlMs?: number } = {},
) {
	const challenge = await createChallenge({
		secret: SECRET,
		difficulty: 8,
		now: NOW,
		...options,
	});
	return {
		challenge,
		nonce: await findNonce(challenge.salt, challenge.difficulty),
	};
}

describe('createChallenge', () => {
	test('returns the token, the salt, the difficulty and the expiry', async () => {
		const challenge = await createChallenge({ secret: SECRET, now: NOW });
		expect(challenge.difficulty).toBe(19);
		expect(challenge.expiresAt).toBe(NOW + 600_000);
		expect(challenge.salt).toMatch(/^[A-Za-z0-9_-]{22}$/);
		expect(challenge.token.split('.')).toHaveLength(2);
	});

	test('salts differ between challenges', async () => {
		const a = await createChallenge({ secret: SECRET });
		const b = await createChallenge({ secret: SECRET });
		expect(a.salt).not.toBe(b.salt);
	});

	test('refuses a bad difficulty, ttl or secret', async () => {
		await expect(
			createChallenge({ secret: SECRET, difficulty: 33 }),
		).rejects.toThrow(RangeError);
		await expect(
			createChallenge({ secret: SECRET, difficulty: 1.5 }),
		).rejects.toThrow(RangeError);
		await expect(createChallenge({ secret: SECRET, ttlMs: 0 })).rejects.toThrow(
			RangeError,
		);
		await expect(createChallenge({ secret: 'short' })).rejects.toThrow(
			TypeError,
		);
	});
});

describe('verify', () => {
	test('accepts a valid answer', async () => {
		const { challenge, nonce } = await issued();
		const result = await verify({
			secret: SECRET,
			token: challenge.token,
			nonce,
			store: memoryReplayStore(),
			now: NOW + 1000,
		});
		expect(result).toEqual({ ok: true });
	});

	test('accepts a string secret and a scope', async () => {
		const secret = 'a-secret-of-more-than-sixteen-bytes';
		const challenge = await createChallenge({
			secret,
			difficulty: 6,
			scope: 'signup',
			now: NOW,
		});
		const nonce = await findNonce(challenge.salt, 6);
		const result = await verify({
			secret,
			token: challenge.token,
			nonce,
			scope: 'signup',
			store: memoryReplayStore(),
			now: NOW,
		});
		expect(result).toEqual({ ok: true });
	});

	test('refuses an expired challenge', async () => {
		const { challenge, nonce } = await issued({ ttlMs: 1000 });
		const result = await verify({
			secret: SECRET,
			token: challenge.token,
			nonce,
			store: memoryReplayStore(),
			now: NOW + 1000,
		});
		expect(result).toEqual({ ok: false, reason: 'expired' });
	});

	test('refuses a tampered token', async () => {
		const { challenge, nonce } = await issued({ difficulty: 8 });
		const [body, signature] = challenge.token.split('.') as [string, string];
		const forged = toBase64Url(
			utf8(
				JSON.stringify({
					v: 1,
					s: challenge.salt,
					d: 0,
					e: NOW + 600_000,
					c: null,
				}),
			),
		);
		for (const token of [
			`${forged}.${signature}`,
			`${body}.${signature.replace(/.$/, signature.endsWith('A') ? 'B' : 'A')}`,
			`${body}.`,
			body,
			'',
			'a.b.c',
			`${body}.!!!`,
		]) {
			const result = await verify({
				secret: SECRET,
				token,
				nonce,
				store: memoryReplayStore(),
				now: NOW,
			});
			expect(result).toEqual({ ok: false, reason: 'invalid' });
		}
	});

	test('refuses a token that is not a string, or another secret', async () => {
		const { challenge, nonce } = await issued();
		for (const token of [undefined, null, 42, {}]) {
			const result = await verify({
				secret: SECRET,
				token,
				nonce,
				store: memoryReplayStore(),
			});
			expect(result).toEqual({ ok: false, reason: 'invalid' });
		}
		const other = await verify({
			secret: crypto.getRandomValues(new Uint8Array(32)),
			token: challenge.token,
			nonce,
			store: memoryReplayStore(),
			now: NOW,
		});
		expect(other).toEqual({ ok: false, reason: 'invalid' });
	});

	test('refuses a wrong or missing scope', async () => {
		const { challenge, nonce } = await issued({ scope: 'signup' });
		for (const scope of ['contact', undefined]) {
			const result = await verify({
				secret: SECRET,
				token: challenge.token,
				nonce,
				store: memoryReplayStore(),
				now: NOW,
				...(scope !== undefined && { scope }),
			});
			expect(result).toEqual({ ok: false, reason: 'scope' });
		}
		const unscoped = await issued();
		const result = await verify({
			secret: SECRET,
			token: unscoped.challenge.token,
			nonce: unscoped.nonce,
			scope: 'signup',
			store: memoryReplayStore(),
			now: NOW,
		});
		expect(result).toEqual({ ok: false, reason: 'scope' });
	});

	test('refuses insufficient work, and a bad nonce does not spend the challenge', async () => {
		const { challenge, nonce } = await issued({ difficulty: 12 });
		const store = memoryReplayStore();
		const base = { secret: SECRET, token: challenge.token, store, now: NOW };
		const bad = await findBadNonce(challenge.salt, 12);
		for (const wrong of [bad, '', 'x'.repeat(65), 7, undefined]) {
			expect(await verify({ ...base, nonce: wrong })).toEqual({
				ok: false,
				reason: 'work',
			});
		}
		expect(await verify({ ...base, nonce })).toEqual({ ok: true });
	});

	test('accepts a challenge once', async () => {
		const { challenge, nonce } = await issued();
		const store = memoryReplayStore();
		const base = {
			secret: SECRET,
			token: challenge.token,
			nonce,
			store,
			now: NOW,
		};
		expect(await verify(base)).toEqual({ ok: true });
		expect(await verify(base)).toEqual({ ok: false, reason: 'replayed' });
	});

	test('checks in order: signature, expiry, scope, work, replay', async () => {
		const { challenge } = await issued({ ttlMs: 1000, scope: 'a' });
		const bad = await findBadNonce(challenge.salt, 8);
		const base = {
			secret: SECRET,
			token: challenge.token,
			nonce: bad,
			store: memoryReplayStore(),
		};
		// Expired, wrong scope and no work at once: expiry is reported.
		expect(await verify({ ...base, scope: 'b', now: NOW + 5000 })).toEqual({
			ok: false,
			reason: 'expired',
		});
		// Not expired, wrong scope and no work: the scope is reported.
		expect(await verify({ ...base, scope: 'b', now: NOW })).toEqual({
			ok: false,
			reason: 'scope',
		});
		expect(await verify({ ...base, scope: 'a', now: NOW })).toEqual({
			ok: false,
			reason: 'work',
		});
	});

	test('hands the store the salt and the remaining life', async () => {
		const { challenge, nonce } = await issued({ ttlMs: 5000 });
		const calls: Array<[string, number]> = [];
		const store: ReplayStore = {
			async consume(id, ttlMs) {
				calls.push([id, ttlMs]);
				return true;
			},
		};
		await verify({
			secret: SECRET,
			token: challenge.token,
			nonce,
			store,
			now: NOW + 2000,
		});
		expect(calls).toEqual([[challenge.salt, 3000]]);
	});

	test('a failing store throws instead of accepting', async () => {
		const { challenge, nonce } = await issued();
		const store: ReplayStore = {
			consume: () => Promise.reject(new Error('store down')),
		};
		await expect(
			verify({
				secret: SECRET,
				token: challenge.token,
				nonce,
				store,
				now: NOW,
			}),
		).rejects.toThrow('store down');
	});
});

describe('memoryReplayStore', () => {
	test('forgets an id once its ttl has passed', async () => {
		let now = 0;
		const store = memoryReplayStore({ now: () => now });
		expect(await store.consume('a', 1000)).toBe(true);
		expect(await store.consume('a', 1000)).toBe(false);
		now = 1000;
		expect(await store.consume('a', 1000)).toBe(true);
	});
});
