# Wang for VS Code

Install **wang-lang** using Extensions → Install from VSIX. The extension ID is `neko233-com.wang-lang`.
This extension supports .wang source, not .wanglib archives.

- TextMate `source.wang`: comments, strings, interpolation, numbers, keywords, annotations, types, functions, calls, fields and built-in namespaces.
- Current document: F12 definition, Shift+F12 references, hover, outline and F2 rename of local variables, parameters and loop bindings. Uses the bundled Wang parser. Not a language server.
- Format Document: runs `wang format` on a temporary copy in trusted workspaces. Set `wang.executablePath` to an absolute path or use WANG_CLI / PATH. With no configured CLI and none on PATH the extension uses the embedded Wang formatter.

Optional settings:

```json
{
  "[wang]": {
    "editor.defaultFormatter": "neko233-com.wang-lang",
    "editor.formatOnSave": true
  }
}
```

The parser requires a syntactically valid document for navigation and rename. TextMate highlighting remains available on incomplete input. No cross-file rename, live type diagnostics or LSP.
Build from the [Wang parent checkout](https://github.com/neko233-com/wang/blob/main/docs/editor-plugins.md) to include the TypeScript module, Wasm and synchronized version. MIT.
