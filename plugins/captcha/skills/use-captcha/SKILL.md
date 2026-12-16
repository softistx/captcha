---
name: use-captcha
description: >-
  Wire and use @softistx/captcha and @softistx/captcha-redis in an application:
  issue a signed proof-of-work challenge, solve it in the browser, verify it
  once on the server with a replay store, and choose a difficulty. This is the
  index: the packages ship the detail. Use when an app depends on
  @softistx/captcha or @softistx/captcha-redis; when it protects a sign-up,
  login, contact or reset form against bots; or when an error mentions
  captcha, a proof of work or a verify reason (invalid, expired, scope, work,
  replayed).
---

# Skill: Use the captcha packages

This skill is the index. The detail lives in what each package ships, and **the
installed copy is the one that matches the app's version**. Read it there.

```
node_modules/@softistx/<pkg>/README.md                    API and Traps sections: read before writing code
node_modules/@softistx/<pkg>/docs/README.md               every guide, and when to read it
node_modules/@softistx/<pkg>/docs/troubleshooting.md      a reason or an error, with its fix
```

| Need | Package | Read first |
| --- | --- | --- |
| Issue and verify challenges, `solve` in the browser (`./client`) | `@softistx/captcha` | its `docs/guide/mounting.md` |
| A single-use store shared by several replicas | `@softistx/captcha-redis` | its `docs/guide/redis.md` |

`references/packages.md` (generated) lists every package with its entry points,
peers and the docs it ships.

## Invariants

- A challenge is **single use**: verify once, fetch a new one per submission.
- **Always pass a `scope`** to both `createChallenge` and `verify`.
- The secret is at least 16 bytes, kept server-side, the same on every replica.
- With more than one process, use `@softistx/captcha-redis`, never
  `memoryReplayStore`.
- Never cache the challenge route; add a rate limit and a honeypot beside it.
- The default difficulty is 19 (about 0.1 s on a laptop, an estimated 1 s on a
  phone); the CSP needs `worker-src 'self' blob:` or a served worker file.
- `verify` returns a `reason` and never throws for a bad answer; a failing store
  throws and spends nothing.
