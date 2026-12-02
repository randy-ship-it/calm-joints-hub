const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

const JANE = 'https://calmjoints.janeapp.com/locations/calm-joints/book#/discipline/2/treatment/346';
const OLD = 'scalehealth.janeapp.com/locations/scale-health-x-dr-ho/book';

const window = {};
vm.runInNewContext(fs.readFileSync('config.js', 'utf8'), { window });
assert.strictEqual(window.CALM_JOINTS.booking.primaryUrl, JANE);
assert.strictEqual(window.CALM_JOINTS.booking.status, 'partner-clinic');

const pages = [
  'index.html',
  'partners.html',
  'p.html',
  'blog/index.html',
  'blog/knee-pain-going-down-stairs.html',
  'blog/is-walking-good-for-knee-arthritis.html',
  'blog/does-virtual-physiotherapy-work.html',
  'blog/is-walking-good-for-hip-arthritis.html',
  'blog/how-long-does-frozen-shoulder-last.html',
];

for (const page of pages) {
  const html = fs.readFileSync(page, 'utf8');
  assert.ok(!html.includes(OLD), page + ' still points at the DR-HO Jane clinic');
  assert.ok(!html.includes('book-dlg'), page + ' still has the partner booking popup');
  assert.ok(!html.includes('OK, book with DR-HO'), page + ' still has the DR-HO booking confirm');
}

const home = fs.readFileSync('index.html', 'utf8');
assert.equal((home.match(/data-book[ >]/g) || []).length, 4, 'nav, hero, sticky, and physio card Book controls');
assert.equal((home.match(/data-book data-book-direct/g) || []).length, 3, 'Book now goes straight to booking');
assert.ok((home.match(/data-talk /g) || []).length >= 2, 'Chat remains available');
assert.ok(/src="\/js\/book\.js\?v=\d+"/.test(home));
assert.ok(home.includes('src="/config.js"'));

for (const page of ['partners.html', 'blog/index.html', 'blog/knee-pain-going-down-stairs.html', 'blog/is-walking-good-for-knee-arthritis.html', 'blog/does-virtual-physiotherapy-work.html', 'blog/is-walking-good-for-hip-arthritis.html', 'blog/how-long-does-frozen-shoulder-last.html']) {
  const html = fs.readFileSync(page, 'utf8');
  assert.ok(html.includes('data-book'), page + ' Book control is not wired');
  assert.ok(html.includes('src="/config.js"'), page);
  assert.ok(/src="\/js\/book\.js\?v=\d+"/.test(html), page);
}

const handoff = fs.readFileSync('p.html', 'utf8');
assert.ok(handoff.includes('booking.primaryUrl'));
assert.ok(!handoff.includes('#book'), 'partner handoff still routes through the homepage booking popup');

const bookJs = fs.readFileSync('js/book.js', 'utf8');
assert.ok(bookJs.includes('booking.primaryUrl'));
assert.ok(bookJs.includes('janeapp.com') && bookJs.includes('CARE_BOOK'), 'Book goes to the official Jane calendar');
assert.ok(!bookJs.includes(OLD));

const posts = [];
const links = [
  { href: '#', attrs: { 'data-book': '' } },
  { href: '/#book', attrs: {} },
].map((spec) => {
  const el = {
    href: spec.href,
    target: '',
    rel: '',
    matches(sel) {
      if (sel === '[data-book]') return Object.prototype.hasOwnProperty.call(spec.attrs, 'data-book');
      return false;
    },
    addEventListener(type, fn) { el.listeners[type] = fn; },
    getAttribute(k) { if (k === 'href') return el.href; return spec.attrs[k]; },
    removeAttribute(k) { if (k === 'target') el.target = ''; if (k === 'rel') el.rel = ''; },
    listeners: {},
  };
  return el;
});
let replaced = null;
const head = { appendChild: () => {} };
const makeEl = (tag) => ({ tag, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; }, addEventListener() {} });
const sandbox = {
  window: window,
  URLSearchParams,
  document: { querySelectorAll: () => links, querySelector: () => null, createElement: makeEl, head, body: { hasAttribute: () => false } },
  location: { hash: '', search: '', replace: (next) => { replaced = next; } },
  localStorage: { getItem: () => JSON.stringify({ slug: 'maple-tennis-club', email: 'pat@example.com', c: 'abc123', at: Date.now() }) },
  fetch: (url, init) => { posts.push({ url, body: JSON.parse(init.body) }); return Promise.resolve(); },
};
sandbox.window = window;
vm.runInNewContext(bookJs, sandbox);
for (const el of links) {
  assert.ok(/janeapp\.com/.test(el.href), 'Book controls point at the official Jane calendar');
}
assert.strictEqual(replaced, null, 'a normal page load must stay on the site');
assert.strictEqual(posts.length, 0, 'pointing at Jane is not a completed booking');

