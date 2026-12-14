import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {firstValueFrom,toArray} from 'rxjs';
import {createContract} from '../src/contract.ts';
import {createKnowledgeSelector} from '../src/knowledge.ts';
import {parseSuite,planTrials,summarize,validatePricing} from '../src/benchmark.ts';
import {createBenchmark} from '../src/benchmark-runner.ts';
import {observedOpenAI} from '../src/benchmark-openai.ts';
import {fixtureProvider} from './benchmark-fixture.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url));
const json=p=>JSON.parse(read(p));
const sha=p=>createHash('sha256').update(read(p)).digest('hex');
const positiveInt=(key,fallback)=>{
  const value=process.env[key]??fallback;
  if(typeof value!=='string'||!/^[1-9]\d*$/.test(value)||!Number.isSafeInteger(Number(value)))throw Error('Positive integer required: '+key);
  return Number(value);
};
const required=key=>{
  const value=process.env[key];
  if(!value||value.trim()!==value)throw Error('Required configuration: '+key);
  return value;
};
const rate=key=>{
  const v=required(key);
  if(!/^\d+(?:\.\d+)?$/.test(v)||!Number.isFinite(Number(v)))throw Error('Invalid rate: '+key);
  return Number(v);
};
const pricingFromEnv=()=>{
  const keys=['SO_RATE_MODEL','SO_RATE_SERVICE_TIER','SO_RATE_INPUT_USD','SO_RATE_CACHED_INPUT_USD','SO_RATE_OUTPUT_USD','SO_RATE_AS_OF'];
  if(!keys.some(k=>process.env[k]!==undefined))return {pricing:null,rateAsOf:null};
  const pricing=validatePricing({model:required(keys[0]),serviceTier:required(keys[1]),inputUsdPerMillion:rate(keys[2]),cachedInputUsdPerMillion:rate(keys[3]),outputUsdPerMillion:rate(keys[4])});
  const rateAsOf=required(keys[5]);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(rateAsOf))throw Error('SO_RATE_AS_OF must be YYYY-MM-DD');
  return {pricing,rateAsOf};
};
const run=async()=>{
  const mode=process.argv[2];
  if(mode!=='mock'&&mode!=='live')throw Error('Choose mock or live');
  if(mode==='live'&&(process.env.SO_BENCHMARK_LIVE!=='1'||process.env.SO_BENCHMARK_REVIEWED!=='1')){
    console.log('Live benchmark skipped: review the fixture expectations, then explicitly set SO_BENCHMARK_LIVE=1 and SO_BENCHMARK_REVIEWED=1.');return;
  }
  const suite=parseSuite(json('benchmarks/suite.json'));
  const canonical=json('spec/pinned/linear-workflow.schema.json'),contract=createContract(canonical);
  const select=createKnowledgeSelector(json('knowledge/catalog.json'),canonical.properties.provenance.properties.vocabularyCommit.const);
  const repetitions=mode==='mock'?1:positiveInt('SO_BENCHMARK_REPETITIONS','1');
  const maxRequests=mode==='mock'?suite.cases.length*2:positiveInt('SO_BENCHMARK_MAX_REQUESTS');
  if(maxRequests>160)throw Error('SO-05 experiment limited to 160 planned requests; split independent experiments explicitly');
  const timeoutMs=mode==='mock'?5000:positiveInt('SO_BENCHMARK_TIMEOUT_MS','120000');
  const maxOutputTokens=mode==='mock'?null:positiveInt('SO_BENCHMARK_MAX_OUTPUT_TOKENS','4000');
  if(mode==='live'&&(maxOutputTokens>16000||timeoutMs>600000))throw Error('SO-05 output/timeout limit exceeded');
  const {pricing,rateAsOf}=mode==='live'?pricingFromEnv():{pricing:null,rateAsOf:null};
  const planned=planTrials(suite,repetitions,maxRequests).length;
  const model=mode==='live'?required('OPENAI_MODEL'):null;
  const provider=mode==='live'?()=>observedOpenAI({apiKey:required('OPENAI_API_KEY'),model,maxOutputTokens}):fixtureProvider(suite);
  // Fail before any paid call if credentials are missing.
  if(mode==='live')required('OPENAI_API_KEY');
  console.log(JSON.stringify({mode,planned,repetitions,model,oracle:suite.oracleStatus,note:mode==='mock'?'Synthetic harness positive control, not a model experiment':'One paid request per planned trial, no retries'}));
  let revision=null;
  try{revision=execFileSync('git',['rev-parse','HEAD'],{cwd:new URL('..',import.meta.url),encoding:'utf8'}).trim();}catch{/* source archive */}
  const files=['benchmarks/suite.json','spec/pins.json','spec/pinned/linear-workflow.schema.json','spec/linear-workflow.wire.schema.json','knowledge/pins.json','knowledge/catalog.json','src/contract.ts','src/schema.ts','src/provider.ts','src/openai.ts','src/interpret.ts','src/knowledge.ts','src/grounded.ts','src/benchmark.ts','src/benchmark-runner.ts','src/benchmark-openai.ts','scripts/benchmark-fixture.mjs','scripts/benchmark.mjs','package.json'];
  const startedAt=new Date().toISOString();
  const results=await firstValueFrom(createBenchmark(suite,contract,select,provider,{repetitions,maxRequests,timeoutMs,pricing}).pipe(toArray()));
  const summary=summarize(results);
  const models=[...new Set(results.flatMap(r=>r.metadata?.model?[r.metadata.model]:[]))];
  const report={formatVersion:'0.1.0',mode,suiteId:suite.id,oracleStatus:suite.oracleStatus,reviewAcknowledged:mode==='live',startedAt,finishedAt:new Date().toISOString(),revision,sourceSha256:Object.fromEntries(files.map(f=>[f,sha(f)])),node:process.version,rxjsVersion:'7.8.2',config:{repetitions,maxRequests,timeoutMs,maxOutputTokens,model,pricing,rateAsOf},plannedTrials:planned,observedModels:models,modelMetadataCoverage:results.filter(r=>r.metadata?.model).length,summary,results};
  const dir=new URL('../benchmark-results/',import.meta.url);mkdirSync(dir,{recursive:true});
  const name='so05-'+mode+'-'+randomUUID()+'.json';writeFileSync(new URL(name,dir),JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});
  console.log(JSON.stringify({mode,report:'benchmark-results/'+name,planned,observed:results.length,baseline:summary.arms.baseline,grounded:summary.arms.grounded,paired:summary.paired,strictPassDeltaPercentagePoints:summary.strictPassDeltaPercentagePoints,observedModels:models},null,2));
  if(results.length!==planned||(mode==='mock'&&results.some(r=>!r.score.strictPass)))process.exitCode=1;
};
try{await run();}catch(error){console.error('Benchmark configuration or runner failed. '+(error instanceof Error&&/^(Choose |Required configuration:|Positive integer required:|SO-05 |Invalid rate:|SO_RATE_AS_OF|Planned paired trials)/.test(error.message)?error.message:'Inspect local configuration; no raw API response logged.'));process.exitCode=1;}
