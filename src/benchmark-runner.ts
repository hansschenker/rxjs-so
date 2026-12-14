import {catchError,concatMap,defaultIfEmpty,defer,from,map,of,take,timeout,TimeoutError,type Observable} from 'rxjs';
import {createInterpreter} from './interpret.ts';
import {createGroundedInterpreter} from './grounded.ts';
import type {createContract} from './contract.ts';
import type {Provider} from './provider.ts';
import type {SelectKnowledge} from './knowledge.ts';
import {estimateUsd,planTrials,scoreCase,validatePricing,type Suite,type TrialKey,type Trial,type TrialResult,type EvaluationOutcome,type Metadata,type Pricing} from './benchmark.ts';
import {schemaIssues} from './schema.ts';

type Contract=ReturnType<typeof createContract>;
export type ObservedProvider=Readonly<{provider:Provider;metadata?:()=>Metadata|null}>;
export type ProviderFactory=(key:TrialKey)=>ObservedProvider;
export type BenchmarkConfig=Readonly<{repetitions:number;maxRequests:number;timeoutMs:number;pricing?:Pricing|null}>;

// Sequential, on-demand paired trials. The provider factory receives identity only; oracle stays local.
// Timeouts are explicit benchmark policy, not an implicit SO-03 provider policy.
export const createBenchmark=(suite:Suite,contract:Contract,select:SelectKnowledge,makeProvider:ProviderFactory,config:BenchmarkConfig):Observable<TrialResult>=>{
  if(!Number.isSafeInteger(config.timeoutMs)||config.timeoutMs<1||config.timeoutMs>2_147_483_647)throw new TypeError('Invalid benchmark timeout');
  const pricing=config.pricing?validatePricing(config.pricing):null;
  const limit=config.timeoutMs;
  const trials=structuredClone(planTrials(suite,config.repetitions,config.maxRequests));
  const runTrial=(trial:Trial)=>defer(()=>{
    const key:TrialKey={caseId:trial.caseId,repetition:trial.repetition,arm:trial.arm};
    const start=performance.now();
    let requests=0,providerKind:string|null=null,wireValid:boolean|null=null;
    let knowledgeIds:string[]=[],knowledgeBytes:number|null=null;
    let observer:ObservedProvider|undefined;
    const result$=defer(()=>{
      observer=makeProvider(key);
      const provider:Provider=async(request,signal)=>{
        requests++;
        if(requests!==1)throw new Error('Unexpected additional provider activation');
        knowledgeIds=request.input.knowledge.map(k=>k.id);
        knowledgeBytes=new TextEncoder().encode(JSON.stringify(request.input.knowledge)).length;
        const r=await observer!.provider(request,signal);
        providerKind=r.kind;
        if(r.kind==='completed'){
          try{wireValid=schemaIssues(contract.wireSchema,JSON.parse(r.text)).length===0;}
          catch{wireValid=false;}
        }
        return r;
      };
      const interpret=createInterpreter(contract,provider);
      if(key.arm==='baseline')return interpret({...trial.testCase.input,knowledge:[]}) as Observable<EvaluationOutcome>;
      return createGroundedInterpreter(interpret,select)(trial.testCase.input).pipe(map((x):EvaluationOutcome=>x.kind==='interpreted'?x.outcome:{kind:'selection-rejected'}));
    }).pipe(
      timeout({first:limit}),
      take(1),
      defaultIfEmpty({kind:'runner-error'} as EvaluationOutcome),
      catchError((error:unknown)=>of<EvaluationOutcome>({kind:error instanceof TimeoutError?'timeout':'runner-error'}))
    );
    return result$.pipe(map((outcome):TrialResult=>{
      let metadata:Metadata|null=null;
      try{metadata=observer?.metadata?.()??null;}catch{/* telemetry unavailable is not zero */}
      return {...key,category:trial.testCase.category,expectedKind:trial.testCase.expected.kind,outcome,score:scoreCase(trial.testCase,outcome),
        requests,providerKind,wireValid,knowledgeIds:[...knowledgeIds],knowledgeBytes,elapsedMs:performance.now()-start,metadata,estimatedUsd:estimateUsd(metadata,pricing)};
    }));
  });
  return defer(()=>from(trials).pipe(concatMap(runTrial)));
};
