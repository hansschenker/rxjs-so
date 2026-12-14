import {readFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {firstValueFrom, timeout} from 'rxjs';
import {createContract} from '../src/contract.ts';
import {createInterpreter} from '../src/interpret.ts';
import {createOpenAIProvider} from '../src/openai.ts';
const json=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const run=async()=>{
  // Explicit opt-in: one real request with fixture data only. No credentials or raw output in logs.
  if(process.env.SO_LIVE!=='1'){console.log('SO-03 live check skipped: set SO_LIVE=1 to authorize one paid API request.');return;}
  const apiKey=process.env.OPENAI_API_KEY,model=process.env.OPENAI_MODEL;
  if(!apiKey||!model){console.error('OPENAI_API_KEY and OPENAI_MODEL required.');process.exitCode=1;return;}
  const contract=createContract(json('spec/pinned/linear-workflow.schema.json'));
  const interpret=createInterpreter(contract,createOpenAIProvider({apiKey,model,maxOutputTokens:4000}));
  const expected=json('fixtures/double-numbers.expected.json');
  const input={workflowName:expected.name,clauses:json('fixtures/double-numbers.clauses.json'),bindings:expected.bindings,knowledge:[]};
  const start=Date.now();
  try{
    const outcome=await firstValueFrom(interpret(input).pipe(timeout({first:120_000})));
    // Compare behavior descriptors, not generated node IDs or provenance strings.
    const equivalent=outcome.kind==='candidate'&&isDeepStrictEqual(outcome.model.nodes.map(n=>n.intention),expected.nodes.map(n=>n.intention));
    console.log(JSON.stringify({kind:outcome.kind,semanticFixtureMatch:equivalent,elapsedMs:Date.now()-start}));
    if(!equivalent)process.exitCode=1;
  }catch{console.error('Live check failed or timed out. No raw response logged.');process.exitCode=1;}
};
await run();
