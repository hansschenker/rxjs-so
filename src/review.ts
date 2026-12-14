import type { AuthoredInput } from './grounded.ts';
import { inputIssues, snapshotInput } from './provider.ts';

export type Choice =
  | Readonly<{kind:'source'|'project';ref:string}>
  | Readonly<{kind:'take';count:number}>
  | Readonly<{kind:'unsupported';feature:string}>;
export type Claim=Readonly<{clauseIds:readonly string[];choices:readonly Choice[]}>;
export type Slot=Readonly<{id:string;claims:readonly Claim[]}>;
export type Approval=Readonly<{id:string;slotId:string;choice:Choice;approvedBy:string;reason:string}>;
export type Review=Readonly<{
  reviewVersion:'0.1.0';profile:'linear-workflow';vocabularyCommit:string;reviewId:string;reviewer:string;
  input:AuthoredInput;slots:readonly Slot[];approvals:readonly Approval[];
}>;
export type DiagnosticCode='review-required'|'invalid-review'|'missing'|'ambiguous'|'conflict'|'unsupported'|'ungrounded'|'mismatch'|'invalid-candidate'|'provider-failure'|'selection-rejected';
export type ResolutionDiagnostic=Readonly<{code:DiagnosticCode;origin:'review'|'candidate'|'provider'|'selection';message:string;clauseIds:readonly string[];slotId?:string;nodeId?:string;knowledgeIds?:readonly string[];outcomeKind?:string;alternatives?:readonly Choice[];details?:readonly string[]}>;
export type ResolvedSlot=Readonly<{slotId:string;choice:Exclude<Choice,{kind:'unsupported'}>;clauseIds:readonly string[];claims:readonly Claim[];approval:Approval|null}>;
type Parsed={kind:'review';review:Review}|{kind:'blocked';diagnostics:ResolutionDiagnostic[]};
type SlotResult={kind:'ready';slots:ResolvedSlot[]}|{kind:'blocked';diagnostics:ResolutionDiagnostic[]};
const isRecord=(x:unknown):x is Record<string,unknown>=>typeof x==='object'&&x!==null&&!Array.isArray(x);
const exact=(x:unknown,keys:readonly string[]):x is Record<string,unknown>=>isRecord(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const name=(x:unknown):x is string=>typeof x==='string'&&x.length>0&&x.trim()===x;
const unique=(xs:readonly string[])=>new Set(xs).size===xs.length;
const ids=(x:unknown):x is string[]=>Array.isArray(x)&&x.length>0&&x.every(name)&&unique(x);
const hash=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{40}$/.test(x);
export const canonicalJson=(x:unknown):string=>{
  if(Array.isArray(x))return '['+x.map(canonicalJson).join(',')+']';
  if(isRecord(x))return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonicalJson(x[k])).join(',')+'}';
  return JSON.stringify(x)??'undefined';
};
export const sameJson=(a:unknown,b:unknown)=>canonicalJson(a)===canonicalJson(b);
export const deepFreeze=<T>(x:T):T=>{
  if(x!==null&&typeof x==='object'&&!Object.isFrozen(x)){
    for(const child of Object.values(x))deepFreeze(child);
    Object.freeze(x);
  }
  return x;
};
export const authoredSnapshot=(input:AuthoredInput):AuthoredInput=>{
  const s=snapshotInput({...input,knowledge:[]});
  return {workflowName:s.workflowName,clauses:s.clauses,bindings:s.bindings};
};
export const diagnostic=(code:DiagnosticCode,origin:ResolutionDiagnostic['origin'],message:string,clauseIds:readonly string[]=[],extra:Partial<Pick<ResolutionDiagnostic,'slotId'|'nodeId'|'knowledgeIds'|'outcomeKind'|'alternatives'|'details'>>={}):ResolutionDiagnostic=>({code,origin,message,clauseIds:[...clauseIds],...extra});
const blocked=(message:string):Parsed=>({kind:'blocked',diagnostics:[diagnostic('invalid-review','review',message)]});
const parseChoice=(x:unknown):Choice|null=>{
  if(!isRecord(x))return null;
  if((x.kind==='source'||x.kind==='project')&&exact(x,['kind','ref'])&&name(x.ref))return {kind:x.kind as 'source'|'project',ref:x.ref};
  if(x.kind==='take'&&exact(x,['kind','count'])&&typeof x.count==='number'&&Number.isFinite(x.count))return {kind:'take',count:x.count===0?0:x.count};
  if(x.kind==='unsupported'&&exact(x,['kind','feature'])&&name(x.feature))return {kind:'unsupported',feature:x.feature};
  return null;
};

