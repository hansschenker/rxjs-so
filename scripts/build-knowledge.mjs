// Pure, deterministic extraction from pinned source snapshots. No runtime network or LLM.
export const buildCatalog = (manifest, data) => {
  const source = (key, locator) => {
    const s = manifest.sources.find(x => x.key === key);
    if (!s) throw Error('Unknown source ' + key);
    return {repository:s.repository, revision:s.revision, path:s.path, blob:s.blob, locator};
  };
  const entry = (key, locator, kind, support, cues, text) => {
    const provenance = source(key, locator);
    return {id:kind+':'+locator+'@'+provenance.revision, kind, support, cues, text, source:provenance};
  };
  const oneLine = (text, predicate) => {
    const matches = text.split('\n').filter(predicate);
    if (matches.length !== 1) throw Error('Expected one pinned source passage, got '+matches.length);
    return matches[0].trim();
  };
  const rimParagraph = oneLine(data.rim, x=>x.startsWith('Intention records retain the four-vocabulary semantics'));
  const rimScope = oneLine(data.rim, x=>x.startsWith('This profile supports a single linear, first-order workflow.'));
  const cf03 = data.cf03, cf06 = data.cf06;
  if (cf03.id !== 'CF-03' || cf06.id !== 'CF-06') throw Error('CF identity mismatch');
  const entries = [
    entry('rim','linear-workflow','rim','baseline',[], rimParagraph+'\n'+rimScope),
    entry('cf03','CF-03/dimensions.description','cf','baseline',[],
      'Scoped foundation, architecture status: '+cf03.status+'. Description: '+cf03.dimensions.description+'. This is conceptual context, not adoption of its example runtime graph.'),
    entry('cf06','CF-06/correctness','cf','baseline',[],
      'Scoped foundation, architecture status: '+cf06.status+'. Correctness: '+cf06.correctness.relation+'. Acceptance: '+cf06.correctness.acceptance+'. Assumptions: '+cf06.correctness.assumeGuarantee+'.'),
  ];
  for (const [strategy, id] of [['VAL.Project','operator.map'],['LIF.Take','operator.take']]) {
    const row = oneLine(data.vocabulary, x=>x.startsWith('|') && x.includes('`'+strategy+'`') && /^\|\s*\d+\s*\|/.test(x));
    const p = manifest.selectionPlan.find(x=>x.id===id);
    entries.push(entry('vocabulary',strategy,'vocabulary','supported',p.cues,row));
  }
  for (const p of manifest.selectionPlan) {
    const r = data.rag.find(x=>x.id===p.id);
    if (!r || r.rxjsVersion!==manifest.rxjsVersion || r.validationStatus!=='reviewed') throw Error('Missing reviewed RKU '+p.id);
    const i=r.semanticIdentity, d=r.semanticDiscriminators;
    const support = p.support==='contrast-only'
      ? 'Contrast only: this operator behavior is outside the SO-02 linear profile; do not approximate it with supported nodes.'
      : 'Supported only within the SO-02 linear profile and its canonical parameter restrictions.';
    const text = [
      support,
      'Strategy: '+i.strategyId+'. '+i.canonicalIntention,
      'Behavior: '+i.behavioralDefinition,
      'Parameters: '+i.parameterization,
      'Scope: '+r.scope,
      'Exclude when: '+d.exclusionRule,
      'Ambiguity: '+d.ambiguityRule,
      'Upstream review status: '+r.validationStatus+'.',
    ].join('\n');
    entries.push(entry('rag',p.id,'rku',p.support,p.cues,text));
  }
  return {schemaVersion:manifest.schemaVersion,rxjsVersion:manifest.rxjsVersion,profile:manifest.profile,vocabularyCommit:manifest.vocabularyCommit,entries};
};
