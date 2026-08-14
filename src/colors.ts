export interface HighlightColor {
	name: string;
	background: string;
	overview: string;
}

export const DEFAULT_COLORS: HighlightColor[] = [
	{ name: 'Gold', background: 'rgba(255, 215, 0, 0.45)', overview: '#FFD700' },
	{ name: 'Sky', background: 'rgba(64, 156, 255, 0.40)', overview: '#409CFF' },
	{ name: 'Pink', background: 'rgba(255, 105, 180, 0.40)', overview: '#FF69B4' },
	{ name: 'Lime', background: 'rgba(50, 205, 50, 0.40)', overview: '#32CD32' },
	{ name: 'Orange', background: 'rgba(255, 140, 0, 0.45)', overview: '#FF8C00' },
	{ name: 'Violet', background: 'rgba(186, 85, 211, 0.40)', overview: '#BA55D3' },
	{ name: 'Red', background: 'rgba(255, 82, 82, 0.40)', overview: '#FF5252' },
	{ name: 'Cyan', background: 'rgba(0, 206, 209, 0.40)', overview: '#00CED1' },
];

export function nextUnusedColorIndex(used: number[], paletteSize: number, startAt = 0): number {
	if (paletteSize <= 0) {
		return 0;
	}
	const occupied = new Set(used);
	for (let offset = 0; offset < paletteSize; offset++) {
		const index = (startAt + offset) % paletteSize;
		if (!occupied.has(index)) {
			return index;
		}
	}
	return startAt % paletteSize;
}
