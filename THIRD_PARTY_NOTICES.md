# Third-party notices

This project does not contain the packages below. `npm` installs them, each with its own licence files.

## pdf.js (`pdfjs-dist` 6.5.438)

Copyright Mozilla Foundation and contributors. [Apache License 2.0](https://github.com/mozilla/pdf.js/blob/master/LICENSE);
the full text is in `node_modules/pdfjs-dist/LICENSE`. <https://github.com/mozilla/pdf.js>

The tool changes `pdf.worker.mjs` and `pdf.mjs` in memory each time it loads them. The files on disk stay as Mozilla published
them. Every change is listed under `PATCHES` in [src/pdf.ts](src/pdf.ts): they make pdf.js stop, or say "unknown", where it would
guess a character or skip a damaged part.

`pdfjs-dist` also carries fonts, character maps, a colour profile and WebAssembly modules under other licences (`standard_fonts/LICENSE_*`,
`cmaps/LICENSE`, `iccs/LICENSE`, `wasm/LICENSE_*`), and `npm` installs `@napi-rs/canvas` 1.2.1 (MIT), a drawing library, with it. The
tool does not use them.

## MCP TypeScript SDK (`@modelcontextprotocol/server` 2.6.0)

Copyright the Model Context Protocol contributors. Apache License 2.0, older parts MIT; the full text is in
`node_modules/@modelcontextprotocol/server/LICENSE`. <https://github.com/modelcontextprotocol/typescript-sdk>

It brings `@modelcontextprotocol/core` (the same licence), `zod` (MIT) and `@opentelemetry/api` (Apache-2.0). The last one is
only an interface: with nothing connected to it, as here, it records and sends nothing.
