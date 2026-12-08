// Hand the request specs to the loop after the run row exists. A resume (Run Settings resume_run) skips every
// arm and query that already has a stage-one call in that run; follow-ups, Normalize and Finish Run then cover the whole run.
const ins = $('Insert Run').first().json || {};
if (!ins.run_id) throw new Error('Insert Run opened no run: the run_id exists already. To continue it, resume_run must name an unfinished run of the same lane, round and kind.');
const done = new Set(Array.isArray(ins.done) ? ins.done : []);
const specs = $('Build Requests').all().filter(i => !done.has(i.json.arm + '|' + (i.json.query_id || '')));
if (!specs.length) throw new Error('Nothing left to call for ' + ins.run_id + ': every arm and query already has a call.');
return specs;