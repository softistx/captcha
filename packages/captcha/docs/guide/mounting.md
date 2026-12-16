# Mounting the routes

The package is framework-agnostic: two functions, two routes. This example uses
the Fetch API `Request` and `Response`, which Bun, Deno, Workers and most
frameworks share.

```ts
import { createChallenge, memoryReplayStore, verify } from '@softistx/captcha';

const secret = process.env.CAPTCHA_SECRET!;
const store = memoryReplayStore();

export async function challengeHandler(): Promise<Response> {
	const { token, salt, difficulty } = await createChallenge({ secret, scope: 'signup' });
	return Response.json({ token, salt, difficulty }, { headers: { 'cache-control': 'no-store' } });
}

export async function signupHandler(request: Request): Promise<Response> {
	const body = await request.json().catch(() => null);
	if (body?.website) return new Response(null, { status: 204 }); // honeypot, see below
	const result = await verify({
		secret,
		token: body?.token,
		nonce: body?.nonce,
		store,
		scope: 'signup',
	});
	if (!result.ok) return Response.json({ error: result.reason }, { status: 400 });
	// ... do the work
	return new Response(null, { status: 204 });
}
```

Never cache the challenge response: a cached challenge is a shared challenge,
and only the first submission passes.

## Scope

Give every protected form its own `scope` on both sides. A challenge issued for
`signup` is refused by `verify({ scope: 'login' })` with `scope`.

## What to send back

`reason` is for your logs and your front end's retry logic, not for the
attacker. A public answer can stay generic (`400`). On `expired` or `replayed`
the front end should fetch a new challenge and retry once.

## A honeypot

Add a text field a person never sees (hidden with CSS, `tabindex="-1"`,
`autocomplete="off"`), for example `website`. A bot that fills every field fills
it: answer with a success status and do nothing, so the bot learns nothing.

## A rate limit

A proof of work makes each request cost something; a rate limit caps how many
requests one address can make. Apply the limit to the challenge route and to
the protected route, and check it before `verify`. Both are needed: the limit
bounds a single attacker, the work bounds the cost of each attempt.

## Solving on the page

```ts
import { solve } from '@softistx/captcha/client';

let answer: Promise<{ token: string; nonce: string }> | undefined;

// when the form is shown
const start = () => {
	answer = fetch('/captcha').then((r) => r.json()).then((c) => solve(c));
};

// when the form is submitted
const submit = async (form: Record<string, unknown>) => {
	const { token, nonce } = await answer!;
	return fetch('/signup', { method: 'POST', body: JSON.stringify({ ...form, token, nonce }) });
};
```

Call `start()` again after a submission: a challenge is single use. Pass an
`AbortSignal` to `solve` to stop the worker when the form is closed.