// The review is supplied by a trusted application/reviewer independently of provider JSON.
// Its shape and scope are checked here; identity/authentication is an external responsibility.
export const parseReview=(raw:unknown,input:AuthoredInput,vocabularyCommit:string):Parsed=>{
  if(raw===null||raw===undefined)return {kind:'blocked',diagnostics:[diagnostic('review-required','review','Independent reviewed requirements are required before construction eligibility')]};
  if(!exact(raw,['reviewVersion','profile','vocabularyCommit','reviewId','reviewer','input','slots','approvals'])||raw.reviewVersion!=='0.1.0'||raw.profile!=='linear-workflow'||!hash(vocabularyCommit)||raw.vocabularyCommit!==vocabularyCommit||!name(raw.reviewId)||!name(raw.reviewer)||!Array.isArray(raw.slots)||!raw.slots.length||!Array.isArray(raw.approvals))return blocked('Invalid review envelope or profile/vocabulary pin');
  if(inputIssues({...input,knowledge:[]}).length)return blocked('Invalid authored input');
  if(!sameJson(raw.input,authoredSnapshot(input)))return blocked('Review does not cover the exact authored clauses, order, workflow name and binding declarations');
  const authoredIds=input.clauses.map(c=>c.id);
  const slots:Slot[]=[];
  for(const s of raw.slots){
    if(!exact(s,['id','claims'])||!name(s.id)||slots.some(x=>x.id===s.id)||!Array.isArray(s.claims)||!s.claims.length)return blocked('Invalid or duplicate ordered slot');
    const claims:Claim[]=[];
    for(const c of s.claims){
      if(!exact(c,['clauseIds','choices'])||!ids(c.clauseIds)||!c.clauseIds.every(id=>authoredIds.includes(id))||!Array.isArray(c.choices))return blocked('Invalid claim or unknown authored clause');
      const choices:Choice[]=[];
      for(const x of c.choices){
        const choice=parseChoice(x);
        if(!choice||choices.some(y=>sameJson(y,choice)))return blocked('Invalid or duplicate claim alternative');
        choices.push(choice);
      }
      claims.push({clauseIds:[...c.clauseIds],choices});
    }
    slots.push({id:s.id,claims});
  }
  const approvals:Approval[]=[];
  for(const a of raw.approvals){
    if(!exact(a,['id','slotId','choice','approvedBy','reason'])||!name(a.id)||!name(a.slotId)||!name(a.approvedBy)||!name(a.reason)||!slots.some(s=>s.id===a.slotId)||approvals.some(x=>x.id===a.id||x.slotId===a.slotId))return blocked('Invalid, duplicate or unknown-slot approval');
    const choice=parseChoice(a.choice);
    if(!choice)return blocked('Invalid approved choice');
    approvals.push({id:a.id,slotId:a.slotId,choice,approvedBy:a.approvedBy,reason:a.reason});
  }
  const review:Review={reviewVersion:'0.1.0',profile:'linear-workflow',vocabularyCommit,reviewId:raw.reviewId,reviewer:raw.reviewer,input:authoredSnapshot(input),slots,approvals};
  return {kind:'review',review:deepFreeze(review)};
};

// Alternatives within a claim are OR; constraints from separate claims on one slot are AND.
// Empty alternatives mean a required decision is unspecified, not an unconstrained default.
export const resolveSlots=(review:Review):SlotResult=>{
  const diagnostics:ResolutionDiagnostic[]=[],slots:ResolvedSlot[]=[];
  const covered=new Set(review.slots.flatMap(s=>s.claims.flatMap(c=>c.clauseIds)));
  const missingClauses=review.input.clauses.map(c=>c.id).filter(id=>!covered.has(id));
  if(missingClauses.length)diagnostics.push(diagnostic('ungrounded','review','Authored clauses are not covered by reviewed decisions',missingClauses));
  for(const [index,s] of review.slots.entries()){
    const clauseIds=[...new Set(s.claims.flatMap(c=>c.clauseIds))];
    const extra={slotId:s.id};
    const known=s.claims.filter(c=>c.choices.length>0);
    const allowed=known.length?known[0].choices.filter(choice=>known.every(c=>c.choices.some(x=>sameJson(choice,x)))):[];
    const approval=review.approvals.find(a=>a.slotId===s.id)??null;
    if(known.length>0&&!allowed.length){
      diagnostics.push(diagnostic('conflict','review','Reviewed assertions on the same required decision have no common alternative',clauseIds,extra));continue;
    }
    const missing=s.claims.some(c=>!c.choices.length);
    const ambiguous=allowed.length>1;
    if(approval&&!missing&&!ambiguous){
      diagnostics.push(diagnostic('invalid-review','review','Approval cannot override or replace an already determined requirement',clauseIds,extra));continue;
    }
    if(approval&&known.length&&!allowed.some(x=>sameJson(x,approval.choice))){
      diagnostics.push(diagnostic('conflict','review','Approved choice is inconsistent with the reviewed alternatives',clauseIds,extra));continue;
    }
    if((missing||ambiguous)&&!approval){
      diagnostics.push(diagnostic(missing?'missing':'ambiguous','review',missing?'Required decision is unspecified; clarify or explicitly approve a choice':'Several reviewed alternatives remain; choose explicitly',clauseIds,{...extra,alternatives:allowed}));continue;
    }
    const choice=approval?.choice??allowed[0];
    if(!choice){diagnostics.push(diagnostic('missing','review','No required decision',clauseIds,extra));continue;}
    if(choice.kind==='unsupported'||(choice.kind==='take'&&(!Number.isSafeInteger(choice.count)||choice.count<0))){
      diagnostics.push(diagnostic('unsupported','review','Required behavior or count is outside the pinned linear-workflow profile',clauseIds,{...extra,alternatives:[choice]}));continue;
    }
    if((index===0)!==(choice.kind==='source')){
      diagnostics.push(diagnostic('unsupported','review','The profile requires exactly one source as the first stage',clauseIds,extra));continue;
    }
    if(choice.kind!=='take'&&!review.input.bindings.some(b=>b.ref===choice.ref&&b.kind===(choice.kind==='source'?'array':'projection'))){
      diagnostics.push(diagnostic('missing','review','Required symbolic binding is absent or has the wrong role',clauseIds,extra));continue;
    }
    slots.push({slotId:s.id,choice,clauseIds,claims:s.claims,approval});
  }
  return diagnostics.length?{kind:'blocked',diagnostics}:{kind:'ready',slots};
};
