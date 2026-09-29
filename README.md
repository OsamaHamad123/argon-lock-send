# Argon Lock share page

The page that opens a share link made by Argon Lock.

A link looks like `…/argon-lock-send/?p=<project>.supabase.co&k=<publishable key>#<id>.<key>`.
The part after `#` (the id and the key) never leaves the browser: browsers do not send it to
any server. The page asks the server for the sealed blob only when you tap **Reveal**, opens it
with WebCrypto, then removes the key from the address bar.

- No build step and no third-party code: `index.html`, `send.js`, `send.css`.
- Its Content Security Policy allows scripts and styles from this page only, and network access
  to Supabase projects only.
- The source of truth is `send_page/` in the Argon Lock app repository, where the page is tested
  against the app's own links. This copy is published with GitHub Pages.