sandbox.location.hash = '#book';
vm.runInNewContext(bookJs, sandbox);
assert.ok(/janeapp\.com/.test(String(replaced)), '/#book must go to Jane');
assert.strictEqual(posts.length, 1);
assert.strictEqual(posts[0].body.event, 'book');
assert.strictEqual(posts[0].body.slug, 'maple-tennis-club');

replaced = null;
sandbox.location.hash = '';
sandbox.location.search = '?intent=book&area=knee&province=ON&src=qr&venue=beach-volleyball';
vm.runInNewContext(bookJs, sandbox);
assert.ok(/janeapp\.com/.test(String(replaced)), '/?intent=book must go to Jane');
assert.ok(replaced.includes('area=knee'));
assert.ok(replaced.includes('src=qr'));
assert.ok(replaced.indexOf('?src=qr') < replaced.indexOf('#'), 'campaign src stays before the hash');
assert.ok(!replaced.includes('src=home-hero'), 'a campaign src is not replaced by a placement tag');
assert.strictEqual(posts.length, 2);

const JANE_SRC = 'https://calmjoints.janeapp.com/locations/calm-joints/book?src=';
function bookEl(id, className, href) {
  const el = {
    id: id || '',
    className: className || '',
    href: href || '#',
    target: '',
    rel: '',
    listeners: {},
    addEventListener(type, fn) { el.listeners[type] = fn; },
    getAttribute(k) {
      if (k === 'href') return el.href;
      if (k === 'data-book-src') return '';
      return '';
    },
    removeAttribute(k) { if (k === 'target') el.target = ''; if (k === 'rel') el.rel = ''; },
  };
  return el;
}
function runBook(pathname, search, elements) {
  const ctx = {
    window: window,
    URLSearchParams: URLSearchParams,
    document: {
      querySelectorAll: () => elements,
      querySelector: () => null,
      createElement: () => ({ setAttribute() {}, appendChild() {}, addEventListener() {} }),
      head: { appendChild() {} },
      body: { hasAttribute: () => false },
      addEventListener() {},
    },
    location: { pathname: pathname, hash: '', search: search || '', replace() {} },
    localStorage: { getItem: () => null },
    fetch: () => Promise.resolve(),
    navigator: {},
  };
  vm.runInNewContext(bookJs, ctx);
  return elements;
}

const homeLinks = runBook('/', '', [
  bookEl('nav-book', '', 'https://calmjoints.janeapp.com/locations/calm-joints/book#/discipline/2/treatment/346'),
  bookEl('hero-book', '', 'https://calmjoints.janeapp.com/locations/calm-joints/book#/discipline/2/treatment/346'),
  bookEl('sticky-book', '', 'https://calmjoints.janeapp.com/locations/calm-joints/book#/discipline/2/treatment/346'),
  bookEl('', 'care-card', 'https://calmjoints.janeapp.com/locations/calm-joints/book#/discipline/2/treatment/346'),
]);
assert.strictEqual(homeLinks[0].href, JANE_SRC + 'home-nav#/discipline/2/treatment/346');
assert.strictEqual(homeLinks[1].href, JANE_SRC + 'home-hero#/discipline/2/treatment/346');
assert.strictEqual(homeLinks[2].href, JANE_SRC + 'home-sticky#/discipline/2/treatment/346');
assert.strictEqual(homeLinks[3].href, JANE_SRC + 'home-card#/discipline/2/treatment/346');

const kept = runBook('/', '', [
  bookEl('hero-book', '', 'https://calmjoints.janeapp.com/locations/calm-joints/book?src=qr&partner=maple#/discipline/2/treatment/346'),
]);
assert.strictEqual(kept[0].href, 'https://calmjoints.janeapp.com/locations/calm-joints/book?src=qr&partner=maple#/discipline/2/treatment/346');

