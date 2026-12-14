import {createContract,type RimCandidate,type Evidence,type InterpretationOutcome,type Node} from './contract.ts';
import {schemaIssues,type Schema} from './schema.ts';
import {createKnowledgeSelector,type Limits,type Selected} from './knowledge.ts';
import {traceKnowledge,type AuthoredInput,type GroundedOutcome,type KnowledgeCitation} from './grounded.ts';
import {toContext} from './provider.ts';
import {authoredSnapshot,parseReview,resolveSlots,sameJson,deepFreeze,diagnostic,type ResolutionDiagnostic,type ResolvedSlot,type Choice} from './review.ts';

export type DecisionTrace=Readonly<ResolvedSlot&{nodeId:string;evidenceStatus:Evidence['status'];citations:readonly KnowledgeCitation[]}>;
export type Resolution=
  | Readonly<{kind:'blocked';diagnostics:readonly ResolutionDiagnostic[]}>
  | Readonly<{kind:'resolved';eligibility:'conditional-construction-checks';model:RimCandidate;reviewId:string;reviewer:string;input:AuthoredInput;decisions:readonly DecisionTrace[];selectedKnowledgeIds:readonly string[]}>;
export type Resolve=(input:AuthoredInput,grounded:GroundedOutcome,review:unknown)=>Resolution;
const block=(diagnostics:readonly ResolutionDiagnostic[]):Resolution=>deepFreeze({kind:'blocked',diagnostics:structuredClone(diagnostics)});
const descriptor=(n:Node):Choice=>{
  const i=n.intention;
  switch(i.kind){
    case 'array-source':return {kind:'source',ref:i.parameterization.input.ref};
    case 'projection':return {kind:'project',ref:i.parameterization.fn.ref};
    case 'take-prefix':return {kind:'take',count:i.parameterization.n};
  }
};
const sameIds=(a:readonly string[],b:readonly string[])=>a.length===b.length&&new Set(a).size===a.length&&a.every(x=>b.includes(x));
// A deliberately narrow, reviewed-profile support policy. A CF/RIM baseline can be
// contextual, but only a stage-specific RIM/RKU/vocabulary record counts as positive support.
const specific=(choice:Choice,kind:string,locator:string):boolean=>
  choice.kind==='source'?kind==='rim'&&locator==='linear-workflow':
  choice.kind==='project'?(kind==='rku'&&locator==='operator.map')||(kind==='vocabulary'&&locator==='VAL.Project'):
  choice.kind==='take'?(kind==='rku'&&locator==='operator.take')||(kind==='vocabulary'&&locator==='LIF.Take'):false;
const providerDiagnostics=(outcome:InterpretationOutcome):ResolutionDiagnostic[]=>{
  if(outcome.kind==='candidate')return [];
  if(outcome.kind==='unresolved')return outcome.diagnostics.length?outcome.diagnostics.map(d=>diagnostic(d.code,'provider',d.message,d.clauseIds,{knowledgeIds:[...d.knowledgeIds]})):[diagnostic('invalid-candidate','candidate','Empty unresolved diagnostic result')];
  const rejected=outcome.kind.startsWith('invalid-');
  return [diagnostic(outcome.kind==='invalid-evidence'?'ungrounded':rejected?'invalid-candidate':'provider-failure',rejected?'candidate':'provider','Interpretation did not produce a validated candidate',[],{outcomeKind:outcome.kind,...('issues' in outcome?{details:[...outcome.issues]}:{})})];
};
const modelIssues=(canonical:Schema,model:RimCandidate)=>schemaIssues(canonical,model);

