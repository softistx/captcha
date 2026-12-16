# Choosing a difficulty

The difficulty is the number of leading zero bits the hash `SHA-256(salt + nonce)`
must have. Each extra bit doubles the expected work: `2^difficulty` hashes on
average. The default is **19** (about 524 000 hashes).

```ts
await createChallenge({ secret, difficulty: 20 });
```

## Measured and estimated

Measured, on a laptop (the solver worker running in Bun,
about 4.4 million hashes per second), 20 runs at difficulty 19:

| | time |
| --- | --- |
| mean | about 120 ms |
| median | about 60 ms |
| slowest run | about 450 ms |

Estimated, **not measured**: a mid-range phone hashes roughly ten times slower
(about 0.5 million per second), so difficulty 19 takes about one second on
average there, with an occasional run two or three times longer. Measure on
your own audience before raising it.

The time is random (a geometric distribution): the mean is the cost, but one
solve in a hundred takes about four and a half times the mean.

## Picking a value

| Difficulty | Mean on a phone (estimate) | Use for |
| --- | --- | --- |
| 16 | about 0.1 s | low-value forms, bursts you only want to slow down |
| 19 (default) | about 1 s | sign-up, contact, password reset |
| 21 | about 4 s | rare, high-value actions; solve while the user types |

Because the page solves the challenge while the user fills the form, a second
of background work is usually free. Keep the total under what a user accepts
without noticing; raise the difficulty for one scope under attack rather than
for everyone.

`difficulty` is an integer from 0 to 32; anything else throws `RangeError`. The
difficulty is signed into the token, so the client cannot lower it.
