import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {firstValueFrom, Subject, switchMap, concatMap, mergeMap, exhaustMap, share, timeout, TimeoutError} from 'rxjs';
import {createInterpreter} from '../src/interpret.ts';
import {createContract} from '../src/contract.ts';
import {createOpenAIProvider} from '../src/openai.ts';
const json=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const contract=createContract(json('spec/pinned/linear-workflow.schema.json'));
const input={workflowName:'DoubleNumbers',clauses:json('fixtures/double-numbers.clauses.json'),bindings:json('fixtures/double-numbers.context.json').bindings,knowledge:[]};
const wire=json('fixtures/double-numbers.wire.json');
const completed={kind:'completed',text:JSON.stringify(wire)};
const resultAt=n=>({kind:'completed',text:JSON.stringify({...wire,result:{...wire.result,workflow:{...wire.result.workflow,transformations:wire.result.workflow.transformations.map(x=>x.intention.kind==='take-prefix'?{...x,intention:{...x.intention,parameterization:{n}}}:x)}}})});
const count=r=>r.model.nodes.at(-1).intention.parameterization.n;
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const controlled=()=>{
  const calls=[];
  const provider=(request,signal)=>new Promise((resolve,reject)=>calls.push({request,signal,resolve,reject}));
  return {calls,interpret:createInterpreter(contract,provider)};
};
const track=observable=>{const events=[];const subscription=observable.subscribe({next:v=>events.push(v),complete:()=>events.push('complete'),error:e=>events.push(e)});return {events,subscription};};

