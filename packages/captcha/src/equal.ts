import { utf8 } from './encoding';

/**
 * Whether two strings are equal, in time that depends on the longer length
 * only, never on where they first differ.
 */
export function timingSafeEqual(a: string, b: string): boolean {
	const x = utf8(a);
	const y = utf8(b);
	let diff = x.length ^ y.length;
	const length = Math.max(x.length, y.length);
	for (let i = 0; i < length; i++) {
		diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
	}
	return diff === 0;
}
