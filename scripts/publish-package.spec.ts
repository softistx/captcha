import { describe, expect, test } from 'bun:test';
import { type PublishDeps, publishPackage } from './publish-package';

const PKG = {
	name: '@softistx/captcha',
	version: '1.0.0',
	dir: '.',
	deps: new Set<string>(),
};

function deps(output: string): PublishDeps {
	return {
		isPublished: async () => false,
		missingEntryPoints: async () => [],
		publishTo: async () => ({ ok: false, output }),
		sleep: async () => {},
		log: () => {},
		error: () => {},
	};
}

describe('publishPackage on an "already there" answer', () => {
	test.each([
		'403 Forbidden - You cannot publish over the previously published versions: 1.0.0.',
		'E409 409 Conflict - Cannot publish over previously staged version 1.0.0',
	])('skips: %s', async (output) => {
		expect(await publishPackage(PKG, deps(output))).toEqual({
			failed: false,
			published: false,
			tag: undefined,
		});
	});

	test('a 403 for a missing right is a failure', async () => {
		const outcome = await publishPackage(
			PKG,
			deps('403 Forbidden - You do not have permission to publish'),
		);
		expect(outcome.failed).toBe(true);
	});
});
