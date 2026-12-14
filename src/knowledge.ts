import type { Clause } from './provider.ts';

export type Provenance = Readonly<{repository:string; revision:string; path:string; blob:string; locator:string}>;
export type KnowledgeKind = 'rim'|'cf'|'vocabulary'|'rku';
export type Support = 'baseline'|'supported'|'contrast-only';
export type KnowledgeEntry = Readonly<{id:string; kind:KnowledgeKind; support:Support; cues:readonly string[]; text:string; source:Provenance}>;
export type KnowledgeCatalog = Readonly<{schemaVersion:'0.1.0'; rxjsVersion:'7.8.2'; profile:'linear-workflow'; vocabularyCommit:string; entries:readonly KnowledgeEntry[]}>;
export type Limits = Readonly<{maxRecords:number; maxBytes:number}>;
export type Match = Readonly<{clauseId:string; cues:readonly string[]}>;
export type SelectedEntry = Readonly<{id:string; kind:KnowledgeKind; support:Support; source:Provenance; matches:readonly Match[]}>;
export type Selected = Readonly<{
  kind:'selected'; policy:'bounded-lexical-v0.1.0'; vocabularyCommit:string;
  entries:readonly SelectedEntry[]; knowledge:readonly Clause[];
  unmatchedClauseIds:readonly string[]; serializedBytes:number; limits:Limits;
}>;
export type SelectionFailure = Readonly<{kind:'rejected'; reason:'invalid-clauses'|'budget-exceeded'; issues:readonly string[]; requiredRecords?:number; requiredBytes?:number}>;
export type Selection = Selected|SelectionFailure;
export type SelectKnowledge = (clauses:readonly Clause[])=>Selection;

const nonempty = (x:unknown):x is string => typeof x==='string' && x.length>0 && x.trim()===x;
const record = (x:unknown):x is Record<string,unknown> => typeof x==='object' && x!==null && !Array.isArray(x);
const sha = (x:unknown):x is string => typeof x==='string' && /^[0-9a-f]{40}$/.test(x);
const kinds = new Set<unknown>(['rim','cf','vocabulary','rku']);
const supports = new Set<unknown>(['baseline','supported','contrast-only']);
const normalize = (x:string)=>x.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const contains = (text:string,cue:string)=>(' '+text+' ').includes(' '+normalize(cue)+' ');
const fail = (message:string):never=>{throw new TypeError(message);};

// The generated catalog is application-owned data, not provider/user-supplied.
// Validate its shape and identity at the boundary; pinned bytes are verified separately.
export const parseCatalog = (raw:unknown, expectedVocabularyCommit:string):KnowledgeCatalog => {
  if (!record(raw) || raw.schemaVersion!=='0.1.0' || raw.rxjsVersion!=='7.8.2' || raw.profile!=='linear-workflow' || !sha(expectedVocabularyCommit) || raw.vocabularyCommit!==expectedVocabularyCommit || !Array.isArray(raw.entries)) return fail('Unsupported knowledge catalog or vocabulary revision');
  const ids=new Set<string>();
  const entries:KnowledgeEntry[]=raw.entries.map((e:unknown)=>{
    if (!record(e) || !nonempty(e.id) || !kinds.has(e.kind) || !supports.has(e.support) || !nonempty(e.text) || !Array.isArray(e.cues) || !e.cues.every(c=>nonempty(c)&&normalize(c).length>0) || !record(e.source)) return fail('Invalid knowledge entry');
    const s=e.source;
    if (!nonempty(s.repository) || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(s.repository) || !sha(s.revision) || !sha(s.blob) || !nonempty(s.path) || s.path.startsWith('/') || s.path.split('/').includes('..') || !nonempty(s.locator)) return fail('Invalid knowledge source');
    if (e.id!==e.kind+':'+s.locator+'@'+s.revision || ids.has(e.id)) return fail('Duplicate or inconsistent knowledge identity');
    if (e.kind==='vocabulary' && s.revision!==expectedVocabularyCommit) return fail('Vocabulary source revision mismatch');
    if ((e.support==='baseline')!==(e.cues.length===0)) return fail('Baseline/cue mismatch');
    if (new Set(e.cues.map(normalize)).size!==e.cues.length) return fail('Duplicate normalized cue');
    ids.add(e.id);
    return {id:e.id,kind:e.kind as KnowledgeKind,support:e.support as Support,text:e.text,cues:[...e.cues],source:{repository:s.repository,revision:s.revision,path:s.path,blob:s.blob,locator:s.locator}};
  });
  if (!entries.some(e=>e.kind==='rim'&&e.support==='baseline') || !entries.some(e=>e.kind==='cf'&&e.support==='baseline')) return fail('Required baseline knowledge missing');
  return {schemaVersion:'0.1.0',rxjsVersion:'7.8.2',profile:'linear-workflow',vocabularyCommit:expectedVocabularyCommit,entries};
};
const validLimits = (x:Limits)=>Number.isSafeInteger(x.maxRecords)&&x.maxRecords>0&&Number.isSafeInteger(x.maxBytes)&&x.maxBytes>0;
const validClauses = (xs:readonly Clause[])=>xs.length>0&&xs.every(c=>nonempty(c.id)&&nonempty(c.text))&&new Set(xs.map(c=>c.id)).size===xs.length;
export const defaultLimits:Limits=Object.freeze({maxRecords:12,maxBytes:20_000});

// Retrieval policy: include baseline; then exact normalized whole-phrase cues in catalog order.
// No ranking, no inferred domain function/count, no silently dropped match on budget exhaustion.
export const createKnowledgeSelector = (raw:unknown, expectedVocabularyCommit:string, limits:Limits=defaultLimits):SelectKnowledge => {
  const catalog=parseCatalog(raw,expectedVocabularyCommit);
  const cap={maxRecords:limits.maxRecords,maxBytes:limits.maxBytes};
  if (!validLimits(cap)) return fail('Positive safe integer knowledge limits required');
  return clauses=>{
    if (!validClauses(clauses)) return {kind:'rejected',reason:'invalid-clauses',issues:['Expected unique nonempty authored clause IDs and text']};
    const normalized=clauses.map(c=>({id:c.id,text:normalize(c.text)}));
    const hits=catalog.entries.map(entry=>({
      entry,
      matches:normalized.map(c=>({clauseId:c.id,cues:entry.cues.filter(cue=>contains(c.text,cue))})).filter(m=>m.cues.length>0),
    })).filter(x=>x.entry.support==='baseline'||x.matches.length>0);
    const knowledge=hits.map(({entry})=>({id:entry.id,text:entry.text}));
    const serializedBytes=new TextEncoder().encode(JSON.stringify(knowledge)).length;
    if (knowledge.length>cap.maxRecords||serializedBytes>cap.maxBytes) return {kind:'rejected',reason:'budget-exceeded',issues:['Relevant knowledge exceeds explicit budget; refine scope or explicitly increase limits'],requiredRecords:knowledge.length,requiredBytes:serializedBytes};
    const matched=new Set(hits.flatMap(x=>x.matches.map(m=>m.clauseId)));
    return {kind:'selected',policy:'bounded-lexical-v0.1.0',vocabularyCommit:catalog.vocabularyCommit,
      entries:hits.map(({entry,matches})=>({id:entry.id,kind:entry.kind,support:entry.support,source:{...entry.source},matches})),
      knowledge,unmatchedClauseIds:clauses.filter(c=>!matched.has(c.id)).map(c=>c.id),serializedBytes,limits:{...cap}};
  };
};
