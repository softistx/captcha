import { hasWork } from './work';

/** A secret of 32 bytes made for the run: a fixture holds no real key. */
export const SECRET = crypto.getRandomValues(new Uint8Array(32));

/** Finds a nonce the slow way, with WebCrypto, for the specs of the server. */
export async function findNonce(
	salt: string,
	difficulty: number,
): Promise<string> {
	for (let n = 0; ; n++) {
		if (await hasWork(salt, String(n), difficulty)) return String(n);
	}
}

/** A nonce that does not satisfy `difficulty` for `salt`. */
export async function findBadNonce(
	salt: string,
	difficulty: number,
): Promise<string> {
	for (let n = 0; ; n++) {
		if (!(await hasWork(salt, String(n), difficulty))) return String(n);
	}
}
