# Argon Lock share page

[![test](https://github.com/OsamaHamad123/argon-lock-send/actions/workflows/test.yml/badge.svg)](https://github.com/OsamaHamad123/argon-lock-send/actions/workflows/test.yml) [![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

> **Zero-knowledge share page for the Argon Lock password manager: the browser decrypts a shared secret with WebCrypto, and the server only ever sees ciphertext.**

Someone shares a secret from Argon Lock (a title, fields, optionally a file) and sends a link. This page opens that link:
the decryption key sits in the URL fragment (`#…`), which browsers never send to a server; the page
fetches only the sealed blob, decrypts it in the browser with **AES-256-GCM via WebCrypto**, and then
wipes the key from memory and from the address bar.

<p>
  <img src="docs/screenshots/share-page-closed.png" alt="Share page before Reveal: 'Someone sent you something' with a Reveal button" width="320">
  <img src="docs/screenshots/share-page-revealed.png" alt="Share page after Reveal: a demo Wi-Fi network name and a masked password with Show and Copy buttons" width="320">
</p>

<sub>The live page, opened with a demo link. The server answer was stubbed with a blob sealed from fictional data.</sub>

Live: <https://osamahamad123.github.io/argon-lock-send/> (opens only with a link made by the app).

## Features
- Opens a share link made by Argon Lock and shows the shared fields (title + fields)
- The decryption key lives in the URL fragment (`#…`), which browsers never send to a server
- Fetches the sealed blob only when the user taps **Reveal**, then wipes the key from memory and from the address bar
- No build step, no third-party code: the page is three files (`index.html`, `send.js`, `send.css`)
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

## The app this page serves

<img src="docs/screenshots/argon-lock-overview.png" alt="Argon Lock: zero-knowledge password manager overview" width="640">

*The app this page serves.* Argon Lock itself (a Flutter app + browser extension) is private while in
pre-release; its vault uses Argon2id and XChaCha20-Poly1305 on the device. This repo is the public piece
that opens its share links, and it uses only AES-256-GCM.

## Run it
No build step. Serve the folder with any static server and open a link made by the app:
```bash
python -m http.server 8080   # then open http://localhost:8080/?p=…&k=…#…
```

## Tests
`test/send.test.mjs` runs the real `send.js`, unchanged, in a tiny fake DOM and checks the blob
format with Node's WebCrypto: seal → open round trip, the id bound as associated data (a blob
cannot be replayed under another id), a wrong key, a tampered blob or an unknown version byte
failing closed, and a malformed link failing before any request. Node 22, no dependencies:
```bash
node --test test/send.test.mjs
```
CI runs it on every push and pull request.
The source of truth is `send_page/` in the Argon Lock app repository, where the page is tested against
the app's own links; this copy is what GitHub Pages publishes.

## What I built
I built Argon Lock end to end (the app, the extension and this page). For this page specifically:
- the link format and the sealed-blob format shared with the Flutter app;
- the decrypt-on-demand flow with WebCrypto, key wiping and the fragment-only key;
- the CSP and the no-dependency design, so the page that handles secrets has nothing third-party to audit.
