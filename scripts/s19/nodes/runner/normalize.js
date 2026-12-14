// Normalize: one adapter per arm, all writing the canonical bk_items columns (plan section 6 conventions).
// entity_key: L1 job:<id>, L2 co:<slug>, L3 url:<url>, L4/L5 in:<slug>. fill_score = share of the lane's canonical fields.
// Getters are tolerant (several field spellings per provider); the pilot shows which ones each payload really uses.
const run = $('Set Run').first().json;
const arms = new Set(String(run.arms || '').split(',').map(s => s.trim()).filter(Boolean));
const inputs = $('Load Inputs').all().map(i => i.json).filter(r => r && r.key);
const rows = $input.all().map(i => i.json).filter(r => r && r.item && typeof r.item === 'object');
const day0 = new Date(run.started_day + 'T00:00:00Z');

// ---------- helpers ----------
const s = v => { if (v === null || v === undefined) return null; const t = String(v).trim(); return t === '' ? null : t; };
// Cut to n UTF-16 units without splitting an emoji: a lone high surrogate at the end is invalid JSON for Postgres.
const cut = (t, n) => { const r = t.slice(0, n); return /[\uD800-\uDBFF]$/.test(r) ? r.slice(0, -1) : r; };
const pick = (...v) => { for (const x of v) { const t = s(x); if (t) return t; } return null; };
const arr = v => (Array.isArray(v) && v.length ? v : null);
const first = v => (Array.isArray(v) ? v[0] : v);
const nameOf = v => (v && typeof v === 'object' ? pick(v.name, v.title, v.label) : s(v));
const intOf = v => { if (v === null || v === undefined || v === '') return null; if (typeof v === 'number') return Math.round(v);
  const m = String(v).replace(/[,.](?=\d{3})/g, '').match(/\d+/); return m ? Number(m[0]) : null; };
