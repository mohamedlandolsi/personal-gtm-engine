// Build Requests: one spec per input x arm (plan 7.5). L1: odd query ids call Tapline first, even ids Apify first.
// Apify batch arms: L2 and L3 are one run for all inputs; L4 and L5 run in batches (free-plan item caps). Throws when the lane has no inputs (nothing is written).
const run = $('Set Run').first().json;
const inputs = $('Load Inputs').all().map(i => i.json).filter(r => r && r.key);
if (!inputs.length) throw new Error('No inputs for lane ' + run.lane + ' (kind ' + run.kind + '). L2 needs L1 items, L3 needs an L2 run of the same kind.');
const arms = String(run.arms || '').split(',').map(s => s.trim()).filter(Boolean);
const has = a => arms.includes(a);
const depth = Number(run.depth);
const pages = Math.ceil(depth / 10);
const day = new Date(run.started_day + 'T00:00:00Z');
const iso = d => d.toISOString().slice(0, 10);
const today = iso(day);
const from90 = iso(new Date(day.getTime() - 90 * 864e5));
const li = s => 'https://www.linkedin.com/company/' + s + '/';
const inUrl = s => 'https://www.linkedin.com/in/' + s + '/';
const r4 = x => Math.round(x * 10000) / 10000;
const base = { run_id: run.run_id, lane: run.lane };
const tap = (arm, query_id, path, query, unit, maxPages, isPerson) =>
  ({ ...base, provider: 'tapline', arm, query_id, path, query, unit_credits: unit, max_pages: maxPages, is_person: !!isPerson });
const apf = (arm, query_id, actor, input, maxUsd, maxItems, isPerson) =>
  ({ ...base, provider: 'apify', arm, query_id, actor, input, max_usd: r4(maxUsd), max_items: maxItems, is_person: !!isPerson });
const specs = [];

if (run.lane === 'L1') {
  for (const q of inputs) {
    const p = q.params || {};
    const tq = { keywords: p.keywords, location: p.location, posted_within: 'past_week' };
    const t = [], a = [];
    if (has('tapline_basic')) t.push(tap('tapline_basic', q.key, '/v1/linkedin/jobs/search', tq, 1, pages));
    if (has('tapline_details')) t.push(tap('tapline_details', q.key, '/v1/linkedin/jobs/search/with-details', tq, 4, pages));
    if (has('apify_valig')) a.push(apf('apify_valig', q.key, 'valig~linkedin-jobs-scraper',
      { keywords: p.keywords, location: p.location, datePosted: 'r604800', limit: depth }, depth * 0.0004 + 0.005, depth));
    if (has('apify_curious')) a.push(apf('apify_curious', q.key, 'curious_coder~linkedin-jobs-scraper',
      { keywords: p.keywords, location: p.location, datePosted: 'pastWeek', limitPerSource: depth, scrapeCompany: true,
        autoConvertToAiSearch: false, splitByLocation: false }, depth * 0.002 + 0.01, depth));
    const odd = Number(String(q.key).replace(/\D/g, '')) % 2 === 1;
    specs.push(...(odd ? t.concat(a) : a.concat(t)));
  }
}
if (run.lane === 'L2') {
  const n = inputs.length;
  if (has('apify_company')) specs.push(apf('apify_company', '', 'harvestapi~linkedin-company',
    { companies: inputs.map(i => li(i.key)) }, n * 0.004 + 0.02, n));
  if (has('tapline_company')) for (const i of inputs) specs.push(tap('tapline_company', i.key, '/v1/linkedin/company', { url: li(i.key) }, 1, 1));
}
if (run.lane === 'L3') {
  const named = inputs.filter(i => i.name);
  // ADR-149: one query string per company for both news arms, built in Load Inputs ('"<name>" <disambiguator>')
  const nq = i => (i.params && i.params.news_query) || '"' + i.name + '"';
  if (has('apify_news')) specs.push(apf('apify_news', '', 'automation-lab~google-news-scraper',
    { queries: named.map(nq), publishedAfter: from90, maxArticles: 3, decodeUrls: true },
    named.length * 3 * 0.0023 + 0.03, named.length * 3));
  if (has('tapline_news')) for (const i of named) specs.push(tap('tapline_news', i.key, '/v1/brave-search/news',
    { query: nq(i), date_from: from90, date_to: today }, 5, 1));
  // tapline_posts makes no call: Normalize reads the L2 company payloads.
}
if (run.lane === 'L4') {
  // apify_people: on the free plan the actor stops at 25 items per run and takes at most 20 companies in all_at_once
  // (it advises 10 for accurate search); one 25-company run returned 0 items (Dec 9). So the accounts go round-robin into
  // batches of at most 8 companies, 3 items per company, one run and one bk_calls row per batch (query_id b1, b2...).
  const nb = Math.max(1, Math.ceil(inputs.length / 8));
  if (has('apify_people')) for (let b = 0; b < nb; b++) {
    const part = inputs.filter((_, idx) => idx % nb === b);
    const maxItems = Math.min(25, Math.max(3, part.length * 3));
    specs.push(apf('apify_people', 'b' + (b + 1), 'harvestapi~linkedin-company-employees',
      { companies: part.map(i => li(i.key)), companyBatchMode: 'all_at_once', seniorityLevelIds: ['310', '320', '300', '220'],
        profileScraperMode: 'Short ($4 per 1k)', maxItems }, maxItems * 0.004 + 0.04, maxItems, true));
  }
  if (has('tapline_people')) for (const i of inputs.filter(x => x.name)) specs.push(tap('tapline_people', i.key, '/v1/brave-search/search',
    { query: (i.params && i.params.people_query) || 'site:www.linkedin.com/in "' + i.name + '"' }, 5, 1, true));
}
if (run.lane === 'L5') {
  // apify_profile: batches of at most 10 URLs (query_id p1, p2...): the actor refuses free-plan runs above 10 items and
  // returns only an error row (16 and 15 URLs, Dec 9). Pay per profile, so batching costs nothing extra.
  const nb = Math.max(1, Math.ceil(inputs.length / 10));
  if (has('apify_profile')) for (let b = 0; b < nb; b++) {
    const part = inputs.filter((_, idx) => idx % nb === b);
    specs.push(apf('apify_profile', 'p' + (b + 1), 'harvestapi~linkedin-profile-scraper',
      { urls: part.map(i => inUrl(i.key)), profileScraperMode: 'Profile details no email ($4 per 1k)' }, part.length * 0.004 + 0.016, part.length, true));
  }
  if (has('tapline_profile')) for (const i of inputs) specs.push(tap('tapline_profile', i.key, '/v1/linkedin/profile', { url: inUrl(i.key) }, 2, 1, true));
}
if (!specs.length) throw new Error('No request specs: check the arms for lane ' + run.lane + ': ' + arms.join(','));
return specs.map(s => ({ json: s }));