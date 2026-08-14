export interface MatchRange {
	start: number;
	end: number;
}

export interface SearchOptions {
	wholeWord: boolean;
	caseSensitive: boolean;
}

export function escapeRegExp(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildSearchRegex(text: string, options: SearchOptions): RegExp {
	if (text.length === 0) {
		return /.^/g;
	}
	let pattern = escapeRegExp(text);
	if (options.wholeWord) {
		pattern = `(?<![\\w$])${pattern}(?![\\w$])`;
	}
	return new RegExp(pattern, options.caseSensitive ? 'g' : 'gi');
}

export function findMatches(documentText: string, regex: RegExp): MatchRange[] {
	const matches: MatchRange[] = [];
	regex.lastIndex = 0;
	let match: RegExpExecArray | null;
	while ((match = regex.exec(documentText)) !== null) {
		if (match[0].length === 0) {
			regex.lastIndex += 1;
			continue;
		}
		matches.push({ start: match.index, end: match.index + match[0].length });
	}
	return matches;
}

export function targetFromSelection(
	selectedText: string,
	wordAtCursor: string | undefined
): { text: string; wholeWord: boolean } | undefined {
	const trimmed = selectedText.trim();
	if (trimmed.length > 0) {
		return { text: trimmed, wholeWord: false };
	}
	if (wordAtCursor) {
		return { text: wordAtCursor, wholeWord: true };
	}
	return undefined;
}

export function sameHighlight(
	a: { text: string; wholeWord: boolean; caseSensitive: boolean },
	b: { text: string; wholeWord: boolean; caseSensitive: boolean }
): boolean {
	const left = a.caseSensitive ? a.text : a.text.toLowerCase();
	const right = b.caseSensitive ? b.text : b.text.toLowerCase();
	return left === right && a.wholeWord === b.wholeWord && a.caseSensitive === b.caseSensitive;
}

export function nextMatchIndex(
	ranges: MatchRange[],
	offset: number,
	direction: 1 | -1
): number {
	if (ranges.length === 0) {
		return -1;
	}
	if (direction === 1) {
		const found = ranges.findIndex((range) => range.start > offset);
		return found === -1 ? 0 : found;
	}
	for (let index = ranges.length - 1; index >= 0; index--) {
		if (ranges[index].end < offset) {
			return index;
		}
	}
	return ranges.length - 1;
}

export function isStoredHighlight(value: unknown): value is {
	text: string;
	wholeWord: boolean;
	caseSensitive: boolean;
	colorIndex: number;
} {
	if (typeof value !== 'object' || value === null) {
		return false;
	}
	const item = value as Record<string, unknown>;
	return (
		typeof item.text === 'string' &&
		item.text.length > 0 &&
		typeof item.wholeWord === 'boolean' &&
		typeof item.caseSensitive === 'boolean' &&
		typeof item.colorIndex === 'number' &&
		Number.isInteger(item.colorIndex) &&
		item.colorIndex >= 0
	);
}
