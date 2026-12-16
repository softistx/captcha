import { describe, expect, test } from 'bun:test';
import { createChallenge } from './challenge';
import { solve } from './client';
import { SECRET } from './solve.fixtures';
import { SOLVER_SOURCE } from './solver-source';
import { memoryReplayStore } from './store';
import { verify } from './verify';

const workerUrl = URL.createObjectURL(
	new Blob([SOLVER_SOURCE], { type: 'text/javascript' }),
);

async function solved(difficulty: number, salt?: string) {
	const challenge = await createChallenge({ secret: SECRET, difficulty });
	const solvable = salt ? { ...challenge, salt } : challenge;
	const solution = await solve(solvable, { workerUrl });
	return { challenge, solution };
}

describe('solve', () => {
	test('finds a nonce the server accepts', async () => {
		for (const difficulty of [0, 1, 8, 12, 14]) {
			const { challenge, solution } = await solved(difficulty);
			expect(solution.token).toBe(challenge.token);
			const result = await verify({
				secret: SECRET,
				token: challenge.token,
				nonce: solution.nonce,
				store: memoryReplayStore(),
			});
			expect(result).toEqual({ ok: true });
		}
	});

	test('hashes like WebCrypto on a salt that needs two blocks', async () => {
		// The hash input is longer than 55 bytes: two compression blocks.
		const salt = 'long-salt-'.repeat(7);
		const challenge = await createChallenge({ secret: SECRET, difficulty: 12 });
		const { nonce } = await solve({ ...challenge, salt }, { workerUrl });
		const digest = new Uint8Array(
			await crypto.subtle.digest(
				'SHA-256',
				new TextEncoder().encode(salt + nonce),
			),
		);
		expect(digest[0]).toBe(0);
		expect((digest[1] ?? 255) >> 4).toBe(0);
	});

	test('a difficulty that is not a multiple of 8 is checked bit by bit', async () => {
		const challenge = await createChallenge({ secret: SECRET, difficulty: 13 });
		const { nonce } = await solve(challenge, { workerUrl });
		const digest = new Uint8Array(
			await crypto.subtle.digest(
				'SHA-256',
				new TextEncoder().encode(challenge.salt + nonce),
			),
		);
		expect(digest[0]).toBe(0);
		expect((digest[1] ?? 255) >> 3).toBe(0);
	});

	test('rejects with the reason when aborted', async () => {
		const challenge = await createChallenge({ secret: SECRET, difficulty: 32 });
		const controller = new AbortController();
		const pending = solve(challenge, { workerUrl, signal: controller.signal });
		setTimeout(() => controller.abort(new Error('stopped')), 20);
		await expect(pending).rejects.toThrow('stopped');
	});

	test('rejects at once for a signal already aborted', async () => {
		const challenge = await createChallenge({ secret: SECRET, difficulty: 1 });
		const signal = AbortSignal.abort(new Error('before'));
		await expect(solve(challenge, { workerUrl, signal })).rejects.toThrow(
			'before',
		);
	});
});
