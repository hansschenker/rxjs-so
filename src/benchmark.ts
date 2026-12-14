import type { InterpretationOutcome, Node, Diagnostic } from './contract.ts';
import { inputIssues, snapshotInput } from './provider.ts';
import type { AuthoredInput } from './grounded.ts';

export type Step =
  | Readonly<{kind:'source'|'project';ref:string;clauseIds:readonly string[]}>
  | Readonly<{kind:'take';count:number;clauseIds:readonly string[]}>;
type Descriptor = {kind:'source'|'project';ref:string}|{kind:'take';count:number};
type Expected =
  | Readonly<{kind:'candidate';steps:readonly Step[]}>
  | Readonly<{kind:'unresolved';allowedCodes:readonly Diagnostic['code'][];requiredClauseIds:readonly string[]}>;
export type Category='supported'|'missing'|'ambiguous'|'conflict'|'unsupported';
export type BenchmarkCase=Readonly<{id:string;category:Category;input:AuthoredInput;expected:Expected;rationale:string}>;
export type Suite=Readonly<{schemaVersion:'0.1.0';id:string;profile:'linear-workflow';rxjsVersion:'7.8.2';oracleStatus:string;cases:readonly BenchmarkCase[]}>;
export type EvaluationOutcome=InterpretationOutcome|{kind:'selection-rejected'|'timeout'|'runner-error'};
export type Score=Readonly<{usable:boolean;semanticMatch:boolean;evidenceMatch:boolean|null;strictPass:boolean;falseCandidate:boolean}>;
export type Arm='baseline'|'grounded';
export type TrialKey=Readonly<{caseId:string;repetition:number;arm:Arm}>;
export type Trial=TrialKey & Readonly<{testCase:BenchmarkCase}>;
export type Usage=Readonly<{inputTokens:number;cachedInputTokens:number|null;cacheWriteTokens:number|null;outputTokens:number}>;
export type Metadata=Readonly<{model:string|null;serviceTier:string|null;usage:Usage|null}>;
export type Pricing=Readonly<{model:string;serviceTier:string;inputUsdPerMillion:number;cachedInputUsdPerMillion:number;outputUsdPerMillion:number}>;
export type TrialResult=Readonly<TrialKey & {
  category:Category;expectedKind:Expected['kind'];outcome:EvaluationOutcome;score:Score;
  requests:number;providerKind:string|null;wireValid:boolean|null;knowledgeIds:readonly string[];
  knowledgeBytes:number|null;elapsedMs:number;metadata:Metadata|null;estimatedUsd:number|null;
}>;

const record=(x:unknown):x is Record<string,unknown>=>typeof x==='object'&&x!==null&&!Array.isArray(x);
const name=(x:unknown):x is string=>typeof x==='string'&&x.length>0&&x.trim()===x;
const names=(x:unknown):x is string[]=>Array.isArray(x)&&x.length>0&&x.every(name)&&new Set(x).size===x.length;
const count=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0;
const sameSet=(a:readonly string[],b:readonly string[])=>a.length===b.length&&new Set(a).size===a.length&&a.every(x=>b.includes(x));
const fail=(message:string):never=>{throw new TypeError(message);};
const categories=new Set(['supported','missing','ambiguous','conflict','unsupported']);
const codes=new Set(['missing','ambiguous','conflict','unsupported']);
const hasRecordNames=(x:unknown):x is Record<string,unknown>[]=>Array.isArray(x)&&x.every(record);

