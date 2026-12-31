import { describe, expect, test } from 'bun:test';
import { diagnosticsOf, probeSource } from './consumer';

const OURS = ['@softistx/captcha', '@softistx/captcha-redis'];

describe('diagnosticsOf', () => {
	test('counts our packages, the probe and options as ours', () => {
		const output = [
			'../node_modules/@softistx/captcha/dist/index.d.ts(1,1): error TS2834: Relative import paths need explicit file extensions.',
			"index.ts(1,1): error TS2305: Module has no exported member 'x'.",
			"error TS5023: Unknown compiler option 'x'.",
		].join('\n');
		expect(diagnosticsOf(output, OURS).ours).toHaveLength(3);
	});

	test('counts a dependency, even nested in our package, as others', () => {
		const output = [
			'../node_modules/@softistx/redis/dist/index.d.ts(1,1): error TS2834: x',
			'../node_modules/@softistx/captcha/node_modules/zod/index.d.ts(1,1): error TS2305: x',
		].join('\n');
		const found = diagnosticsOf(output, OURS);
		expect(found.ours).toEqual([]);
		expect(found.others).toHaveLength(2);
	});
});

describe('probeSource', () => {
	test('imports every subpath and keeps it', () => {
		expect(probeSource(['a', 'a/b'])).toBe(
			'import * as m0 from "a";\nimport * as m1 from "a/b";\nexport const all = [m0, m1];\n',
		);
	});
});
