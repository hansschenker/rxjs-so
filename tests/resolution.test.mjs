import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {firstValueFrom,Subject,switchMap} from 'rxjs';
import {createContract} from '../src/contract.ts';
import {createInterpreter} from '../src/interpret.ts';
import {createGroundedInterpreter} from '../src/grounded.ts';
import {createResolutionGate} from '../src/resolution.ts';
import {createReviewedInterpreter} from '../src/reviewed.ts';
import {parseReview,resolveSlots} from '../src/review.ts';
import {toContext} from '../src/provider.ts';
const json=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const clone=structuredClone,canonical=json('spec/pinned/linear-workflow.schema.json'),catalog=json('knowledge/catalog.json');
const gate=createResolutionGate(canonical,catalog),contract=createContract(canonical),review=json('fixtures/double-numbers.review.json'),input=review.input;
const pin=review.vocabularyCommit,wire=json('fixtures/double-numbers.wire.json'),model=json('fixtures/double-numbers.expected.json');
const id=locator=>catalog.entries.find(e=>e.source.locator===locator).id;
const code=(r,c)=>{assert.equal(r.kind,'blocked',JSON.stringify(r));assert.ok(r.diagnostics.some(d=>d.code===c),JSON.stringify(r));assert.ok(!('model' in r));};
const withReview=fn=>{const r=clone(review);fn(r);return r;};
const withWire=fn=>{const w=clone(wire);fn(w);return w;};
const result=(x=wire,i=input)=>{const selection=gate.select(i.clauses);assert.equal(selection.kind,'selected');const outcome=contract.decode({kind:'completed',text:JSON.stringify(x)},toContext({...i,knowledge:selection.knowledge}));return {kind:'interpreted',selection,outcome,citations:[]};};
const resolve=(r=review,w=wire,i=input)=>gate.resolve(i,result(w,i),r);
const prefix=r=>r.slots[2].claims[0];
const choose=count=>({kind:'take',count});
const approve=(r,count=5)=>r.approvals.push({id:'fixture-approval',slotId:'prefix',choice:choose(count),approvedBy:'Synthetic approver',reason:'Fixture: explicitly select required count'});
const flush=()=>new Promise(r=>setImmediate(r));

