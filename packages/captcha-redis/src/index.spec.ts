import { describe, expect, test } from 'bun:test';
import { createChallenge, verify } from '@softistx/captcha';
import { defineRateLimit, defineRedis, openRedis } from '@softistx/redis';
import { redisReplayStore } from './index';
import { useRedisContainer } from './redis.fixtures';

const redis = useRedisContainer();
const SECRET = crypto.getRandomValues(new Uint8Array(32));

async function nonceFor(salt: string, difficulty: number): Promise<string> {
	for (let n = 0; ; n++) {
		const digest = new Uint8Array(
			await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + n)),
		);
		if (difficulty <= 8 && (digest[0] ?? 1) === 0) return String(n);
	}
}

describe('redisReplayStore', () => {
	test('answers true once, then false', async () => {
		const store = redisReplayStore(redis.client);
		expect(await store.consume('one', 5000)).toBe(true);
		expect(await store.consume('one', 5000)).toBe(false);
		expect(await store.consume('two', 5000)).toBe(true);
	});

	test('the key expires with the challenge', async () => {
		const store = redisReplayStore(redis.client);
		expect(await store.consume('short', 100)).toBe(true);
		const ttl = Number(
			await redis.client.send('PTTL', ['captcha:replay:short']),
		);
		expect(ttl).toBeGreaterThan(0);
		expect(ttl).toBeLessThanOrEqual(100);
		await Bun.sleep(150);
		expect(await store.consume('short', 5000)).toBe(true);
	});

	test('only one of several racing consumers wins', async () => {
		const store = redisReplayStore(redis.client);
		const answers = await Promise.all(
			Array.from({ length: 20 }, () => store.consume('race', 5000)),
		);
		expect(answers.filter(Boolean)).toHaveLength(1);
	});

	test('writes under the given prefix', async () => {
		const store = redisReplayStore(redis.client, { prefix: 'app:test' });
		await store.consume('p', 5000);
		expect(
			await redis.client.send('EXISTS', ['app:test:captcha:replay:p']),
		).toBe(1);
	});

	test('takes a @softistx/redis instance and its prefix', async () => {
		const wired = await openRedis(
			defineRedis({
				uri: redis.uri,
				prefix: 'wired',
				limits: {
					probe: defineRateLimit({
						name: 'probe',
						key: (p: { id: string }) => p.id,
						limit: 1,
						per: 1000,
					}),
				},
			}),
		);
		try {
			const store = redisReplayStore(wired.instances.default);
			expect(await store.consume('w', 5000)).toBe(true);
			expect(
				await redis.client.send('EXISTS', ['wired:captcha:replay:w']),
			).toBe(1);
		} finally {
			await wired.close();
		}
	});

	test('verify accepts a challenge once across stores on one Redis', async () => {
		const challenge = await createChallenge({ secret: SECRET, difficulty: 8 });
		const nonce = await nonceFor(challenge.salt, 8);
		const base = { secret: SECRET, token: challenge.token, nonce };
		const first = await verify({
			...base,
			store: redisReplayStore(redis.client),
		});
		const second = await verify({
			...base,
			store: redisReplayStore(redis.client),
		});
		expect(first).toEqual({ ok: true });
		expect(second).toEqual({ ok: false, reason: 'replayed' });
	});

	test('a Redis that is down makes consume throw', async () => {
		const { RedisClient } = await import('bun');
		const dead = new RedisClient('redis://127.0.0.1:1', {
			autoReconnect: false,
			connectionTimeout: 300,
		});
		await expect(redisReplayStore(dead).consume('x', 1000)).rejects.toThrow();
	});
});