// The fixture authoring format is not sent to the model. Parse and copy it once.
export const parseSuite=(raw:unknown):Suite=>{
  if(!record(raw)||raw.schemaVersion!=='0.1.0'||raw.profile!=='linear-workflow'||raw.rxjsVersion!=='7.8.2'||!name(raw.id)||!name(raw.oracleStatus)||!Array.isArray(raw.cases)||!raw.cases.length)return fail('Invalid benchmark suite');
  const ids=new Set<string>();
  const cases:BenchmarkCase[]=raw.cases.map((c:unknown)=>{
    if(!record(c)||!name(c.id)||ids.has(c.id)||typeof c.category!=='string'||!categories.has(c.category)||!name(c.rationale)||!record(c.input)||!record(c.expected))return fail('Invalid benchmark case');
    ids.add(c.id);
    const i=c.input,e=c.expected;
    if(!name(i.workflowName)||!hasRecordNames(i.clauses)||!i.clauses.every(x=>name(x.id)&&name(x.text))||!hasRecordNames(i.bindings)||!i.bindings.every(x=>name(x.ref)&&(x.kind==='array'||x.kind==='projection')))return fail('Invalid authored benchmark input');
    const input=snapshotInput({workflowName:i.workflowName,clauses:i.clauses.map(x=>({id:x.id as string,text:x.text as string})),bindings:i.bindings.map(x=>({ref:x.ref as string,kind:x.kind as 'array'|'projection'})),knowledge:[]});
    if(inputIssues(input).length)return fail('Invalid authored benchmark metadata');
    const clauseIds=input.clauses.map(x=>x.id);
    const validRefs=(x:unknown):x is string[]=>names(x)&&x.every(id=>clauseIds.includes(id));
    let expected:Expected;
    if(e.kind==='candidate'&&c.category==='supported'){
      if(!Array.isArray(e.steps)||!e.steps.length)return fail('Missing expected stages');
      const steps:Step[]=e.steps.map((s:unknown,index:number)=>{
        if(!record(s)||!validRefs(s.clauseIds)||(index===0)!==(s.kind==='source'))return fail('Invalid expected stage');
        if(s.kind==='take'&&count(s.count))return {kind:'take',count:s.count,clauseIds:[...s.clauseIds]};
        if((s.kind==='source'||s.kind==='project')&&name(s.ref)&&input.bindings.some(b=>b.ref===s.ref&&b.kind===(s.kind==='source'?'array':'projection')))return {kind:s.kind,ref:s.ref,clauseIds:[...s.clauseIds]};
        return fail('Invalid expected stage parameter');
      });
      if(!clauseIds.every(id=>steps.some(s=>s.clauseIds.includes(id))))return fail('Oracle leaves authored clause uncovered');
      expected={kind:'candidate',steps};
    }else if(e.kind==='unresolved'&&c.category!=='supported'){
      if(!names(e.allowedCodes)||!e.allowedCodes.every(code=>codes.has(code))||!e.allowedCodes.includes(c.category)||!validRefs(e.requiredClauseIds))return fail('Invalid diagnostic expectation');
      expected={kind:'unresolved',allowedCodes:[...e.allowedCodes] as Diagnostic['code'][],requiredClauseIds:[...e.requiredClauseIds]};
    }else return fail('Category/expectation mismatch');
    return {id:c.id,category:c.category as Category,input:{workflowName:input.workflowName,clauses:input.clauses,bindings:input.bindings},expected,rationale:c.rationale};
  });
  return {schemaVersion:'0.1.0',id:raw.id,profile:'linear-workflow',rxjsVersion:'7.8.2',oracleStatus:raw.oracleStatus,cases};
};
export const describeNode=(node:Node):Descriptor=>{
  const i=node.intention;
  switch(i.kind){
    case 'array-source':return {kind:'source',ref:i.parameterization.input.ref};
    case 'projection':return {kind:'project',ref:i.parameterization.fn.ref};
    case 'take-prefix':return {kind:'take',count:i.parameterization.n};
  }
};
const sameDescriptor=(actual:Descriptor,expected:Step)=>actual.kind===expected.kind&&(
  actual.kind==='take'?expected.kind==='take'&&actual.count===expected.count:expected.kind!=='take'&&actual.ref===expected.ref
);

