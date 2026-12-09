/**
 * Calm Joints guide: real next availability from the Calm Joints hub on scalehealth.ca
 * (the same booking flow every Book button opens; bookings there run on Juvonno). Read-only.
 * Used by the agent's get_next_availability server tool so it can propose a specific, real
 * time ("today at 3:40 PM, or tomorrow at 8:00 AM") and hand the visitor the booking link.
 * Never invents times: if the hub can't be read, it says so and the agent opens the booking page.
 */
const HUB_API = 'https://www.scalehealth.ca/api/next-opening';
// Featured Calm Joints physiotherapists on the hub landing page (public hub provider ids, no names).
const PROVIDER_IDS = [
  'c1d4c4c5-363d-46a4-84e7-b472d4d100bf',
  '4c7a2e1b-6f3d-4a8e-9b21-0a1c2d3e4f51',
  'e2d3054b-69ad-4937-bc11-0c1e209be81c',
];
const BOOKING_PAGE = 'https://www.scalehealth.ca/calmjoints/portal?book=1';
const TZ = 'America/Toronto';
let cache = { at: 0, key: '', value: null };

function ymd(d) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}
function label(start, now) {
  const day = ymd(start);
  const today = ymd(now);
  const tomorrow = ymd(new Date(now.getTime() + 24 * 3600 * 1000));
  const time = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true }).format(start).replace(/\s?a\.m\./i, ' AM').replace(/\s?p\.m\./i, ' PM');
  if (day === today) return `today at ${time}`;
  if (day === tomorrow) return `tomorrow at ${time}`;
  const dname = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, weekday: 'long', month: 'long', day: 'numeric' }).format(start);
  return `${dname} at ${time}`;
}
function bookUrl() {
  return BOOKING_PAGE;
}

/**
 * kind: 'initial' (first visit, default) or 'followup' (both read the same hub openings).
 * Returns { ok, today_available, slots:[{label,start_at,book_url}], ... }.
 */
async function nextAvailability(opts = {}, fetchImpl = fetch, nowDate = new Date()) {
  const kind = opts.kind === 'followup' ? 'followup' : 'initial';
  const key = kind;
  if (cache.value && cache.key === key && Date.now() - cache.at < 60 * 1000) return refreshLabels(cache.value, nowDate);
  const openings = [];
  await Promise.all(PROVIDER_IDS.map(async (id) => {
    try {
      const res = await fetchImpl(`${HUB_API}?provider=${encodeURIComponent(id)}`, { headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (CalmJointsGuide)' }, signal: AbortSignal.timeout(6000) });
      if (!res.ok) return;
      const data = await res.json();
      const t = data && data.ok && data.startTime ? new Date(data.startTime) : null;
      if (t && !Number.isNaN(t.getTime())) openings.push({ start: t });
    } catch { /* ignore one physio */ }
  }));
  const soon = nowDate.getTime() + 45 * 60 * 1000; // need time to book and join
  const future = openings.filter((o) => o.start.getTime() >= soon).sort((a, b) => a.start - b.start);
  if (!future.length) {
    return { ok: false, message: 'Live availability could not be read right now. Offer today if available, otherwise the first available time, and open the booking page so they can pick.', booking_page: BOOKING_PAGE };
  }
  const picks = [];
  for (const o of future) {
    if (picks.length >= 3) break;
    if (picks.some((p) => Math.abs(p.start - o.start) < 60 * 60 * 1000)) continue;
    picks.push(o);
  }
  const value = {
    ok: true,
    kind,
    visit: kind === 'initial' ? 'First video visit with a registered physiotherapist' : 'Follow-up physiotherapy video session',
    region_note: 'Video visits are currently with Ontario-registered physiotherapists for people located in Ontario.',
    timezone: 'Eastern Time (Toronto)',
    raw: picks.map((p) => ({ start_at: p.start.toISOString(), book_url: bookUrl() })),
  };
  cache = { at: Date.now(), key, value };
  return refreshLabels(value, nowDate);
}
function refreshLabels(v, nowDate) {
  if (!v.ok) return v;
  const slots = v.raw.map((r) => ({ label: label(new Date(r.start_at), nowDate), start_at: r.start_at, book_url: r.book_url }));
  const todayAvailable = slots.some((s) => s.label.startsWith('today'));
  return {
    ok: true, visit: v.visit, region_note: v.region_note, timezone: v.timezone,
    now: label(nowDate, nowDate).replace('today at ', 'It is now '),
    today_available: todayAvailable,
    slots,
    how_to_offer: slots.length
      ? `${todayAvailable ? 'There is a time today.' : 'Nothing left today.'} Propose the first one or two slots by their label, e.g. "I can get you in ${slots[0].label}${slots[1] ? `, or ${slots[1].label}` : ''}. Want one of those?" When they pick, call open_booking. They choose their exact time in the booking flow. Only these times are real.`
      : 'No openings in the next two weeks. Open the booking page so they can check, or offer to email them.',
    booking_page: BOOKING_PAGE,
  };
}

module.exports = { nextAvailability, label, bookUrl, _reset: () => { cache = { at: 0, key: '', value: null }; } };
