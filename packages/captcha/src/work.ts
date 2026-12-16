import { utf8 } from './encoding';

/** The longest nonce accepted, in characters. */
export const MAX_NONCE_LENGTH = 64;

/** How many zero bits `bytes` starts with. */
export function leadingZeroBits(bytes: Uint8Array): number {
	let bits = 0;
	for (const byte of bytes) {
		if (byte === 0) {
			bits += 8;
			continue;
		}
		return bits + Math.clz32(byte) - 24;
	}
	return bits;
}

/**
 * Whether `SHA-256(salt + nonce)` starts with `difficulty` zero bits. The
 * hash input is the UTF-8 text of the salt followed by the nonce, which is
 * what the client's solver hashes too.
 */
export async function hasWork(
	salt: string,
	nonce: unknown,
	difficulty: number,
): Promise<boolean> {
	if (
		typeof nonce !== 'string' ||
		nonce.length === 0 ||
		nonce.length > MAX_NONCE_LENGTH
	) {
		return false;
	}
	const digest = await crypto.subtle.digest('SHA-256', utf8(salt + nonce));
	return leadingZeroBits(new Uint8Array(digest)) >= difficulty;
}