test('description is lazy, one outcome then completion, no abort of settled work',async()=>{
  const {calls,interpret}=controlled(); const stream=interpret(input); assert.equal(calls.length,0);
  const {events,subscription}=track(stream); assert.equal(calls.length,1);assert.equal(calls[0].signal.aborted,false);
  calls[0].resolve(completed); await flush();assert.deepEqual(events,[{kind:'candidate',model:json('fixtures/double-numbers.expected.json'),evidence:wire.result.evidence},'complete']);
  assert.equal(subscription.closed,true);assert.equal(calls[0].signal.aborted,false);
});
test('two subscriptions own independent requests and controllers',async()=>{
  const {calls,interpret}=controlled();const stream=interpret(input);const a=track(stream),b=track(stream);
  assert.equal(calls.length,2);assert.notEqual(calls[0].signal,calls[1].signal);
  a.subscription.unsubscribe();assert.equal(calls[0].signal.aborted,true);assert.equal(calls[1].signal.aborted,false);
  calls[0].resolve(completed);calls[1].resolve(completed);await flush();assert.deepEqual(a.events,[]);assert.equal(b.events.length,2);
});
test('late rejection after teardown produces neither next nor error',async()=>{
  const {calls,interpret}=controlled();const s=track(interpret(input));s.subscription.unsubscribe();calls[0].reject(Error('late'));await flush();assert.deepEqual(s.events,[]);assert.equal(calls[0].signal.aborted,true);
});
test('provider mutation cannot change validation context or another subscription',async()=>{
  const {calls,interpret}=controlled();const x=structuredClone(input);const stream=interpret(x);x.clauses[0].id='changed';const a=track(stream),b=track(stream);
  calls[0].request.input.clauses[0].id='tampered';calls[0].request.wireSchema.properties={};assert.equal(calls[1].request.input.clauses[0].id,'produce');
  calls[0].resolve(completed);calls[1].resolve(completed);await flush();assert.equal(a.events[0].kind,'candidate');assert.equal(b.events[0].kind,'candidate');
});
test('invalid context is a lazy value and performs zero provider requests',async()=>{
  const {calls,interpret}=controlled();const r=await firstValueFrom(interpret({...input,clauses:[]}));assert.equal(r.kind,'invalid-context');assert.equal(calls.length,0);
});
for(const kind of ['refusal','incomplete','schema-error','transport-error','provider-error'])test(kind+' is one value then complete',async()=>{
  const {calls,interpret}=controlled();const s=track(interpret(input));calls[0].resolve({kind,message:'fixture'});await flush();assert.deepEqual(s.events,[{kind,message:'fixture'},'complete']);assert.equal(calls.length,1);
});
test('invalid wire and unresolved remain normal inspectable outcomes',async()=>{
  const {calls,interpret}=controlled();const a=firstValueFrom(interpret(input));calls[0].resolve({kind:'completed',text:'bad'});assert.equal((await a).kind,'invalid-wire');
  const b=firstValueFrom(interpret(input));calls[1].resolve({kind:'completed',text:JSON.stringify(json('fixtures/unresolved.wire.json'))});assert.equal((await b).kind,'unresolved');
});
test('unexpected provider throw uses error channel and aborts',async()=>{
  const error=Error('programmer fault');let signal;const interpret=createInterpreter(contract,(_request,s)=>{signal=s;throw error;});
  await assert.rejects(firstValueFrom(interpret(input)),e=>e===error);assert.equal(signal.aborted,true);
});
test('unexpected rejected provider promise uses error channel',async()=>{
  const error=Error('programmer fault');const interpret=createInterpreter(contract,async()=>{throw error;});await assert.rejects(firstValueFrom(interpret(input)),e=>e===error);
});
test('unexpected decoder fault uses error channel',async()=>{
  const error=Error('decoder fault');const interpret=createInterpreter({...contract,decode:()=>{throw error;}},async()=>completed);await assert.rejects(firstValueFrom(interpret(input)),e=>e===error);
});
test('firstValueFrom unsubscribes on next without aborting finished request',async()=>{
  const {calls,interpret}=controlled();const p=firstValueFrom(interpret(input));calls[0].resolve(completed);await p;assert.equal(calls[0].signal.aborted,false);
});
test('explicit share multicasts one in-flight request; last disconnect aborts',async()=>{
  const {calls,interpret}=controlled();const shared=interpret(input).pipe(share());const a=track(shared),b=track(shared);assert.equal(calls.length,1);a.subscription.unsubscribe();assert.equal(calls[0].signal.aborted,false);b.subscription.unsubscribe();assert.equal(calls[0].signal.aborted,true);const c=track(shared);assert.equal(calls.length,2);calls[1].resolve(completed);await flush();assert.equal(c.events[0].kind,'candidate');
});
test('explicit share delivers same settled outcome to active consumers; no replay by default',async()=>{
  const {calls,interpret}=controlled();const shared=interpret(input).pipe(share());const a=track(shared),b=track(shared);calls[0].resolve(completed);await flush();assert.equal(a.events[0],b.events[0]);const c=track(shared);assert.equal(calls.length,2);c.subscription.unsubscribe();
});
test('switchMap only latest: abort stale request, deliver latest even if stale resolves later',async()=>{
  const {calls,interpret}=controlled();const source=new Subject();const s=track(source.pipe(switchMap(interpret)));source.next(input);source.next(input);assert.equal(calls.length,2);assert.equal(calls[0].signal.aborted,true);source.complete();calls[1].resolve(resultAt(5));await flush();calls[0].resolve(resultAt(4));await flush();assert.equal(s.events.length,2);assert.equal(count(s.events[0]),5);assert.equal(s.events[1],'complete');
});
test('mergeMap allows overlap: completion order determines delivery',async()=>{
  const {calls,interpret}=controlled();const source=new Subject();const s=track(source.pipe(mergeMap(interpret)));source.next(input);source.next(input);assert.equal(calls.length,2);source.complete();calls[1].resolve(resultAt(5));await flush();assert.equal(s.events.length,1);calls[0].resolve(resultAt(4));await flush();assert.deepEqual(s.events.slice(0,2).map(count),[5,4]);assert.equal(s.events[2],'complete');
});
test('concatMap queues request activation',async()=>{
  const {calls,interpret}=controlled();const source=new Subject();const s=track(source.pipe(concatMap(interpret)));source.next(input);source.next(input);assert.equal(calls.length,1);source.complete();calls[0].resolve(resultAt(4));await flush();assert.equal(calls.length,2);calls[1].resolve(resultAt(5));await flush();assert.deepEqual(s.events.slice(0,2).map(count),[4,5]);assert.equal(s.events[2],'complete');
});
test('exhaustMap ignores triggers while busy',async()=>{
  const {calls,interpret}=controlled();const source=new Subject();const s=track(source.pipe(exhaustMap(interpret)));source.next(input);source.next(input);assert.equal(calls.length,1);calls[0].resolve(resultAt(4));await flush();source.next(input);assert.equal(calls.length,2);source.complete();calls[1].resolve(resultAt(5));await flush();assert.deepEqual(s.events.slice(0,2).map(count),[4,5]);assert.equal(s.events[2],'complete');
});
test('explicit timeout tears down outstanding work',async()=>{
  const {calls,interpret}=controlled();await assert.rejects(firstValueFrom(interpret(input).pipe(timeout({first:10}))),TimeoutError);assert.equal(calls.length,1);assert.equal(calls[0].signal.aborted,true);
});
test('integrated HTTP mock: unsubscription aborts fetch and suppresses failure outcome',async()=>{
  let signal;const provider=createOpenAIProvider({apiKey:'fake',model:'fixture',maxOutputTokens:4000},async(_url,init)=>{signal=init.signal;return new Promise((_resolve,reject)=>signal.addEventListener('abort',()=>reject(new DOMException('abort','AbortError')),{once:true}));});const s=track(createInterpreter(contract,provider)(input));s.subscription.unsubscribe();await flush();assert.equal(signal.aborted,true);assert.deepEqual(s.events,[]);
});
test('integrated HTTP mock: successful text normalizes to candidate',async()=>{
  const provider=createOpenAIProvider({apiKey:'fake',model:'fixture',maxOutputTokens:4000},async()=>new Response(JSON.stringify({status:'completed',output:[{type:'message',role:'assistant',status:'completed',content:[{type:'output_text',text:JSON.stringify(wire)}]}]})));
  const outcome=await firstValueFrom(createInterpreter(contract,provider)(input));assert.equal(outcome.kind,'candidate');assert.deepEqual(outcome.model,json('fixtures/double-numbers.expected.json'));
});
