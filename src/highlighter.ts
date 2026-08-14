import * as vscode from 'vscode';
import { DEFAULT_COLORS, HighlightColor, nextUnusedColorIndex } from './colors';
import {
	buildSearchRegex,
	findMatches,
	isStoredHighlight,
	nextMatchIndex,
	sameHighlight,
	targetFromSelection,
} from './matching';

const STORAGE_KEY = 'wordHighlighter.highlights';

interface StoredHighlight {
	text: string;
	wholeWord: boolean;
	caseSensitive: boolean;
	colorIndex: number;
}

interface Highlight extends StoredHighlight {
	decorationType: vscode.TextEditorDecorationType;
}

export class WordHighlighter implements vscode.Disposable {
	private highlights: Highlight[] = [];
	private nextColorStart = 0;
	private refreshTimer: ReturnType<typeof setTimeout> | undefined;
	private readonly statusBar: vscode.StatusBarItem;
	private readonly subscriptions: vscode.Disposable[] = [];

	constructor(private readonly context: vscode.ExtensionContext) {
		this.statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
		this.statusBar.command = 'wordHighlighter.list';
		this.statusBar.tooltip = 'Click to remove a highlight';
		this.subscriptions.push(this.statusBar);

		this.restore();
		this.applyAll();
		this.updateStatusBar();
		this.updateContextKeys();

		this.subscriptions.push(
			vscode.window.onDidChangeActiveTextEditor(() => {
				this.applyAll();
				this.updateContextKeys();
			}),
			vscode.window.onDidChangeVisibleTextEditors(() => this.applyAll()),
			vscode.window.onDidChangeTextEditorSelection(() => this.updateContextKeys()),
			vscode.workspace.onDidChangeTextDocument((event) => {
				if (vscode.window.visibleTextEditors.some((editor) => editor.document === event.document)) {
					this.scheduleRefresh();
				}
			}),
			vscode.workspace.onDidChangeConfiguration((event) => {
				if (event.affectsConfiguration('wordHighlighter')) {
					this.recreateDecorations();
					this.applyAll();
				}
			})
		);
	}

	toggle(colorIndex?: number): void {
		const editor = vscode.window.activeTextEditor;
		if (!editor) {
			return;
		}

		const target = this.targetFromEditor(editor);
		if (!target) {
			void vscode.window.showInformationMessage(
				'Place the cursor on a word, or select text, then highlight it.'
			);
			return;
		}

		const caseSensitive = this.caseSensitive();
		const existing = this.findHighlight({ ...target, caseSensitive });
		if (existing && colorIndex === undefined) {
			this.removeHighlight(existing);
			return;
		}
		if (existing && colorIndex !== undefined) {
			existing.colorIndex = colorIndex;
			existing.decorationType.dispose();
			existing.decorationType = this.createDecoration(colorIndex);
			this.persist();
			this.applyAll();
			this.updateStatusBar();
			return;
		}

		this.addHighlight({
			...target,
			caseSensitive,
			colorIndex: colorIndex ?? this.pickColor(),
		});
	}

	async highlightWithColor(): Promise<void> {
		const colors = this.palette();
		const picked = await vscode.window.showQuickPick(
			colors.map((color, index) => ({
				label: `$(symbol-color) ${color.name}`,
				index,
			})),
			{ placeHolder: 'Pick a highlight color' }
		);
		if (picked) {
			this.toggle(picked.index);
		}
	}

	removeAtCursor(): void {
		const editor = vscode.window.activeTextEditor;
		if (!editor) {
			return;
		}

		const existing =
			this.highlightAtCursor(editor) ??
			(() => {
				const target = this.targetFromEditor(editor);
				return target
					? this.findHighlight({ ...target, caseSensitive: this.caseSensitive() })
					: undefined;
			})();

		if (existing) {
			this.removeHighlight(existing);
		}
	}

	clearAll(): void {
		for (const highlight of this.highlights) {
			highlight.decorationType.dispose();
		}
		this.highlights = [];
		this.nextColorStart = 0;
		this.persist();
		this.applyAll();
		this.updateStatusBar();
		this.updateContextKeys();
	}

