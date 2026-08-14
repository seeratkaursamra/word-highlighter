import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
	buildSearchRegex,
	escapeRegExp,
	findMatches,
	isStoredHighlight,
	nextMatchIndex,
	sameHighlight,
	targetFromSelection,
} from './matching';
import { nextUnusedColorIndex } from './colors';

describe('escapeRegExp', () => {
	it('escapes regex metacharacters', () => {
		assert.equal(escapeRegExp('foo.bar(baz)'), 'foo\\.bar\\(baz\\)');
	});
});

describe('findMatches', () => {
	const sample = [
		'const userId = user.id;',
		'log(userId);',
		'const user = loadUser();',
		'notify(user, USER);',
	].join('\n');

	it('highlights whole words only', () => {
		const regex = buildSearchRegex('user', { wholeWord: true, caseSensitive: true });
		const matches = findMatches(sample, regex).map((m) => sample.slice(m.start, m.end));
		assert.deepEqual(matches, ['user', 'user', 'user']);
	});

	it('highlights substrings when wholeWord is false', () => {
		const regex = buildSearchRegex('user', { wholeWord: false, caseSensitive: true });
		const matches = findMatches(sample, regex);
		assert.equal(matches.length, 5);
	});

	it('respects case insensitivity', () => {
		const regex = buildSearchRegex('user', { wholeWord: true, caseSensitive: false });
		const matches = findMatches(sample, regex).map((m) => sample.slice(m.start, m.end));
		assert.deepEqual(matches, ['user', 'user', 'user', 'USER']);
	});

	it('treats $ as part of an identifier boundary', () => {
		const text = 'foo $foo foo$bar foo';
		const regex = buildSearchRegex('foo', { wholeWord: true, caseSensitive: true });
		const matches = findMatches(text, regex).map((m) => text.slice(m.start, m.end));
		assert.deepEqual(matches, ['foo', 'foo']);
	});

	it('treats regex metacharacters as literals', () => {
		const text = 'value = foo.bar(); call(fooXbar);';
		const regex = buildSearchRegex('foo.bar', { wholeWord: false, caseSensitive: true });
		const matches = findMatches(text, regex);
		assert.equal(matches.length, 1);
		assert.equal(text.slice(matches[0].start, matches[0].end), 'foo.bar');
	});

	it('does not hang on empty search text', () => {
		const regex = buildSearchRegex('', { wholeWord: true, caseSensitive: true });
		assert.deepEqual(findMatches('abc', regex), []);
	});

	it('finds every occurrence in the demo sample', () => {
		const demo = [
			'function loadUser(userId: string) {',
			'\tconst user = findUser(userId);',
			'\tif (!user) {',
			'\t\tlog(`missing user ${userId}`);',
			'\t\treturn undefined;',
			'\t}',
			'',
			'\tnotify(user, userId);',
			'\treturn user;',
			'}',
		].join('\n');

		const userId = findMatches(demo, buildSearchRegex('userId', { wholeWord: true, caseSensitive: true }));
		const user = findMatches(demo, buildSearchRegex('user', { wholeWord: true, caseSensitive: true }));
		assert.equal(userId.length, 4);
		assert.equal(user.length, 5);
	});
});

describe('targetFromSelection', () => {
	it('uses the selection as a substring match', () => {
		assert.deepEqual(targetFromSelection('userId', 'ignored'), {
			text: 'userId',
			wholeWord: false,
		});
	});

	it('trims surrounding whitespace on selections', () => {
		assert.deepEqual(targetFromSelection('  userId  ', 'ignored'), {
			text: 'userId',
			wholeWord: false,
		});
	});

	it('falls back to the word at the cursor', () => {
		assert.deepEqual(targetFromSelection('', 'count'), {
			text: 'count',
			wholeWord: true,
		});
	});

	it('ignores whitespace-only selections', () => {
		assert.deepEqual(targetFromSelection('   ', 'count'), {
			text: 'count',
			wholeWord: true,
		});
	});

	it('returns undefined when there is nothing to highlight', () => {
		assert.equal(targetFromSelection('', undefined), undefined);
		assert.equal(targetFromSelection('   ', undefined), undefined);
	});
});

describe('sameHighlight', () => {
	it('compares case-insensitively when asked', () => {
		assert.equal(
			sameHighlight(
				{ text: 'User', wholeWord: true, caseSensitive: false },
				{ text: 'user', wholeWord: true, caseSensitive: false }
			),
			true
		);
	});

	it('treats case-sensitive and case-insensitive rules as different', () => {
		assert.equal(
			sameHighlight(
				{ text: 'user', wholeWord: true, caseSensitive: true },
				{ text: 'user', wholeWord: true, caseSensitive: false }
			),
			false
		);
	});
});

describe('nextMatchIndex', () => {
	const ranges = [
		{ start: 0, end: 3 },
		{ start: 8, end: 11 },
		{ start: 12, end: 15 },
	];

	it('moves forward and wraps', () => {
		assert.equal(nextMatchIndex(ranges, 0, 1), 1);
		assert.equal(nextMatchIndex(ranges, 8, 1), 2);
		assert.equal(nextMatchIndex(ranges, 12, 1), 0);
	});

	it('moves backward and wraps', () => {
		assert.equal(nextMatchIndex(ranges, 1, -1), 2);
		assert.equal(nextMatchIndex(ranges, 10, -1), 0);
		assert.equal(nextMatchIndex(ranges, 14, -1), 1);
	});

	it('returns -1 when there are no matches', () => {
		assert.equal(nextMatchIndex([], 0, 1), -1);
	});
});

describe('isStoredHighlight', () => {
	it('accepts a complete highlight', () => {
		assert.equal(
			isStoredHighlight({ text: 'user', wholeWord: true, caseSensitive: true, colorIndex: 0 }),
			true
		);
	});

	it('rejects empty or malformed records', () => {
		assert.equal(isStoredHighlight({ text: '', wholeWord: true, caseSensitive: true, colorIndex: 0 }), false);
		assert.equal(isStoredHighlight({ text: 'user' }), false);
		assert.equal(isStoredHighlight(null), false);
	});
});

describe('nextUnusedColorIndex', () => {
	it('picks the first free color', () => {
		assert.equal(nextUnusedColorIndex([0, 2], 4, 0), 1);
	});

	it('wraps when every color is in use', () => {
		assert.equal(nextUnusedColorIndex([0, 1, 2], 3, 1), 1);
	});

	it('returns 0 for an empty palette', () => {
		assert.equal(nextUnusedColorIndex([], 0, 0), 0);
	});
});