test('review is bound to exact authored metadata; synthetic fixture is explicitly not human authorization',()=>{const p=parseReview(review,input,pin);assert.equal(p.kind,'review');assert.match(p.review.reviewer,/Synthetic/);assert.deepEqual(p.review.input,input);assert.equal(resolveSlots(p.review).kind,'ready');});
test('matching supported candidate yields conditional construction eligibility with decision trace',()=>{const r=resolve();assert.equal(r.kind,'resolved');assert.equal(r.eligibility,'conditional-construction-checks');assert.deepEqual(r.model,model);assert.equal(r.reviewId,review.reviewId);assert.deepEqual(r.decisions.map(d=>d.choice),[{kind:'source',ref:'numbers'},{kind:'project',ref:'double'},choose(5)]);assert.deepEqual(r.decisions.map(d=>d.clauseIds),[['produce'],['project'],['retain']]);assert.ok(r.decisions.every(d=>d.approval===null));});
test('structurally valid candidate alone never suffices',()=>code(gate.resolve(input,result(),undefined),'review-required'));
test('explicit missing review null never grants eligibility',()=>code(gate.resolve(input,result(),null),'review-required'));
for(const [label,mutate] of [
  ['wrong review version',r=>r.reviewVersion='2'],
  ['wrong profile',r=>r.profile='concurrency'],
  ['wrong vocabulary revision',r=>r.vocabularyCommit='0'.repeat(40)],
  ['blank reviewer',r=>r.reviewer=' '],
  ['blank review ID',r=>r.reviewId=''],
  ['extra envelope field',r=>r.accepted=true],
  ['duplicate slot ID',r=>r.slots[1].id=r.slots[0].id],
  ['empty slot collection',r=>r.slots=[]],
  ['empty claims',r=>r.slots[1].claims=[]],
  ['unknown authored clause',r=>prefix(r).clauseIds=['invented']],
  ['duplicate clause ID in claim',r=>prefix(r).clauseIds=['retain','retain']],
  ['duplicate alternatives',r=>prefix(r).choices=[choose(5),choose(5)]],
  ['malformed alternative',r=>prefix(r).choices=[{kind:'take',count:'5'}]],
  ['infinite count',r=>prefix(r).choices=[choose(Infinity)]],
  ['invalid approval slot',r=>{approve(r);r.approvals[0].slotId='unknown';}],
  ['unattributed approval',r=>{approve(r);r.approvals[0].approvedBy='';}],
  ['unreasoned approval',r=>{approve(r);r.approvals[0].reason=' ';}],
  ['duplicate approval',r=>{approve(r);approve(r);}],
])test('invalid review: '+label,()=>code(resolve(withReview(mutate)),'invalid-review'));
test('same clause IDs but changed text invalidates review',()=>{const i=clone(input);i.clauses[2].text='Retain the first four values.';code(resolve(review,wire,i),'invalid-review');});
test('changed binding declarations invalidate review even when unused',()=>{const i=clone(input);i.bindings.push({ref:'unused',kind:'array'});code(resolve(review,wire,i),'invalid-review');});
test('changed clause order invalidates review',()=>{const i=clone(input);i.clauses.reverse();code(resolve(review,wire,i),'invalid-review');});
test('review must cover every authored clause, not only candidate clause membership',()=>code(resolve(withReview(r=>{r.slots.pop();})),'ungrounded'));
test('missing count blocks a provider that guessed five',()=>code(resolve(withReview(r=>prefix(r).choices=[])),'missing'));
test('ambiguous count blocks until an explicit choice',()=>{const r=resolve(withReview(r=>prefix(r).choices=[choose(5),choose(8)]));code(r,'ambiguous');assert.deepEqual(r.diagnostics.find(d=>d.code==='ambiguous').alternatives,[choose(5),choose(8)]);});
test('intersection of independently specified alternatives selects one exact choice',()=>{const r=withReview(r=>{prefix(r).choices=[choose(5),choose(8)];r.slots[2].claims.push({clauseIds:['retain'],choices:[choose(5),choose(7)]});});const x=resolve(r);assert.equal(x.kind,'resolved');assert.equal(x.decisions[2].choice.count,5);assert.equal(x.decisions[2].approval,null);});
test('disjoint claims on one slot conflict; not interpreted as sequential takes',()=>{const r=withReview(r=>r.slots[2].claims.push({clauseIds:['retain'],choices:[choose(8)]}));code(resolve(r),'conflict');});
test('approval cannot repair a conflict',()=>{const r=withReview(r=>{r.slots[2].claims.push({clauseIds:['retain'],choices:[choose(8)]});approve(r);});code(resolve(r),'conflict');});
test('approval resolves an explicitly missing choice with attributable exact trace',()=>{const r=withReview(r=>{prefix(r).choices=[];approve(r);});const x=resolve(r);assert.equal(x.kind,'resolved');assert.deepEqual(x.decisions[2].approval,r.approvals[0]);assert.deepEqual(x.decisions[2].claims,r.slots[2].claims);});
test('approval resolves only one of the allowed ambiguous alternatives',()=>{const r=withReview(r=>{prefix(r).choices=[choose(5),choose(8)];approve(r);});assert.equal(resolve(r).kind,'resolved');r.approvals[0].choice=choose(4);code(resolve(r),'conflict');});
test('approval cannot override a determined requirement',()=>code(resolve(withReview(r=>approve(r,4))),'invalid-review'));
test('approval binds exact selected value rather than any candidate default',()=>{const r=withReview(r=>{prefix(r).choices=[];approve(r,4);});code(resolve(r),'mismatch');assert.equal(resolve(r,withWire(w=>w.result.workflow.transformations[1].intention.parameterization.n=4)).kind,'resolved');});
test('unsupported required suffix blocks supported-looking candidate',()=>code(resolve(withReview(r=>prefix(r).choices=[{kind:'unsupported',feature:'suffix retention'}])),'unsupported'));
test('approved unsupported alternative still blocked',()=>{const r=withReview(r=>{prefix(r).choices=[choose(5),{kind:'unsupported',feature:'suffix'}];approve(r);r.approvals[0].choice={kind:'unsupported',feature:'suffix'};});code(resolve(r),'unsupported');});
for(const n of [-1,1.5,Number.MAX_SAFE_INTEGER+1])test('unsupported reviewed count '+n,()=>code(resolve(withReview(r=>prefix(r).choices=[choose(n)])),'unsupported'));
test('source order and binding availability checked independently of candidate',()=>{code(resolve(withReview(r=>r.slots.reverse())),'unsupported');code(resolve(withReview(r=>r.slots[1].claims[0].choices=[{kind:'project',ref:'unknown'}])),'missing');});
test('schema-valid wrong count cannot pass independent requirement resolution',()=>{const w=withWire(w=>w.result.workflow.transformations[1].intention.parameterization.n=4);assert.equal(result(w).outcome.kind,'candidate');code(resolve(review,w),'mismatch');});
test('schema-valid swapped stage order blocked',()=>{const w=withWire(w=>{const a=w.result.workflow.transformations;[a[0].intention,a[1].intention]=[a[1].intention,a[0].intention];});assert.equal(result(w).outcome.kind,'candidate');code(resolve(review,w),'mismatch');});
test('schema-valid missing stage with reassigned clause still blocked',()=>{const w=withWire(w=>{w.result.workflow.transformations.pop();w.result.workflow.outputNode='n2';w.result.evidence.pop();w.result.evidence[1].clauseIds.push('retain');});assert.equal(result(w).outcome.kind,'candidate');const r=resolve(review,w);code(r,'missing');code(r,'mismatch');});
test('schema-valid extra projection stage blocked',()=>{const w=withWire(w=>{const f=structuredClone(w.result.workflow.transformations[0]);f.id='n4';f.dependsOn=['n3'];w.result.workflow.transformations.push(f);w.result.workflow.outputNode='n4';w.result.evidence.push({nodeId:'n4',status:'specified',clauseIds:['project'],knowledgeIds:[]});});assert.equal(result(w).outcome.kind,'candidate');code(resolve(review,w),'mismatch');});
test('wrong clause attribution despite membership and coverage is ungrounded',()=>{const w=withWire(w=>{[w.result.evidence[1].clauseIds,w.result.evidence[2].clauseIds]=[w.result.evidence[2].clauseIds,w.result.evidence[1].clauseIds];});assert.equal(result(w).outcome.kind,'candidate');code(resolve(review,w),'ungrounded');});
test('inferred projection with correct stage-specific source resolves trace',()=>{const w=withWire(w=>{const e=w.result.evidence[1];e.status='inferred';e.knowledgeIds=[id('operator.map')];});const x=resolve(review,w);assert.equal(x.kind,'resolved');assert.equal(x.decisions[1].evidenceStatus,'inferred');assert.equal(x.decisions[1].citations[0].source.locator,'operator.map');});
test('correct vocabulary reference counts as stage-specific support',()=>{const w=withWire(w=>{const e=w.result.evidence[2];e.status='inferred';e.knowledgeIds=[id('LIF.Take')];});assert.equal(resolve(review,w).kind,'resolved');});
test('baseline source profile grounds inferred array source',()=>{const w=withWire(w=>{const e=w.result.evidence[0];e.status='inferred';e.knowledgeIds=[id('linear-workflow')];});assert.equal(resolve(review,w).kind,'resolved');});
test('known selected but wrong behavior citation rejected',()=>{const w=withWire(w=>{const e=w.result.evidence[2];e.status='inferred';e.knowledgeIds=[id('operator.map')];});assert.equal(result(w).outcome.kind,'candidate');code(resolve(review,w),'ungrounded');});
test('general CF knowledge is contextual, not sufficient for an inferred prefix count',()=>{const w=withWire(w=>{const e=w.result.evidence[2];e.status='inferred';e.knowledgeIds=[id('CF-06/correctness')];});assert.equal(result(w).outcome.kind,'candidate');code(resolve(review,w),'ungrounded');});
test('specified decision may cite baseline context without claiming inference',()=>{const w=withWire(w=>w.result.evidence[1].knowledgeIds=[id('CF-06/correctness')]);assert.equal(resolve(review,w).kind,'resolved');});
test('selected contrast evidence cannot justify a positive supported node',()=>{const i=clone(input);i.clauses[1].text='Project each value with double; do not filter by predicate.';const r=withReview(r=>r.input=i);const w=withWire(w=>w.result.evidence[1].knowledgeIds=[id('operator.filter')]);assert.equal(result(w,i).outcome.kind,'candidate');code(resolve(r,w,i),'ungrounded');});
test('unselected and invented references blocked before semantic match',()=>{for(const k of [id('operator.takeLast'),'invented']){const w=withWire(w=>w.result.evidence[2].knowledgeIds=[k]);code(resolve(review,w),'ungrounded');}});
test('forged selection text or provenance rejected even if ID is real',()=>{for(const fn of [r=>r.selection.knowledge[0].text='changed',r=>r.selection.entries[0].source.path='changed']){const g=result();fn(g);code(gate.resolve(input,g,review),'ungrounded');}});
test('caller citations are not trusted; recomputed locally',()=>{const g=result(withWire(w=>w.result.evidence[1].knowledgeIds=[id('operator.map')]));g.citations=[{source:{locator:'fake'}}];const r=gate.resolve(input,g,review);assert.equal(r.kind,'resolved');assert.equal(r.decisions[1].citations[0].source.locator,'operator.map');});
test('custom interpreter cannot bypass canonical, relationship, or evidence checks',()=>{for(const [fn,c] of [[g=>g.outcome.model.schemaVersion='9','invalid-candidate'],[g=>g.outcome.model.nodes[1].dependsOn=['missing'],'invalid-candidate'],[g=>g.outcome.evidence[1].knowledgeIds=['invented'],'ungrounded']]){const g=result();fn(g);code(gate.resolve(input,g,review),c);}});
test('provider unresolved remains blocked despite complete independent review',()=>{const w={wireVersion:'0.1.0',result:{kind:'unresolved',diagnostics:[{code:'ambiguous',message:'Fixture unresolved',clauseIds:['retain'],knowledgeIds:[]}]}};const r=resolve(review,w);code(r,'ambiguous');assert.equal(r.diagnostics.find(d=>d.code==='ambiguous').origin,'provider');});
test('invalid custom unresolved evidence cannot be laundered as trusted diagnostic',()=>{const g=result();g.outcome={kind:'unresolved',diagnostics:[{code:'missing',message:'fixture',clauseIds:['made-up'],knowledgeIds:[]}]};code(gate.resolve(input,g,review),'ungrounded');});
for(const kind of ['refusal','incomplete','schema-error','transport-error','provider-error'])test('provider failure remains blocked '+kind,()=>{const g=result();g.outcome={kind,message:'fixture'};const r=gate.resolve(input,g,review);code(r,'provider-failure');assert.equal(r.diagnostics[0].outcomeKind,kind);});
test('selection rejection cannot return a model',()=>code(gate.resolve(input,{kind:'selection-rejected',issues:['budget']},review),'selection-rejected'));
test('resolved receipt is a frozen copy; no later input/model mutation',()=>{const g=result(),r=gate.resolve(input,g,review);assert.equal(r.kind,'resolved');g.outcome.model.nodes[2].intention.parameterization.n=2;assert.equal(r.model.nodes[2].intention.parameterization.n,5);assert.throws(()=>{r.model.nodes[2].intention.parameterization.n=3;},TypeError);assert.ok(Object.isFrozen(r.decisions[2].claims[0].choices));});
test('reviewed interpreter is lazy, local review excluded from provider request, each subscription independent',async()=>{let calls=0;const requests=[];const interpret=createInterpreter(contract,async(request)=>{calls++;requests.push(request);return {kind:'completed',text:JSON.stringify(wire)};});const run=createReviewedInterpreter(createGroundedInterpreter(interpret,gate.select),gate.resolve);const r=clone(review),i=clone(input);const stream=run(i,r);r.slots[2].claims[0].choices=[choose(4)];i.clauses[0].text='changed';assert.equal(calls,0);const a=await firstValueFrom(stream),b=await firstValueFrom(stream);assert.equal(calls,2);assert.deepEqual(a,b);assert.equal(a.kind,'resolved');assert.deepEqual(Object.keys(requests[0].input).sort(),['bindings','clauses','knowledge','workflowName']);});
test('reviewed interpreter preserves switchMap cancellation and stale suppression',async()=>{const calls=[];const p=(request,signal)=>new Promise(resolve=>calls.push({signal,resolve}));const run=createReviewedInterpreter(createGroundedInterpreter(createInterpreter(contract,p),gate.select),gate.resolve);const source=new Subject(),events=[];const sub=source.pipe(switchMap(x=>run(x,review))).subscribe(x=>events.push(x));source.next(input);source.next(input);assert.equal(calls.length,2);assert.equal(calls[0].signal.aborted,true);calls[0].resolve({kind:'completed',text:JSON.stringify(wire)});await flush();assert.equal(events.length,0);calls[1].resolve({kind:'completed',text:JSON.stringify(wire)});await flush();assert.equal(events.length,1);assert.equal(events[0].kind,'resolved');sub.unsubscribe();});

