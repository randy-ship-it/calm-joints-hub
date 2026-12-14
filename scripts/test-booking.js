const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

const PORTAL = 'https://www.scalehealth.ca/calmjoints/portal?book=1';
const OLD = 'scalehealth.janeapp.com/locations/scale-health-x-dr-ho/book';

const window = {};
vm.runInNewContext(fs.readFileSync('config.js', 'utf8'), { window });
assert.strictEqual(window.CALM_JOINTS.booking.primaryUrl, PORTAL);
assert.strictEqual(window.CALM_JOINTS.booking.status, 'partner-clinic');

const pages = [
  'classic-home.html',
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

const home = fs.readFileSync('classic-home.html', 'utf8');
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
assert.ok(bookJs.includes(PORTAL) && bookJs.includes('CARE_BOOK'), 'Book goes to the Calm Joints portal');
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
  assert.strictEqual(el.href, PORTAL + '&partner=maple-tennis-club&src=cjsite', 'Book controls point at the portal with the saved partner');
}
assert.strictEqual(replaced, null, 'a normal page load must stay on the site');
assert.strictEqual(posts.length, 0, 'pointing at the portal is not a completed booking');

sandbox.location.hash = '#book';
vm.runInNewContext(bookJs, sandbox);
assert.strictEqual(replaced, PORTAL + '&partner=maple-tennis-club&src=cjsite', '/#book must go to the portal with its source');
assert.strictEqual(posts.length, 1);
assert.strictEqual(posts[0].body.event, 'book');
assert.strictEqual(posts[0].body.slug, 'maple-tennis-club');

replaced = null;
sandbox.location.hash = '';
sandbox.location.search = '?intent=book&area=knee&province=ON&src=qr&venue=beach-volleyball';
vm.runInNewContext(bookJs, sandbox);
assert.strictEqual(replaced, PORTAL + '&src=qr&venue=beach-volleyball&partner=maple-tennis-club', '/?intent=book carries src/venue/partner to the portal');
assert.strictEqual(posts.length, 2);

function bookEl(id, className, href, src) {
  const el = {
    id: id || '',
    className: className || '',
    href: href || '#',
    target: '_blank',
    rel: 'noopener',
    listeners: {},
    addEventListener(type, fn) { el.listeners[type] = fn; },
    getAttribute(k) {
      if (k === 'href') return el.href;
      if (k === 'data-book-src') return src || '';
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

const OLD_JANE = 'https://calmjoints.janeapp.com/locations/calm-joints/book#/discipline/2/treatment/346';
// Every Book control on the home page, a campaign visit, squash per-physio links, and the physio swivel all go to the portal.
for (const [path, search, els, want] of [
  ['/', '', [bookEl('nav-book', '', OLD_JANE), bookEl('hero-book', '', PORTAL), bookEl('sticky-book', '', '#'), bookEl('', 'care-card', OLD_JANE)], ['&src=home-nav', '&src=home-hero', '&src=home-sticky', '&src=home-card']],
  ['/', '?src=qr&partner=maple&clinic=abc&utm_campaign=fall', [bookEl('hero-book', '', PORTAL)], ['&src=qr&partner=maple&clinic=abc&utm_campaign=fall']],
  ['/squash', '', [bookEl('zone-hero-book', '', '#'), bookEl('', 'btn btn-book th-book', OLD_JANE.split('#')[0] + '#/staff_member/95/treatment/346')], ['&src=squash', '&src=squash']],
  ['/', '', [bookEl('', 'ps-book', PORTAL, 'home-physio'), bookEl('', 'ps-photo', PORTAL, 'home-physio')], ['&src=home-physio', '&src=home-physio']],
]) {
  for (const [i, el] of runBook(path, search, els).entries()) {
    assert.strictEqual(el.href, PORTAL + want[i], path + search + ' ' + (el.id || el.className));
    assert.strictEqual(el.target, '', 'portal opens in the same tab');
  }
}

const homeHtml = fs.readFileSync('classic-home.html', 'utf8');
assert.ok(!homeHtml.includes('janeapp.com'), 'no home Book link points at Jane');
for (const id of ['nav-book', 'hero-book', 'sticky-book']) {
  assert.ok(new RegExp('id="' + id + '" href="' + PORTAL.replace(/[.?]/g, '\\$&') + '"').test(homeHtml), id);
}
assert.ok(homeHtml.includes('class="care-card" href="' + PORTAL + '"'));
for (const page of ['chat.html', 'chat-glen.html', 'chat-gwen.html']) {
  const html = fs.readFileSync(page, 'utf8');
  assert.ok(!html.includes('janeapp.com'), page + ' booking fallback goes to the portal');
  assert.ok(html.includes(PORTAL), page);
}
const chatHtml = fs.readFileSync('chat.html', 'utf8');
assert.ok(!chatHtml.includes('href="https://calmjoints.org/?intent=book"'));
const guideJs = fs.readFileSync('js/guide.js', 'utf8');
assert.ok(guideJs.includes('noteBookClick'), 'booking click still records the lead');
assert.ok(guideJs.includes("act === 'book'"), 'a booking click still tracks before it leaves');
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
assert.strictEqual(guideBook('/chat', ''), PORTAL + '&src=chat');
assert.strictEqual(guideBook('/chat', '?src=qr&partner=maple'), PORTAL + '&src=qr&partner=maple');
assert.strictEqual(guideBook('/chat', '?src=sms'), PORTAL + '&src=sms');

const swivel = fs.readFileSync('js/physio-swivel.js', 'utf8');
assert.ok(swivel.includes("var BOOK = '" + PORTAL + "'"));
assert.ok(swivel.includes("el('a', 'ps-photo'") && swivel.includes("'ps-name-link'"), 'clicking the person books too');

console.log('booking url tests ok');

// No Jane links anywhere in what the site serves (booking runs on Juvonno through the Calm Joints hub on scalehealth.ca).
{
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
    if (['node_modules', '.git', 'scripts', 'sql', 'data'].includes(e.name)) return [];
    const p = d + '/' + e.name;
    return e.isDirectory() ? walk(p) : [p];
  });
  const served = walk('.').filter((p) => /\.(html|js|txt|md|json|xml)$/.test(p) && !/^\.\/(GUIDE|STATUS|README|EMAIL-LOG)/.test(p));
  for (const p of served) assert.ok(!/janeapp\.com/i.test(fs.readFileSync(p, 'utf8')), p + ' still links to Jane');
  assert.ok(!fs.existsSync('api/openings.js'), 'Jane openings API is gone');
}
console.log('no Jane links');

// "/" is the hand-off page (index.html): it sends visitors to the Calm Joints hub; the old home lives in classic-home.html and is not served.
{
  const h = fs.readFileSync('index.html', 'utf8');
  assert.ok(h.includes('https://www.scalehealth.ca/calmjoints'), 'home hands off to the hub');
  assert.ok(/src="\/js\/book\.js\?v=\d+"/.test(h) && h.includes('src="/config.js"'), 'home keeps referral + intent=book handling');
  assert.ok(/classic-home/.test(fs.readFileSync('vercel.json', 'utf8')), 'classic home is blocked');
  console.log('home hand-off ok');
}
