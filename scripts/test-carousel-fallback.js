#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const fallback = require('../js/img-fallback');

const root = path.join(__dirname, '..');
const index = fs.readFileSync(path.join(root, 'classic-home.html'), 'utf8');
const demo = fs.readFileSync(path.join(root, 'body-map-demo.html'), 'utf8');
const squash = fs.readFileSync(path.join(root, 'squash.html'), 'utf8');

assert.ok(index.includes('Trusted by the brands we power'));
assert.ok(index.includes('src="/media/hubs/effortless-v6-800.webp"'));
assert.ok(!/src="\/media\/hubs\/effortless-v4\.webp"/.test(index));
assert.ok(index.includes('data-fallback-src="/media/logos/effortless-admin.png"'));
assert.ok(index.includes('/js/img-fallback.js?v=1'));
assert.ok(index.includes('https://www.scalehealth.ca/effortlessadmin'));
assert.ok(demo.includes('src="/media/hubs/effortless-v6.webp"') || demo.includes('src="/media/hubs/effortless-v6-800.webp"'));
assert.ok(!/src="\/media\/hubs\/effortless-v4\.webp"/.test(demo));

const liveHubs = [
  ['DR-HO’S', 'https://www.scalehealth.ca/dr-ho', '/media/hubs/dr-ho-v5-800.webp'],
  ['Jill Health', 'https://www.scalehealth.ca/jillhealth', '/media/hubs/jill-health-v3-800.webp'],
  ['Jack Health', 'https://www.scalehealth.ca/jackhealth', '/media/hubs/jack-health-v3-800.webp'],
  ['Effortless Admin', 'https://www.scalehealth.ca/effortlessadmin', '/media/hubs/effortless-v6-800.webp'],
  ['ROLL Recovery', 'https://www.scalehealth.ca/roll-recovery', '/media/hubs/roll-recovery-v3-800.webp'],
  ['SOLE', 'https://www.scalehealth.ca/sole', '/media/hubs/sole-v4-800.webp'],
  ['Integrity Fitness', 'https://www.scalehealth.ca/integrity', '/media/hubs/integrity-v2-800.webp'],
  ['Kalaya', 'https://www.scalehealth.ca/kalaya', '/media/hubs/kalaya-v2-800.webp'],
];
const track = index.split('id="track"')[1].split('id="dots"')[0];
assert.ok(!/coming soon/i.test(track), 'homepage hub carousel should not keep coming-soon slides');
liveHubs.forEach(function (row) {
  const name = row[0], href = row[1], src = row[2];
  assert.ok(track.includes(href), name + ' should link to its live hub');
  assert.ok(track.includes(src), name + ' should use its live screenshot');
  assert.ok(track.includes('<strong>' + name + '</strong>'), name + ' caption');
  assert.ok(fs.existsSync(path.join(root, src.replace(/^\//, ''))), src + ' missing');
});

const webp = fs.readFileSync(path.join(root, 'media/hubs/effortless-v6.webp'));
assert.strictEqual(webp.slice(0, 4).toString(), 'RIFF');
assert.strictEqual(webp.slice(8, 12).toString(), 'WEBP');
assert.ok(webp.length > 10000, 'portal screenshot should be a real image');
assert.ok(fs.existsSync(path.join(root, 'media/logos/effortless-admin.png')));
assert.ok(fs.existsSync(path.join(root, 'media/hubs/effortless-v6.source.txt')));

// Fallback CSS hooks stay on the homepage frames.
assert.ok(index.includes('.frame img.is-fallback'));
assert.ok(index.includes('.frame img.is-missing'));

assert.ok(squash.includes('/js/img-fallback.js?v=1'));
assert.ok(fs.readFileSync(path.join(root, 'css/sport-zone.css'), 'utf8').includes('.th-card img.is-missing'));

function fakeImg(attrs) {
  const img = {
    tagName: 'IMG',
    classList: { items: [], add: function (c) { if (this.items.indexOf(c) < 0) this.items.push(c); } },
    _attrs: Object.assign({}, attrs),
    getAttribute: function (k) { return this._attrs[k] == null ? null : this._attrs[k]; },
    setAttribute: function (k, v) { this._attrs[k] = v; },
    addEventListener: function () {},
    complete: false,
    naturalWidth: 0,
  };
  Object.defineProperty(img, 'src', {
    get: function () { return this._attrs.src; },
    set: function (v) { this._attrs.src = v; },
  });
  return img;
}

const withLogo = fakeImg({ src: '/missing.webp', 'data-fallback-src': '/media/logos/effortless-admin.png' });
fallback.apply(withLogo);
assert.strictEqual(withLogo.src, '/media/logos/effortless-admin.png');
assert.ok(withLogo.classList.items.includes('is-fallback'));
assert.strictEqual(withLogo.getAttribute('data-fallback-done'), '1');

const already = fakeImg({
  src: '/media/logos/effortless-admin.png',
  'data-fallback-src': '/media/logos/effortless-admin.png',
  'data-fallback-done': '1',
});
already.src = '/media/logos/effortless-admin.png';
fallback.apply(already);
assert.strictEqual(already.src, '/media/logos/effortless-admin.png');

const noLogo = fakeImg({ src: '/gone.webp' });
fallback.apply(noLogo);
assert.ok(noLogo.classList.items.includes('is-missing'));
assert.ok((noLogo.src || '').indexOf('data:image/gif') === 0);

const bound = fakeImg({ src: '/ok.webp', 'data-fallback-src': '/logo.png' });
let errors = 0;
bound.addEventListener = function (type, fn) { if (type === 'error') errors += 1; bound._onError = fn; };
fallback.bind(bound);
assert.strictEqual(errors, 1);
assert.strictEqual(bound.getAttribute('data-fallback-bound'), '1');
bound._onError();
assert.strictEqual(bound.src, '/logo.png');

console.log('carousel-fallback: all checks passed');
