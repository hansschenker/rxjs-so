import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {firstValueFrom} from 'rxjs';
import {createConstructionEngine} from '../src/construction.ts';
const json=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const review=json('fixtures/double-numbers.review.json'),wire=json('fixtures/double-numbers.wire.json');
let requests=0,businessCalls=0,sourceReads=0;
const provider=async()=>{requests++;return {kind:'completed',text:JSON.stringify(wire)};};
const numbers=new Proxy([1,2,3,4,5,6,7,8],{get(target,key,receiver){if(typeof key==='string'&&/^\d+$/.test(key))sourceReads++;return Reflect.get(target,key,receiver);}});
const business=[{kind:'array',ref:'numbers',value:numbers},{kind:'projection',ref:'double',value:n=>{businessCalls++;return n*2;}}];
const fixture=(id,values,expected,project=n=>n*2,terminal='complete')=>({
  id,clauseIds:['produce','project','retain'],
  bindings:[{kind:'array',ref:'numbers',value:values},{kind:'projection',ref:'double',value:project}],
  expected:{values:expected,terminal}
});
const prepare=createConstructionEngine(json('spec/pinned/linear-workflow.schema.json'),json('knowledge/catalog.json'),provider);
const preparation$=prepare(review.input,review,business);
assert.equal(requests,0);
const prepared=await firstValueFrom(preparation$);
assert.equal(prepared.kind,'prepared');assert.equal(requests,1);assert.equal(businessCalls,0);assert.equal(sourceReads,0);
const verified=prepared.verify({reviewId:review.reviewId,cases:[
  fixture('long',[1,2,3,4,5,6,7],[2,4,6,8,10]),
  fixture('short',[4,6],[8,12]),
  fixture('empty',[],[]),
  fixture('projection-error',[1,2,3],[2],n=>{if(n===2)throw Error('synthetic failure');return n*2;},'error')
]});
assert.equal(verified.kind,'verified');assert.equal(businessCalls,0);assert.equal(sourceReads,0);
const observed=[];let terminal='none';
verified.workflow$.subscribe({next:v=>observed.push(v),complete:()=>{terminal='complete';},error:()=>{terminal='error';}});
assert.deepEqual(observed,[2,4,6,8,10]);assert.equal(terminal,'complete');assert.equal(businessCalls,5);assert.equal(sourceReads,5);
console.log(JSON.stringify({mode:'synthetic-provider-and-review',providerRequests:requests,plan:prepared.plan.stages.map(({id,policy,realization,dependsOn})=>({id,policy,realization,dependsOn})),verification:verified.report,explicitConnection:{values:observed,terminal,sourceReads,businessCalls}},null,2));
