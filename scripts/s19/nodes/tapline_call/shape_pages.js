// One bk_calls row per HTTP request (page). Never throws on a provider error.
const inp = $('When Executed by Another Workflow').first().json;
const t0 = Number($('Stamp t0').first().json.t0);
const pages = $input.all();
const ms = Math.round((Date.now() - t0) / Math.max(1, pages.length));
const ARRAY_KEYS = ['jobs', 'results', 'items'];
return pages.map((p, i) => {
  const r = p.json || {};
  let body = r.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { /* keep text */ } }
  const status = Number(r.statusCode || r.status || 0);
  const ok = status >= 200 && status < 300;
  const key = body && typeof body === 'object' ? ARRAY_KEYS.find(k => Array.isArray(body[k])) : null;
  const raw = ok ? (key ? body[key] : [body]) : [];
  const msg = body && typeof body === 'object' ? (body.message || body.detail || body.error) : body;
  return { json: {
    run_id: inp.run_id, query_id: inp.query_id || null, lane: inp.lane, provider: 'tapline', arm: inp.arm,
    target: inp.path, request: Object.assign({}, inp.query || {}, { page: i + 1 }), page: i + 1,
    http_status: status, ok, error: ok ? null : String(typeof msg === 'object' ? JSON.stringify(msg) : (msg || r.statusMessage || 'http ' + status)).slice(0, 500),
    latency_ms: ms, items_returned: raw.length, credits: ok ? Number(inp.unit_credits || 0) : 0, usd_actual: 0,
    apify_run_id: null, is_person: inp.is_person === true, raw
  } };
});