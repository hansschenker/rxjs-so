import {defer,from,map,take,type Observable} from 'rxjs';
import {loadRim,type ImportedRim,type RimModel} from '../.upstream-dist/ril/src/index.js';
import {vocabularySource as cseVocabulary,topologies,isStrategyOf,parameterCategories} from '../.upstream-dist/cse/packages/semantic-vocabulary/src/canonical.js';
import type {DecisionTrace,Resolution} from './resolution.ts';
import {deepFreeze,sameJson} from './review.ts';

type Resolved=Extract<Resolution,{kind:'resolved'}>;
export type NumericBinding=
  | Readonly<{kind:'array';ref:string;value:readonly number[]}>
  | Readonly<{kind:'projection';ref:string;value:(value:number)=>number}>;
type StageBase=Readonly<{id:string;dependsOn:readonly string[];decision:DecisionTrace;output:'finite-number'}>;
export type PlanStage=
  | (StageBase & Readonly<{kind:'source';input:'none';policy:'source.adapt';realization:'from';ref:string}>)
  | (StageBase & Readonly<{kind:'projection';input:'finite-number';policy:'VAL.Project';realization:'map';ref:string}>)
  | (StageBase & Readonly<{kind:'prefix';input:'finite-number';policy:'LIF.Take';realization:'take';count:number}>);
export type PipelinePlan=Readonly<{
  version:'0.1.0';profile:'linear-finite-number';rxjsVersion:'7.8.2';vocabularyCommit:string;
  workflowName:string;reviewId:string;reviewer:string;outputStage:string;
  policies:Readonly<{activation:'explicit-subscription';sharing:'independent';time:'source-driven-synchronous';error:'propagate';cancellation:'unsubscribe-upstream'}>;
  stages:readonly PlanStage[];
}>;
export type Terminal='complete'|'error';
export type VerificationCase=Readonly<{id:string;clauseIds:readonly string[];bindings:readonly NumericBinding[];expected:Readonly<{values:readonly number[];terminal:Terminal}>}>;
export type VerificationSuite=Readonly<{reviewId:string;cases:readonly VerificationCase[]}>;
export type VerificationCheck=Readonly<{id:string;clauseIds?:readonly string[];status:'passed'|'failed'|'invalid';expected?:Readonly<{values:readonly number[];terminal:Terminal}>;observed?:Readonly<{values:readonly number[];terminal:Terminal}>;message?:string}>;
export type VerificationReport=Readonly<{status:'passed-declared-checks'|'blocked';checks:readonly VerificationCheck[]}>;
export type VerifiedWorkflow=
  | Readonly<{kind:'verification-blocked';report:VerificationReport}>
  | Readonly<{kind:'verified';report:VerificationReport;workflow$:Observable<number>}>;
export type Prepared=Readonly<{kind:'prepared';plan:PipelinePlan;model:RimModel;verify:(suite:VerificationSuite)=>VerifiedWorkflow}>;

