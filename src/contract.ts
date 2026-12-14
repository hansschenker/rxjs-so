import {deriveWireSchema, schemaIssues, strictWireIssues, type Schema} from './schema.ts';
export type Binding = {ref:string; kind:'array'|'projection'};
type Ref = {kind:'binding'; ref:string};
type Source = {kind:'array-source'; topology:'Production'; cardinality:'0 → 1'; boundaryPolicy:'source.adapt'; parameterization:{input:Ref}};
type Projection = {kind:'projection'; topology:'Transformation'; cardinality:'1 → 1'; family:'VAL'; strategy:'VAL.Project'; parameterization:{fn:Ref}};
type Take = {kind:'take-prefix'; topology:'Transformation'; cardinality:'1 → 1'; family:'LIF'; strategy:'LIF.Take'; position:'head'; parameterization:{n:number}};
export type Node = {id:string; dependsOn:string[]; intention:Source|Projection|Take};
type WireWorkflow = {name:string; source:Node; transformations:Node[]; bindings:Binding[]; outputNode:string};
export type Evidence = {nodeId:string; status:'specified'|'inferred'; clauseIds:string[]; knowledgeIds:string[]};
export type Diagnostic = {code:'missing'|'ambiguous'|'conflict'|'unsupported'; message:string; clauseIds:string[]; knowledgeIds:string[]};
export type Wire = {wireVersion:'0.1.0'; result:{kind:'candidate'; workflow:WireWorkflow; evidence:Evidence[]}|{kind:'unresolved'; diagnostics:Diagnostic[]}};
export type RimCandidate = {schemaVersion:'0.2.0'; profile:'linear-workflow'; rxjsVersion:'7.8.2'; name:string; topology:'0 → 1'; provenance:{authoring:string; vocabularyCommit:string}; nodes:Node[]; bindings:Binding[]; outputNode:string};
/** Trusted, application-supplied context. Binding declarations do not contain values or functions. */
export type Context = {workflowName:string; clauseIds:readonly string[]; knowledgeIds:readonly string[]; bindings:readonly Binding[]};
export type ProviderFailure = {kind:'refusal'|'incomplete'|'schema-error'|'transport-error'|'provider-error'; message:string};
export type ProviderResult = {kind:'completed'; text:string}|ProviderFailure;
type Rejected = {kind:'invalid-context'|'invalid-wire'|'invalid-canonical'|'invalid-evidence'; issues:string[]};
export type InterpretationOutcome = ProviderFailure|Rejected|{kind:'unresolved'; diagnostics:Diagnostic[]}|{kind:'candidate'; model:RimCandidate; evidence:Evidence[]};
const nonempty = (s: unknown): s is string => typeof s==='string' && s.length>0 && s.trim()===s;
const uniqueNames = (xs: readonly unknown[]): boolean => xs.every(nonempty) && new Set(xs).size===xs.length;
const validContext = (c: Context): boolean => nonempty(c.workflowName) && c.clauseIds.length>0 && uniqueNames(c.clauseIds) && uniqueNames(c.knowledgeIds) && uniqueNames(c.bindings.map(b=>b.ref)) && c.bindings.every(b=>b.kind==='array'||b.kind==='projection');
const rejected = (kind: Rejected['kind'], ...issues: string[]): Rejected => ({kind,issues});
const referenceIssues = (e: {clauseIds:string[]; knowledgeIds:string[]}, c: Context, requireClause: boolean): string[] => {
  const issues: string[] = [];
  if (!uniqueNames(e.clauseIds) || (requireClause && !e.clauseIds.length) || !e.clauseIds.every(id=>c.clauseIds.includes(id))) issues.push('missing, duplicate or unknown clause reference');
  if (!uniqueNames(e.knowledgeIds) || !e.knowledgeIds.every(id=>c.knowledgeIds.includes(id))) issues.push('duplicate or unknown knowledge reference');
  return issues;
};
/** Cross-record invariants from the canonical RIL validator; does not resolve or invoke runtime values. */
export const relationshipIssues = (model: RimCandidate, context: Context): string[] => {
  const issues: string[] = [], required = new Map<string,Binding['kind']>();
  if (model.name!==context.workflowName || !nonempty(model.name)) issues.push('workflow name mismatch');
  if (!uniqueNames(model.nodes.map(n=>n.id))) issues.push('invalid or duplicate node ID');
  if (!uniqueNames(model.bindings.map(b=>b.ref))) issues.push('invalid or duplicate binding declaration');
  model.nodes.forEach((node,i)=>{
    const intent=node.intention;
    if ((i===0)!==(intent.kind==='array-source')) issues.push('exactly one source first');
    if (i===0 ? node.dependsOn.length!==0 : node.dependsOn.length!==1 || node.dependsOn[0]!==model.nodes[i-1].id) issues.push(`invalid dependency: ${node.id}`);
    if (intent.kind==='take-prefix') {if (!Number.isSafeInteger(intent.parameterization.n)||intent.parameterization.n<0) issues.push('invalid prefix count');return;}
    const ref=intent.kind==='array-source'?intent.parameterization.input.ref:intent.parameterization.fn.ref;
    const kind=intent.kind==='array-source'?'array':'projection';
    if (!nonempty(ref)|| (required.has(ref)&&required.get(ref)!==kind)) issues.push(`invalid/conflicting binding use: ${ref}`);
    required.set(ref,kind);
  });
  if (!model.nodes.length||model.outputNode!==model.nodes.at(-1)?.id) issues.push('output must be last node');
  if (required.size!==model.bindings.length) issues.push('missing or surplus binding declarations');
  for (const b of model.bindings) {
    if (required.get(b.ref)!==b.kind) issues.push(`unused or wrong-kind binding: ${b.ref}`);
    if (!context.bindings.some(x=>x.ref===b.ref&&x.kind===b.kind)) issues.push(`unknown or wrong-kind context binding: ${b.ref}`);
  }
  return issues;
};
const evidenceIssues = (evidence: Evidence[], model: RimCandidate, context: Context): string[] => {
  const issues: string[] = [];
  if (!uniqueNames(evidence.map(e=>e.nodeId)) || evidence.length!==model.nodes.length || !model.nodes.every(n=>evidence.some(e=>e.nodeId===n.id))) issues.push('exactly one evidence record per node required');
  for (const e of evidence) {
    issues.push(...referenceIssues(e,context,true));
    if(e.status==='inferred'&&!e.knowledgeIds.length) issues.push('inferred decision requires a supplied knowledge reference');
  }
  if (!context.clauseIds.every(id=>evidence.some(e=>e.clauseIds.includes(id)))) issues.push('unreferenced authored clause; review required');
  return issues;
};
/** Input schema is the checked-in, hash-pinned canonical profile, never model-supplied. */
export const createContract = (canonical: Schema) => {
  const wireSchema=deriveWireSchema(canonical);
  const schemaProblems=strictWireIssues(wireSchema);
  if (schemaProblems.length) throw new Error(schemaProblems.join('; '));
  const vocabularyCommit=canonical.properties?.provenance.properties?.vocabularyCommit.const;
  if (!vocabularyCommit) throw new Error('Canonical vocabulary pin missing');
  const decode = (provider: ProviderResult, context: Context): InterpretationOutcome => {
    // The provider adapter owns classification. No candidate is decoded from refusal/error/incomplete responses.
    if (provider.kind!=='completed') return provider;
    if (!validContext(context)) return rejected('invalid-context','invalid application context');
    let raw: unknown;
    try {raw=JSON.parse(provider.text);} catch {return rejected('invalid-wire','invalid JSON');}
    const wireProblems=schemaIssues(wireSchema,raw);
    if (wireProblems.length) return rejected('invalid-wire',...wireProblems);
    // Narrowing is justified only after checking the derived closed, discriminated wire schema.
    const result=(raw as Wire).result;
    if (result.kind==='unresolved') {
      const problems=result.diagnostics.flatMap(d=>[...referenceIssues(d,context,false),...(!nonempty(d.message)?['empty or untrimmed diagnostic']:[])]);
      return !result.diagnostics.length||problems.length ? rejected('invalid-evidence',...(!result.diagnostics.length?['unresolved requires diagnostics']:problems)) : {kind:'unresolved',diagnostics:result.diagnostics};
    }
    const w=result.workflow;
    const model: RimCandidate={schemaVersion:'0.2.0',profile:'linear-workflow',rxjsVersion:'7.8.2',name:w.name,topology:'0 → 1',provenance:{authoring:'SO/wire-v0.1.0',vocabularyCommit},nodes:[w.source,...w.transformations],bindings:w.bindings,outputNode:w.outputNode};
    const canonicalProblems=schemaIssues(canonical,model);
    if (canonicalProblems.length) return rejected('invalid-canonical',...canonicalProblems);
    const relations=relationshipIssues(model,context);
    if (relations.length) return rejected('invalid-canonical',...relations);
    const evidence=evidenceIssues(result.evidence,model,context);
    if (evidence.length) return rejected('invalid-evidence',...evidence);
    // This is a candidate only. Evidence IDs are checked for existence, not truth or entailment.
    return {kind:'candidate',model,evidence:result.evidence};
  };
  return {wireSchema,decode};
};
