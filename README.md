# WebAssembly & Blob/Data Download Blocker

A Chrome/Edge **Manifest V3** browser extension for testing HTML-smuggling and
client-side download defenses. It neutralizes the two main building blocks that
smuggling payloads rely on: **in-page WebAssembly execution** and
**Blob/File/object-URL/data-URL reassembly and download**.

It is intended as a **test control** for validating Secure Web Gateway (SWG) and
CSP policies — not as a production security product.

## What it blocks

**WebAssembly execution** — patches every compile/run entry point so bytecode
never executes:
- `WebAssembly.instantiate` / `WebAssembly.instantiateStreaming`
- `WebAssembly.compile` / `WebAssembly.compileStreaming`
- `WebAssembly.validate`
- `new WebAssembly.Module(...)` / `new WebAssembly.Instance(...)`

**Blob / File reassembly** — blocks the APIs smuggling scripts use to rebuild a
file in memory:
- `new Blob(...)` and `new File(...)`
- `Response.blob()`
- `HTMLCanvasElement.toBlob()`
- `URL.createObjectURL(...)`

**`blob:` / `data:` downloads and navigations** — at two layers:
- In-page: anchor `href` assignment/attribute, `anchor.click()`, `window.open()`,
  and `location.assign` / `location.replace` are blocked when they target a
  `blob:` or `data:` URL.
- Browser-level: `background.js` cancels any download whose URL starts with
  `blob:` or `data:`.

When a blocked API is called, the guard throws a `SecurityError` synchronously
(at the call site) and logs the event to the console, so the block fires *before*
any bytecode is compiled rather than surfacing as a rejected promise the page
could swallow.

## How it works

The extension uses two cooperating layers:

| File | World | Role |
|------|-------|------|
| `manifest.json` | — | MV3 manifest: registers the service worker, content script, and web-accessible guard. |
| `content-bootstrap.js` | Isolated content-script world | Runs at `document_start` and injects `injected-guard.js` into the page's main JS world. |
| `injected-guard.js` | Page main world | Monkey-patches the WebAssembly and Blob/URL/navigation APIs listed above. |
| `background.js` | Service worker | Listens on `chrome.downloads.onCreated` and cancels `blob:` / `data:` downloads. |

Injecting into the page's **main world** (rather than the isolated content-script
world) is what lets the guard intercept the same `WebAssembly` and `Blob`
globals the page's own scripts use.

## Install (unpacked)

This extension is unpacked/developer-mode only — it is not on the Chrome Web Store.

1. Download or clone this repository:
   ```bash
   git clone https://github.com/Nimit-17/WAsm-blocker-ext.git
   ```
2. Open `chrome://extensions` (or `edge://extensions`).
3. Toggle on **Developer mode** (top-right).
4. Click **Load unpacked**.
5. Select the cloned `WAsm-blocker-ext` folder.

The extension activates on all URLs immediately. Open DevTools → Console on any
page to see `[Blob/Data Download Blocker]` log lines when a guarded API is hit.

## Quick test

Paste any of these into a page's DevTools console — each should throw a
`SecurityError`:

```js
new Blob(["test"]);                       // Blob construction blocked
URL.createObjectURL(new Blob(["x"]));     // object URL blocked
WebAssembly.validate(new Uint8Array(8));  // WASM blocked
```

And a `blob:`/`data:` download attempt should be cancelled by the background
worker.

## Notes & limitations

This is a **test control, not a hardened enterprise policy**:

- The **download-cancellation layer** (`background.js`) is the most reliable part.
- The **JS-API blocking layer** is intentionally aggressive and *will* break
  legitimate sites that use Blob URLs or WebAssembly for previews, exports,
  media playback, or client-side file generation. Disable the extension for
  normal browsing.
- A determined page in an unguarded frame or via APIs not covered here may still
  find a path; this validates common smuggling techniques, not every conceivable
  one.

For real policy enforcement, a CSP `sandbox` without `allow-downloads` remains
the cleaner browser-native control for stopping generated-file downloads.

## Project structure

```
WAsm-blocker-ext/
├── manifest.json          # MV3 manifest
├── content-bootstrap.js   # injects the guard at document_start
├── injected-guard.js      # main-world API monkey-patches
├── background.js          # download-cancellation service worker
└── README.md
```
