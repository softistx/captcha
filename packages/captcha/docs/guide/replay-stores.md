# Replay stores

`verify` accepts a challenge once. It remembers the challenge's id (its salt)
in a `ReplayStore` until the challenge would have expired anyway.

```ts
interface ReplayStore {
	/** true the first time `id` is seen, false while it is remembered. */
	consume(id: string, ttlMs: number): Promise<boolean>;
}
```

## Memory

`memoryReplayStore()` keeps the ids in a `Map` and sweeps expired ones about
once a second. It is right for a single process, tests and development. It
forgets on restart and a second replica does not share it, so a challenge could
be used once per replica.

## Redis

`@softistx/captcha-redis` writes one key per challenge with
`SET key 1 NX PX ttl`, which is atomic across replicas and expires by itself:

```ts
import { redisReplayStore } from '@softistx/captcha-redis';

const store = redisReplayStore(redis, { prefix: 'myapp:prod' });
```

`redis` is a Bun `RedisClient` or a `@softistx/redis` instance (its own prefix
is then used). The key is `<prefix>:captcha:replay:<id>`.

## Your own store

Implement `consume` so the check and the write are one atomic step (a unique
index, `SET NX`, `INSERT ... ON CONFLICT DO NOTHING`). A read followed by a write
lets two simultaneous requests both pass. A store that fails should throw: the
error reaches the caller of `verify` and the challenge is not spent.

The `ttlMs` you receive is the time left before the challenge expires; keep the
id at least that long.
