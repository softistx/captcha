import { describe, expect, test } from 'bun:test';
import { trustHint } from './publish-package';
import { publishTo, type Run } from './publish-registries';
import { isAlreadyPublishedError } from './publish-transient';

describe('publishTo', () => {
	test('packs with Bun, then publishes that tarball with npm, with no token', async () => {
		const calls: string[][] = [];
		const run: Run = async (command) => {
			calls.push(command);
			return { exitCode: 0, output: '' };
		};
		expect(await publishTo('.', false, run)).toEqual({ ok: true, output: '' });
		const [pack = [], publish = []] = calls;
		const tarball = pack[4] ?? '';
		expect(pack).toEqual([
			'bun',
			'pm',
			'pack',
			'--filename',
			tarball,
			'--quiet',
		]);
		expect(publish).toEqual([
			'npm',
			'publish',
			tarball,
			'--registry=https://registry.npmjs.org/',
			'--access',
			'public',
		]);
	});

	test('publishes nothing when packing fails', async () => {
		const calls: string[][] = [];
		const run: Run = async (command) => {
			calls.push(command);
			return { exitCode: 1, output: 'no' };
		};
		expect(await publishTo('.', false, run)).toEqual({
			ok: false,
			output: 'no',
		});
		expect(calls).toHaveLength(1);
	});
});

test('a refused publish names the trust command', () => {
	expect(trustHint('@softistx/captcha', 'npm error code ENEEDAUTH')).toContain(
		'npm trust github @softistx/captcha --repo softistx/captcha --file publish.yml --allow-publish',
	);
	expect(trustHint('@softistx/captcha', 'npm error code E503')).toBeUndefined();
});

test("npm's own check before sending counts as already published", () => {
	expect(
		isAlreadyPublishedError(
			'npm error You cannot publish over the previously published versions: 1.0.0.',
		),
	).toBe(true);
});
