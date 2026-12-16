# @softistx/captcha-redis

A Redis replay store for [`@softistx/captcha`](../captcha): a challenge is
accepted once across every replica of your service, and Redis forgets it by
itself when it would have expired.

```sh
bun add @softistx/captcha @softistx/captcha-redis
```

```ts
import { verify } from '@softistx/captcha';
import { redisReplayStore } from '@softistx/captcha-redis';
import { RedisClient } from 'bun';

const store = redisReplayStore(new RedisClient(process.env.REDIS_URL!), { prefix: 'myapp:prod' });

const result = await verify({ secret, token, nonce, store, scope: 'signup' });
```

## API

| Export | Description |
| --- | --- |
| `redisReplayStore(redis, { prefix? })` | a `ReplayStore`. `redis` is a Bun `RedisClient`, or a `@softistx/redis` instance (its `client` and its `prefix` are used; an explicit `prefix` option wins) |
| `ReplayRedis` | the type of the `redis` argument |

Each challenge becomes one key, `<prefix>:captcha:replay:<id>`, written with
`SET key 1 NX PX <ttl>`: atomic, so two simultaneous requests cannot both
succeed, and expiring on its own.

## Traps

- **A Redis failure throws** from `verify`; the challenge is not spent. Decide
  whether your route fails closed (reject) or open (let it through) and say so
  in code; the store never decides for you.
- **Use one prefix per environment.** Staging and production sharing a Redis and
  a secret would still not share challenges (different secrets), but sharing a
  prefix makes the keys hard to tell apart.
- **Peers:** `@softistx/captcha` and, only if you pass an instance,
  `@softistx/redis`.

## Documentation

See [docs/README.md](./docs/README.md).

## License

MIT
