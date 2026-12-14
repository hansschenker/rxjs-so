import { defer, map, of, type Observable } from 'rxjs';
import type { InterpretationOutcome } from './contract.ts';
import type { Interpret } from './interpret.ts';
import { inputIssues, snapshotInput, type InterpretationInput } from './provider.ts';
import type { SelectKnowledge, Selected, SelectionFailure, Provenance, SelectedEntry } from './knowledge.ts';

export type AuthoredInput=Omit<InterpretationInput,'knowledge'>;
type CitationTarget={kind:'node'; nodeId:string}|{kind:'diagnostic'; index:number};
export type KnowledgeCitation=Readonly<{target:CitationTarget; knowledgeId:string; source:Provenance; support:SelectedEntry['support']; clauseIds:readonly string[]}>;
type TraceResult={kind:'resolved'; citations:KnowledgeCitation[]}|{kind:'invalid-evidence'; issues:string[]};
export type GroundedOutcome=
  | Readonly<{kind:'selection-rejected'; issues:readonly string[]; selection?:SelectionFailure}>
  | Readonly<{kind:'interpreted'; selection:Selected; outcome:InterpretationOutcome; citations:readonly KnowledgeCitation[]}>;
export type InterpretGrounded=(input:AuthoredInput)=>Observable<GroundedOutcome>;

// Resolve only IDs from the exact request's selected knowledge. Membership is provenance,
// not proof of semantic relevance or entailment. Keep clause IDs separate from retrieval cues.
export const traceKnowledge=(selection:Selected,outcome:InterpretationOutcome):TraceResult=>{
  const byId=new Map(selection.entries.map(e=>[e.id,e]));
  const sent=new Set(selection.knowledge.map(e=>e.id));
  const citations:KnowledgeCitation[]=[];
  const issues:string[]=[];
  const add=(target:CitationTarget,ids:readonly string[],clauseIds:readonly string[])=>{
    for(const id of ids){
      const e=byId.get(id);
      if(!e||!sent.has(id)){issues.push('Knowledge reference not in selected request: '+id);continue;}
      citations.push({target:{...target},knowledgeId:id,source:{...e.source},support:e.support,clauseIds:[...clauseIds]});
    }
  };
  if(outcome.kind==='candidate')for(const e of outcome.evidence)add({kind:'node',nodeId:e.nodeId},e.knowledgeIds,e.clauseIds);
  if(outcome.kind==='unresolved')outcome.diagnostics.forEach((d,index)=>add({kind:'diagnostic',index},d.knowledgeIds,d.clauseIds));
  return issues.length?{kind:'invalid-evidence',issues}:{kind:'resolved',citations};
};

// Compose SO-04 before the existing SO-03 connection. The selection is recomputed per
// subscription from an immutable-in-practice snapshot; no network/retrieval runs eagerly.
export const createGroundedInterpreter=(interpret:Interpret,select:SelectKnowledge):InterpretGrounded=>input=>{
  const authored=snapshotInput({...input,knowledge:[]});
  return defer(()=>{
    const issues=inputIssues(authored);
    if(issues.length)return of<GroundedOutcome>({kind:'selection-rejected',issues});
    const selection=select(authored.clauses);
    if(selection.kind==='rejected')return of<GroundedOutcome>({kind:'selection-rejected',issues:selection.issues,selection});
    const request=snapshotInput({...authored,knowledge:selection.knowledge});
    return interpret(request).pipe(map((outcome):GroundedOutcome=>{
      const trace=traceKnowledge(selection,outcome);
      return trace.kind==='resolved'
        ?{kind:'interpreted',selection,outcome,citations:trace.citations}
        :{kind:'interpreted',selection,outcome:trace,citations:[]};
    }));
  });
};
