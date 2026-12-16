#!/usr/bin/env bun
/**
 * `bun run check:public`: this repository is public, so no tracked file may
 * hold a secret or a private name.
 *
 * Two checks over `git ls-files`:
 *
 * - secret shapes: a private key block, an npm or GitHub token, a Font Awesome
 *   Pro licence file;
 * - private names: every line of the file named by `$PRIVATE_NAMES_FILE`
 *   (one name per line, kept outside this repository, since a list of private
 *   names has no place in a public one) must not appear, in any case.
 */

import { readFileSync } from 'node:fs';
import { $ } from 'bun';

const SECRET_SHAPES: ReadonlyArray<readonly [string, RegExp]> = [
	['a private key block', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
	['an npm token', /npm_[A-Za-z0-9]{36}/],
	['a GitHub token', /gh[pousr]_[A-Za-z0-9]{36,}/],
	['a Font Awesome Pro file', /fontawesome-pro|@fortawesome\/pro-/i],
];

/** Lines of `text`, trimmed, without blanks and comments. */
export function namesIn(text: string): string[] {
	return text
		.split('\n')
		.map((line) => line.trim())
		.filter((line) => line !== '' && !line.startsWith('#'));
}

/** One line per finding: `file: what`. */
export function findings(
	files: ReadonlyMap<string, string>,
	names: readonly string[],
): string[] {
	const found: string[] = [];
	for (const [file, text] of files) {
		for (const [label, shape] of SECRET_SHAPES) {
			if (shape.test(text)) found.push(`${file}: holds ${label}`);
		}
		const lower = text.toLowerCase();
		for (const name of names) {
			if (lower.includes(name.toLowerCase())) {
				found.push(`${file}: names a private application`);
				break;
			}
		}
	}
	return found;
}

if (import.meta.main) {
	const listed = (await $`git ls-files`.text()).split('\n').filter(Boolean);
	const files = new Map<string, string>();
	for (const file of listed) {
		if (file === 'bun.lock' || file === 'scripts/check-public.ts') continue;
		try {
			files.set(file, readFileSync(file, 'utf8'));
		} catch {
			// A deleted or unreadable path is not a finding.
		}
	}
	const namesFile = process.env['PRIVATE_NAMES_FILE'];
	const names = namesFile ? namesIn(readFileSync(namesFile, 'utf8')) : [];
	const found = findings(files, names);
	for (const line of found) console.error(line);
	if (found.length === 0) {
		console.log(
			`check:public: ${files.size} files clean${names.length === 0 ? ' (no $PRIVATE_NAMES_FILE: names not checked)' : ''}`,
		);
	}
	process.exit(found.length === 0 ? 0 : 1);
}
