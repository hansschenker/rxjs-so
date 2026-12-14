import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {firstValueFrom,take,Subject,switchMap} from 'rxjs';
import {createConstructionEngine} from '../src/construction.ts';
import {parseRim,loadRim} from '../.upstream-dist/ril/src/index.js';
import {isStrategyOf,vocabularySource} from '../.upstream-dist/cse/packages/semantic-vocabulary/src/canonical.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url));
const json=p=>JSON.parse(read(p));
const canonical=json('spec/pinned/linear-workflow.schema.json'),catalog=json('knowledge/catalog.json');
const review=json('fixtures/double-numbers.review.json'),wire=json('fixtures/double-numbers.wire.json'),model=json('fixtures/double-numbers.expected.json');
const input=review.input;
const clone=structuredClone;
const completed=x=>({kind:'completed',text:JSON.stringify(x)});
const provider=async()=>completed(wire);
const prepare=createConstructionEngine(canonical,catalog,provider);
const bindings=(values=[1,2,3,4,5,6,7],project=n=>n*2)=>[{kind:'array',ref:'numbers',value:values},{kind:'projection',ref:'double',value:project}];
const clauseIds=['produce','project','retain'];
const fixture=(id,values,expected,project=n=>n*2,terminal='complete',ids=clauseIds)=>({id,clauseIds:[...ids],bindings:bindings(values,project),expected:{values:expected,terminal}});
const suite=(cases=[fixture('normal',[1,2,3,4,5,6],[2,4,6,8,10]),fixture('short',[4,6],[8,12]),fixture('empty',[],[])],reviewId=review.reviewId)=>({reviewId,cases});
const ready=async(runtime=bindings(),r=review,i=input,p=provider)=>{const x=await firstValueFrom(createConstructionEngine(canonical,catalog,p)(i,r,runtime));assert.equal(x.kind,'prepared',JSON.stringify(x));return x;};
const verified=async(runtime=bindings(),cases=suite())=>{const p=await ready(runtime),v=p.verify(cases);assert.equal(v.kind,'verified',JSON.stringify(v));return v;};
const collect=observable=>{const values=[];let terminal='none';let error;const sub=observable.subscribe({next:v=>values.push(v),complete:()=>terminal='complete',error:e=>{terminal='error';error=e;}});return {values,terminal,error,closed:sub.closed};};
const expectBlocked=(r,kind)=>{assert.equal(r.kind,kind,JSON.stringify(r));assert.ok(!('workflow$' in r));assert.ok(!('verify' in r));};
const countRead=(values)=>{let reads=0;const array=new Proxy(values,{get(target,key,receiver){if(typeof key==='string'&&/^\d+$/.test(key))reads++;return Reflect.get(target,key,receiver);}});return {array,reads:()=>reads};};
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const withCount=n=>{
  const r=clone(review),w=clone(wire);r.input.clauses[2].text='Retain exactly the first '+n+' values.';r.slots[2].claims[0].choices=[{kind:'take',count:n}];w.result.workflow.transformations[1].intention.parameterization.n=n;return {r,w,i:r.input};
};
test('all seven upstream sources are exact pinned Git blobs',()=>{
  const pins=json('spec/construction-pins.json');assert.equal(pins.sources.length,7);
  for(const p of pins.sources){const b=read(p.snapshot);const hash=createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');assert.equal(hash,p.blob,p.snapshot);}
  assert.equal(vocabularySource.commit,pins.vocabularyCommit);assert.equal(vocabularySource.targetRxjs,'7.8.2');
});
test('actual upstream RIL validation loads exact model without invoking runtime bindings',()=>{
  let calls=0;const runtime=bindings([1,2],x=>{calls++;return x;});
  assert.deepEqual(parseRim(model),model);const r=loadRim(model,runtime);assert.equal(r.origin,'imported');assert.equal(r.bindings[0].value,runtime[0].value);assert.equal(r.bindings[1].value,runtime[1].value);assert.equal(calls,0);
  assert.equal(isStrategyOf('VAL','VAL.Project'),true);assert.equal(isStrategyOf('LIF','LIF.Take'),true);
});
test('end-to-end plan preserves canonical model, dependency chain, trace, realization and explicit policies',async()=>{
  const p=await ready();assert.deepEqual(p.model,model);assert.equal(p.plan.profile,'linear-finite-number');assert.equal(p.plan.reviewId,review.reviewId);assert.equal(p.plan.outputStage,'n3');
  assert.deepEqual(p.plan.stages.map(s=>[s.id,s.dependsOn,s.policy,s.realization,s.input,s.output]),[
    ['n1',[],'source.adapt','from','none','finite-number'],['n2',['n1'],'VAL.Project','map','finite-number','finite-number'],['n3',['n2'],'LIF.Take','take','finite-number','finite-number']
  ]);
  assert.deepEqual(p.plan.stages.map(s=>s.decision.clauseIds),[['produce'],['project'],['retain']]);assert.equal(p.plan.stages[2].count,5);
  assert.deepEqual(p.plan.policies,{activation:'explicit-subscription',sharing:'independent',time:'source-driven-synchronous',error:'propagate',cancellation:'unsubscribe-upstream'});
  assert.ok(!('workflow$' in p));assert.ok(Object.isFrozen(p.plan.stages[0].decision));assert.ok(Object.isFrozen(p.plan.stages));
});
test('preparation and fixture verification do not read business array or execute business projection',async()=>{
  let calls=0,requests=0;const source=countRead([1,2,3,4,5,6,7]);const p=await ready(bindings(source.array,n=>{calls++;return n*2;}),review,input,async()=>{requests++;return completed(wire);});
  assert.equal(requests,1);assert.equal(calls,0);assert.equal(source.reads(),0);
  const v=p.verify(suite());assert.equal(v.kind,'verified');assert.equal(calls,0);assert.equal(source.reads(),0);assert.equal(v.report.status,'passed-declared-checks');
  assert.deepEqual(collect(v.workflow$),{values:[2,4,6,8,10],terminal:'complete',error:undefined,closed:true});
  assert.equal(calls,5);assert.equal(source.reads(),5);
  assert.deepEqual(collect(v.workflow$).values,[2,4,6,8,10]);assert.equal(calls,10);assert.equal(source.reads(),10);assert.equal(requests,1);
});
test('prepared plan includes locally verified RKU citations',async()=>{
  const w=clone(wire);w.result.evidence[1].status='inferred';w.result.evidence[1].knowledgeIds=[catalog.entries.find(e=>e.source.locator==='operator.map').id];
  const p=await ready(bindings(),review,input,async()=>completed(w));assert.equal(p.plan.stages[1].decision.citations[0].source.locator,'operator.map');
});
test('independently approved assumption stays in plan trace',async()=>{
  const r=clone(review);r.input.clauses[2].text='Retain a prefix with count not yet supplied.';r.slots[2].claims[0].choices=[];r.approvals=[{id:'fixture-approval',slotId:'prefix',choice:{kind:'take',count:5},approvedBy:'Synthetic approver',reason:'Explicit fixture choice'}];
  const p=await ready(bindings(),r,r.input);assert.deepEqual(p.plan.stages[2].decision.approval,r.approvals[0]);
});
test('no independent review means no construction plan',async()=>expectBlocked(await firstValueFrom(prepare(input,null,bindings())),'blocked'));
test('schema-valid but incorrect count never reaches construction',async()=>{
  const w=clone(wire);w.result.workflow.transformations[1].intention.parameterization.n=4;
  const x=await firstValueFrom(createConstructionEngine(canonical,catalog,async()=>completed(w))(input,review,bindings()));expectBlocked(x,'blocked');assert.ok(x.diagnostics.some(d=>d.code==='mismatch'));
});
test('unresolved outcome blocks all construction even with a complete review',async()=>{
  const x=await firstValueFrom(createConstructionEngine(canonical,catalog,async()=>completed(json('fixtures/unresolved.wire.json')))(input,review,bindings()));expectBlocked(x,'blocked');
});
test('unsupported requirement and contradictory reviewed claims cannot be realized',async()=>{
  for(const change of [r=>{r.slots[2].claims[0].choices=[{kind:'unsupported',feature:'suffix retention'}];},r=>{r.slots[2].claims.push({clauseIds:['retain'],choices:[{kind:'take',count:8}]});}]){
    const r=clone(review);change(r);expectBlocked(await firstValueFrom(prepare(input,r,bindings())),'blocked');
  }
});
test('operational failures remain blocked, no runtime invocation',async()=>{
  let calls=0;const x=await firstValueFrom(createConstructionEngine(canonical,catalog,async()=>({kind:'refusal',message:'fixture'}))(input,review,bindings([1],n=>{calls++;return n;})));expectBlocked(x,'blocked');assert.equal(calls,0);
});
for(const [label,make] of [
  ['missing binding',()=>bindings().slice(0,1)],
  ['surplus binding',()=>[...bindings(),{kind:'array',ref:'extra',value:[]}]],
  ['wrong declared kind',()=>[{kind:'projection',ref:'numbers',value:n=>n},{kind:'projection',ref:'double',value:n=>n}]],
  ['not an array',()=>bindings('not array')],
  ['not a function',()=>bindings([1],42)],
  ['conflicting duplicate values',()=>[...bindings(),{kind:'array',ref:'numbers',value:[9]}]],
  ['unexpected field',()=>{const a=bindings();a[0].extra=true;return a;}]
])test('RIL rejects '+label,async()=>expectBlocked(await firstValueFrom(prepare(input,review,make())),'construction-blocked'));
test('business metadata captured before subscription; array identity retained',async()=>{
  const values=[1,2],runtime=bindings(values),stream=prepare(input,review,runtime);
  runtime[0].value=[999];runtime[0].ref='mutated';runtime[1].value=n=>99;
  values.push(3);const p=await firstValueFrom(stream);assert.equal(p.kind,'prepared');const v=p.verify(suite());assert.equal(v.kind,'verified');assert.deepEqual(collect(v.workflow$).values,[2,4,6]);
});
test('fixture validation rejects wrong review id, empty suite and absent suite',async()=>{
  const p=await ready();for(const s of [suite([],review.reviewId),suite(undefined,'other'),null]){const v=p.verify(s);assert.equal(v.kind,'verification-blocked');assert.ok(!('workflow$' in v));}
});
test('fixture suite requires reviewed clause coverage and a normal-completion case',async()=>{
  const p=await ready();
  const missing=suite([fixture('only-source',[1],[2],n=>n*2,'complete',['produce'])]);assert.equal(p.verify(missing).kind,'verification-blocked');
  const allError=suite([fixture('only-error',[1],[],()=>{throw Error('fixture');},'error')]);assert.equal(p.verify(allError).kind,'verification-blocked');
});
test('invalid fixture cases fail before executing even valid fixture functions',async()=>{
  let calls=0;const p=await ready();const good=fixture('good',[1],[2],n=>{calls++;return n*2;});const invalid=fixture('bad',[1],[2],n=>n*2,'complete',['invented']);
  const v=p.verify(suite([good,invalid]));assert.equal(v.kind,'verification-blocked');assert.equal(calls,0);assert.ok(!('workflow$' in v));
});
test('duplicate fixture ids and duplicate clause ids rejected',async()=>{
  const p=await ready();assert.equal(p.verify(suite([fixture('a',[1],[2]),fixture('a',[2],[4])])).kind,'verification-blocked');
  assert.equal(p.verify(suite([fixture('a',[1],[2],n=>n*2,'complete',['produce','project','retain','retain'])])).kind,'verification-blocked');
});
test('fixture bounds and invalid expected values enforced',async()=>{
  const p=await ready();for(const s of [suite(Array.from({length:21},(_,i)=>fixture('c'+i,[1],[2]))),suite([fixture('large',Array(101).fill(1),[2,2,2,2,2])]),suite([fixture('bad',[1],[NaN])]),suite([fixture('large-expect',[1],Array(101).fill(2))])])assert.equal(p.verify(s).kind,'verification-blocked');
});
test('fixture verification cannot reuse business array or function identity',async()=>{
  let calls=0;const runtime=bindings([1,2],n=>{calls++;return n*2;}),p=await ready(runtime);
  for(const fixtureBindings of [bindings(runtime[0].value),bindings([1,2],runtime[1].value)]){
    const c=fixture('reuse',[1,2],[2,4]);c.bindings=fixtureBindings;const v=p.verify(suite([c]));assert.equal(v.kind,'verification-blocked');assert.equal(calls,0);
  }
});
test('wrong expected result blocks workflow exposure; all valid fixture cases are observed',async()=>{
  const p=await ready();const v=p.verify(suite([fixture('wrong',[1,2],[2]),fixture('right',[3],[6])]));assert.equal(v.kind,'verification-blocked');assert.ok(!('workflow$' in v));assert.deepEqual(v.report.checks.map(c=>c.status),['failed','passed']);assert.deepEqual(v.report.checks[0].observed,{values:[2,4],terminal:'complete'});
});
test('invalid fixture binding rejected independently by RIL',async()=>{
  const p=await ready();const c=fixture('bad',[1],[2]);c.bindings.pop();assert.equal(p.verify(suite([c])).kind,'verification-blocked');
});
test('finite numeric contract guards source and function result on execution, not planning',async()=>{
  for(const runtime of [bindings([1,'two',3]),bindings([1,2],n=>n===2?Infinity:n*2)]){
    const v=await verified(runtime);const x=collect(v.workflow$);assert.deepEqual(x.values,[2]);assert.equal(x.terminal,'error');assert.ok(x.error instanceof TypeError);assert.equal(x.closed,true);
  }
});
test('native projection failure propagates unchanged and ends further source reads',async()=>{
  const error=Error('domain error'),source=countRead([1,2,3,4]);const v=await verified(bindings(source.array,n=>{if(n===2)throw error;return n*2;}));
  const r=collect(v.workflow$);assert.deepEqual(r.values,[2]);assert.equal(r.terminal,'error');assert.equal(r.error,error);assert.equal(source.reads(),2);
});
test('fixture oracle can independently expect projection error and partial values',async()=>{
  const p=await ready();const v=p.verify(suite([fixture('ok',[1],[2]),fixture('error',[1,2,3],[2],n=>{if(n===2)throw Error('fixture');return n*2;},'error')]));
  assert.equal(v.kind,'verified');assert.deepEqual(v.report.checks[1].observed,{values:[2],terminal:'error'});assert.ok(Object.isFrozen(v.report.checks[1].observed.values));
});
test('downstream take cancels source and projection at exactly the downstream boundary',async()=>{
  let calls=0;const source=countRead([1,2,3,4,5,6]);const v=await verified(bindings(source.array,n=>{calls++;return n*2;}));assert.deepEqual(collect(v.workflow$.pipe(take(2))).values,[2,4]);assert.equal(calls,2);assert.equal(source.reads(),2);
});
test('take(0) completes without subscribing to the source or projection',async()=>{
  const {r,w,i}=withCount(0);let calls=0,lengthReads=0;
  const array=new Proxy([1,2,3],{get(target,key,receiver){if(key==='length')lengthReads++;return Reflect.get(target,key,receiver);}});
  const p=await ready(bindings(array,n=>{calls++;return n*2;}),r,i,async()=>completed(w));
  const v=p.verify(suite([fixture('zero',[1,2],[])],r.reviewId));assert.equal(v.kind,'verified');assert.deepEqual(collect(v.workflow$).values,[]);assert.equal(calls,0);assert.equal(lengthReads,0);
});
test('safe maximum prefix is not an allocation; finite source completes normally',async()=>{
  const {r,w,i}=withCount(Number.MAX_SAFE_INTEGER);const p=await ready(bindings([1,3]),r,i,async()=>completed(w));
  const v=p.verify(suite([fixture('max',[2,4],[4,8])],r.reviewId));assert.equal(v.kind,'verified');assert.deepEqual(collect(v.workflow$).values,[2,6]);
});
test('source-only profile realizes array without implicit transformations',async()=>{
  const r=clone(review),w=clone(wire);r.input.clauses=r.input.clauses.slice(0,1);r.input.bindings=r.input.bindings.slice(0,1);r.slots=r.slots.slice(0,1);
  w.result.workflow.transformations=[];w.result.workflow.bindings=w.result.workflow.bindings.slice(0,1);w.result.workflow.outputNode='n1';w.result.evidence=w.result.evidence.slice(0,1);
  const p=await ready(bindings([4,1]).slice(0,1),r,r.input,async()=>completed(w));
  const v=p.verify({reviewId:r.reviewId,cases:[{id:'source',clauseIds:['produce'],bindings:bindings([8,9]).slice(0,1),expected:{values:[8,9],terminal:'complete'}}]});assert.equal(v.kind,'verified');assert.deepEqual(collect(v.workflow$).values,[4,1]);assert.deepEqual(p.plan.stages.map(s=>s.realization),['from']);
});
test('prefix before projection preserves exact reviewed order and lifecycle',async()=>{
  const r=clone(review),w=clone(wire);
  [r.input.clauses[1],r.input.clauses[2]]=[r.input.clauses[2],r.input.clauses[1]];[r.slots[1],r.slots[2]]=[r.slots[2],r.slots[1]];
  [w.result.workflow.transformations[0].intention,w.result.workflow.transformations[1].intention]=[w.result.workflow.transformations[1].intention,w.result.workflow.transformations[0].intention];
  [w.result.evidence[1].clauseIds,w.result.evidence[2].clauseIds]=[w.result.evidence[2].clauseIds,w.result.evidence[1].clauseIds];
  let calls=0;const p=await ready(bindings([1,2,3,4,5,6],n=>{calls++;return n*2;}),r,r.input,async()=>completed(w));
  assert.deepEqual(p.plan.stages.map(s=>s.realization),['from','take','map']);const v=p.verify(suite());assert.equal(v.kind,'verified');assert.deepEqual(collect(v.workflow$).values,[2,4,6,8,10]);assert.equal(calls,5);
});
test('prepare is on-demand; independent provider activation per preparation subscription',async()=>{
  let requests=0;const run=createConstructionEngine(canonical,catalog,async()=>{requests++;return completed(wire);}),description=run(input,review,bindings());
  assert.equal(requests,0);assert.equal((await firstValueFrom(description)).kind,'prepared');assert.equal((await firstValueFrom(description)).kind,'prepared');assert.equal(requests,2);
});
test('switchMap cancels stale preparation; neither stale nor current preparation executes business',async()=>{
  const calls=[];let effects=0;const run=createConstructionEngine(canonical,catalog,(request,signal)=>new Promise(resolve=>calls.push({signal,resolve})));
  const intentions=new Subject(),events=[];const sub=intentions.pipe(switchMap(()=>run(input,review,bindings([1],n=>{effects++;return n;})))).subscribe(x=>events.push(x));
  intentions.next(1);intentions.next(2);assert.equal(calls.length,2);assert.equal(calls[0].signal.aborted,true);
  calls[0].resolve(completed(wire));await flush();assert.equal(events.length,0);calls[1].resolve(completed(wire));await flush();assert.equal(events.length,1);assert.equal(events[0].kind,'prepared');assert.equal(effects,0);sub.unsubscribe();
});
