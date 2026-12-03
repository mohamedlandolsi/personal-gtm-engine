// Build Follow-ups: second-stage Tapline calls that depend on stage-one results.
// L1 tapline_details: one /v1/linkedin/company call per new company slug without a website (cost booked to tapline_details).
// L4 tapline_people: /v1/linkedin/profile for the top K /in/ URLs of each Brave search, in Brave's order.
const run = $('Set Run').first().json;
const arms = String(run.arms || '').split(',').map(s => s.trim());
const rows = $input.all().map(i => i.json).filter(r => r && r.item && typeof r.item === 'object');
const base = { run_id: run.run_id, lane: run.lane, provider: 'tapline' };
const pick = (...v) => { for (const x of v) { if (x !== null && x !== undefined && String(x).trim() !== '') return String(x).trim(); } return null; };
const slugCo = u => { const m = String(u || '').match(/linkedin\.com\/(?:company|school|showcase)\/([^/?#]+)/i); return m ? decodeURIComponent(m[1]).toLowerCase() : null; };
const slugIn = u => { const m = String(u || '').match(/linkedin\.com\/in\/([^/?#]+)/i); return m ? decodeURIComponent(m[1]).toLowerCase() : null; };
const specs = [];

if (run.lane === 'L1' && arms.includes('tapline_details')) {
  const cap = Number(run.followup_cap);
  const done = new Set(rows.filter(r => r.target === '/v1/linkedin/company').map(r => String(r.query_id || '').toLowerCase()));
  const seen = new Set();
  for (const r of rows.filter(x => x.arm === 'tapline_details' && x.target !== '/v1/linkedin/company')) {
    const j = r.item, co = j.company && typeof j.company === 'object' ? j.company : {};
    const slug = slugCo(pick(co.url, co.linkedin_url, co.linkedinUrl, j.companyUrl, j.company_url, j.companyLinkedinUrl));
    const site = pick(co.website, j.companyWebsite, j.company_website);
    if (!slug || site || seen.has(slug) || done.has(slug)) continue;
    seen.add(slug);
    if (specs.length >= cap) break;
    specs.push({ ...base, arm: 'tapline_details', query_id: slug, path: '/v1/linkedin/company',
      query: { url: 'https://www.linkedin.com/company/' + slug + '/' }, unit_credits: 1, max_pages: 1, is_person: false });
  }
}
if (run.lane === 'L4' && arms.includes('tapline_people')) {
  const k = Number(run.top_k);
  const byAcct = {};
  for (const r of rows.filter(x => x.target === '/v1/brave-search/search')) {
    const url = pick(r.item.url, r.item.link);
    const slug = slugIn(url);
    if (!slug) continue;
    const list = byAcct[r.query_id] = byAcct[r.query_id] || [];
    if (!list.includes(slug) && list.length < k) list.push(slug);
  }
  for (const [acct, slugs] of Object.entries(byAcct)) for (const slug of slugs)
    specs.push({ ...base, arm: 'tapline_people', query_id: acct, path: '/v1/linkedin/profile',
      query: { url: 'https://www.linkedin.com/in/' + slug + '/' }, unit_credits: 2, max_pages: 1, is_person: true });
}
return [{ json: { n: specs.length, specs } }];