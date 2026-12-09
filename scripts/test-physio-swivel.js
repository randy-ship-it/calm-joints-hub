#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { shortName, validateRow, isSafePhotoUrl, optimizePhoto, loadSnapshot, getRoster } = require('../lib/physio-roster');

assert.strictEqual(shortName('Aleksandra Nenadic'), 'Aleksandra N.');
assert.strictEqual(shortName('Olakunle Olarewaju'), 'Olakunle O.');
assert.strictEqual(shortName('Kavi'), 'Kavi');

assert.ok(isSafePhotoUrl('https://unuojchghpsofbihscjy.supabase.co/storage/v1/object/public/provider-profile-photos/originals/x.jpg'));
assert.ok(isSafePhotoUrl('/images/dr-ho/therapist-dr-mark.png'));
assert.ok(!isSafePhotoUrl('https://example.com/x.jpg'));
assert.ok(!isSafePhotoUrl('javascript:alert(1)'));
assert.ok(optimizePhoto('/images/dr-ho/therapist-dr-mark.png', 640).startsWith('https://www.scalehealth.ca/images/'));
assert.ok(optimizePhoto('https://unuojchghpsofbihscjy.supabase.co/storage/v1/object/public/provider-profile-photos/originals/x.jpg', 640).includes('/render/image/public/'));

const rejected = validateRow({
  provider_id: '11111111-1111-1111-1111-111111111111',
  display_name: 'West Coast Only',
  professional_title: 'Physiotherapist',
  profile_photo_url: 'https://unuojchghpsofbihscjy.supabase.co/storage/v1/object/public/provider-profile-photos/originals/x.jpg',
  photo_alt: 'Portrait',
  specialties: [],
  canadian_jurisdictions: ['BC'],
  us_jurisdictions: [],
});
assert.strictEqual(rejected, null, 'non-Ontario providers are not shown on the CJ booking page');

const snapshot = loadSnapshot();
assert.ok(snapshot && snapshot.physios.length >= 2, 'snapshot should include published Ontario physios');
const names = snapshot.physios.map((p) => p.fullName);
assert.ok(!names.includes('West Coast Only'));
assert.ok(names.includes('Aleksandra Nenadic'));
assert.ok(snapshot.physios.every((p) => p.photo && p.name && p.fullName && p.title && p.region));
assert.ok(snapshot.physios.every((p) => /Ontario/.test(p.region)));
assert.ok(snapshot.physios.every((p) => isSafePhotoUrl(p.photo)));
assert.ok(snapshot.physios.length === new Set(snapshot.physios.map((p) => p.id)).size, 'unique providers');

const index = fs.readFileSync(path.join(__dirname, '..', 'classic-home.html'), 'utf8');
assert.ok(index.includes('id="physio-swivel"'));
assert.ok(index.includes('/js/physio-swivel.js?v=3'));
assert.ok(index.includes('/css/care.css?v=9'));
assert.ok(index.includes('/js/book.js?v=12'));
const js = fs.readFileSync(path.join(__dirname, '..', 'js/physio-swivel.js'), 'utf8');
assert.ok(js.includes('3000'));
assert.ok(js.includes('prefers-reduced-motion'));
assert.ok(js.includes('touchstart'));
assert.ok(js.includes('mouseenter'));
assert.ok(js.includes('loading'));
assert.ok(js.includes('home-physio'));
assert.ok(js.includes('/api/physio-roster'));
assert.ok(js.includes('data-book'));
const bookJs = fs.readFileSync(path.join(__dirname, '..', 'js/book.js'), 'utf8');
assert.ok(bookJs.includes("'home-physio'"));
assert.ok(bookJs.includes('CJBindBookLinks'));
const css = fs.readFileSync(path.join(__dirname, '..', 'css/care.css'), 'utf8');
assert.ok(css.includes('.physio-swivel'));
assert.ok(css.includes('prefers-reduced-motion'));

// API serves the snapshot when live credentials are absent.
const api = require('../api/physio-roster');
function fakeRes() {
  return {
    statusCode: 0, headers: {}, body: '',
    setHeader(k, v) { this.headers[k] = v; },
    end(s) { this.body = s || ''; },
  };
}
(async function () {
  const prevUrl = process.env.SCALE_SUPABASE_URL;
  const prevKey = process.env.SCALE_SUPABASE_ANON_KEY;
  delete process.env.SCALE_SUPABASE_URL;
  delete process.env.SCALE_SUPABASE_ANON_KEY;
  const req = { method: 'GET' };
  const res = fakeRes();
  await api(req, res);
  process.env.SCALE_SUPABASE_URL = prevUrl;
  process.env.SCALE_SUPABASE_ANON_KEY = prevKey;
  assert.strictEqual(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.ok(body.physios.length >= 2);
  assert.ok(body.physios.every((p) => p.photo && p.fullName));
  const live = await getRoster({});
  assert.ok(live && live.physios.length === body.physios.length);
  console.log('physio-swivel ok (' + body.physios.length + ' physios)');
})().catch((err) => { console.error(err); process.exit(1); });
