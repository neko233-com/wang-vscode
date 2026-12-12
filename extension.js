const { execFile } = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const run = require('node:util').promisify(execFile);

async function format(text, cli) {
    if (cli && !path.isAbsolute(cli)) throw new Error('Use an absolute Wang CLI path.');
    const cwd = await fs.mkdtemp(path.join(os.tmpdir(), 'wang-format-'));
    const file = path.join(cwd, 'buffer.wang');
    try {
        await fs.writeFile(file, text, { mode: 0o600 });
        await run(cli || 'wang', ['format', file], { cwd, windowsHide: true, timeout: 10000 });
        return await fs.readFile(file, 'utf8');
    } finally {
        await fs.rm(cwd, { force: true, recursive: true });
    }
}

async function activate(context) {
    const vscode = require('vscode');
    const { createWang } = await import('./language/index.mjs');
    const api = await createWang(await fs.readFile(path.join(__dirname, 'language', 'wang.wasm')));
    function range(doc, offset, length) {
        return new vscode.Range(doc.positionAt(offset), doc.positionAt(offset + length));
    }
    function find(doc, pos) {
        try { return api.symbolAt(doc.getText(), doc.offsetAt(pos)); }
        catch { return undefined; } // An unfinished expression is not a resolved symbol.
    }
    function location(doc, offset, name) {
        return new vscode.Location(doc.uri, range(doc, offset, name.length));
    }
    const language = {
        provideDefinition(doc, pos) {
            const s = find(doc, pos);
            return s && location(doc, s.offsets[0], s.name);
        },
        provideReferences(doc, pos, options) {
            const s = find(doc, pos);
            return s ? s.offsets.slice(options.includeDeclaration ? 0 : 1).map(p => location(doc, p, s.name)) : [];
        },
        provideHover(doc, pos) {
            const s = find(doc, pos);
            return s && new vscode.Hover({ language: 'wang', value: s.kind + ' ' + s.name });
        },
        provideDocumentSymbols(doc) {
            const kinds = { class: 'Class', enum: 'Enum', variant: 'EnumMember', method: 'Method',
                interface: 'Interface', field: 'Field', function: 'Function' };
            let symbols;
            try { symbols = api.symbols(doc.getText()); } catch { return []; }
            return symbols.map(s => {
                const r = range(doc, s.offsets[0], s.name.length);
                return new vscode.DocumentSymbol(s.name, s.kind, vscode.SymbolKind[kinds[s.kind] || 'Variable'], r, r);
            });
        },
        prepareRename(doc, pos) {
            const s = find(doc, pos);
            if (!s || !['local', 'loop', 'parameter'].includes(s.kind)) throw new Error('Select a Wang local or parameter.');
            const at = doc.offsetAt(pos);
            return range(doc, s.offsets.find(p => p <= at && at < p + s.name.length), s.name.length);
        },
        provideRenameEdits(doc, pos, name) {
            const edits = new vscode.WorkspaceEdit();
            for (const e of api.rename(doc.getText(), doc.offsetAt(pos), name)) {
                edits.replace(doc.uri, range(doc, e.start, e.end - e.start), e.text);
            }
            return edits;
        }
    };
    context.subscriptions.push(
        vscode.languages.registerDefinitionProvider('wang', language),
        vscode.languages.registerReferenceProvider('wang', language),
        vscode.languages.registerHoverProvider('wang', language),
        vscode.languages.registerDocumentSymbolProvider('wang', language),
        vscode.languages.registerRenameProvider('wang', language)
    );
    const provider = vscode.languages.registerDocumentFormattingEditProvider('wang', {
        async provideDocumentFormattingEdits(doc, options, token) {
            if (!vscode.workspace.isTrusted || token.isCancellationRequested) return [];
            const version = doc.version;
            const text = doc.getText();
            const cli = vscode.workspace.getConfiguration('wang').get('executablePath') || process.env.WANG_CLI;
            try {
                const result = await format(text, cli).catch(err => {
                    if (!cli && err.code === 'ENOENT') return api.format(text);
                    throw err;
                });
                if (token.isCancellationRequested || doc.isClosed || version !== doc.version || text === result) return [];
                const range = new vscode.Range(doc.positionAt(0), doc.positionAt(text.length));
                return [vscode.TextEdit.replace(range, result)];
            } catch (err) {
                if (!token.isCancellationRequested && version === doc.version) {
                    const message = err.code === 'ENOENT' ? 'Set wang.executablePath or add wang to PATH.' : err.stderr || err.message;
                    vscode.window.showErrorMessage('Wang: ' + message.trim());
                }
                return [];
            }
        }
    });
    context.subscriptions.push(provider);
}

module.exports = { activate, format };
