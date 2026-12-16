import { timingSafeEqual } from './equal';
import type { Secret } from './secret';
import type { ReplayStore } from './store';
import { readToken } from './token';
import { hasWork } from './work';

/** Why an answer was refused. See `docs/troubleshooting.md`. */
export type VerifyFailure =
	'invalid' | 'expired' | 'scope' | 'work' | 'replayed';

export type VerifyResult =
	| { readonly ok: true }
	| { readonly ok: false; readonly reason: VerifyFailure };

export interface VerifyOptions {
	/** The secret the challenge was signed with. */
	readonly secret: Secret;
	/** The token the browser sent back. */
	readonly token: unknown;
	/** The nonce the browser found. */
	readonly nonce: unknown;
	/** Where used challenges are remembered. */
	readonly store: ReplayStore;
	/** The scope the challenge must have been issued for. */
	readonly scope?: string;
	/** The clock, in epoch milliseconds. Defaults to `Date.now()`. */
	readonly now?: number;
}

/**
 * Checks an answer, in this order, and stops at the first failure:
 *
 * 1. the signature (`invalid`: malformed, tampered or another secret);
 * 2. the expiry (`expired`);
 * 3. the scope (`scope`);
 * 4. the work: `SHA-256(salt + nonce)` has `difficulty` leading zero bits
 *    (`work`);
 * 5. single use, through `store.consume` (`replayed`).
 *
 * Single use comes last, so a wrong answer never spends a challenge. It
 * never throws for a bad answer; a store that fails throws its own error.
 *
 * ```ts
 * const result = await verify({ secret, token, nonce, store, scope: 'signup' });
 * if (!result.ok) return new Response(result.reason, { status: 400 });
 * ```
 */
export async function verify(options: VerifyOptions): Promise<VerifyResult> {
	const claims = await readToken(options.secret, options.token);
	if (claims === null) return refused('invalid');
	const now = options.now ?? Date.now();
	if (now >= claims.expiresAt) return refused('expired');
	if (!timingSafeEqual(claims.scope ?? '', options.scope ?? '')) {
		return refused('scope');
	}
	if (!(await hasWork(claims.salt, options.nonce, claims.difficulty))) {
		return refused('work');
	}
	const first = await options.store.consume(
		claims.salt,
		claims.expiresAt - now,
	);
	return first ? { ok: true } : refused('replayed');
}

function refused(reason: VerifyFailure): VerifyResult {
	return { ok: false, reason };
}
