/**
 * Where used challenges are remembered, so each one is accepted once.
 *
 * `consume` answers `true` the first time it sees `id` and `false` after, for
 * `ttlMs` milliseconds (the challenge's remaining life: once it has expired
 * it is refused as `expired` anyway). A store that cannot answer throws:
 * `verify` then throws too, so an outage is never taken for a valid answer.
 */
export interface ReplayStore {
	consume(id: string, ttlMs: number): Promise<boolean>;
}

export interface MemoryReplayStoreOptions {
	/** The clock, in epoch milliseconds. Defaults to `Date.now`. */
	readonly now?: () => number;
}

/**
 * A `ReplayStore` in this process's memory. For tests and for a single
 * process: two processes, or a restart, each start with an empty memory, so a
 * deployment with several instances uses `@softistx/captcha-redis`.
 */
export function memoryReplayStore(
	options: MemoryReplayStoreOptions = {},
): ReplayStore {
	const now = options.now ?? Date.now;
	const seen = new Map<string, number>();
	let sweptAt = Number.NEGATIVE_INFINITY;
	return {
		async consume(id, ttlMs) {
			const at = now();
			// Expired entries go once a second, not on every call.
			if (at - sweptAt >= 1000) {
				sweptAt = at;
				for (const [key, until] of seen) {
					if (until <= at) seen.delete(key);
				}
			}
			const until = seen.get(id);
			if (until !== undefined && until > at) return false;
			seen.set(id, at + Math.max(ttlMs, 1));
			return true;
		},
	};
}