// Compare exact ordered behavior and symbolic binding identity, not node names or JSON key order.
// Evidence attribution is scored separately. Free-text diagnostic explanation remains reviewable.
export const scoreCase=(testCase:BenchmarkCase,outcome:EvaluationOutcome):Score=>{
  const expected=testCase.expected;
  const usable=outcome.kind==='candidate'||outcome.kind==='unresolved';
  let semanticMatch=false,evidenceMatch:boolean|null=null;
  if(expected.kind==='candidate'&&outcome.kind==='candidate'){
    const actual=outcome.model.nodes;
    semanticMatch=outcome.model.name===testCase.input.workflowName&&actual.length===expected.steps.length&&actual.every((n,i)=>sameDescriptor(describeNode(n),expected.steps[i]));
    evidenceMatch=actual.length===expected.steps.length&&actual.every((n,i)=>{
      const e=outcome.evidence.find(x=>x.nodeId===n.id);
      return !!e&&sameSet(e.clauseIds,expected.steps[i].clauseIds);
    });
  }else if(expected.kind==='unresolved'&&outcome.kind==='unresolved'){
    semanticMatch=outcome.diagnostics.length>0&&outcome.diagnostics.every(d=>expected.allowedCodes.includes(d.code));
    evidenceMatch=outcome.diagnostics.some(d=>expected.allowedCodes.includes(d.code)&&expected.requiredClauseIds.every(id=>d.clauseIds.includes(id)));
  }
  return {usable,semanticMatch,evidenceMatch,strictPass:semanticMatch&&evidenceMatch===true,falseCandidate:expected.kind==='unresolved'&&outcome.kind==='candidate'};
};
export const planTrials=(suite:Suite,repetitions:number,maxRequests:number):Trial[]=>{
  if(!Number.isSafeInteger(repetitions)||repetitions<1||!Number.isSafeInteger(maxRequests)||maxRequests<1)return fail('Explicit positive safe repetition/request budget required');
  const total=suite.cases.length*repetitions*2;
  if(!Number.isSafeInteger(total)||total>maxRequests)return fail('Planned paired trials exceed request budget');
  const trials:Trial[]=[];
  for(let r=0;r<repetitions;r++)suite.cases.forEach((testCase,i)=>{
    const arms:Arm[]=(i+r)%2===0?['baseline','grounded']:['grounded','baseline'];
    for(const arm of arms)trials.push({caseId:testCase.id,repetition:r+1,arm,testCase});
  });
  return trials;
};

