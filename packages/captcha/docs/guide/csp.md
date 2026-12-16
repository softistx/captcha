# Content-Security-Policy

The solver runs in a Web Worker created from a Blob URL, so a strict policy must
allow it:

```
Content-Security-Policy: worker-src 'self' blob:
```

When `worker-src` is missing, `child-src` and then `script-src` apply, so the
same blob rule belongs there if you set only those.

## Without `blob:`

If you cannot allow `blob:`, serve the worker as a file from your own origin and
point `solve` at it:

```ts
// build step: write SOLVER_SOURCE to public/captcha-worker.js
import { SOLVER_SOURCE } from '@softistx/captcha/client';
await Bun.write('public/captcha-worker.js', SOLVER_SOURCE);
```

```ts
await solve(challenge, { workerUrl: '/captcha-worker.js' });
```

The worker needs no network and no other script: it receives the salt and the
difficulty and answers with the nonce. The page also needs `connect-src` for the
challenge and the submit routes, as for any request.
