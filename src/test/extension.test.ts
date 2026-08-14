import * as assert from 'assert';
import * as vscode from 'vscode';
import type { WordHighlighterAPI } from '../extension';

const EXTENSION_ID = 'seeratsamra.word-highlighter';
const SAMPLE = ['foo bar foo', 'foo', 'foobar'].join('\n');

suite('Word Highlighter', () => {
	let api: WordHighlighterAPI;

	suiteSetup(async () => {
		const extension = vscode.extensions.getExtension<WordHighlighterAPI>(EXTENSION_ID);
		assert.ok(extension, `Extension ${EXTENSION_ID} was not found`);
		api = await extension.activate();
	});

	setup(async () => {
		await vscode.commands.executeCommand('wordHighlighter.clearAll');
	});

	teardown(async () => {
		await vscode.commands.executeCommand('wordHighlighter.clearAll');
	});

	test('activates and registers commands', async () => {
		const commands = await vscode.commands.getCommands(true);
		for (const command of [
			'wordHighlighter.toggle',
			'wordHighlighter.remove',
			'wordHighlighter.clearAll',
			'wordHighlighter.next',
			'wordHighlighter.previous',
		]) {
			assert.ok(commands.includes(command), `${command} was not registered`);
		}
	});

	test('toggles a whole word in every occurrence', async () => {
		const editor = await openEditor(SAMPLE);
		placeCursor(editor, 0, 0);

		await vscode.commands.executeCommand('wordHighlighter.toggle');

		assert.deepStrictEqual(api.highlightedTexts(), ['foo']);
		assert.strictEqual(api.matchCountInActiveEditor(), 3);
	});

	test('toggles the same word off', async () => {
		const editor = await openEditor(SAMPLE);
		placeCursor(editor, 0, 0);

		await vscode.commands.executeCommand('wordHighlighter.toggle');
		await vscode.commands.executeCommand('wordHighlighter.toggle');

		assert.strictEqual(api.highlightCount(), 0);
		assert.strictEqual(api.matchCountInActiveEditor(), 0);
	});

	test('assigns a second color to a second word', async () => {
		const editor = await openEditor(SAMPLE);
		placeCursor(editor, 0, 0);
		await vscode.commands.executeCommand('wordHighlighter.toggle');

		placeCursor(editor, 0, 4);
		await vscode.commands.executeCommand('wordHighlighter.toggle');

		assert.deepStrictEqual(api.highlightedTexts(), ['foo', 'bar']);
		assert.strictEqual(api.matchCountInActiveEditor(), 4);
	});

	test('highlights a selection as a substring', async () => {
		const editor = await openEditor(SAMPLE);
		editor.selection = new vscode.Selection(new vscode.Position(2, 0), new vscode.Position(2, 3));

		await vscode.commands.executeCommand('wordHighlighter.toggle');

		assert.deepStrictEqual(api.highlightedTexts(), ['foo']);
		assert.strictEqual(api.matchCountInActiveEditor(), 4);
	});

	test('jumps to the next and previous occurrence', async () => {
		const editor = await openEditor(SAMPLE);
		placeCursor(editor, 0, 0);
		await vscode.commands.executeCommand('wordHighlighter.toggle');

		await vscode.commands.executeCommand('wordHighlighter.next');
		assert.strictEqual(editor.document.getText(editor.selection), 'foo');
		assert.strictEqual(editor.selection.start.character, 8);

		await vscode.commands.executeCommand('wordHighlighter.next');
		assert.strictEqual(editor.selection.start.line, 1);

		await vscode.commands.executeCommand('wordHighlighter.next');
		assert.strictEqual(editor.selection.start.line, 0);
		assert.strictEqual(editor.selection.start.character, 0);

		await vscode.commands.executeCommand('wordHighlighter.previous');
		assert.strictEqual(editor.selection.start.line, 1);
	});

	test('removes the highlight under the cursor', async () => {
		const editor = await openEditor(SAMPLE);
		placeCursor(editor, 0, 0);
		await vscode.commands.executeCommand('wordHighlighter.toggle');
		placeCursor(editor, 0, 4);
		await vscode.commands.executeCommand('wordHighlighter.toggle');

		placeCursor(editor, 0, 1);
		await vscode.commands.executeCommand('wordHighlighter.remove');

		assert.deepStrictEqual(api.highlightedTexts(), ['bar']);
	});

	test('clear all removes every highlight', async () => {
		const editor = await openEditor(SAMPLE);
		placeCursor(editor, 0, 0);
		await vscode.commands.executeCommand('wordHighlighter.toggle');
		placeCursor(editor, 0, 4);
		await vscode.commands.executeCommand('wordHighlighter.toggle');

		await vscode.commands.executeCommand('wordHighlighter.clearAll');

		assert.strictEqual(api.highlightCount(), 0);
		assert.strictEqual(api.matchCountInActiveEditor(), 0);
	});

	test('does nothing when the cursor is not on a word', async () => {
		const editor = await openEditor('   \n   ');
		placeCursor(editor, 0, 0);

		await vscode.commands.executeCommand('wordHighlighter.toggle');

		assert.strictEqual(api.highlightCount(), 0);
	});
});

async function openEditor(content: string): Promise<vscode.TextEditor> {
	const document = await vscode.workspace.openTextDocument({ content, language: 'plaintext' });
	return vscode.window.showTextDocument(document);
}

function placeCursor(editor: vscode.TextEditor, line: number, character: number): void {
	const position = new vscode.Position(line, character);
	editor.selection = new vscode.Selection(position, position);
}