const campaign = runBook('/', '?src=qr&partner=maple', [
  bookEl('hero-book', '', 'https://calmjoints.janeapp.com/locations/calm-joints/book?src=home-hero#/discipline/2/treatment/346'),
]);
assert.ok(campaign[0].href.includes('src=qr'), 'page campaign src wins over a placement tag');
assert.ok(campaign[0].href.includes('partner=maple'));
assert.ok(!campaign[0].href.includes('src=home-hero'));
assert.ok(campaign[0].href.indexOf('?') < campaign[0].href.indexOf('#'));

const squashLinks = runBook('/squash', '', [
  bookEl('zone-hero-book', '', '#'),
  bookEl('', 'btn btn-book th-book', '#'),
]);
assert.strictEqual(squashLinks[0].href, JANE_SRC + 'squash#/discipline/2/treatment/346');
assert.strictEqual(squashLinks[1].href, JANE_SRC + 'squash#/discipline/2/treatment/346');
const staffHref = squashLinks[1].href.split('#')[0] + '#/staff_member/95/treatment/346';
assert.strictEqual(staffHref, JANE_SRC + 'squash#/staff_member/95/treatment/346');

const homeHtml = fs.readFileSync('index.html', 'utf8');
for (const src of ['home-nav', 'home-hero', 'home-sticky', 'home-card']) {
  assert.ok(homeHtml.includes('?src=' + src + '#/discipline/2/treatment/346'), src);
}
const chatHtml = fs.readFileSync('chat.html', 'utf8');
assert.ok(chatHtml.includes('?src=chat#/discipline/2/treatment/346'));
assert.ok(!chatHtml.includes('href="https://calmjoints.org/?intent=book"'));
const guideJs = fs.readFileSync('js/guide.js', 'utf8');
assert.ok(guideJs.includes('noteBookClick'), 'booking click still records the lead');
assert.ok(guideJs.includes("act === 'book'"), 'a booking click still tracks before it leaves');
assert.ok(guideJs.includes("if (!params.has('src'))"), 'an existing src is not replaced');
assert.ok(!guideJs.includes("intent: 'book'"));

function guideBook(pathname, search) {
  const guideWindow = {};
  vm.runInNewContext(fs.readFileSync('config.js', 'utf8'), { window: guideWindow });
  const store = {};
  const ctx = {
    window: guideWindow,
    URLSearchParams,
    crypto: { randomUUID: () => '11111111-1111-1111-1111-111111111111' },
    location: { pathname, search, hash: '', hostname: 'calmjoints.org' },
    sessionStorage: { getItem: (k) => store[k] || null, setItem: (k, v) => { store[k] = v; } },
    navigator: {},
    document: {
      readyState: 'loading',
      addEventListener() {},
      querySelector: () => null,
      querySelectorAll: () => [],
      getElementById: () => null,
      createElement: () => ({ style: {}, setAttribute() {}, appendChild() {}, addEventListener() {} }),
      head: { appendChild() {} },
      body: { appendChild() {} },
    },
  };
  vm.runInNewContext(guideJs, ctx);
  return ctx.window.CJGuide.bookingUrl('', '');
}
assert.strictEqual(guideBook('/chat', ''), JANE_SRC + 'chat#/discipline/2/treatment/346');
assert.strictEqual(guideBook('/chat', '?src=qr&partner=maple'), 'https://calmjoints.janeapp.com/locations/calm-joints/book?partner=maple&src=qr#/discipline/2/treatment/346');
assert.strictEqual(guideBook('/chat', '?partner=maple'), 'https://calmjoints.janeapp.com/locations/calm-joints/book?partner=maple&src=chat#/discipline/2/treatment/346');

console.log('booking url tests ok');

// Physio swivel Book buttons use data-book-src=home-physio and stay on the official calendar.
function bookElSrc(href, src) {
  const el = bookEl('', '', href);
  const prev = el.getAttribute;
  el.getAttribute = function (k) {
    if (k === 'data-book-src') return src;
    return prev.call(el, k);
  };
  return el;
}
const physioLink = runBook('/', '', [
  bookElSrc('https://calmjoints.janeapp.com/locations/calm-joints/book#/discipline/2/treatment/346', 'home-physio'),
])[0];
assert.strictEqual(physioLink.href, JANE_SRC + 'home-physio#/discipline/2/treatment/346');
