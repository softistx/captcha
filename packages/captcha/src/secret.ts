import { utf8 } from './encoding';

/** The shortest secret accepted, in bytes. */
export const MIN_SECRET_BYTES = 16;

/** The key material of a challenge: a string (UTF-8) or raw bytes. */
export type Secret = string | Uint8Array;

/**
 * Imports the HMAC-SHA256 key for `secret`. A secret under 16 bytes is a
 * programming error and throws `TypeError`: a short secret makes the
 * signature guessable, so it is refused rather than used.
 */
export function importKey(
	secret: Secret,
	usage: 'sign' | 'verify',
): Promise<CryptoKey> {
	const bytes = typeof secret === 'string' ? utf8(secret) : secret;
	if (bytes.byteLength < MIN_SECRET_BYTES) {
		throw new TypeError(
			`@softistx/captcha: the secret must be at least ${MIN_SECRET_BYTES} bytes, got ${bytes.byteLength}`,
		);
	}
	return crypto.subtle.importKey(
		'raw',
		bytes as Uint8Array<ArrayBuffer>,
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		[usage],
	);
}