const fail=(message:string):never=>{throw new TypeError(message);};
const finite=(value:unknown):number=>{
  if(typeof value!=='number'||!Number.isFinite(value))return fail('SO-07 supports finite numeric values only');
  return value;
};
const isRecord=(x:unknown):x is Record<string,unknown>=>typeof x==='object'&&x!==null&&!Array.isArray(x);
const exact=(x:unknown,keys:readonly string[]):x is Record<string,unknown>=>isRecord(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const name=(x:unknown):x is string=>typeof x==='string'&&x.length>0&&x.trim()===x;
// Do not clone, enumerate, freeze or invoke the domain values/functions themselves.
// Only the local binding record identity is snapshotted.
const snapshotBindings=(raw:unknown):unknown=>Array.isArray(raw)?raw.map(b=>isRecord(b)?{...b}:b):raw;

const grammar=(resolved:Resolved,imported:ImportedRim):PipelinePlan=>{
  const model=imported.model;
  if(!sameJson(model,resolved.model)||model.provenance.vocabularyCommit!==cseVocabulary.commit||model.rxjsVersion!==cseVocabulary.targetRxjs)return fail('Canonical RIL / CSE vocabulary mismatch');
  if(!topologies.some(t=>t.name==='Production'&&t.cardinality==='0 → 1')||!topologies.some(t=>t.name==='Transformation'&&t.cardinality==='1 → 1')||!parameterCategories.some(p=>p.id==='fn')||!parameterCategories.some(p=>p.id==='n'))return fail('Construction vocabulary mismatch');
  const stages:PlanStage[]=model.nodes.map((node,index)=>{
    const i=node.intention,decision=resolved.decisions[index];
    if(!decision||decision.nodeId!==node.id)return fail('Missing resolution trace for stage');
    const base={id:node.id,dependsOn:[...node.dependsOn],decision:structuredClone(decision),output:'finite-number' as const};
    if(i.kind==='array-source'&&index===0&&i.boundaryPolicy==='source.adapt')return {...base,kind:'source',input:'none',policy:i.boundaryPolicy,realization:'from',ref:i.parameterization.input.ref};
    if(i.kind==='projection'&&index>0&&isStrategyOf(i.family,i.strategy))return {...base,kind:'projection',input:'finite-number',policy:i.strategy,realization:'map',ref:i.parameterization.fn.ref};
    if(i.kind==='take-prefix'&&index>0&&isStrategyOf(i.family,i.strategy)&&i.position==='head')return {...base,kind:'prefix',input:'finite-number',policy:i.strategy,realization:'take',count:i.parameterization.n};
    return fail('No admitted realization for stage '+node.id);
  });
  return deepFreeze({version:'0.1.0',profile:'linear-finite-number',rxjsVersion:'7.8.2',vocabularyCommit:model.provenance.vocabularyCommit,workflowName:model.name,reviewId:resolved.reviewId,reviewer:resolved.reviewer,outputStage:model.outputNode,policies:{activation:'explicit-subscription',sharing:'independent',time:'source-driven-synchronous',error:'propagate',cancellation:'unsubscribe-upstream'},stages});
};

// Private realization of a plan produced from the same locally checked model.
// RIL validates declaration roles and operand shapes; runtime guards enforce the numeric
// refinement of the imported (type-erased) RIM. No type guarantee is inferred from JSON.
const realize=(plan:PipelinePlan,imported:ImportedRim):Observable<number>=>{
  const binding=(ref:string)=>imported.bindings.find(b=>b.ref===ref)??fail('Missing binding '+ref);
  const first=plan.stages[0];
  if(!first||first.kind!=='source')return fail('Source required');
  const source=binding(first.ref);
  if(source.kind!=='array')return fail('Array binding required');
  // Defer from() too: even a length getter must not be read during preparation.
  let workflow$:Observable<number>=defer(()=>from(source.value).pipe(map(finite)));
  for(const stage of plan.stages.slice(1)){
    switch(stage.kind){
      case 'source':return fail('Unexpected additional source');
      case 'projection':{
        const b=binding(stage.ref);
        if(b.kind!=='projection')return fail('Projection binding required');
        // The pinned RIL uses never for heterogeneous storage. This checked call
        // boundary invokes a trusted unary function only with a finite number.
        const fn=b.value as (value:number)=>unknown;
        workflow$=workflow$.pipe(map(value=>finite(fn(value))));
        break;
      }
      case 'prefix':workflow$=workflow$.pipe(take(stage.count));break;
    }
  }
  return workflow$;
};

const invalid=(id:string,message:string):VerificationCheck=>({id,status:'invalid',message});
const equalValues=(a:readonly number[],b:readonly number[])=>a.length===b.length&&a.every((v,i)=>Object.is(v,b[i]));
const blocked=(checks:readonly VerificationCheck[]):VerifiedWorkflow=>deepFreeze({kind:'verification-blocked',report:{status:'blocked',checks}});
const MAX_CASES=20,MAX_VALUES=100;

// Fixture verification is explicit, finite and separate from business connection.
// Case functions/arrays are trusted, terminating test data; they are not provider output.
// No arbitrary effects or production binding invocation during verification.
const verifyCases=(plan:PipelinePlan,model:RimModel,business:ImportedRim,raw:unknown):VerifiedWorkflow=>{
  if(!exact(raw,['reviewId','cases'])||raw.reviewId!==plan.reviewId||!Array.isArray(raw.cases)||raw.cases.length<1||raw.cases.length>MAX_CASES)return blocked([invalid('suite','Expected matching review ID and 1–20 independent fixture cases')]);
  const cases=raw.cases,requiredClauses=[...new Set(plan.stages.flatMap(s=>s.decision.clauseIds))];
  const covered=new Set<string>();
  const preparedCases:{id:string;clauseIds:string[];expected:{values:number[];terminal:Terminal};imported:ImportedRim}[]=[];
  const checks:VerificationCheck[]=[],ids=new Set<string>();
  for(const [index,c] of cases.entries()){
    if(!exact(c,['id','clauseIds','bindings','expected'])||!name(c.id)||ids.has(c.id)||!Array.isArray(c.clauseIds)||!c.clauseIds.length||new Set(c.clauseIds).size!==c.clauseIds.length||!c.clauseIds.every(id=>name(id)&&requiredClauses.includes(id))||!exact(c.expected,['values','terminal'])||!Array.isArray(c.expected.values)||c.expected.values.length>MAX_VALUES||!Array.from(c.expected.values).every(v=>typeof v==='number'&&Number.isFinite(v))||(c.expected.terminal!=='complete'&&c.expected.terminal!=='error')){
      checks.push(invalid('case-'+index,'Invalid or duplicate fixture case'));continue;
    }
    ids.add(c.id);
    for(const id of c.clauseIds)covered.add(id);
    let imported:ImportedRim;
    try{
      imported=loadRim(model,snapshotBindings(c.bindings));
      for(const b of imported.bindings){
        // Explicitly exclude any production binding identity (array or function)
        // from test fixtures. Same semantics must be checked independently.
        if(business.bindings.some(x=>x.value===b.value))return blocked([invalid(c.id,'Fixture must not reuse a business binding value/function identity')]);
        if(b.kind==='array'&&b.value.length>MAX_VALUES)return blocked([invalid(c.id,'Fixture array exceeds 100 values')]);
      }
    }catch{return blocked([invalid(c.id,'Invalid fixture bindings')]);}
    preparedCases.push({id:c.id,clauseIds:[...c.clauseIds],expected:{values:[...c.expected.values],terminal:c.expected.terminal},imported});
  }
  if(!preparedCases.some(c=>c.expected.terminal==='complete'))checks.push(invalid('suite','At least one expected normal-completion fixture is required'));
  if(requiredClauses.some(id=>!covered.has(id)))checks.push(invalid('suite','Fixture cases do not reference every reviewed clause'));
  if(checks.length)return blocked(checks);
  for(const c of preparedCases){
    const values:number[]=[];
    let terminal:Terminal|undefined;
    const subscription=realize(plan,c.imported).subscribe({next:v=>values.push(v),error:()=>{terminal='error';},complete:()=>{terminal='complete';}});
    if(!terminal||!subscription.closed){subscription.unsubscribe();checks.push(invalid(c.id,'Fixture did not terminate synchronously'));continue;}
    const observed={values,terminal};
    checks.push({id:c.id,clauseIds:c.clauseIds,status:terminal===c.expected.terminal&&equalValues(values,c.expected.values)?'passed':'failed',expected:c.expected,observed});
  }
  if(checks.length!==cases.length||checks.some(c=>c.status!=='passed'))return blocked(checks);
  const report:VerificationReport=deepFreeze({status:'passed-declared-checks',checks});
  // Expose a lazy workflow only after the declared fixture checks pass.
  // Do not freeze the Observable itself or any caller-owned binding values.
  return Object.freeze({kind:'verified',report,workflow$:realize(plan,business)});
};

// Module-internal integration boundary. The engine below only calls this with its own
// fresh SO-06 result; an arbitrary public JSON receipt is not a construction authority.
const prepareResolved=(resolved:Resolved,bindings:unknown):Prepared=>{
  const imported=loadRim(resolved.model,bindings);
  const plan=grammar(resolved,imported);
  return Object.freeze({kind:'prepared',plan,model:imported.model,verify:(suite:VerificationSuite)=>verifyCases(plan,imported.model,imported,suite)});
};

import {createContract} from './contract.ts';
import {createInterpreter} from './interpret.ts';
import {createGroundedInterpreter,type AuthoredInput} from './grounded.ts';
import {createResolutionGate} from './resolution.ts';
import {createReviewedInterpreter} from './reviewed.ts';
import {authoredSnapshot} from './review.ts';
import type {Schema} from './schema.ts';
import type {Provider} from './provider.ts';
import type {Limits} from './knowledge.ts';

export type Preparation=Prepared|Extract<Resolution,{kind:'blocked'}>|Readonly<{kind:'construction-blocked';message:string}>;
export type Prepare=(input:AuthoredInput,review:unknown,bindings:readonly NumericBinding[])=>Observable<Preparation>;

// The only supported application entrypoint. Resolve internally; no externally supplied
// resolved model, plan, or verification receipt can be passed to the engine.
export const createConstructionEngine=(canonical:Schema,catalog:unknown,provider:Provider,limits?:Limits):Prepare=>{
  const schema=structuredClone(canonical);
  const contract=createContract(schema),gate=createResolutionGate(schema,catalog,limits);
  const reviewed=createReviewedInterpreter(createGroundedInterpreter(createInterpreter(contract,provider),gate.select),gate.resolve);
  return (input,review,bindings)=>{
    const authored=authoredSnapshot(input),reviewCopy=structuredClone(review),runtime=snapshotBindings(bindings);
    return defer(()=>reviewed(authored,reviewCopy).pipe(map((resolution):Preparation=>{
      if(resolution.kind==='blocked')return resolution;
      try{return prepareResolved(resolution,runtime);}
      catch(error){
        if(!(error instanceof TypeError))throw error;
        return Object.freeze({kind:'construction-blocked',message:'Canonical RIL binding validation or bounded construction grammar rejected the candidate'});
      }
    })));
  };
};
