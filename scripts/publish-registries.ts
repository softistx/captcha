/**
 * The registry `scripts/publish.ts` publishes to: registry.npmjs.org, and
 * nothing else (owner, 2026-11-19; it replaces the 30 days of dual publishing
 * to npm.softistx.com and GitHub Packages).
 */

import { rmSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { constants, tmpdir } from 'node:os';
import { join } from 'node:path';
import { $ } from 'bun';

export type Registry = {
	/** What the logs call it. */
	label: string;
	/** With a trailing slash, as `npm publish --registry` reads it. */
	url: string;
};

export const NPMJS: Registry = {
	label: 'npmjs',
	url: 'https://registry.npmjs.org/',
};

/**
 * Already on this registry at this exact version? This reads the package's
 * document, anonymously (the packages are public), and looks the version up.
 * Only a 404 means "never published"; any other refusal, a registry that does
 * not answer and a 200 that is not a package document each throw rather than
 * letting `npm publish` try a version that may exist.
 */
export async function isPublished(
	name: string,
	version: string,
	fetcher: typeof fetch = fetch,
	registry: Registry = NPMJS,
): Promise<boolean> {
	const res = await fetcher(`${registry.url}${name.replace('/', '%2F')}`).catch(
		(error: unknown) => {
			throw new Error(
				`${name}: ${registry.label} did not answer (${error instanceof Error ? error.message : String(error)})`,
			);
		},
	);
	if (res.status === 404) return false;
	if (!res.ok) {
		throw new Error(`${name}: ${registry.label} answered ${res.status}`);
	}
	const doc = (await res.json().catch(() => null)) as {
		versions?: unknown;
	} | null;
	const versions = doc?.versions;
	if (typeof versions !== 'object' || versions === null) {
		throw new Error(
			`${name}: ${registry.label} answered an unreadable document`,
		);
	}
	return (versions as Record<string, unknown>)[version] !== undefined;
}

const cleanups = new Set<() => void>();

function leave(signal: 'SIGINT' | 'SIGTERM'): void {
	for (const cleanup of cleanups) {
		try {
			cleanup();
		} catch {
			// Best effort: the others still run, and the process is leaving.
		}
	}
	process.exit(128 + constants.signals[signal]);
}
const onInt = () => leave('SIGINT');
const onTerm = () => leave('SIGTERM');

/**
 * Runs `cleanup` synchronously when SIGINT or SIGTERM arrives, then exits with
 * `128 + <signal>`; every registered cleanup runs before the exit. Returns the
 * function that unregisters it, which removes the listeners with the last one.
 */
export function cleanupOnSignal(cleanup: () => void): () => void {
	if (cleanups.size === 0) {
		process.on('SIGINT', onInt);
		process.on('SIGTERM', onTerm);
	}
	cleanups.add(cleanup);
	return () => {
		cleanups.delete(cleanup);
		if (cleanups.size === 0) {
			process.off('SIGINT', onInt);
			process.off('SIGTERM', onTerm);
		}
	};
}

/** What a command ran as: its exit code and both streams. */
export type Run = (
	command: string[],
	cwd: string,
) => Promise<{ exitCode: number; output: string }>;

// The child inherits the environment, which is how npm gets GitHub's
// ACTIONS_ID_TOKEN_REQUEST_URL and ACTIONS_ID_TOKEN_REQUEST_TOKEN.
const shellRun: Run = async (command, cwd) => {
	const result = await $`${command}`.cwd(cwd).quiet().nothrow();
	return {
		exitCode: result.exitCode,
		output: `${result.stdout.toString()}${result.stderr.toString()}`,
	};
};

/**
 * Packs the package with `bun pm pack` (it rewrites `workspace:` ranges) into
 * a temporary directory, then publishes that tarball with `npm publish`, the
 * one of the two that supports trusted publishing. No token and no config file
 * is written. The directory is removed afterwards, also on an interrupt.
 * `dryRun` adds `--dry-run`. `run` executes a command; a spec replaces it.
 */
export async function publishTo(
	dir: string,
	dryRun = false,
	run: Run = shellRun,
): Promise<{ ok: boolean; output: string }> {
	const tmp = await mkdtemp(join(tmpdir(), 'captcha-publish-'));
	const forget = cleanupOnSignal(() =>
		rmSync(tmp, { recursive: true, force: true }),
	);
	try {
		const tarball = join(tmp, 'package.tgz');
		let result = await run(
			['bun', 'pm', 'pack', '--filename', tarball, '--quiet'],
			dir,
		);
		if (result.exitCode === 0) {
			result = await run(
				[
					'npm',
					'publish',
					tarball,
					`--registry=${NPMJS.url}`,
					'--access',
					'public',
					...(dryRun ? ['--dry-run'] : []),
				],
				tmp,
			);
		}
		return { ok: result.exitCode === 0, output: result.output };
	} finally {
		forget();
		await rm(tmp, { recursive: true, force: true });
	}
}
