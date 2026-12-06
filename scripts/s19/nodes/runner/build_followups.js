// Build Follow-ups: second-stage Tapline calls that depend on stage-one results.
// L1 tapline_details: one /v1/linkedin/company call per new company slug without a website (cost booked to tapline_details).
// L4 tapline_people: /v1/linkedin/profile for the top K /in/ URLs of each Brave search. Deterministic gate first (ADR-149):
// a result counts only when its title or snippet names the company (match_name, LinkedIn slug or domain, whole words,
// case and accent folded); among those, role titles (founder, CEO, head of sales, revops...) go first, then Brave's order.
// No passing result means no profile call for that account (2 credits saved per wrong profile).
const run = $('Set Run').first().json;
const arms = String(run.arms || '').split(',').map(s => s.trim());
const rows = $input.all().map(i => i.json).filter(r => r && r.item && typeof r.item === 'object');
const base = { run_id: run.run_id, lane: run.lane, provider: 'tapline' };
const pick = (...v) => { for (const x of v) { if (x !== null && x !== undefined && String(x).trim() !== '') return String(x).trim(); } return null; };
const slugCo = u => { const m = String(u || '').match(/linkedin\.com\/(?:company|school|showcase)\/([^/?#]+)/i); return m ? decodeURIComponent(m[1]).toLowerCase() : null; };
const slugIn = u => { const m = String(u || '').match(/linkedin\.com\/in\/([^/?#]+)/i); return m ? decodeURIComponent(m[1]).toLowerCase() : null; };
const specs = [];
const gate = {};   // L4: per account, distinct /in/ results from Brave and how many passed the company gate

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
  const inputs = $('Load Inputs').all().map(i => i.json).filter(r => r && r.key);
  const fold = t => String(t || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const esc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const has = (text, term) => !!term && new RegExp('(^|[^\\p{L}\\p{N}])' + esc(fold(term)) + '([^\\p{L}\\p{N}]|$)', 'u').test(text);
  const ROLE = /\b(founder|co-founder|cofounder|ceo|chief|head of sales|vp sales|revops|revenue operations|managing director|owner|president)\b/i;
  const terms = {};
  for (const i of inputs) { const p = i.params || {};
    terms[i.key] = [p.match_name || i.name, String(i.key).length >= 4 ? i.key : null, p.domain].filter(Boolean); }
  const byAcct = {}, seenIn = {};
  for (const r of rows.filter(x => x.target === '/v1/brave-search/search')) {
    const slug = slugIn(pick(r.item.url, r.item.link));
    if (!slug) continue;
    const g = gate[r.query_id] = gate[r.query_id] || { brave: 0, pass: 0 };
    const list = byAcct[r.query_id] = byAcct[r.query_id] || [];
    const seen = seenIn[r.query_id] = seenIn[r.query_id] || new Set();
    if (seen.has(slug)) continue;
    seen.add(slug);
    g.brave++;
    const text = fold(pick(r.item.title) || '') + ' ' + fold(pick(r.item.description) || '');
    if (!(terms[r.query_id] || []).some(t => has(text, t))) continue;
    g.pass++;
    list.push({ slug, role: ROLE.test(pick(r.item.title) || ''), pos: list.length });
  }
  for (const [acct, list] of Object.entries(byAcct)) {
    const top = list.slice().sort((a, b) => (b.role - a.role) || (a.pos - b.pos)).slice(0, k);
    for (const x of top) specs.push({ ...base, arm: 'tapline_people', query_id: acct, path: '/v1/linkedin/profile',
      query: { url: 'https://www.linkedin.com/in/' + x.slug + '/' }, unit_credits: 2, max_pages: 1, is_person: true });
  }
}
return [{ json: { n: specs.length, specs, gate } }];