	highlightCount(): number {
		return this.highlights.length;
	}

	highlightedTexts(): string[] {
		return this.highlights.map((highlight) => highlight.text);
	}

	matchCountInActiveEditor(): number {
		const editor = vscode.window.activeTextEditor;
		if (!editor) {
			return 0;
		}
		return this.highlights.reduce((total, highlight) => total + this.rangesFor(editor, highlight).length, 0);
	}

	goTo(direction: 1 | -1): void {
		const editor = vscode.window.activeTextEditor;
		if (!editor) {
			return;
		}

		const highlight = this.highlightAtCursor(editor);
		if (!highlight) {
			return;
		}

		const matches = findMatches(
			editor.document.getText(),
			buildSearchRegex(highlight.text, {
				wholeWord: highlight.wholeWord,
				caseSensitive: highlight.caseSensitive,
			})
		);
		const index = nextMatchIndex(matches, editor.document.offsetAt(editor.selection.active), direction);
		if (index < 0) {
			return;
		}

		const match = matches[index];
		const next = new vscode.Range(
			editor.document.positionAt(match.start),
			editor.document.positionAt(match.end)
		);
		editor.selection = new vscode.Selection(next.start, next.end);
		editor.revealRange(next, vscode.TextEditorRevealType.InCenterIfOutsideViewport);
	}

	async list(): Promise<void> {
		if (this.highlights.length === 0) {
			void vscode.window.showInformationMessage('No highlighted words.');
			return;
		}

		const picked = await vscode.window.showQuickPick(
			this.highlights.map((highlight) => ({
				label: highlight.text.replace(/\s+/g, ' '),
				description: this.palette()[highlight.colorIndex]?.name ?? `Color ${highlight.colorIndex + 1}`,
				detail: highlight.wholeWord ? 'Whole word' : 'Substring',
				highlight,
			})),
			{ placeHolder: 'Select a highlight to remove' }
		);
		if (picked) {
			this.removeHighlight(picked.highlight);
		}
	}

	dispose(): void {
		if (this.refreshTimer) {
			clearTimeout(this.refreshTimer);
		}
		for (const highlight of this.highlights) {
			highlight.decorationType.dispose();
		}
		for (const subscription of this.subscriptions) {
			subscription.dispose();
		}
	}

	private addHighlight(stored: StoredHighlight): void {
		this.highlights.push({
			...stored,
			decorationType: this.createDecoration(stored.colorIndex),
		});
		this.nextColorStart = (stored.colorIndex + 1) % Math.max(this.palette().length, 1);
		this.persist();
		this.applyAll();
		this.updateStatusBar();
		this.updateContextKeys();
	}

	private removeHighlight(highlight: Highlight): void {
		highlight.decorationType.dispose();
		this.highlights = this.highlights.filter((item) => item !== highlight);
		this.persist();
		this.applyAll();
		this.updateStatusBar();
		this.updateContextKeys();
	}

	private findHighlight(candidate: {
		text: string;
		wholeWord: boolean;
		caseSensitive: boolean;
	}): Highlight | undefined {
		return this.highlights.find((highlight) => sameHighlight(highlight, candidate));
	}

	private highlightAtCursor(editor: vscode.TextEditor): Highlight | undefined {
		const position = editor.selection.active;
		return this.highlights.find((highlight) =>
			this.rangesFor(editor, highlight).some((range) => range.contains(position))
		);
	}

	private targetFromEditor(editor: vscode.TextEditor): { text: string; wholeWord: boolean } | undefined {
		const selected = editor.document.getText(editor.selection);
		const wordRange = editor.document.getWordRangeAtPosition(editor.selection.active);
		const word = wordRange ? editor.document.getText(wordRange) : undefined;
		return targetFromSelection(selected, word);
	}

	private pickColor(): number {
		return nextUnusedColorIndex(
			this.highlights.map((highlight) => highlight.colorIndex),
			this.palette().length,
			this.nextColorStart
		);
	}

