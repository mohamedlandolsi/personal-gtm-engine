// Build Requests: one spec per input x arm (plan 7.5). L1: odd query ids call Tapline first, even ids Apify first.
// Apify batch arms (L2 to L5) are one run for all inputs. Throws when the lane has no inputs (nothing is written).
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
  const maxItems = Math.max(3, inputs.length * 3);
  if (has('apify_people')) specs.push(apf('apify_people', '', 'harvestapi~linkedin-company-employees',
    { companies: inputs.map(i => li(i.key)), companyBatchMode: 'all_at_once', seniorityLevelIds: ['310', '320', '300', '220'],
      profileScraperMode: 'Short ($4 per 1k)', maxItems }, maxItems * 0.004 + 0.04, maxItems, true));
  if (has('tapline_people')) for (const i of inputs.filter(x => x.name)) specs.push(tap('tapline_people', i.key, '/v1/brave-search/search',
    { query: 'site:www.linkedin.com/in "' + i.name + '" (founder OR CEO OR "head of sales" OR revops)' }, 5, 1, true));
}
if (run.lane === 'L5') {
  const n = inputs.length;
  if (has('apify_profile')) specs.push(apf('apify_profile', '', 'harvestapi~linkedin-profile-scraper',
    { urls: inputs.map(i => inUrl(i.key)), profileScraperMode: 'Profile details no email ($4 per 1k)' }, n * 0.004 + 0.016, n, true));
  if (has('tapline_profile')) for (const i of inputs) specs.push(tap('tapline_profile', i.key, '/v1/linkedin/profile', { url: inUrl(i.key) }, 2, 1, true));
}
if (!specs.length) throw new Error('No request specs: check the arms for lane ' + run.lane + ': ' + arms.join(','));
return specs.map(s => ({ json: s }));