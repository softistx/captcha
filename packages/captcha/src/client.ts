import { SOLVER_SOURCE } from './solver-source';

export { SOLVER_SOURCE } from './solver-source';

/** What the browser needs of a challenge the server issued. */
export interface SolvableChallenge {
	readonly token: string;
	readonly salt: string;
	readonly difficulty: number;
}

/** What goes back to the server: the token, untouched, and the nonce found. */
export interface Solution {
	readonly token: string;
	readonly nonce: string;
}

export interface SolveOptions {
	/** Aborting stops the worker at once and rejects with the signal's reason. */
	readonly signal?: AbortSignal;
	/**
	 * A worker script to use instead of the inline Blob, for a page whose
	 * Content-Security-Policy has no `worker-src blob:`: serve
	 * `SOLVER_SOURCE` from your own origin and pass its URL.
	 */
	readonly workerUrl?: string | URL;
}

let blobUrl: string | undefined;

/**
 * The URL of the inline worker: one Blob URL per page, made on first use.
 * It needs `worker-src blob:` (or `script-src blob:`) in a strict
 * Content-Security-Policy; `workerUrl` is the way out.
 */
export function solverWorkerUrl(): string {
	blobUrl ??= URL.createObjectURL(
		new Blob([SOLVER_SOURCE], { type: 'text/javascript' }),
	);
	return blobUrl;
}

/**
 * Finds the nonce for a challenge, in a Web Worker so the page stays
 * responsive. The work is the whole cost to the visitor: about a second at the
 * default difficulty on a mid-range phone.
 *
 * ```ts
 * const challenge = await (await fetch('/captcha')).json();
 * const { token, nonce } = await solve(challenge, { signal });
 * await fetch('/signup', { method: 'POST', body: JSON.stringify({ token, nonce, ... }) });
 * ```
 *
 * Rejects with the signal's reason when aborted, and with an `Error` when
 * Web Workers are unavailable or the worker fails to start (a CSP without
 * `worker-src blob:`).
 */
export function solve(
	challenge: SolvableChallenge,
	options: SolveOptions = {},
): Promise<Solution> {
	const { signal } = options;
	return new Promise<Solution>((resolve, reject) => {
		if (signal?.aborted) {
			reject(signal.reason);
			return;
		}
		if (typeof Worker === 'undefined') {
			reject(
				new Error(
					'@softistx/captcha: Web Workers are not available in this environment',
				),
			);
			return;
		}
		let worker: Worker;
		try {
			worker = new Worker(options.workerUrl ?? solverWorkerUrl());
		} catch (cause) {
			reject(cause);
			return;
		}
		const onAbort = () => {
			worker.terminate();
			reject(signal?.reason);
		};
		const done = () => {
			signal?.removeEventListener('abort', onAbort);
			worker.terminate();
		};
		signal?.addEventListener('abort', onAbort, { once: true });
		worker.onmessage = (event: MessageEvent<{ nonce: string }>) => {
			done();
			resolve({ token: challenge.token, nonce: event.data.nonce });
		};
		worker.onerror = (event) => {
			done();
			reject(
				new Error(
					`@softistx/captcha: the solver worker failed${event.message ? `: ${event.message}` : ''}`,
				),
			);
		};
		worker.postMessage({
			salt: challenge.salt,
			difficulty: challenge.difficulty,
		});
	});
}