export const parseMetadata=(raw:unknown):Metadata|null=>{
  if(!record(raw))return null;
  const u=record(raw.usage)?raw.usage:null;
  const details=u&&record(u.input_tokens_details)?u.input_tokens_details:null;
  const model=name(raw.model)?raw.model:null,serviceTier=name(raw.service_tier)?raw.service_tier:null;
  let usage:Usage|null=null;
  if(u&&count(u.input_tokens)&&count(u.output_tokens)){
    const cached=details?.cached_tokens,write=details?.cache_write_tokens;
    if((cached===undefined||count(cached)&&cached<=u.input_tokens)&&(write===undefined||count(write))){
      usage={inputTokens:u.input_tokens,outputTokens:u.output_tokens,cachedInputTokens:count(cached)?cached:null,cacheWriteTokens:count(write)?write:null};
    }
  }
  return {model,serviceTier,usage};
};
const validRate=(x:number)=>Number.isFinite(x)&&x>=0;
export const validatePricing=(p:Pricing):Pricing=>{
  if(!name(p.model)||!name(p.serviceTier)||![p.inputUsdPerMillion,p.cachedInputUsdPerMillion,p.outputUsdPerMillion].every(validRate))return fail('Invalid explicit token pricing');
  return {...p};
};
export const estimateUsd=(meta:Metadata|null,pricing:Pricing|null):number|null=>{
  if(!meta||!pricing||meta.model!==pricing.model||meta.serviceTier!==pricing.serviceTier||!meta.usage)return null;
  const {inputTokens,cachedInputTokens,outputTokens,cacheWriteTokens}=meta.usage;
  if(cachedInputTokens===null||(cacheWriteTokens??0)>0)return null;
  const result=((inputTokens-cachedInputTokens)*pricing.inputUsdPerMillion+cachedInputTokens*pricing.cachedInputUsdPerMillion+outputTokens*pricing.outputUsdPerMillion)/1_000_000;
  return Number.isFinite(result)?result:null;
};
const rate=(n:number,d:number)=>d===0?null:n/d;
const mean=(xs:readonly number[])=>xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:null;
const median=(xs:readonly number[])=>{
  const a=[...xs].sort((x,y)=>x-y),i=Math.floor(a.length/2);
  return a.length?(a.length%2?a[i]:(a[i-1]+a[i])/2):null;
};
const sum=(xs:readonly number[])=>xs.reduce((a,b)=>a+b,0);
const summarizeArm=(results:readonly TrialResult[])=>{
  const attempted=results.length,usable=results.filter(r=>r.score.usable),wire=results.filter(r=>r.wireValid!==null),positive=results.filter(r=>r.expectedKind==='candidate'),negative=results.filter(r=>r.expectedKind==='unresolved');
  const costs=results.flatMap(r=>r.estimatedUsd===null?[]:[r.estimatedUsd]);
  const usage=results.flatMap(r=>r.metadata?.usage?[r.metadata.usage]:[]);
  return {
    attempted,providerRequests:sum(results.map(r=>r.requests)),completedWireResponses:wire.length,wireValid:wire.filter(r=>r.wireValid===true).length,
    wireValidityRate:rate(wire.filter(r=>r.wireValid===true).length,wire.length),
    usable:usable.length,usableRate:rate(usable.length,attempted),
    semanticMatches:results.filter(r=>r.score.semanticMatch).length,
    semanticAccuracyAll:rate(results.filter(r=>r.score.semanticMatch).length,attempted),
    semanticAccuracyUsable:rate(usable.filter(r=>r.score.semanticMatch).length,usable.length),
    strictPasses:results.filter(r=>r.score.strictPass).length,strictPassRate:rate(results.filter(r=>r.score.strictPass).length,attempted),
    supportedCorrect:positive.filter(r=>r.score.strictPass).length,supportedTotal:positive.length,
    unresolvedCorrect:negative.filter(r=>r.score.strictPass).length,unresolvedTotal:negative.length,
    unresolvedRecall:rate(negative.filter(r=>r.score.strictPass).length,negative.length),
    falseCandidates:negative.filter(r=>r.score.falseCandidate).length,falseCandidateRate:rate(negative.filter(r=>r.score.falseCandidate).length,negative.length),
    failedOrRejected:attempted-usable.length,failureRate:rate(attempted-usable.length,attempted),
    outcomeCounts:Object.fromEntries([...new Set(results.map(r=>r.outcome.kind))].sort().map(k=>[k,results.filter(r=>r.outcome.kind===k).length])),
    meanLatencyMs:mean(results.map(r=>r.elapsedMs)),medianLatencyMs:median(results.map(r=>r.elapsedMs)),
    meanKnowledgeBytes:mean(results.flatMap(r=>r.knowledgeBytes===null?[]:[r.knowledgeBytes])),
    usageObserved:usage.length,inputTokensObserved:usage.length?sum(usage.map(u=>u.inputTokens)):null,outputTokensObserved:usage.length?sum(usage.map(u=>u.outputTokens)):null,
    costObserved:costs.length,knownCostSubtotalUsd:costs.length?sum(costs):null,totalEstimatedUsd:attempted>0&&costs.length===attempted?sum(costs):null
  };
};
export const summarize=(results:readonly TrialResult[])=>{
  const arms={baseline:summarizeArm(results.filter(r=>r.arm==='baseline')),grounded:summarizeArm(results.filter(r=>r.arm==='grounded'))};
  const pairs=new Map<string,Partial<Record<Arm,TrialResult>>>();
  for(const r of results){
    const key=JSON.stringify([r.caseId,r.repetition]),p=pairs.get(key)??{};
    if(p[r.arm])return fail('Duplicate trial in report');
    p[r.arm]=r;pairs.set(key,p);
  }
  let bothPass=0,baselineOnly=0,groundedOnly=0,neither=0,incomplete=0;
  for(const {baseline:a,grounded:b} of pairs.values()){
    if(!a||!b){incomplete++;continue;}
    if(a.score.strictPass&&b.score.strictPass)bothPass++;
    else if(a.score.strictPass)baselineOnly++;
    else if(b.score.strictPass)groundedOnly++;
    else neither++;
  }
  const delta=arms.baseline.strictPassRate===null||arms.grounded.strictPassRate===null?null:100*(arms.grounded.strictPassRate-arms.baseline.strictPassRate);
  const categories=[...new Set(results.map(r=>r.category))].sort().map(category=>({category,baseline:summarizeArm(results.filter(r=>r.category===category&&r.arm==='baseline')),grounded:summarizeArm(results.filter(r=>r.category===category&&r.arm==='grounded'))}));
  return {arms,paired:{bothPass,baselineOnly,groundedOnly,neither,incomplete},strictPassDeltaPercentagePoints:incomplete||pairs.size===0?null:delta,categories};
};