// Local boundary: use the same pinned schema/catalog/limits as SO-04, not a benchmark
// expectation or provider-produced review. The selected request is recomputed and checked.
export const createResolutionGate=(canonical:Schema,catalog:unknown,limits?:Limits)=>{
  const schema=structuredClone(canonical),contract=createContract(schema);
  const pin=schema.properties?.provenance.properties?.vocabularyCommit.const;
  if(!pin)throw new TypeError('Canonical vocabulary pin required');
  const select=createKnowledgeSelector(catalog,pin,limits);
  const resolve:Resolve=(rawInput,grounded,rawReview)=>{
    const input=authoredSnapshot(rawInput);
    const parsed=parseReview(rawReview,input,pin);
    const diagnostics:ResolutionDiagnostic[]=parsed.kind==='blocked'?[...parsed.diagnostics]:[];
    const requirements=parsed.kind==='review'?resolveSlots(parsed.review):null;
    if(requirements?.kind==='blocked')diagnostics.push(...requirements.diagnostics);
    if(grounded.kind==='selection-rejected'){
      diagnostics.push(diagnostic('selection-rejected','selection','Knowledge selection rejected the interpretation request',[],{details:[...grounded.issues]}));
      return block(diagnostics);
    }
    const outcome=grounded.outcome;
    // Recompute exactly the request knowledge, including text and provenance. No forged
    // selection or citation object from a custom interpreter can be substituted for it.
    const selection=select(input.clauses);
    if(selection.kind!=='selected'||!sameJson(selection,grounded.selection)){
      diagnostics.push(diagnostic('ungrounded','selection','Grounded result does not match the selected knowledge for this authored input'));
      return block(diagnostics);
    }
    if(outcome.kind!=='candidate'){
      const checked=outcome.kind==='unresolved'?contract.decode({kind:'completed',text:JSON.stringify({wireVersion:'0.1.0',result:{kind:'unresolved',diagnostics:outcome.diagnostics}})},toContext({...input,knowledge:selection.knowledge})):outcome;
      diagnostics.push(...providerDiagnostics(checked));
      return block(diagnostics);
    }
    // Revalidate the canonical shape before dereferencing any candidate fields.
    const structural=modelIssues(schema,outcome.model);
    if(structural.length){
      diagnostics.push(diagnostic('invalid-candidate','candidate','Canonical model failed local schema validation',[],{details:structural}));
      return block(diagnostics);
    }
    const m=outcome.model;
    const context=toContext({...input,knowledge:selection.knowledge});
    // Reuse the existing SO-02 decoder for dependencies, declarations, evidence membership
    // and all cross-record invariants; do not normalize away a malformed candidate header.
    const wire={wireVersion:'0.1.0',result:{kind:'candidate',workflow:{name:m.name,source:m.nodes[0],transformations:m.nodes.slice(1),bindings:m.bindings,outputNode:m.outputNode},evidence:outcome.evidence}};
    const checked=contract.decode({kind:'completed',text:JSON.stringify(wire)},context);
    if(checked.kind!=='candidate'){
      diagnostics.push(...providerDiagnostics(checked));
      return block(diagnostics);
    }
    if(!sameJson(m,checked.model)){
      diagnostics.push(diagnostic('invalid-candidate','candidate','Candidate differs from the normalized SO-02 model, including its provenance header'));
      return block(diagnostics);
    }
    const trace=traceKnowledge(selection,checked);
    if(trace.kind!=='resolved'){
      diagnostics.push(diagnostic('ungrounded','candidate','Knowledge evidence did not resolve to the selected request'));
      return block(diagnostics);
    }
    if(parsed.kind!=='review'||requirements?.kind!=='ready')return block(diagnostics);
    const expected=requirements.slots;
    const decisions:DecisionTrace[]=[];
    if(expected.length!==m.nodes.length)diagnostics.push(diagnostic('mismatch','candidate','Candidate stage count differs from reviewed ordered decisions'));
    for(const [i,slot] of expected.entries()){
      const n=m.nodes[i];
      if(!n){diagnostics.push(diagnostic('missing','candidate','Reviewed stage is absent',slot.clauseIds,{slotId:slot.slotId}));continue;}
      const e=checked.evidence.find(x=>x.nodeId===n.id)!;
      const extra={slotId:slot.slotId,nodeId:n.id};
      if(!sameJson(descriptor(n),slot.choice))diagnostics.push(diagnostic('mismatch','candidate','Candidate behavior, binding or count differs from reviewed decision',slot.clauseIds,extra));
      if(!sameIds(e.clauseIds,slot.clauseIds))diagnostics.push(diagnostic('ungrounded','candidate','Candidate clause attribution does not match reviewed decision',slot.clauseIds,extra));
      const citations=trace.citations.filter(c=>c.target.kind==='node'&&c.target.nodeId===n.id);
      const invalid=citations.filter(c=>c.support==='contrast-only'||(c.support!=='baseline'&&!specific(slot.choice,c.knowledgeId.split(':')[0],c.source.locator)));
      if(invalid.length)diagnostics.push(diagnostic('ungrounded','candidate','Cited knowledge is contrast-only or supports a different behavior',slot.clauseIds,{...extra,knowledgeIds:invalid.map(c=>c.knowledgeId)}));
      if(e.status==='inferred'&&!citations.some(c=>c.support!=='contrast-only'&&specific(slot.choice,c.knowledgeId.split(':')[0],c.source.locator)))diagnostics.push(diagnostic('ungrounded','candidate','Inferred behavior lacks stage-specific support from the selected knowledge',slot.clauseIds,extra));
      decisions.push({...slot,nodeId:n.id,evidenceStatus:e.status,citations});
    }
    if(diagnostics.length)return block(diagnostics);
    // Copy/freeze the exact verified candidate and trace. This receipt is not authentication,
    // proof of arbitrary prose or permission to execute. SO-07 owns subsequent gates.
    return deepFreeze({kind:'resolved',eligibility:'conditional-construction-checks',model:structuredClone(m),reviewId:parsed.review.reviewId,reviewer:parsed.review.reviewer,input:parsed.review.input,decisions,selectedKnowledgeIds:selection.entries.map(e=>e.id)});
  };
  return {select,resolve};
};
