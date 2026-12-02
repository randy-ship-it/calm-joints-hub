'use strict';

const fs = require('fs');
const path = require('path');

const REGION = 'ON';
const SYNTHETIC_ID = '8d7f7c91-4b47-4d7d-9f91-000000000091';
const SUPABASE_HOST = 'unuojchghpsofbihscjy.supabase.co';
const PHOTO_HOSTS = new Set([SUPABASE_HOST, 'www.scalehealth.ca', 'scalehealth.ca']);
const PROVINCES = {
  AB: 'Alberta', BC: 'British Columbia', MB: 'Manitoba', NB: 'New Brunswick',
  NL: 'Newfoundland and Labrador', NS: 'Nova Scotia', NT: 'Northwest Territories',
  NU: 'Nunavut', ON: 'Ontario', PE: 'Prince Edward Island', QC: 'Quebec',
  SK: 'Saskatchewan', YT: 'Yukon',
};
const SNAPSHOT = path.join(__dirname, 'physio-roster.snapshot.json');

function text(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

function strList(v) {
  return Array.isArray(v) && v.every((x) => typeof x === 'string');
}

function isSafePhotoUrl(raw) {
  if (!text(raw)) return false;
  const value = raw.trim();
  if (value.startsWith('/images/') && !value.includes('..')) return true;
  try {
    const u = new URL(value);
    if (u.protocol !== 'https:') return false;
    if (!PHOTO_HOSTS.has(u.hostname)) return false;
    if (u.hostname === SUPABASE_HOST && !u.pathname.startsWith('/storage/v1/')) return false;
    if (u.hostname !== SUPABASE_HOST && !u.pathname.startsWith('/images/')) return false;
    return true;
  } catch (e) {
    return false;
  }
}

function absolutizePhoto(raw) {
  const value = String(raw || '').trim();
  if (value.startsWith('/images/')) return 'https://www.scalehealth.ca' + value;
  return value;
}

function optimizePhoto(raw, width) {
  const abs = absolutizePhoto(raw);
  try {
    const u = new URL(abs);
    if (u.hostname === SUPABASE_HOST && u.pathname.includes('/object/public/')) {
      u.pathname = u.pathname.replace('/object/public/', '/render/image/public/');
      u.search = '';
      u.searchParams.set('width', String(width));
      u.searchParams.set('height', String(Math.round(width * 1.25)));
      u.searchParams.set('resize', 'cover');
    }
    return u.toString();
  } catch (e) {
    return abs;
  }
}

function shortName(displayName) {
  const parts = String(displayName).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  if (parts.length === 1) return parts[0];
  const initial = parts[parts.length - 1].charAt(0);
  if (!initial) return parts[0];
  return parts[0] + ' ' + initial.toUpperCase() + '.';
}

function regionLabel(codes) {
  const names = [];
  const seen = new Set();
  for (const code of codes) {
    const c = String(code || '').toUpperCase();
    if (!PROVINCES[c] || seen.has(c)) continue;
    seen.add(c);
    names.push(PROVINCES[c]);
  }
  return names.join(' · ');
}

function tags(specialties) {
  const out = [];
  for (const raw of specialties || []) {
    const t = String(raw || '').replace(/\s+/g, ' ').trim();
    if (!t || t.length > 48) {
      if (t.length > 48) out.push(t.slice(0, 47).trim());
      else continue;
    } else out.push(t);
    if (out.length === 2) break;
  }
  return out;
}

function validateRow(row) {
  if (!row || typeof row !== 'object') return null;
  if (!text(row.provider_id) || row.provider_id === SYNTHETIC_ID) return null;
  if (!text(row.display_name) || !text(row.professional_title)) return null;
  if (!isSafePhotoUrl(row.profile_photo_url)) return null;
  if (!strList(row.canadian_jurisdictions) || !strList(row.us_jurisdictions)) return null;
  const ca = row.canadian_jurisdictions.map((j) => String(j).toUpperCase()).filter((j) => /^[A-Z]{2}$/.test(j));
  const us = row.us_jurisdictions.map((j) => String(j).toUpperCase()).filter((j) => /^[A-Z]{2}$/.test(j));
  if (!ca.includes(REGION)) return null;
  if (!Array.isArray(row.specialties) || !row.specialties.every((x) => typeof x === 'string')) return null;
  const name = row.display_name.trim().replace(/\s+/g, ' ');
  const title = row.professional_title.trim().replace(/\s+/g, ' ');
  const alt = text(row.photo_alt) ? row.photo_alt.trim() : 'Portrait of ' + name;
  const region = regionLabel(ca);
  if (!region) return null;
  const photo = optimizePhoto(row.profile_photo_url, 640);
  const photo2x = optimizePhoto(row.profile_photo_url, 960);
  if (!isSafePhotoUrl(photo)) return null;
  return {
    id: row.provider_id,
    name: shortName(name),
    fullName: name,
    title: title,
    region: region,
    tags: tags(row.specialties),
    photo: photo,
    photo2x: photo2x,
    alt: alt,
    order: typeof row.display_order === 'number' && Number.isFinite(row.display_order) ? row.display_order : 999,
    primary: row.is_primary === true,
  };
}

function sortProfiles(list) {
  return list.slice().sort((a, b) => {
    if (a.primary !== b.primary) return a.primary ? -1 : 1;
    if (a.order !== b.order) return a.order - b.order;
    return a.fullName.localeCompare(b.fullName);
  }).map((p) => {
    const { order, primary, ...pub } = p;
    return pub;
  });
}

function loadSnapshot() {
  try {
    const raw = JSON.parse(fs.readFileSync(SNAPSHOT, 'utf8'));
    const physios = Array.isArray(raw.physios) ? raw.physios : (Array.isArray(raw) ? raw : []);
    if (!physios.length) return null;
    return {
      source: 'snapshot',
      region: REGION,
      updatedAt: raw.updatedAt || null,
      physios: physios,
    };
  } catch (e) {
    return null;
  }
}

async function fetchLive(env) {
  const url = String((env && env.SCALE_SUPABASE_URL) || '').replace(/\/$/, '');
  const key = (env && env.SCALE_SUPABASE_ANON_KEY) || '';
  if (!url || !key) return null;
  let host;
  try { host = new URL(url).hostname; } catch (e) { return null; }
  if (host !== SUPABASE_HOST) return null;
  const res = await fetch(url + '/rest/v1/rpc/get_shared_network_physio_display_roster', {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: 'Bearer ' + key,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_region: REGION }),
  });
  if (!res.ok) throw new Error('roster http ' + res.status);
  const data = await res.json();
  if (!Array.isArray(data)) throw new Error('roster invalid');
  const parsed = [];
  for (const row of data) {
    const item = validateRow(row);
    if (item) parsed.push(item);
  }
  // A partial parse is safer than inventing people; drop only invalid rows.
  return {
    source: 'live',
    region: REGION,
    updatedAt: new Date().toISOString(),
    physios: sortProfiles(parsed),
  };
}

async function getRoster(env) {
  try {
    const live = await fetchLive(env || process.env);
    if (live && live.physios.length) return live;
  } catch (e) {
    // Fall through to the last shipped snapshot.
  }
  return loadSnapshot();
}

module.exports = {
  REGION, SNAPSHOT, validateRow, shortName, optimizePhoto, isSafePhotoUrl,
  sortProfiles, loadSnapshot, fetchLive, getRoster,
};