const slugCo = u => { const m = String(u || '').match(/linkedin\.com\/(?:company|school|showcase)\/([^/?#]+)/i); return m ? decodeURIComponent(m[1]).toLowerCase() : null; };
const slugIn = u => { const m = String(u || '').match(/linkedin\.com\/in\/([^/?#]+)/i); return m ? decodeURIComponent(m[1]).toLowerCase() : null; };
const host = u => { const v = s(u); if (!v) return null; const h = v.toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').split(/[/?#:]/)[0];
  return h && h.includes('.') && !h.endsWith('linkedin.com') ? h : null; };
const iso = d => d.toISOString().slice(0, 10);
// Date of a posting or article. Relative ages ("3 days ago") are turned into a date from the run day and flagged approx.
const dateOf = v => {
  if (v === null || v === undefined || v === '') return { d: null, approx: false };
  if (typeof v === 'number') { const d = new Date(v < 1e12 ? v * 1000 : v); return isNaN(d) ? { d: null, approx: false } : { d: iso(d), approx: false }; }
  const t = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(t)) return { d: t.slice(0, 10), approx: false };
  const lc = t.toLowerCase();
  if (/^(just now|today|now)$/.test(lc) || /\b(minute|minutes|hour|hours|min|mins|hr|hrs)\b.*ago/.test(lc)) return { d: iso(day0), approx: true };
  if (lc === 'yesterday') return { d: iso(new Date(day0.getTime() - 864e5)), approx: true };
  const m = lc.match(/(\d+)\s*(day|days|d|week|weeks|w|month|months|mo|year|years|y)\b/);
  if (m && /ago|^\d/.test(lc)) {
    const n = Number(m[1]); const u = m[2][0] === 'd' ? 1 : m[2][0] === 'w' ? 7 : m[2].startsWith('mo') || m[2] === 'month' || m[2] === 'months' ? 30 : 365;
    return { d: iso(new Date(day0.getTime() - n * u * 864e5)), approx: true };
  }
  const p = new Date(t);   // "November 20, 2026" parses as local midnight: read it back in local time, not UTC
  if (isNaN(p)) return { d: null, approx: false };
  const z = n => String(n).padStart(2, '0');
  return { d: p.getFullYear() + '-' + z(p.getMonth() + 1) + '-' + z(p.getDate()), approx: false };
};
const daysBefore = d => (d ? (day0.getTime() - Date.parse(d + 'T00:00:00Z')) / 864e5 : null);

const CANON = {
  L1: ['company_name', 'company_li', 'company_domain', 'employee_count', 'country', 'industry', 'title', 'posted_at', 'source_url', 'description'],
  L2: ['company_name', 'company_domain', 'employee_count', 'country', 'industry'],
  L3: ['title', 'posted_at', 'source_url', 'publisher'],
  L4: ['person_name', 'title', 'company_name', 'source_url'],
  L5: ['person_name', 'title', 'company_name']
};
const out = new Map();
let skipped = 0;
const emit = (r, x) => {
  const arm = x.arm || r.arm;
  if (!arms.has(arm)) return;
  if (!x.entity_key) { skipped++; return; }
  const fields = {};
  for (const [k, v] of Object.entries(x.fields || {})) if (v !== null && v !== undefined && v !== '' && (v !== false || k === 'filter_pass' || k === 'at_company')) fields[k] = v;
  const row = {
    call_id: Number(r.call_id), run_id: run.run_id, lane: run.lane, provider: r.provider, arm,
    query_id: s(x.query_id !== undefined ? x.query_id : r.query_id), entity_key: x.entity_key,
    company_name: s(x.company_name), company_li: s(x.company_li), company_domain: s(x.company_domain), company_match: s(x.company_match),
    employee_count: x.employee_count === undefined || x.employee_count === null ? null : intOf(x.employee_count),
    country: s(x.country), industry: s(x.industry), title: s(x.title) ? cut(s(x.title), 300) : null,
    person_name: s(x.person_name), posted_at: x.posted_at || null, source_url: s(x.source_url), fields
  };
  const key = arm + '|' + row.entity_key;
  if (out.has(key)) return;   // first one wins (page order, rank order)
  const f = CANON[run.lane];
  const present = k => { const v = (k === 'description' || k === 'publisher') ? row.fields[k] : row[k]; return v !== null && v !== undefined && v !== ''; };
  row.fill_score = Math.round(1000 * f.filter(present).length / f.length) / 1000;
  out.set(key, row);
};

// Company payload (Tapline /linkedin/company, harvestapi company, curious_coder company fields).
const companyFields = c => {
  const loc = c.location && typeof c.location === 'object' && !Array.isArray(c.location) ? c.location : {};
  const hq = c.headquarters || c.headquarter || c.hq || (arr(c.locations) && c.locations[0]) || {};
  return {
    company_name: pick(c.name, c.companyName, c.company_name),
    company_domain: host(pick(c.website, c.websiteUrl, c.website_url, c.companyWebsite, c.url && !/linkedin\.com/i.test(c.url) ? c.url : null)),
    employee_count: intOf(first([c.employeeCount, c.employee_count, c.staffCount, c.employeesCount, c.employees].find(v => v !== undefined && v !== null))),
    // country from a structured field only; a headquarters text such as "Wuerzburg, Bavaria" goes to hq, never to country
    country: pick(loc.country, loc.countryCode, typeof hq === 'object' ? pick(hq.country, hq.countryCode, hq.country_code, hq.addressCountry) : null,
                  c.hqCountry, c.hq_country, c.country, c.countryCode),
    hq: typeof hq === 'string' ? s(hq) : (typeof hq === 'object' ? pick(hq.city, hq.addressLocality) : null),
    industry: pick(nameOf(first(c.industries)), nameOf(c.industry)),
    size_band: pick(c.sizeBand, c.size_band, c.companySize, c.size, c.employeeCountRange && typeof c.employeeCountRange === 'object' ? [c.employeeCountRange.start, c.employeeCountRange.end].filter(v => v !== undefined).join('-') : c.employeeCountRange),
    founded: pick(c.founded, c.foundedOn && c.foundedOn.year, c.founded_year, c.foundedYear),
    description: pick(c.description, c.about, c.tagline)
  };
};
// A person payload (Tapline /linkedin/profile, harvestapi profile and employee rows).
// Tapline's profile gives schema.org experience rows: { '@type': 'Organization', name: company, url, member: { title, startDate, endDate } }.
const mem = e => (e && e.member && typeof e.member === 'object' ? e.member : {});
const isOrg = e => !!e && e['@type'] === 'Organization';
const personFields = p => {
  const exp = arr(p.experience) || arr(p.experiences) || arr(p.jobs) || arr(p.positions) || arr(p.currentPosition) || arr(p.currentPositions) || [];
  const cur = exp.find(e => e && !pick(e.endDate && (typeof e.endDate === 'object' ? e.endDate.text || e.endDate.year : e.endDate), e.end_date, e.end, e.ends_at, mem(e).endDate)
                          || /present/i.test(String(e && (e.dateRange || e.date_range || e.duration || (e.endDate && e.endDate.text)) || ''))) || exp[0] || {};
  const jobTitle = pick(cur.title, cur.position, cur.jobTitle, cur.job_title, mem(cur).title, p.jobTitle, p.job_title);
  return {
    person_name: pick(p.name, p.fullName, p.full_name, [p.firstName || p.first_name, p.lastName || p.last_name].filter(Boolean).join(' ')),
    title: jobTitle || pick(p.headline, p.title),
    title_source: jobTitle ? 'position' : (pick(p.headline, p.title) ? 'headline' : null),
    company_name: pick(cur.companyName, cur.company_name, typeof cur.company === 'string' ? cur.company : nameOf(cur.company), isOrg(cur) ? cur.name : null,
                       p.companyName, p.company_name, nameOf(p.currentCompany), nameOf(p.company)),
    company_li: slugCo(pick(cur.companyLinkedinUrl, cur.companyUrl, cur.company_url, cur.company && cur.company.url, cur.company && cur.company.linkedinUrl, isOrg(cur) ? cur.url : null)),
    company_domain: host(pick(cur.companyWebsite, cur.company && cur.company.website)),
    location: pick(nameOf(p.location), p.locationName, p.geo && p.geo.full),
    // every employer on the profile (name, company slug), for the L4 at_company check
    orgs: exp.map(e => ({ name: pick(e.companyName, e.company_name, typeof e.company === 'string' ? e.company : nameOf(e.company), isOrg(e) ? e.name : null),
                          slug: slugCo(pick(e.companyLinkedinUrl, e.companyUrl, e.company_url, e.company && e.company.url, isOrg(e) ? e.url : null)) }))
  };
};
// A job posting (all 4 L1 arms). companyMap: slug -> { item, cached } (cached = page reused from an earlier round).
const jobFields = (j, companyMap) => {
  const co = j.company && typeof j.company === 'object' ? j.company : {};
  const d = j.details && typeof j.details === 'object' ? j.details : {};   // Tapline with-details nests the job page here
  const slug = slugCo(pick(co.url, co.linkedin_url, co.linkedinUrl, j.companyUrl, j.company_url, j.companyLinkedinUrl, j.company_linkedin_url));
  const ce = slug && companyMap ? companyMap[slug] : null;
  const cp = ce ? ce.item : null;
  const cf = cp ? companyFields(cp) : {};
  const id = pick(j.id, j.jobId, j.job_id, j.jobPostingId, (String(pick(j.url, j.link, j.jobUrl) || '').match(/(\d{7,})/) || [])[1]);
  const postedRaw = pick(j.postedAt, j.posted_at, j.postedDate, j.publishedAt, j.listedAt, j.listed_at, j.date, j.datePosted);
  const posted = dateOf(postedRaw);
  const addr = j.companyAddress && typeof j.companyAddress === 'object' ? j.companyAddress : {};
  const jobIndustry = pick(nameOf(first(j.companyIndustries)), nameOf(first(j.industries)), nameOf(j.industries),
                           nameOf(first(d.industries)), nameOf(d.industries), j.sector, j.workType);
  return {
    entity_key: id ? 'job:' + id : null,
    company_name: pick(co.name, j.companyName, j.company_name, typeof j.company === 'string' ? j.company : null, cf.company_name),
    company_li: slug,
    company_domain: host(pick(co.website, j.companyWebsite, j.company_website)) || cf.company_domain || null,
    employee_count: intOf(first([co.employeeCount, j.companyEmployeesCount, j.company_employees_count].find(v => v !== undefined && v !== null))) ?? cf.employee_count ?? null,
    country: pick(addr.addressCountry, j.companyCountry, cf.country),
    // company page industry when the company was looked up, else the industry LinkedIn shows on the job (valig: workType)
    industry: cf.industry || jobIndustry,
    title: pick(j.title, j.jobTitle),
    posted_at: posted.d,
    source_url: pick(j.url, j.link, j.jobUrl, j.job_url),
    fields: {
      description: pick(j.description, j.descriptionText, j.description_text, d.description),
      location: pick(nameOf(j.location), j.formattedLocation, d.location),
      seniority: pick(j.seniority, j.seniorityLevel, j.experienceLevel, d.seniorityLevel, d.seniority),
      employment_type: pick(j.employmentType, j.employment_type, j.contractType, d.employmentType),
      applicants: pick(j.applicants, j.applicantsCount, j.applicationsCount, d.applicants), job_state: pick(j.jobState, j.job_state, d.jobState),
      industry_source: cf.industry ? 'company_page' : (jobIndustry ? 'li_job_industry' : null),
      hq: cf.hq || null,
      company_description: pick(j.companyDescription) || cf.description || null, work_type: pick(j.workType),
      enriched_by: cp ? 'tapline_company' : null, company_cached: ce && ce.cached ? true : null,
      date_approx: posted.approx || null, date_raw: posted.approx ? postedRaw : null
    }
  };
};

// ---------- L1 ----------
if (run.lane === 'L1') {
  const companyMap = {};
  // rows come in call order: earlier-round (cached) pages first, so a page fetched in this run replaces a cached one
  for (const r of rows.filter(x => x.target === '/v1/linkedin/company')) companyMap[String(r.query_id || '').toLowerCase()] = { item: r.item, cached: r.cached === true };
  for (const r of rows.filter(x => x.target !== '/v1/linkedin/company')) {
    const x = jobFields(r.item, r.arm === 'tapline_details' ? companyMap : null);
    emit(r, x);
  }
}

// ---------- L2 ----------
if (run.lane === 'L2') {
  const inputSet = new Set(inputs.map(i => String(i.key).toLowerCase()));
  for (const r of rows) {
    const c = r.item, cf = companyFields(c);
    let slug = r.arm === 'tapline_company' ? String(r.query_id || '').toLowerCase()
      : slugCo(pick(c.linkedinUrl, c.linkedin_url, c.url, c.companyUrl, c.input, c.query)) || (s(c.universalName) || '').toLowerCase() || null;
    if (r.arm !== 'tapline_company' && slug && !inputSet.has(slug)) {
      const alt = (s(c.universalName) || '').toLowerCase();
      if (alt && inputSet.has(alt)) slug = alt;
    }
    emit(r, { entity_key: slug ? 'co:' + slug : null, query_id: slug, company_li: slug, company_name: cf.company_name,
      company_domain: cf.company_domain, employee_count: cf.employee_count, country: cf.country, industry: cf.industry,
      source_url: slug ? 'https://www.linkedin.com/company/' + slug + '/' : null,
      fields: { size_band: cf.size_band, founded: cf.founded, hq: cf.hq, description: cf.description ? cut(cf.description, 600) : null } });
  }
}

// ---------- L3 ----------
if (run.lane === 'L3') {
  const bySlugName = {};
  const nq = i => (i.params && i.params.news_query) || '"' + i.name + '"';
  for (const i of inputs) if (i.name) { bySlugName[nq(i).toLowerCase()] = i.key; bySlugName[('"' + i.name + '"').toLowerCase()] = i.key; }
  // Soft post-filter (ADR-149), stored as fields.filter_pass and never used to drop: title or snippet contains the company name
  // AND (any L2 specialty OR an industry word OR the full domain OR the domain root, the root only when it differs from the name).
  // Matching is case and accent insensitive on whole words; a legal suffix (AB, GmbH, SL...) is not required in the text.
  const fold = t => String(t || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const esc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const has = (text, term) => !!term && new RegExp('(^|[^\\p{L}\\p{N}])' + esc(fold(term)) + '([^\\p{L}\\p{N}]|$)', 'u').test(text);
  const LEGAL = /[\s,]+(ab|gmbh|ag|inc|llc|ltd|limited|plc|sl|slu|sa|sas|sarl|srl|spa|bv|nv|oy|as|asa|aps|a\/s|kg|co|corp|corporation|company)\.?$/i;
  const STOP = new Set(['and', 'the', 'for', 'with', 'other', 'services', 'service', 'products', 'activities']);
  const rel = {};
  for (const i of inputs) {
    const p = i.params || {};
    const name = fold(s(i.name) || '').replace(LEGAL, '').trim();
    const dom = s(p.domain) ? fold(p.domain).replace(/^www\./, '') : null;
    const root = dom ? dom.split('.')[0] : null;
    const terms = [].concat(Array.isArray(p.specialties) ? p.specialties : [],
      fold(p.industry || '').split(/[^\p{L}\p{N}]+/u).filter(w => w.length >= 4 && !STOP.has(w)),
      dom ? [dom] : [], root && root !== name.replace(/\s+/g, '') ? [root] : []).map(fold).filter(Boolean);
    rel[i.key] = { name, terms };
  }
  const passes = (k, text) => { const m = rel[k]; if (!m || !m.name || !has(text, m.name)) return false; return m.terms.some(t => has(text, t)); };
  const perKey = {};
  const take = (k, n) => { perKey[k] = (perKey[k] || 0) + 1; return perKey[k] <= n; };
  for (const r of rows) {
    const a = r.item;
    if (r.arm === 'tapline_posts') {
      for (const p of (arr(a.posts) || [])) {
        const url = pick(p.url, p.postUrl, p.post_url, p.link);
        const pRaw = pick(p.datePublished, p.date_published, p.date, p.publishedAt, p.postedAt, p.posted_at);
        const dt = dateOf(pRaw);
        const age = daysBefore(dt.d);
        if (!url || age === null || age > 90) continue;
        const text = pick(p.text, p.commentary, p.content, p.title, p.headline);
        emit({ ...r, arm: 'tapline_posts' }, { arm: 'tapline_posts', entity_key: 'url:' + url, query_id: r.query_id, company_li: r.query_id,
          company_name: pick(a.name), title: text ? cut(text.replace(/\s+/g, ' '), 200) : null, posted_at: dt.d, source_url: url,
          fields: { publisher: 'linkedin', description: text ? cut(text, 600) : null, date_approx: dt.approx || null, date_raw: dt.approx ? pRaw : null } });
      }
      continue;
    }
    const url = pick(a.publisherUrl, a.url, a.link, a.articleUrl);
    let slug = r.query_id;
    if (r.arm === 'apify_news') slug = bySlugName[String(pick(a.query, a.searchQuery, a.request && a.request.query) || '').toLowerCase()] || null;
    if (!url) { skipped++; continue; }
    if (!take(r.arm + '|' + (slug || '?'), 3)) continue;   // each vendor's own top 3, unfiltered (scoring uses these)
    const snippet = pick(a.description, a.snippet, a.summary);
    const filter_pass = passes(slug, fold(pick(a.title, a.headline)) + ' ' + fold(snippet));
    // Brave news only gives a relative age: posted_at is then derived from the run day, flagged date_approx, raw text kept in date_raw.
    // Brave's published_at looks exact but is back-computed from age_label ("1 week ago"): a relative label makes the date approx.
    const aRaw = pick(a.publishedAt, a.published_at, a.date, a.pubDate, a.page_age, a.age, a.published);
    const dt = dateOf(aRaw);
    const ageLabel = r.arm === 'tapline_news' ? s(a.age_label) : null;
    if (ageLabel && dt.d && /\bago\b|^(just now|now|today|yesterday)$/i.test(ageLabel)) { dt.approx = true; }
    const dRaw = dt.approx ? (ageLabel || aRaw) : null;
    emit(r, { entity_key: 'url:' + url, query_id: slug, company_li: slug, title: pick(a.title, a.headline), posted_at: dt.d, source_url: url,
      // publisher = host of the article URL (Google News: the decoded publisherUrl); the vendor's own label is kept as publisher_label
      fields: { publisher: host(url), publisher_label: pick(nameOf(a.publisher), nameOf(a.source), a.meta_url && a.meta_url.hostname),
                description: snippet, date_approx: dt.approx || null, date_raw: dRaw, filter_pass } });
  }
}

// ---------- L4 ----------
if (run.lane === 'L4') {
  const pos = {};   // acct|slug -> position in the Brave results
  const seenPerAcct = {};
  for (const r of rows.filter(x => x.target === '/v1/brave-search/search')) {
    const slug = slugIn(pick(r.item.url, r.item.link));
    if (!slug) continue;
    const list = seenPerAcct[r.query_id] = seenPerAcct[r.query_id] || [];
    if (!list.includes(slug)) { list.push(slug); pos[r.query_id + '|' + slug] = list.length; }
  }
  const slugs = inputs.map(i => String(i.key).toLowerCase());
  const rankPerAcct = {};
  const fold4 = t => String(t || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const mname = {}, mraw = {};
  for (const i of inputs) { const k = String(i.key).toLowerCase(); mraw[k] = (i.params && i.params.match_name) || i.name || null; mname[k] = fold4(mraw[k] || ''); }
  const atCo = (acct, orgs) => !!acct && orgs.some(o => o.slug === acct || (!!mname[acct] && (' ' + fold4(o.name) + ' ').includes(' ' + mname[acct] + ' ')));
  for (const r of rows.filter(x => x.target !== '/v1/brave-search/search')) {
    const p = r.item, pf = personFields(p);
    let acct = r.query_id, slug, rank;
    if (r.arm === 'tapline_people') {
      slug = slugIn(pick(r.request && r.request.url, p.url, p.profileUrl, p.linkedinUrl));
      rank = pos[acct + '|' + slug] || null;
    } else {
      slug = slugIn(pick(p.linkedinUrl, p.linkedin_url, p.url, p.profileUrl)) || (s(p.publicIdentifier) || '').toLowerCase() || null;
      // Account = the company of this batch (the call's own request) that the person's positions name. _meta echoes every
      // company of the batch and positions carry numeric company URLs, so match the position slug or the company name
      // (same whole-word test as at_company); a one-company batch needs no match.
      const batch = ((r.request && r.request.companies) || []).map(slugCo).filter(k => k && slugs.includes(k));
      const cands = batch.length ? batch : slugs;
      acct = cands.length === 1 ? cands[0] : (cands.find(k => atCo(k, pf.orgs)) || null);
      rankPerAcct[acct] = (rankPerAcct[acct] || 0) + 1;
      rank = rankPerAcct[acct];
    }
    emit(r, { entity_key: slug ? 'in:' + slug : null, query_id: acct, company_li: pf.company_li || acct, company_match: acct ? mraw[acct] : null, person_name: pf.person_name,
      title: pf.title, company_name: pf.company_name, company_domain: pf.company_domain,
      source_url: slug ? 'https://www.linkedin.com/in/' + slug + '/' : null,
      fields: { rank, title_source: pf.title_source, headline: pick(p.headline), location: pf.location, at_company: atCo(acct, pf.orgs) } });
  }
}

// ---------- L5 ----------
if (run.lane === 'L5') {
  for (const r of rows) {
    const p = r.item, pf = personFields(p);
    const slug = r.arm === 'tapline_profile' ? String(r.query_id || '').toLowerCase()
      : slugIn(pick(p.linkedinUrl, p.linkedin_url, p.url, p.profileUrl, p.query, p.originalQuery)) || (s(p.publicIdentifier) || '').toLowerCase() || null;
    emit(r, { entity_key: slug ? 'in:' + slug : null, query_id: slug, company_li: pf.company_li, person_name: pf.person_name,
      title: pf.title, company_name: pf.company_name, company_domain: pf.company_domain,
      source_url: slug ? 'https://www.linkedin.com/in/' + slug + '/' : null,
      fields: { title_source: pf.title_source, headline: pick(p.headline), location: pf.location } });
  }
}

const items = [...out.values()];
const by_arm = {};
for (const i of items) by_arm[i.arm] = (by_arm[i.arm] || 0) + 1;
return [{ json: { run_id: run.run_id, lane: run.lane, n: items.length, skipped, by_arm, rows: items } }];