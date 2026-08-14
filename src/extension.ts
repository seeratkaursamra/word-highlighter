import * as vscode from 'vscode';
import { WordHighlighter } from './highlighter';

export interface WordHighlighterAPI {
	highlightCount(): number;
	highlightedTexts(): string[];
	matchCountInActiveEditor(): number;
}

export function activate(context: vscode.ExtensionContext): WordHighlighterAPI {
	const highlighter = new WordHighlighter(context);
	context.subscriptions.push(
		highlighter,
		vscode.commands.registerCommand('wordHighlighter.toggle', () => highlighter.toggle()),
		vscode.commands.registerCommand('wordHighlighter.highlightWithColor', () =>
			highlighter.highlightWithColor()
		),
		vscode.commands.registerCommand('wordHighlighter.remove', () => highlighter.removeAtCursor()),
		vscode.commands.registerCommand('wordHighlighter.clearAll', () => highlighter.clearAll()),
		vscode.commands.registerCommand('wordHighlighter.next', () => highlighter.goTo(1)),
		vscode.commands.registerCommand('wordHighlighter.previous', () => highlighter.goTo(-1)),
		vscode.commands.registerCommand('wordHighlighter.list', () => highlighter.list())
	);

	return {
		highlightCount: () => highlighter.highlightCount(),
		highlightedTexts: () => highlighter.highlightedTexts(),
		matchCountInActiveEditor: () => highlighter.matchCountInActiveEditor(),
	};
}

export function deactivate(): void {}
