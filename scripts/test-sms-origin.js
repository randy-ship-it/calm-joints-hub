// Regression guard (2026-12-14): Glen's ElevenLabs agent only accepts connections from calmjoints.org.
// A server-side socket sends no Origin unless we set one, so ElevenLabs closed it with
// 3000 "Your domain is not authorized to connect to this agent" and every text got the fallback line.
// Fails if the "Text Glen" SMS handler opens the agent socket without the calmjoints.org Origin.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const EventEmitter = require('events');
const sms = require('../lib/guide-sms');

(async () => {
  const seen = [];
  class SpyWS extends EventEmitter {
    constructor(url, opts) { super(); seen.push({ url: String(url), opts: opts || {} }); setTimeout(() => this.emit('open'), 2); }
    send(raw) {
      const m = JSON.parse(raw);
      if (m.type === 'user_message') setTimeout(() => this.emit('message', JSON.stringify({ type: 'agent_response', agent_response_event: { agent_response: 'Stairs pain is common. When did it start?' } })), 5);
    }
    close() {}
  }
  const fakeFetch = async (url) => (String(url).includes('fridayapp.org')
    ? { ok: true, status: 200, json: async () => ({ ok: true }) }
    : { ok: true, json: async () => ({ messages: [] }) });
  const baseEnv = { TWILIO_ACCOUNT_SID: 'AC_test', TWILIO_AUTH_TOKEN: 'x', CJ_SMS_NUMBER: '+16476926575', ELEVENLABS_API_KEY: 'k', INTAKE_WEBHOOK_SECRET: 's', CJ_SMS_BUDGET_MS: 5000 };

  async function connectWith(env, from) {
    seen.length = 0;
    const r = await sms.handleSms({ From: from, FromCountry: 'CA', Body: 'my knee hurts on stairs', MessageSid: 'SM' + from }, env, { fetch: fakeFetch, WebSocket: SpyWS });
    await r.later;
    assert.strictEqual(seen.length, 1, 'the handler should open exactly one agent socket');
    return seen[0];
  }

  // Default: connects to the Glen agent as https://calmjoints.org (both the ws option and the header).
  let c = await connectWith(baseEnv, '+16475550111');
  assert.ok(/^wss:\/\/api\.elevenlabs\.io\/v1\/convai\/conversation\?agent_id=agent_/.test(c.url), c.url);
  assert.strictEqual(c.opts.origin, 'https://calmjoints.org', 'SMS agent socket must send Origin https://calmjoints.org (ElevenLabs domain allowlist)');
  assert.strictEqual(c.opts.headers && c.opts.headers.Origin, 'https://calmjoints.org', 'Origin header missing on the SMS agent socket');

  // An empty override must not produce an origin-less socket.
  c = await connectWith({ ...baseEnv, CJ_SMS_ORIGIN: '' }, '+16475550112');
  assert.strictEqual(c.opts.origin, 'https://calmjoints.org');

  // The override env still works when set deliberately.
  c = await connectWith({ ...baseEnv, CJ_SMS_ORIGIN: 'https://www.calmjoints.org' }, '+16475550113');
  assert.strictEqual(c.opts.origin, 'https://www.calmjoints.org');

  // Source guard: the allowlisted origin must stay in the handler.
  const src = fs.readFileSync(path.join(__dirname, '..', 'lib', 'guide-sms.js'), 'utf8');
  assert.ok(/https:\/\/calmjoints\.org/.test(src) && /Origin:\s*origin/.test(src), 'lib/guide-sms.js lost its calmjoints.org Origin');
  console.log('sms origin tests ok');
})().catch((e) => { console.error(e); process.exit(1); });
