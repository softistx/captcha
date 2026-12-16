import type { ReplayStore } from '@softistx/captcha';
import type { RedisClient } from 'bun';

/** What `redisReplayStore` reads of a Redis: a client, and the key prefix when there is one. */
export type ReplayRedis =
	| RedisClient
	| {
			/** A `@softistx/redis` instance (`redis.instances.default`) has both. */
			readonly client: RedisClient;
			readonly prefix?: string | undefined;
	  };

export interface RedisReplayStoreOptions {
	/**
	 * What goes in front of every key. Defaults to the Redis instance's own
	 * prefix, then to nothing; the store adds `captcha:replay:` after it.
	 */
	readonly prefix?: string;
}

/**
 * A `ReplayStore` on Redis: each challenge id is one key written with
 * `SET key 1 NX PX <ttl>`, a single atomic command, so two servers racing on
 * the same answer cannot both win. The key expires with the challenge.
 *
 * ```ts
 * const store = redisReplayStore(redis.instances.default);
 * await verify({ secret, token, nonce, store });
 * ```
 *
 * A Redis that fails throws, so `verify` throws and the answer is never
 * accepted by default.
 */
export function redisReplayStore(
	redis: ReplayRedis,
	options: RedisReplayStoreOptions = {},
): ReplayStore {
	const wired = isInstance(redis) ? redis : undefined;
	const client = wired ? wired.client : (redis as RedisClient);
	const outer = options.prefix ?? wired?.prefix;
	const base = `${outer ? `${outer}:` : ''}captcha:replay:`;
	return {
		async consume(id, ttlMs) {
			const reply = await client.send('SET', [
				`${base}${id}`,
				'1',
				'NX',
				'PX',
				String(Math.max(1, Math.ceil(ttlMs))),
			]);
			return reply === 'OK';
		},
	};
}

function isInstance(
	redis: ReplayRedis,
): redis is Exclude<ReplayRedis, RedisClient> {
	return typeof (redis as RedisClient).send !== 'function';
}
