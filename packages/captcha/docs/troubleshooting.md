# Troubleshooting

## `verify` answered `{ ok: false, reason: 'invalid' }`

The token is missing, not a string, malformed, or its signature does not match.
Causes: the front end sent something other than the token from `createChallenge`
(or sent the whole challenge object); the challenge was signed with another
secret (a rotation, or two environments); a proxy or form encoder altered it.

Fix: send the `token` string unchanged, and use the same secret on the issuing
and the verifying side.

## `verify` answered `{ ok: false, reason: 'expired' }`

The challenge is older than its `ttlMs` (ten minutes by default). Fetch a fresh
challenge and solve again; for a long form, fetch it when the user is close to
submitting, or raise `ttlMs`. Different clocks on the issuing and the verifying
server can also cause it: keep them synchronised.

## `verify` answered `{ ok: false, reason: 'scope' }`

The challenge was issued for another scope than the one `verify` expects (or one
side sets none). Pass the same `scope` to `createChallenge` and `verify`.

## `verify` answered `{ ok: false, reason: 'work' }`

The nonce does not solve the challenge: it was not produced for this salt and
difficulty, is longer than 64 characters, or is not a string. A real browser
using `solve` does not produce it; it points to a bot guessing or to a client
sending the wrong field. Send the `nonce` that `solve` returned.

## `verify` answered `{ ok: false, reason: 'replayed' }`

The challenge was already used. Causes: the user submitted twice; the front end
retried the same answer after a validation error; two replicas share no store
(the opposite problem, where a challenge works once per replica, is the same
cause). Fetch a new challenge for every submission, and use a shared store such
as `@softistx/captcha-redis` with several replicas.

## `TypeError: @softistx/captcha: the secret must be at least 16 bytes`

The secret is too short to sign with. Use a random value of at least 16 bytes,
for example `openssl rand -base64 32`, kept in your secret store.

## `RangeError: @softistx/captcha: difficulty must be an integer from 0 to 32`

`createChallenge` got a difficulty that is not an integer in range. Pass a whole
number; see the [difficulty guide](./guide/difficulty.md).

## `RangeError: @softistx/captcha: ttlMs must be a positive number`

`ttlMs` is zero, negative or not a finite number. Pass a duration in
milliseconds.

## `Error: @softistx/captcha: Web Workers are not available in this environment`

`solve` ran where there is no `Worker` (server-side rendering, a test runner
without a DOM). Call it only in the browser, for instance from an effect or an
event handler.

## `Error: @softistx/captcha: the solver worker failed`

The worker could not start or crashed, most often because a Content-Security-Policy
refuses `blob:` workers. Add `worker-src 'self' blob:` or serve the worker as a
file, see the [CSP guide](./guide/csp.md).