	private palette(): HighlightColor[] {
		const configured = vscode.workspace
			.getConfiguration('wordHighlighter')
			.get<HighlightColor[]>('colors');
		return configured && configured.length > 0 ? configured : DEFAULT_COLORS;
	}

	private caseSensitive(): boolean {
		return vscode.workspace.getConfiguration('wordHighlighter').get<boolean>('caseSensitive', true);
	}

	private persistEnabled(): boolean {
		return vscode.workspace.getConfiguration('wordHighlighter').get<boolean>('persistHighlights', true);
	}

	private createDecoration(colorIndex: number): vscode.TextEditorDecorationType {
		const colors = this.palette();
		const color = colors[colorIndex] ?? colors[0] ?? DEFAULT_COLORS[0];
		return vscode.window.createTextEditorDecorationType({
			backgroundColor: color.background,
			borderRadius: '2px',
			overviewRulerColor: color.overview,
			overviewRulerLane: vscode.OverviewRulerLane.Center,
			rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed,
		});
	}

	private recreateDecorations(): void {
		for (const highlight of this.highlights) {
			highlight.decorationType.dispose();
			highlight.decorationType = this.createDecoration(highlight.colorIndex);
		}
	}

	private scheduleRefresh(): void {
		if (this.refreshTimer) {
			clearTimeout(this.refreshTimer);
		}
		this.refreshTimer = setTimeout(() => this.applyAll(), 200);
	}

	private applyAll(): void {
		for (const editor of vscode.window.visibleTextEditors) {
			this.applyToEditor(editor);
		}
	}

	private applyToEditor(editor: vscode.TextEditor): void {
		for (const highlight of this.highlights) {
			const ranges = this.rangesFor(editor, highlight);
			const colorName = this.palette()[highlight.colorIndex]?.name ?? 'Highlight';
			const preview = highlight.text.replace(/\s+/g, ' ');
			editor.setDecorations(
				highlight.decorationType,
				ranges.map((range) => ({
					range,
					hoverMessage: `${ranges.length}× “${preview}” · ${colorName}`,
				}))
			);
		}
	}

	private rangesFor(editor: vscode.TextEditor, highlight: Highlight): vscode.Range[] {
		const regex = buildSearchRegex(highlight.text, {
			wholeWord: highlight.wholeWord,
			caseSensitive: highlight.caseSensitive,
		});
		return findMatches(editor.document.getText(), regex).map(
			(match) =>
				new vscode.Range(editor.document.positionAt(match.start), editor.document.positionAt(match.end))
		);
	}

	private persist(): void {
		if (!this.persistEnabled()) {
			return;
		}
		const payload: StoredHighlight[] = this.highlights.map(
			({ text, wholeWord, caseSensitive, colorIndex }) => ({
				text,
				wholeWord,
				caseSensitive,
				colorIndex,
			})
		);
		void this.context.workspaceState.update(STORAGE_KEY, payload);
	}

	private restore(): void {
		if (!this.persistEnabled()) {
			return;
		}
		const stored = this.context.workspaceState.get<unknown[]>(STORAGE_KEY, []);
		for (const item of stored) {
			if (!isStoredHighlight(item)) {
				continue;
			}
			this.highlights.push({
				...item,
				decorationType: this.createDecoration(item.colorIndex),
			});
			this.nextColorStart = (item.colorIndex + 1) % Math.max(this.palette().length, 1);
		}
	}

	private updateStatusBar(): void {
		if (this.highlights.length === 0) {
			this.statusBar.hide();
			return;
		}
		const label = this.highlights.length === 1 ? '1 highlight' : `${this.highlights.length} highlights`;
		this.statusBar.text = `$(symbol-color) ${label}`;
		this.statusBar.show();
	}

	private updateContextKeys(): void {
		void vscode.commands.executeCommand(
			'setContext',
			'wordHighlighter.hasHighlights',
			this.highlights.length > 0
		);
		const editor = vscode.window.activeTextEditor;
		const onHighlight = editor ? this.highlightAtCursor(editor) !== undefined : false;
		void vscode.commands.executeCommand('setContext', 'wordHighlighter.onHighlight', onHighlight);
	}
}
