import { toBase64Url } from './encoding';
import type { Secret } from './secret';
import { signToken } from './token';

/**
 * The default difficulty, in leading zero bits: 2^19 hashes on average, about
 * a second on a mid-range phone. See `docs/guide/difficulty.md`.
 */
export const DEFAULT_DIFFICULTY = 19;

/** The hardest difficulty accepted: past it nobody can solve a challenge. */
export const MAX_DIFFICULTY = 32;

/** The default life of a challenge, in milliseconds (10 minutes). */
export const DEFAULT_TTL_MS = 600_000;

export interface CreateChallengeOptions {
	/** The server's signing secret, at least 16 bytes. */
	readonly secret: Secret;
	/** Leading zero bits of the hash, 0 to 32. Defaults to 19. */
	readonly difficulty?: number;
	/** How long the challenge lives, in milliseconds. Defaults to 10 minutes. */
	readonly ttlMs?: number;
	/** What the challenge is for (`'signup'`, `'contact'`): `verify` must be given the same. */
	readonly scope?: string;
	/** The clock, in epoch milliseconds. Defaults to `Date.now()`. */
	readonly now?: number;
}

/** What the server sends to the browser. */
export interface Challenge {
	/** The signed token; sent back untouched with the nonce. */
	readonly token: string;
	/** The random text the browser hashes with its nonce. */
	readonly salt: string;
	/** Leading zero bits the hash must start with. */
	readonly difficulty: number;
	/** Epoch milliseconds after which the challenge is refused. */
	readonly expiresAt: number;
}

/**
 * Issues a challenge: a fresh random salt, signed together with the
 * difficulty, the expiry and the scope. Nothing is stored: the token is the
 * whole state until it is verified.
 *
 * ```ts
 * const challenge = await createChallenge({ secret, scope: 'signup' });
 * return Response.json(challenge);
 * ```
 *
 * Throws `RangeError` for a difficulty outside 0 to 32 or a non-positive
 * `ttlMs`, and `TypeError` for a secret under 16 bytes.
 */
export async function createChallenge(
	options: CreateChallengeOptions,
): Promise<Challenge> {
	const difficulty = options.difficulty ?? DEFAULT_DIFFICULTY;
	const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
	if (
		!Number.isInteger(difficulty) ||
		difficulty < 0 ||
		difficulty > MAX_DIFFICULTY
	) {
		throw new RangeError(
			`@softistx/captcha: difficulty must be an integer from 0 to ${MAX_DIFFICULTY}, got ${difficulty}`,
		);
	}
	if (!Number.isFinite(ttlMs) || ttlMs <= 0) {
		throw new RangeError(
			`@softistx/captcha: ttlMs must be a positive number, got ${ttlMs}`,
		);
	}
	const salt = toBase64Url(crypto.getRandomValues(new Uint8Array(16)));
	const expiresAt = Math.floor((options.now ?? Date.now()) + ttlMs);
	const scope = options.scope ?? null;
	const token = await signToken(options.secret, {
		salt,
		difficulty,
		expiresAt,
		scope,
	});
	return { token, salt, difficulty, expiresAt };
}
