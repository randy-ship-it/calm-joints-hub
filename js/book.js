/*
 * Every Book / Book a visit control opens the Calm Joints guide pop-up:
 * disclaimer first, then Chat, Voice, or Book a video visit, plus a quick
 * triage email form. The booking page URL lives in config.js only
 * (CALM_JOINTS.booking.primaryUrl). /?intent=book&... goes straight to it.
 * Since 2026-12-07 every booking hand-off goes to the Calm Joints hub on scalehealth.ca, where the booking
 * runs on Juvonno (https://www.scalehealth.ca/calmjoints/portal?book=1). Since 2026-12-14 the hand-off carries the
 * visitor's source (src, partner, clinic, venue, utm_*), from this page or saved from an earlier QR/SMS/partner visit.
 */
(function () {
  var cfg = window.CALM_JOINTS || {};
  var url = (cfg.booking && cfg.booking.primaryUrl) || '';
  if (!url) return;


  // PA QR attribution (Friday): ?ref=<8-char code>&utm_source=pa is kept 30 days on this device;
  // every hand-off to the official booking page sends a book_click to Friday credited to that PA (qr=pa-<code>).
  var PA_RE = /^[A-HJKMNP-Z2-9]{8}$/;
  (function () {
    try {
      var q0 = new URLSearchParams(location.search), c = String(q0.get('ref') || '').toUpperCase();
      if (PA_RE.test(c) && q0.get('utm_source') === 'pa') localStorage.setItem('cj_pa', JSON.stringify({ code: c, at: Date.now() }));
    } catch (e) {}
  })();
  function paCode() {
    try {
      var r = JSON.parse(localStorage.getItem('cj_pa') || 'null');
      if (r && PA_RE.test(r.code) && Date.now() - r.at < 30 * 864e5) return r.code;
    } catch (e) {}
    return '';
  }

  // Source attribution for the portal hand-off (2026-12-14). Keys on this page's query are saved
  // 30 days (cj_attr) so a QR scan -> browse -> Book still credits the scan. Never overwrites keys already on the link.
  var ATTR_KEYS = ['src', 'partner', 'clinic', 'venue', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
  function cleanAttr(v) { return String(v || '').replace(/[^A-Za-z0-9_.:-]+/g, '-').slice(0, 60); }
  (function () {
    try {
      var q1 = new URLSearchParams(location.search), got = {}, n = 0;
      ATTR_KEYS.forEach(function (k) { var v = cleanAttr(q1.get(k)); if (v) { got[k] = v; n++; } });
      if (n) localStorage.setItem('cj_attr', JSON.stringify({ p: got, at: Date.now() }));
    } catch (e) {}
  })();
  function savedAttr() {
    try {
      var r = JSON.parse(localStorage.getItem('cj_attr') || 'null');
      if (r && r.p && Date.now() - r.at < 30 * 864e5) return r.p;
    } catch (e) {}
    return {};
  }
  function attrUrl(raw, fallbackSrc) {
    var hash = '', base = String(raw || ''), cut = base.indexOf('#');
    if (cut >= 0) { hash = base.slice(cut); base = base.slice(0, cut); }
    var qm = base.indexOf('?');
    var params = new URLSearchParams(qm >= 0 ? base.slice(qm + 1) : '');
    if (qm >= 0) base = base.slice(0, qm);
    var a = savedAttr();
    try { var q2 = new URLSearchParams(location.search); ATTR_KEYS.forEach(function (k) { var v = cleanAttr(q2.get(k)); if (v) a[k] = v; }); } catch (e) {}
    try {
      var ref = JSON.parse(localStorage.getItem('cj_ref') || 'null');
      if (!a.partner && ref && ref.slug && Date.now() - ref.at < 30 * 864e5) a.partner = cleanAttr(ref.slug);
    } catch (e) {}
    // No ref= on the portal link: scalehealth.ca reads ?ref as a member referral code. PA credit goes to Friday (paBook).
    if (!a.src && fallbackSrc) a.src = cleanAttr(fallbackSrc);
    Object.keys(a).forEach(function (k) { if (a[k] && !params.has(k)) params.set(k, a[k]); });
    var query = params.toString();
    return base + (query ? '?' + query : '') + hash;
  }
  window.CJBookAttrUrl = attrUrl;
  var paSent = 0;
  function paBook(label) {
    var c = paCode();
    if (!c || Date.now() - paSent < 3000) return;
    paSent = Date.now();
    try {
      var b = JSON.stringify({ site: location.hostname, path: location.pathname, e: 'book_click', l: label || 'book_open', qr: 'pa-' + c, us: 'pa', um: 'qr', uc: c.toLowerCase() });
      if (!(navigator.sendBeacon && navigator.sendBeacon('https://fridayapp.org/api/track', new Blob([b], { type: 'text/plain' }))))
        fetch('https://fridayapp.org/api/track', { method: 'POST', body: b, keepalive: true, mode: 'no-cors', credentials: 'omit' });
    } catch (e) {}
  }
  window.CJPaBook = paBook;
  // The guide may open the official booking page with window.open; credit the PA on that hand-off too.
  try {
    var _open = window.open;
    window.open = function (u) { try { if (/scalehealth\.ca\/calmjoints/i.test(String(u || ''))) paBook('book_open'); } catch (e) {} return _open.apply(window, arguments); };
  } catch (e) {}

  function trackBook() {
    paBook('book_open');
    try {
      var r = JSON.parse(localStorage.getItem('cj_ref') || 'null');
      if (r && r.slug && Date.now() - r.at < 30 * 864e5) {
        fetch('/api/qr-lead', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ slug: r.slug, event: 'book', email: r.email || '', src: 'home', c: r.c || '' }),
          keepalive: true,
        }).catch(function () {});
      }
    } catch (e) {}
  }

  // Booking hand-off: /?intent=book, /#book, and [data-book] go to the official booking calendar.
  // /book also lands there.
  var qs = new URLSearchParams(location.search);
  var PORTAL = 'https://www.scalehealth.ca/calmjoints/portal?book=1';
  var CARE_BOOK = (cfg.booking && cfg.booking.primaryUrl) || PORTAL;
  // Portal hand-offs carry the visitor's source via attrUrl (src, partner, clinic, venue, utm_*).
  var BOOK_IS_PORTAL = CARE_BOOK.indexOf(PORTAL) === 0;
  if (qs.get('intent') === 'book' || location.hash === '#book') {
    trackBook();
    try {
      if (qs.get('src') && navigator.sendBeacon) navigator.sendBeacon('/api/qr-lead', new Blob([JSON.stringify({ kind: 'scan-event', page: 'book', src: String(qs.get('src')).slice(0, 40) })], { type: 'text/plain' }));
    } catch (e) {}
    try { if (window.gtag) window.gtag('event', 'cj_book_handoff', { area: qs.get('area') || '', src: qs.get('src') || '', venue: qs.get('venue') || '' }); } catch (e) {}
    var dest = CARE_BOOK;
    var q = [];
    qs.forEach(function (v, k) {
      if (k !== 'intent' && v) q.push(encodeURIComponent(k) + '=' + encodeURIComponent(v));
    });
    if (BOOK_IS_PORTAL) dest = attrUrl(CARE_BOOK, 'cjsite');
    else if (q.length) {
      var hash = '';
      var cut = dest.indexOf('#');
      if (cut >= 0) { hash = dest.slice(cut); dest = dest.slice(0, cut); }
      dest += (dest.indexOf('?') >= 0 ? '&' : '?') + q.join('&') + hash;
    }
    location.replace(dest);
    return;
  }

  // Placement tags (?src=home-hero and the rest) go before the hash. A src or partner
  // already on the link, or on this page from a PA / QR / partner visit, is left as-is.
  var PLACEMENT_SRC = { 'home-hero': 1, 'home-nav': 1, 'home-sticky': 1, 'home-card': 1, 'home-physio': 1, squash: 1, chat: 1 };
  function pageQuery() {
    try { return new URLSearchParams(location.search || ''); } catch (e) { return new URLSearchParams(); }
  }
  function splitBookUrl(raw) {
    var hash = '', base = String(raw || ''), cut = base.indexOf('#');
    if (cut >= 0) { hash = base.slice(cut); base = base.slice(0, cut); }
    var qmark = base.indexOf('?');
    return {
      path: qmark >= 0 ? base.slice(0, qmark) : base,
      params: new URLSearchParams(qmark >= 0 ? base.slice(qmark + 1) : ''),
      hash: hash,
    };
  }
  function joinBookUrl(parts) {
    var qs = parts.params.toString();
    return parts.path + (qs ? '?' + qs : '') + parts.hash;
  }
  function placementSrc(el) {
    var explicit = el.getAttribute && el.getAttribute('data-book-src');
    if (explicit) return String(explicit).slice(0, 40);
    var path = String((location && location.pathname) || '/').replace(/\/index\.html$/, '');
    if (path.length > 1 && path.charAt(path.length - 1) === '/') path = path.slice(0, -1);
    if (!path) path = '/';
    var id = el.id || '';
    if (path === '/squash') return 'squash';
    if (path === '/') {
      if (id === 'hero-book') return 'home-hero';
      if (id === 'nav-book') return 'home-nav';
      if (id === 'sticky-book') return 'home-sticky';
      if (/(^|\s)care-card(\s|$)/.test(String(el.className || ''))) return 'home-card';
    }
    return '';
  }
  function stampSrc(raw, src) {
    var parts = splitBookUrl(raw);
    var page = pageQuery();
    var pageSrc = page.get('src') || '';
    var pagePartner = page.get('partner') || '';
    if (pagePartner && !parts.params.has('partner')) parts.params.set('partner', pagePartner);
    var current = parts.params.get('src') || '';
    if (pageSrc && (!current || PLACEMENT_SRC[current])) parts.params.set('src', pageSrc);
    else if (!current && src) parts.params.set('src', src);
    return joinBookUrl(parts);
  }

  var boundBooks = typeof WeakSet === 'function' ? new WeakSet() : null;
  function bindBook(el) {
    if (boundBooks) {
      if (boundBooks.has(el)) return;
      boundBooks.add(el);
    }
    if (BOOK_IS_PORTAL) {
      // Every Book control (including per-physio calendar links) goes straight to the portal, with the visitor's source.
      el.href = attrUrl(CARE_BOOK, placementSrc(el) || 'cjsite');
    } else {
      var href = (el.getAttribute && el.getAttribute('href')) || el.href || '';
      href = CARE_BOOK;
      el.href = stampSrc(href, placementSrc(el));
    }
    el.removeAttribute('target');
    el.removeAttribute('rel');
    el.addEventListener('click', function () { trackBook(); });
  }
  document.querySelectorAll('[data-book], a[href="/#book"], a[href="#book"]').forEach(bindBook);
  window.CJBindBookLinks = function (root) {
    var scope = root && root.querySelectorAll ? root : document;
    scope.querySelectorAll('[data-book], a[href="/#book"], a[href="#book"]').forEach(bindBook);
  };
})();

