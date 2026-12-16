import { fromBase64Url, fromUtf8, toBase64Url, utf8 } from './encoding';
import { importKey, type Secret } from './secret';

/** What a token carries, all of it covered by the signature. */
export interface TokenClaims {
	/** The random salt; also the challenge's single-use id. */
	readonly salt: string;
	readonly difficulty: number;
	/** Epoch milliseconds. */
	readonly expiresAt: number;
	readonly scope: string | null;
}

/** `<claims base64url>.<signature base64url>`, the signature over the first part. */
export async function signToken(
	secret: Secret,
	claims: TokenClaims,
): Promise<string> {
	const body = toBase64Url(
		utf8(
			JSON.stringify({
				v: 1,
				s: claims.salt,
				d: claims.difficulty,
				e: claims.expiresAt,
				c: claims.scope,
			}),
		),
	);
	const key = await importKey(secret, 'sign');
	const signature = await crypto.subtle.sign('HMAC', key, utf8(body));
	return `${body}.${toBase64Url(new Uint8Array(signature))}`;
}

/**
 * The claims of a token whose signature is good, or `null` for anything else:
 * malformed, truncated, signed with another secret or altered. The signature
 * is checked with WebCrypto's `verify`, which is constant time, before the
 * claims are even parsed.
 */
export async function readToken(
	secret: Secret,
	token: unknown,
): Promise<TokenClaims | null> {
	if (typeof token !== 'string' || token.length > 1024) return null;
	const parts = token.split('.');
	if (parts.length !== 2) return null;
	const [body, signature] = parts as [string, string];
	const signatureBytes = fromBase64Url(signature);
	if (signatureBytes === null) return null;
	const key = await importKey(secret, 'verify');
	const good = await crypto.subtle.verify(
		'HMAC',
		key,
		signatureBytes,
		utf8(body),
	);
	if (!good) return null;
	return parseClaims(body);
}

function parseClaims(body: string): TokenClaims | null {
	const bytes = fromBase64Url(body);
	const text = bytes === null ? null : fromUtf8(bytes);
	if (text === null) return null;
	let value: unknown;
	try {
		value = JSON.parse(text);
	} catch {
		return null;
	}
	if (typeof value !== 'object' || value === null) return null;
	const claims = value as Record<string, unknown>;
	if (
		claims['v'] !== 1 ||
		typeof claims['s'] !== 'string' ||
		!Number.isInteger(claims['d']) ||
		!Number.isFinite(claims['e']) ||
		(claims['c'] !== null && typeof claims['c'] !== 'string')
	) {
		return null;
	}
	return {
		salt: claims['s'],
		difficulty: claims['d'] as number,
		expiresAt: claims['e'] as number,
		scope: claims['c'] as string | null,
	};
}
