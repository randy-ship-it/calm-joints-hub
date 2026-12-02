'use strict';

const { getRoster } = require('../lib/physio-roster');

let cache = { at: 0, body: null };
const TTL_MS = 5 * 60 * 1000;

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Robots-Tag', 'noindex');
  res.setHeader('Access-Control-Allow-Origin', 'https://www.calmjoints.org');
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify({ error: 'method_not_allowed' }));
    return;
  }
  try {
    const now = Date.now();
    if (!cache.body || now - cache.at > TTL_MS) {
      const roster = await getRoster(process.env);
      if (!roster || !roster.physios || !roster.physios.length) {
        res.statusCode = 503;
        res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
        res.end(JSON.stringify({ physios: [], error: 'unavailable' }));
        return;
      }
      cache = { at: now, body: roster };
    }
    res.statusCode = 200;
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600');
    res.end(JSON.stringify(cache.body));
  } catch (e) {
    res.statusCode = 500;
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify({ physios: [], error: 'unavailable' }));
  }
};
