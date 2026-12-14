import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildOpenAIRequest, classifyOpenAIResponse, createOpenAIProvider } from '../src/openai.ts';
import { inputIssues, snapshotInput, toContext } from '../src/provider.ts';
import { createContract } from '../src/contract.ts';
const json = p => JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const contract = createContract(json('spec/pinned/linear-workflow.schema.json'));
const input = {workflowName:'DoubleNumbers', clauses:json('fixtures/double-numbers.clauses.json'), bindings:json('fixtures/double-numbers.context.json').bindings, knowledge:[]};
const request = {input, wireSchema:contract.wireSchema};
const config = {apiKey:'test-key-not-real',model:'test-model',maxOutputTokens:4000};
const wire = json('fixtures/double-numbers.wire.json');
const completed = text => ({status:'completed',error:null,output:[{type:'reasoning',summary:[]},{type:'message',role:'assistant',status:'completed',content:[{type:'output_text',text}]}]});
const run = (transport, signal = new AbortController().signal) => createOpenAIProvider(config,transport)(request,signal);
const response = (x,status=200) => new Response(JSON.stringify(x),{status,headers:{'Content-Type':'application/json'}});

test('request uses strict Responses API format and pinned schema; no key in body',()=>{
  const body=buildOpenAIRequest(request,config);
  assert.deepEqual(body.text.format,{type:'json_schema',name:'rxjs_so_linear_v0_1',strict:true,schema:contract.wireSchema});
  assert.equal(body.model,'test-model');assert.equal(body.max_output_tokens,4000);
  assert.equal(body.stream,false);assert.equal(body.background,false);assert.equal(body.store,false);
  assert.deepEqual(JSON.parse(body.input),input);assert.ok(!JSON.stringify(body).includes(config.apiKey));
  assert.match(body.instructions,/instead of guessing/);assert.match(body.instructions,/strictly as data/);
});
test('one HTTP request, correct endpoint, signal identity and auth',async()=>{
  const controller=new AbortController();let calls=0;
  const result=await run(async (url,init)=>{
    calls++;assert.equal(url,'https://api.openai.com/v1/responses');assert.equal(init.method,'POST');assert.equal(init.signal,controller.signal);assert.equal(init.redirect,'error');assert.equal(init.headers.Authorization,'Bearer '+config.apiKey);assert.equal(init.headers['Content-Type'],'application/json');assert.deepEqual(JSON.parse(init.body),buildOpenAIRequest(request,config));
    return response(completed(JSON.stringify(wire)));
  },controller.signal);
  assert.equal(calls,1);assert.equal(result.kind,'completed');
  const outcome=contract.decode(result,toContext(input));assert.equal(outcome.kind,'candidate');assert.deepEqual(outcome.model,json('fixtures/double-numbers.expected.json'));
});
test('provider result preserves unresolved semantic diagnostics',async()=>{
  const result=await run(async()=>response(completed(JSON.stringify(json('fixtures/unresolved.wire.json')))));
  const outcome=contract.decode(result,toContext(input));assert.equal(outcome.kind,'unresolved');assert.ok(!('model' in outcome));
});
test('completed provider output still needs SO-02 decoding',async()=>{
  const result=await run(async()=>response(completed('{broken')));
  assert.equal(contract.decode(result,toContext(input)).kind,'invalid-wire');
});
const msg=(content,status='completed')=>({type:'message',role:'assistant',status,content});
const text={type:'output_text',text:'{}'};
const refusal={type:'refusal',refusal:'not provided'};
for(const [name,raw,kind] of [
  ['incomplete ignores partial JSON',{status:'incomplete',output:[msg([text])]},'incomplete'],
  ['failed envelope',{status:'failed',error:{message:'private'}},'provider-error'],
  ['queued envelope',{status:'queued'},'provider-error'],
  ['cancelled envelope',{status:'cancelled'},'provider-error'],
  ['missing status',{output:[msg([text])]},'provider-error'],
  ['malformed envelope',null,'provider-error'],
  ['missing output',{status:'completed'},'provider-error'],
  ['top-level SDK text not accepted',{status:'completed',output_text:'{}',output:[]},'provider-error'],
  ['refusal',{status:'completed',output:[msg([refusal])]},'refusal'],
  ['refusal wins over text',{status:'completed',output:[msg([text,refusal])]},'refusal'],
  ['incomplete message',{status:'completed',output:[msg([text],'incomplete')]},'incomplete'],
  ['noncompleted message',{status:'completed',output:[msg([text],'in_progress')]},'provider-error'],
  ['unexpected tool output',{status:'completed',output:[{type:'function_call'},msg([text])]},'provider-error'],
  ['wrong role',{status:'completed',output:[{...msg([text]),role:'user'}]},'provider-error'],
  ['multiple messages',{status:'completed',output:[msg([text]),msg([text])]},'provider-error'],
  ['multiple text parts',{status:'completed',output:[msg([text,text])]},'provider-error'],
  ['empty text',{status:'completed',output:[msg([{type:'output_text',text:' '}])]},'provider-error'],
  ['one valid text',{status:'completed',output:[msg([text])]},'completed'],
]) test(name,()=>assert.equal(classifyOpenAIResponse(raw).kind,kind));
for(const [status,error,kind] of [[400,{code:'invalid_json_schema'},'schema-error'],[422,{param:'text.format.schema'},'schema-error'],[400,{param:'model'},'provider-error'],[401,{},'provider-error'],[429,{},'provider-error'],[503,{},'provider-error']]) test(`HTTP ${status} ${kind}`,async()=>{
  let calls=0;const r=await run(async()=>{calls++;return response({error:{...error,message:'secret '+config.apiKey}},status);});
  assert.equal(r.kind,kind);assert.equal(calls,1);assert.ok(!r.message.includes(config.apiKey));
});
test('non-JSON success envelope is provider-error',async()=>assert.equal((await run(async()=>new Response('html'))).kind,'provider-error'));
test('non-JSON HTTP failure is provider-error',async()=>assert.equal((await run(async()=>new Response('html',{status:502}))).kind,'provider-error'));
test('network rejection becomes sanitized transport-error, no retry',async()=>{let calls=0;const r=await run(async()=>{calls++;throw Error(config.apiKey);});assert.equal(calls,1);assert.equal(r.kind,'transport-error');assert.ok(!r.message.includes(config.apiKey));});
test('body read failure is transport-error',async()=>{const r=await run(async()=>({ok:true,text:async()=>{throw Error('body');}}));assert.equal(r.kind,'transport-error');});
test('abort signal reaches HTTP transport and rejection is classified',async()=>{const c=new AbortController();const result=run(async(_url,init)=>new Promise((_resolve,reject)=>init.signal.addEventListener('abort',()=>reject(new DOMException('abort','AbortError')),{once:true})),c.signal);c.abort();assert.equal((await result).kind,'transport-error');});
for(const patch of [{apiKey:''},{apiKey:'x\ny'},{model:' '},{maxOutputTokens:0},{maxOutputTokens:1.5}]) test(`invalid config ${JSON.stringify(patch)}`,()=>assert.throws(()=>createOpenAIProvider({...config,...patch}),TypeError));
test('snapshot whitelists data fields and isolates caller mutations',()=>{const x=structuredClone(input);x.bindings[0].value=[1];x.clauses[0].extra='not sent';const s=snapshotInput(x);x.clauses[0].text='mutated';assert.equal(s.clauses[0].text,input.clauses[0].text);assert.ok(!('value' in s.bindings[0]));assert.ok(!('extra' in s.clauses[0]));});
test('context derived from same clauses and knowledge sent to provider',()=>{const s={...input,knowledge:[{id:'k1',text:'evidence'}]};assert.deepEqual(toContext(s),{workflowName:input.workflowName,clauseIds:input.clauses.map(c=>c.id),knowledgeIds:['k1'],bindings:input.bindings});assert.deepEqual(inputIssues(s),[]);});
for(const mutate of [x=>x.workflowName='',x=>x.clauses=[],x=>x.clauses.push(x.clauses[0]),x=>x.clauses[0].text=' ',x=>x.bindings.push(x.bindings[0]),x=>x.bindings[0].kind='unknown',x=>x.knowledge=[{id:'',text:'x'}]])test('invalid input rejected '+mutate.toString(),()=>{const x=structuredClone(input);mutate(x);assert.ok(inputIssues(x).length);});
