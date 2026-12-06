# Argon Lock share page

> **Zero-knowledge share page for the Argon Lock password manager: the browser decrypts a shared secret with WebCrypto, and the server only ever sees ciphertext.**

Live: <https://osamahamad123.github.io/argon-lock-send/> (opens only with a link made by the app).

<img src="docs/screenshots/argon-lock-overview.png" alt="Argon Lock: zero-knowledge password manager overview" width="640">

Argon Lock itself (a Flutter app + browser extension) is private while in pre-release; this repo is the
public piece that opens its share links.

## Features
- Opens a share link made by Argon Lock and shows the shared fields (title + fields)
- The decryption key lives in the URL fragment (`#…`), which browsers never send to a server
- Fetches the sealed blob only when the user taps **Reveal**, then wipes the key from memory and from the address bar
- No build step, no third-party code: three files (`index.html`, `send.js`, `send.css`)
- A strict Content Security Policy: scripts and styles from this page only, network only to Supabase projects

## Tech stack
Vanilla JavaScript · WebCrypto (AES-256-GCM) · Supabase (PostgREST RPC) · GitHub Pages.

## Architecture
A link looks like `…/argon-lock-send/?p=<project>.supabase.co&k=<publishable key>#<id>.<key>`.

```mermaid
sequenceDiagram
  participant App as Argon Lock app
  participant DB as Supabase
  participant Page as Share page (browser)
  App->>App: seal content with AES-256-GCM (random key)
  App->>DB: store sealed blob under an id
  App-->>Page: link: ?p=host&k=publishable # id.key
  Page->>DB: POST rpc/open_send {send_id} (on "Reveal")
  DB-->>Page: sealed blob (ciphertext only)
  Page->>Page: WebCrypto decrypt, id bound as associated data
  Page->>Page: wipe the key, remove it from the address bar
```

The sealed format is `0x01 ‖ nonce(12) ‖ AES-256-GCM ciphertext + tag`, with
`"argon-lock send v1:" + id` as associated data, so a blob cannot be replayed under another id.

## Run it
No build step. Serve the folder with any static server and open a link made by the app:
```bash
python -m http.server 8080   # then open http://localhost:8080/?p=…&k=…#…
```
The source of truth is `send_page/` in the Argon Lock app repository, where the page is tested against
the app's own links; this copy is what GitHub Pages publishes.

## What I built
I built Argon Lock end to end (the app, the extension and this page). For this page specifically:
- the link format and the sealed-blob format shared with the Flutter app;
- the decrypt-on-demand flow with WebCrypto, key wiping and the fragment-only key;
- the CSP and the no-dependency design, so the page that handles secrets has nothing third-party to audit.
