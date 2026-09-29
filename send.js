// Opens an Argon Lock share link in the reader's browser (docs/SEND_LINKS.md).
//
// The link is  <this page>?p=<project>.supabase.co&k=<publishable key>#<id>.<key>
// The key is only in the fragment, which the browser never sends anywhere,
// and this script sends it nowhere: it asks the server for the sealed blob
// by id, and opens it here with WebCrypto. Nothing is fetched until the
// reader taps Reveal, so link previews in chat apps use up no view.
// Everything is written with textContent: nothing the sender wrote is HTML.
'use strict';

(() => {
  const STRINGS = {
    en: {
      heading: 'Someone sent you something',
      lead: 'It was shared with Argon Lock, end to end: only this link can open it. It can be opened a limited number of times, then it is gone.',
      reveal: 'Reveal',
      opening: 'Opening…',
      show: 'Show',
      hide: 'Hide',
      copy: 'Copy',
      copied: 'Copied',
      download: 'Download',
      keep: 'Save what you need now. This link may not open again.',
      gone: 'This link has expired or was already opened.',
      broken: 'This link is incomplete. Ask the sender for it again.',
      damaged: 'This link could not be opened. It may have been changed on the way.',
      offline: 'Could not reach the server. Check your connection and try again.',
    },
    ar: {
      heading: 'أرسل لك أحدهم شيئاً',
      lead: 'شاركه عبر Argon Lock بتشفير تام: هذا الرابط وحده يفتحه. يُفتح عدداً محدوداً من المرات ثم يختفي.',
      reveal: 'إظهار',
      opening: 'جارٍ الفتح…',
      show: 'إظهار',
      hide: 'إخفاء',
      copy: 'نسخ',
      copied: 'نُسخ',
      download: 'تنزيل',
      keep: 'احفظ ما تحتاجه الآن. قد لا يُفتح هذا الرابط مرة أخرى.',
      gone: 'انتهت صلاحية هذا الرابط أو فُتح من قبل.',
      broken: 'هذا الرابط ناقص. اطلبه من المرسل مرة أخرى.',
      damaged: 'تعذّر فتح هذا الرابط. ربما تغيّر في الطريق.',
      offline: 'تعذّر الوصول إلى الخادم. تحقق من اتصالك وحاول مجدداً.',
    },
  };
  const lang = (navigator.language || 'en').toLowerCase().startsWith('ar') ? 'ar' : 'en';
  const t = STRINGS[lang];
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';

  const $ = (id) => document.getElementById(id);
  const show = (el, on = true) => { el.hidden = !on; };
  const fail = (message) => {
    $('error').textContent = message;
    show($('error'));
    show($('reveal'), false);
  };

  $('heading').textContent = t.heading;
  $('lead').textContent = t.lead;

  const b64urlToBytes = (text) => {
    const b64 = text.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((text.length + 3) % 4);
    return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  };
  const b64ToBytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

  // The link's parts, or null when any is missing or malformed.
  const parse = () => {
    const params = new URLSearchParams(location.search);
    const host = params.get('p') || '';
    const publishable = params.get('k') || '';
    const [id, key, extra] = location.hash.replace(/^#/, '').split('.');
    if (!/^[a-z0-9-]+\.supabase\.co$/.test(host) || !publishable || extra !== undefined) return null;
    if (!/^[A-Za-z0-9_-]{22}$/.test(id || '') || !/^[A-Za-z0-9_-]{43}$/.test(key || '')) return null;
    return { host, publishable, id, key: b64urlToBytes(key) };
  };

  const link = parse();
  if (!link) {
    fail(t.broken);
    return;
  }

  // Opens `0x01 ‖ nonce(12) ‖ AES-256-GCM` with the id as associated data.
  const open = async (sealed) => {
    const raw = b64ToBytes(sealed);
    if (raw.length < 29 || raw[0] !== 1) return null;
    const key = await crypto.subtle.importKey('raw', link.key, 'AES-GCM', false, ['decrypt']);
    link.key.fill(0);
    try {
      const clear = await crypto.subtle.decrypt(
        {
          name: 'AES-GCM',
          iv: raw.slice(1, 13),
          additionalData: new TextEncoder().encode('argon-lock send v1:' + link.id),
          tagLength: 128,
        },
        key,
        raw.slice(13),
      );
      // Trailing spaces are the padding; JSON ignores them.
      const content = JSON.parse(new TextDecoder().decode(clear));
      return content && content.v === 1 && typeof content.title === 'string' && Array.isArray(content.fields)
        ? content
        : null;
    } catch {
      return null;
    }
  };

  const button = (label, onClick) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.addEventListener('click', onClick);
    return b;
  };

  const render = (content) => {
    $('title').textContent = content.title;
    for (const field of content.fields) {
      if (typeof field.label !== 'string' || typeof field.value !== 'string') continue;
      const li = document.createElement('li');
      const label = document.createElement('span');
      label.className = 'label';
      label.textContent = field.label;
      const row = document.createElement('div');
      row.className = 'row';
      const value = document.createElement('span');
      value.className = 'value';
      let hidden = field.secret === true;
      const paint = () => { value.textContent = hidden ? '••••••••' : field.value; };
      paint();
      row.append(value);
      if (field.secret === true) {
        const toggle = button(t.show, () => {
          hidden = !hidden;
          toggle.textContent = hidden ? t.show : t.hide;
          paint();
        });
        row.append(toggle);
      }
      const copy = button(t.copy, async () => {
        try {
          await navigator.clipboard.writeText(field.value);
          copy.textContent = t.copied;
          setTimeout(() => { copy.textContent = t.copy; }, 1500);
        } catch {
          // No clipboard (an insecure context): the value can be selected.
        }
      });
      row.append(copy);
      li.append(label, row);
      $('fields').append(li);
    }
    const file = content.file;
    if (file && typeof file.name === 'string' && typeof file.data === 'string') {
      const name = document.createElement('span');
      name.className = 'value';
      name.textContent = file.name;
      const download = button(t.download, () => {
        const blob = new Blob([b64ToBytes(file.data)], { type: typeof file.type === 'string' ? file.type : '' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      });
      const row = document.createElement('div');
      row.className = 'row';
      row.append(name, download);
      $('file').append(row);
      show($('file'));
    }
    $('keep').textContent = t.keep;
    show($('content'));
  };

  const reveal = $('reveal');
  reveal.textContent = t.reveal;
  show(reveal);
  reveal.addEventListener('click', async () => {
    reveal.disabled = true;
    reveal.textContent = t.opening;
    let sealed;
    try {
      const response = await fetch(`https://${link.host}/rest/v1/rpc/open_send`, {
        method: 'POST',
        headers: {
          apikey: link.publishable,
          Authorization: `Bearer ${link.publishable}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ send_id: link.id }),
        referrerPolicy: 'no-referrer',
        cache: 'no-store',
      });
      if (!response.ok) throw new Error(String(response.status));
      sealed = await response.json();
    } catch {
      reveal.disabled = false;
      reveal.textContent = t.reveal;
      $('error').textContent = t.offline;
      show($('error'));
      return;
    }
    // The view is spent: the key has nothing more to open, so it leaves
    // the address bar and the tab's history entry.
    history.replaceState(null, '', location.pathname + location.search);
    if (typeof sealed !== 'string' || sealed === '') {
      fail(t.gone);
      return;
    }
    const content = await open(sealed);
    if (!content) {
      fail(t.damaged);
      return;
    }
    show(reveal, false);
    show($('error'), false);
    render(content);
  });
})();