test('custom candidate provenance must match the normalized SO-02 model',()=>{const g=result();g.outcome.model.provenance.authoring='forged authoring';code(gate.resolve(input,g,review),'invalid-candidate');});
test('genuine missing count: independent approval resolves an exact choice, not the missing prose by itself',()=>{
  const i=clone(input);i.clauses[2].text='Retain a prefix; the number of values has not been supplied.';
  const r=withReview(r=>{r.input=i;prefix(r).choices=[];});
  code(resolve(r,wire,i),'missing');
  approve(r,5);
  const x=resolve(r,wire,i);assert.equal(x.kind,'resolved');assert.equal(x.decisions[2].approval.choice.count,5);
  assert.deepEqual(x.input,i);
  const unresolved={wireVersion:'0.1.0',result:{kind:'unresolved',diagnostics:[{code:'missing',message:'Count is absent',clauseIds:['retain'],knowledgeIds:[]}]}};
  code(resolve(r,unresolved,i),'missing'); // no automatic construction from an approval alone
});
test('genuine contradictory source clauses are both recorded in the conflict diagnostic',()=>{
  const i=clone(input);i.clauses[2].text='The single prefix limit must be five.';i.clauses.push({id:'retain2',text:'That same single prefix limit must be eight.'});
  const r=withReview(r=>{r.input=i;r.slots[2].claims.push({clauseIds:['retain2'],choices:[choose(8)]});});
  const w=withWire(w=>w.result.evidence[2].clauseIds.push('retain2'));
  assert.equal(result(w,i).outcome.kind,'candidate');
  const x=resolve(r,w,i);code(x,'conflict');assert.deepEqual(x.diagnostics.find(d=>d.code==='conflict').clauseIds,['retain','retain2']);
});
test('genuine unsupported suffix is not a prefix, despite a valid provider candidate',()=>{
  const i=clone(input);i.clauses[2].text='Retain the last five values after normal source completion.';
  const r=withReview(r=>{r.input=i;prefix(r).choices=[{kind:'unsupported',feature:'suffix retention'}];});
  assert.equal(result(wire,i).outcome.kind,'candidate');code(resolve(r,wire,i),'unsupported');
});
test('no approved assumption is silently invented for an open choice in the reviewed workflow',()=>{
  const i=clone(input);i.clauses[2].text='Retain either five or eight leading values; the choice is open.';
  const r=withReview(r=>{r.input=i;prefix(r).choices=[choose(5),choose(8)];});
  code(resolve(r,wire,i),'ambiguous');approve(r);assert.equal(resolve(r,wire,i).kind,'resolved');
});
