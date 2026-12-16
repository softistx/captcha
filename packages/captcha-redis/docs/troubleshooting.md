# Troubleshooting

## A challenge is accepted twice

Two replicas use different stores or different prefixes. Give every replica the
same Redis and the same `prefix`.

## Every answer is `replayed`

The prefix and the key space are shared with something that already writes
`<prefix>:captcha:replay:*`, or a previous run left keys behind during a test.
Use a distinct prefix per environment and a fresh Redis in tests.

## `TypeError: client.send is not a function`

The first argument is neither a Bun `RedisClient` nor a `@softistx/redis`
instance. Pass the client, or the instance returned by `openRedis`
(`redis.instances.default`).

## `verify` throws a connection error

Redis is unreachable. The challenge is not spent, so the user may retry. See
[running with Redis](./guide/redis.md#when-redis-is-down).
