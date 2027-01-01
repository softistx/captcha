# AGENTS.md

`captcha` is an **invisible proof-of-work captcha** for Bun servers and
browsers. A server issues an HMAC-signed challenge, the browser spends about a
second of CPU in a Web Worker to solve it, and the server checks the work and
accepts each challenge once. There is no third-party service, no image and no
tracking. It is a **public repository**, published to registry.npmjs.org only,
through CI's `publish.yml`.

The owner's global rules apply (worktrees, commits, integration branches,
merges and releases, questions); this file states only what is this
repository's own.

Read this file, then the README of the package you touch
(`packages/<name>/README.md`). The plan lives in each package's
`docs/roadmap.md` (`docs/roadmap.md` at the root is an index).

## Packages and dependency direction

```
@softistx/captcha  <-  @softistx/captcha-redis
                           |
                           +-- @softistx/redis (peer)
```

- `@softistx/captcha`: the core. `.` is the server (`createChallenge`,
  `verify`, `memoryReplayStore`, the `ReplayStore` port); `./client` is the
  browser solver (`solve`, in a Web Worker). **No runtime dependency:
  WebCrypto only.** No UI: the field lives in the UI library.
- `@softistx/captcha-redis`: a `ReplayStore` on Bun's `RedisClient` (the one
  `@softistx/redis` opens).

A dependency never points the other way. Siblings are peers (`workspace:^`),
never bundled.

## Invariants

- **Verification order is fixed**: signature, expiry, scope, work, then single
  use. Single use is last, so a bad answer never burns a challenge.
- **`verify` never throws on a bad answer**: it returns
  `{ ok: false, reason }`. A store that fails throws, so a Redis outage is
  never taken for a valid answer.
- **Secrets and signatures are compared in constant time** (WebCrypto
  `verify`, `timingSafeEqual`).
- **The client has no import**, so it ships as one self-contained worker
  source. The hash it computes is the server's `SHA-256(salt + nonce)`.
- **No `snake_case`, anywhere**; Biome's `useNamingConvention` holds it.

## Public repository

Never name a private application in any file, issue or commit. Fixtures hold no
real secret: tests make theirs at run time. `bun run check:public` scans the
tracked files for secret shapes and, with `PRIVATE_NAMES_FILE` set (a list kept
outside the repository), for private names.

## House rules

- Imports carry **no extension** (`moduleResolution: bundler`); generated code
  lives in a `generated/` folder.
- Files are split by responsibility, none grows large.
- Commits and PR titles are Conventional Commits (`type(scope): description`).
- Typecheck is `bun check`. `bun.lock` is committed.
- Declarations come from `Bun.build({ dts: true })` (`build.ts`), in a second
  build so the JavaScript stays as a plain build writes it. `verify:artifacts`
  type-checks a consumer of every subpath under `nodenext` and `bundler` with
  `skipLibCheck: false`.

## Verifying order

```sh
bun install
bun run lint            # biome lint (bun run fix to apply)
bun run build           # before typecheck: captcha-redis reads captcha's dist
bun run typecheck
bun run verify:artifacts
bun run changeset:private
bun run plugins:index   # then git diff --exit-code plugins
bun run check:public
bun run test
```

The redis specs start a throwaway `redis:7.4` container (Docker) and stop it.

## Layout

- `packages/<name>/`: `src/`, `README.md` (API and Traps sections), `docs/`.
- `plugins/captcha/`: the thin Claude Code plugin (`use-captcha` skill,
  generated `references/packages.md`, `captcha-upgrade-assistant` agent, no
  `version`), changed in the same PR as the code.
- `scripts/`: artifact checks, publish with retry, `affected.ts`.
- CI: `publish.yml` publishes from a tag. `ci.yml` runs on pull requests.

## Publishing

npm trusted publishing (GitHub OIDC), with no npm token: `publish.yml` has
`id-token: write`, runs on `ubuntu-latest` (npm does not support self-hosted
runners) and needs npm 11.5.1 or later. `scripts/publish.ts` packs with
`bun pm pack`, then runs `npm publish` on the tarball. Provenance is automatic,
so each `repository.url` must name this repository.

- Each package needs a trusted publisher, set once by an owner of the package:
  `npm trust github <pkg> --repo softistx/captcha --file publish.yml --allow-publish`.
- The FIRST publish of a new package cannot use it (the package must already
  exist on npm): the owner publishes that version by hand, then adds the trust.
- A new trust configuration expires after 2 days without a successful publish.