/* Call or text Glen: header, under the hero, and footer. Phones hide the header line with the other plain nav links. */
(function () {
  var TEL = 'tel:+16476926575', SMS = 'sms:+16476926575';
  function glenLine(extra) {
    var wrap = document.createElement('span');
    wrap.className = 'tg-line' + (extra ? ' ' + extra : '');
    wrap.setAttribute('data-text-glen', '');
    wrap.appendChild(document.createTextNode('Call or text Glen: '));
    var tel = document.createElement('a');
    tel.href = TEL;
    tel.textContent = '(647) 692-6575';
    wrap.appendChild(tel);
    var text = document.createElement('a');
    text.href = SMS;
    text.className = 'tg-sms';
    text.textContent = 'Text';
    wrap.appendChild(text);
    return wrap;
  }
  function run() {
    if (!document.querySelector || !document.getElementById || !document.head) return;
    if (document.body && document.body.hasAttribute('data-care-redesign')) return;
    if (document.querySelector('[data-text-glen]')) return;
    var st = document.createElement('style');
    // Header nav hides plain links on phones, so the hero and footer lines stay visible there.
    st.textContent = '.tg-line{font-weight:600;color:var(--green,#14803C)}.tg-line a{color:var(--green,#14803C);font-weight:700}.tg-sms{font-size:.8em;font-weight:600;margin-left:.4rem;text-decoration:underline}.tg-nav{white-space:nowrap}.tg-hero{margin:1rem 0 0;text-align:center}.tg-hero .tg-line{font-size:1.05rem}.tg-hero small{display:block;opacity:.75;font-size:.8rem;font-weight:400;margin-top:.2rem}footer [data-text-glen]{font-weight:600;color:var(--green,#14803C)}@media (max-width:760px){.nav-links .tg-nav{display:none}.tg-hero{display:block}footer [data-text-glen]{display:inline}}';
    document.head.appendChild(st);
    var nb = document.getElementById('nav-book');
    // Pages with the Talk button in the header/hero already offer text and call there.
    if (nb && nb.parentNode && !document.querySelector('.nav [data-talk]')) nb.parentNode.insertBefore(glenLine('tg-nav'), nb);
    var ctas = document.querySelector('.hero .ctas');
    if (ctas && !ctas.querySelector('[data-talk]')) {
      var p = document.createElement('p'); p.className = 'tg-hero'; p.appendChild(glenLine(''));
      var s = document.createElement('small'); s.textContent = 'Virtual guide, not a clinician · msg rates may apply.';
      p.appendChild(s); ctas.parentNode.insertBefore(p, ctas.nextSibling);
    }
    var mail = document.querySelector('footer nav a[href^="mailto:"]');
    if (mail) mail.parentNode.insertBefore(glenLine(''), mail);
  }
  if (document.readyState === 'loading' && document.addEventListener) document.addEventListener('DOMContentLoaded', run); else run();
})();
