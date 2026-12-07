# Security policy

This page decrypts shared secrets in the browser (AES-256-GCM via WebCrypto),
so a flaw here can expose what people share.

## Reporting a vulnerability

Please **do not open a public issue**. Report it privately through GitHub:
**Security → Report a vulnerability** on this repository
(<https://github.com/OsamaHamad123/argon-lock-send/security/advisories/new>).

Include the steps to reproduce, what an attacker gains, and the browser you used.
You will get a reply within a few days, and credit in the fix if you want it.

## Scope

- `index.html`, `send.js`, `send.css`: key handling in the URL fragment,
  blob parsing, decryption, rendering of the decrypted content, wiping.
- The sealed-blob format v1 (`0x01 ‖ nonce(12) ‖ AES-256-GCM`, AAD
  `argon-lock send v1:<id>`).

Only the latest commit on `main` (what GitHub Pages serves) is supported.
