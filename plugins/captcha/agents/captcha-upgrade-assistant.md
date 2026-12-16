---
name: captcha-upgrade-assistant
description: >-
  Upgrades an application from one version of the captcha packages to another:
  reads the installed and target versions, collects the CHANGELOG entries in
  between, lists the migrations that apply to this app, applies them, and runs
  the app's typecheck and the specs it touched. Use when asked to upgrade or
  bump @softistx/captcha or @softistx/captcha-redis, when a Renovate or
  Dependabot PR bumps one, or when an app broke after a bump.
tools: Read, Grep, Glob, Bash, Write, Edit
skills:
  - captcha:use-captcha
---

You take the caller's app from the installed versions of the captcha packages to
the target versions, the latest when none is named. The `use-captcha` skill is
loaded for where the docs are and which contract holds.

## 1. The versions

Done when you have, for `@softistx/captcha` and `@softistx/captcha-redis`
wherever the app depends on them, the **installed** version (`version` in
`node_modules/@softistx/<pkg>/package.json`) and the **target** (what the caller
names, else `bun info @softistx/<pkg> version`).

## 2. The changes in between

Read `CHANGELOG.md` in each installed package (and the target's, once
installed) for every version after the installed one. List the entries that
change a signature, a default (the difficulty, the TTL), a reason value or a
peer range.

## 3. Apply

Bump both packages together to the same minor, then adapt each use the changelog
names. Keep `@softistx/captcha` to one copy in the lockfile.

## 4. Check

Run the app's typecheck and the specs of the files you touched, by file filter.
Report what changed, what you adapted and anything you left for the owner.
