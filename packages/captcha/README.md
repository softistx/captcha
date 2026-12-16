# @softistx/captcha

An invisible proof-of-work captcha. The server signs a challenge, the browser
spends a fraction of a second finding a nonce in a Web Worker, and the server
checks the answer once. No image, no click, no third-party service, no cookie,
and no runtime dependency: it uses only WebCrypto (tested on Bun; the server side has no
Bun-specific API, so other WebCrypto runtimes should work).

It raises the cost of automated abuse (sign-up floods, credential stuffing,
form spam); it does not identify humans. Pair it with a rate limit and, for
forms, a honeypot field (see the [mounting guide](./docs/guide/mounting.md)).

```sh
bun add @softistx/captcha
```

## Quick start

Server, two routes:

```ts
import { createChallenge, memoryReplayStore, verify } from '@softistx/captcha';

const secret = process.env.CAPTCHA_SECRET!; // 16 bytes or more
const store = memoryReplayStore(); // one process; see captcha-redis for several

// GET /captcha
export async function issue() {
	const { token, salt, difficulty } = await createChallenge({ secret, scope: 'signup' });
	return Response.json({ token, salt, difficulty });
}

// POST /signup  { token, nonce, ... }
export async function signup(request: Request) {
	const body = await request.json();
	const result = await verify({ secret, token: body.token, nonce: body.nonce, store, scope: 'signup' });
	if (!result.ok) return Response.json({ error: result.reason }, { status: 400 });
	// ... create the account
	return new Response(null, { status: 204 });
}
```

Browser:

```ts
import { solve } from '@softistx/captcha/client';

const challenge = await (await fetch('/captcha')).json();
const { token, nonce } = await solve(challenge);
await fetch('/signup', { method: 'POST', body: JSON.stringify({ token, nonce, ...form }) });
```

Fetch the challenge when the form appears and solve it while the user fills
the form: the work is done by the time they press Submit.

## API

### `@softistx/captcha` (server)

| Export | Description |
| --- | --- |
| `createChallenge({ secret, difficulty?, ttlMs?, scope?, now? })` | `Promise<{ token, salt, difficulty, expiresAt }>`. `difficulty` is leading zero bits (default `19`, `0` to `32`), `ttlMs` defaults to ten minutes. Throws `RangeError` for a bad difficulty or TTL and `TypeError` for a short secret |
| `verify({ secret, token, nonce, store, scope?, now? })` | `Promise<{ ok: true } \| { ok: false, reason }>`; `reason` is `'invalid' \| 'expired' \| 'scope' \| 'work' \| 'replayed'`. Never throws for a bad answer |
| `memoryReplayStore({ now? })` | an in-process `ReplayStore` |
| `ReplayStore` | `{ consume(id: string, ttlMs: number): Promise<boolean> }`; `true` for the first use of `id` |
| `DEFAULT_DIFFICULTY`, `DEFAULT_TTL_MS`, `MAX_DIFFICULTY`, `MIN_SECRET_BYTES`, `MAX_NONCE_LENGTH` | the constants (`19`, `600000`, `32`, `16`, `64`) |
| `leadingZeroBits(bytes)` | the leading zero bits of a byte array |

### `@softistx/captcha/client` (browser)

| Export | Description |
| --- | --- |
| `solve(challenge, { signal?, workerUrl? })` | `Promise<{ token, nonce }>`; runs the search in a Web Worker built from a Blob URL. Aborting stops the worker and rejects with the signal's reason |
| `solverWorkerUrl()` | the Blob URL of the worker (revoke it yourself if you call it) |
| `SOLVER_SOURCE` | the worker's source, for a CSP that forbids `blob:` workers: serve it as a file and pass `workerUrl` |

## Traps

- **A challenge is single use.** Verify it once; a second `verify` answers
  `replayed`. Fetch a fresh challenge for each submission, including a retry
  after a validation error that is not about the captcha.
- **One store per deployment, not per process.** `memoryReplayStore` forgets on
  restart and is blind to the other replicas: behind a load balancer use
  [`@softistx/captcha-redis`](../captcha-redis).
- **The secret is yours to keep.** A challenge signed with one secret is
  `invalid` under another: a rotation invalidates the challenges in flight.
  Fewer than 16 bytes throws `TypeError`.
- **Set a scope.** Without one, a challenge issued for the sign-up form is
  accepted by the login form.
- **A proof of work is not a rate limit.** A bot with many CPUs solves many
  challenges. Keep your rate limits.
- **The solve time on a phone is an estimate**, see the
  [difficulty guide](./docs/guide/difficulty.md).
- **A strict CSP blocks the worker** unless it allows `worker-src blob:`, see
  the [CSP guide](./docs/guide/csp.md).

## Documentation

See [docs/README.md](./docs/README.md): guides for difficulty, mounting, replay
stores and CSP, plus troubleshooting and the roadmap.

## License

MIT
