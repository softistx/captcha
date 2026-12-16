# Running with Redis

## Why not memory

With two replicas behind a load balancer, `memoryReplayStore` lets one challenge
pass once on each. A shared store closes that.

## Wiring

```ts
import { redisReplayStore } from '@softistx/captcha-redis';

// a Bun RedisClient
const store = redisReplayStore(client, { prefix: 'myapp:prod' });

// or a @softistx/redis instance: its prefix is used unless you pass one
const store2 = redisReplayStore(redis.instances.default);
```

## What is written

`SET <prefix>:captcha:replay:<id> 1 NX PX <ttl>`. The id is the challenge's salt
(22 characters), the TTL the time left before the challenge expires (at least one
millisecond). `OK` means first use; a null reply means the id is remembered.
Nothing else is stored and nothing has to be cleaned up.

## Testing

Run a throwaway Redis and point a client at it:

```sh
docker run --rm -d -p 6390:6379 redis:7.4
```

## When Redis is down

`consume` throws the client's error and `verify` rethrows it, without spending
the challenge. Catch it in the route and answer `503`, or let the request
through if blocking sign-ups is worse than an unchecked one: that is your policy
to set.
