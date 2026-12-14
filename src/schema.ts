/** Deliberately bounded JSON Schema vocabulary for the pinned linear profile and wire v0.1. */
export type Schema = {
  $schema?: string; title?: string; description?: string; $defs?: Record<string, Schema>;
  $ref?: string; type?: 'object' | 'array' | 'string' | 'integer'; const?: string;
  enum?: readonly string[]; properties?: Record<string, Schema>; required?: readonly string[];
  additionalProperties?: false; items?: Schema; prefixItems?: readonly Schema[];
  oneOf?: readonly Schema[]; anyOf?: readonly Schema[]; minLength?: number; pattern?: string;
  minItems?: number; maxItems?: number; uniqueItems?: boolean; minimum?: number; maximum?: number;
};
const supported = new Set(['$schema','title','description','$defs','$ref','type','const','enum','properties','required','additionalProperties','items','prefixItems','oneOf','anyOf','minLength','pattern','minItems','maxItems','uniqueItems','minimum','maximum']);
export const object = (properties: Record<string, Schema>): Schema => ({type:'object', properties, required:Object.keys(properties), additionalProperties:false});
const string: Schema = {type:'string'};
const array = (items: Schema): Schema => ({type:'array', items});
const enumeration = (...values: string[]): Schema => ({type:'string', enum:values});
const resolveRef = (root: Schema, value: string): Schema => {
  const match = /^#\/\$defs\/([A-Za-z][A-Za-z0-9]*)$/.exec(value);
  if (!match || !root.$defs || !Object.hasOwn(root.$defs, match[1])) throw new Error(`Unsupported reference: ${value}`);
  return root.$defs[match[1]];
};
export const assertVocabulary = (root: Schema): void => {
  const visit = (s: Schema): void => {
    for (const k of Object.keys(s)) if (!supported.has(k)) throw new Error(`Unsupported schema keyword: ${k}`);
    if (s.type && !['object','array','string','integer'].includes(s.type)) throw new Error(`Unsupported type: ${s.type}`);
    if (s.$ref) resolveRef(root,s.$ref);
    if (s.pattern) new RegExp(s.pattern,'u');
    for (const child of [...Object.values(s.properties ?? {}), ...Object.values(s.$defs ?? {}), ...(s.oneOf ?? []), ...(s.anyOf ?? []), ...(s.prefixItems ?? []), ...(s.items ? [s.items] : [])]) visit(child);
  };
  visit(root);
};
/** Derive the conservative provider subset. Local canonical checks restore omitted restrictions. */
const adapt = (s: Schema): Schema => {
  if (s.$ref) return {$ref:s.$ref};
  if (s.const !== undefined) return enumeration(s.const);
  if (s.enum) return enumeration(...s.enum);
  // The pinned profile's oneOf alternatives are disjoint by intention.kind.
  if (s.oneOf) return {anyOf:s.oneOf.map(adapt)};
  if (s.type === 'object') return object(Object.fromEntries(Object.entries(s.properties ?? {}).map(([k,v])=>[k,adapt(v)])));
  if (s.type === 'array') {
    if (s.prefixItems) throw new Error('Tuple requires explicit source/transformations mapping');
    return array(s.items ? adapt(s.items) : string);
  }
  if (s.type === 'integer' || s.type === 'string') return {type:s.type};
  throw new Error('Unsupported canonical schema shape');
};
export const deriveWireSchema = (canonical: Schema): Schema => {
  assertVocabulary(canonical);
  const p = canonical.properties;
  if (p?.schemaVersion.const !== '0.2.0' || p.profile.const !== 'linear-workflow' || p.nodes.prefixItems?.length !== 1 || p.nodes.prefixItems[0].$ref !== '#/$defs/sourceNode' || p.nodes.items?.$ref !== '#/$defs/transformationNode' || !canonical.$defs) throw new Error('Unsupported canonical profile');
  const workflow = object({name:adapt(p.name), source:adapt(p.nodes.prefixItems[0]), transformations:array(adapt(p.nodes.items)), bindings:adapt(p.bindings), outputNode:adapt(p.outputNode)});
  const evidence = object({nodeId:string, status:enumeration('specified','inferred'), clauseIds:array(string), knowledgeIds:array(string)});
  const diagnostic = object({code:enumeration('missing','ambiguous','conflict','unsupported'), message:string, clauseIds:array(string), knowledgeIds:array(string)});
  return {...object({wireVersion:enumeration('0.1.0'), result:{anyOf:[object({kind:enumeration('candidate'), workflow, evidence:array(evidence)}),object({kind:enumeration('unresolved'), diagnostics:array(diagnostic)})]}}), $defs:Object.fromEntries(Object.entries(canonical.$defs).map(([k,v])=>[k,adapt(v)]))};
};
const wireKeys = new Set(['type','enum','properties','required','additionalProperties','items','anyOf','$defs','$ref']);
export const strictWireIssues = (root: Schema): string[] => {
  const issues: string[] = [];
  if (root.type !== 'object' || root.anyOf) issues.push('root must be object, not union');
  const visit = (s: Schema, path: string): void => {
    for (const k of Object.keys(s)) if (!wireKeys.has(k)) issues.push(`${path}: disallowed ${k}`);
    if (s.type === 'object') {
      const keys = Object.keys(s.properties ?? {}), required = s.required ?? [];
      if (s.additionalProperties !== false || keys.length !== required.length || !keys.every(k=>required.includes(k))) issues.push(`${path}: closed object/all fields required`);
    }
    if (s.type === 'array' && !s.items) issues.push(`${path}: array lacks items`);
    if (s.$ref) { try {resolveRef(root,s.$ref);} catch {issues.push(`${path}: invalid ref`);} }
    for (const [k,v] of Object.entries(s.properties ?? {})) visit(v,`${path}.${k}`);
    for (const [k,v] of Object.entries(s.$defs ?? {})) visit(v,`${path}.$defs.${k}`);
    if (s.items) visit(s.items,`${path}.items`);
    s.anyOf?.forEach((v,i)=>visit(v,`${path}.anyOf[${i}]`));
  };
  visit(root,'$'); return issues;
};
const record = (x: unknown): x is Record<string,unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const stable = (x: unknown): string => Array.isArray(x) ? `[${x.map(stable).join(',')}]` : record(x) ? `{${Object.keys(x).sort().map(k=>`${JSON.stringify(k)}:${stable(x[k])}`).join(',')}}` : JSON.stringify(x) ?? 'undefined';
/** Local subset validator, not a general-purpose JSON Schema implementation. Input is JSON data, schema is trusted. */
export const schemaIssues = (root: Schema, value: unknown): string[] => {
  assertVocabulary(root);
  const visit = (s: Schema, x: unknown, path: string): string[] => {
    const issue = (message: string) => [`${path}: ${message}`];
    if (s.$ref) return visit(resolveRef(root,s.$ref),x,path);
    if (s.const !== undefined && x !== s.const) return issue('constant mismatch');
    if (s.enum && !s.enum.some(v=>v===x)) return issue('enum mismatch');
    const alternatives = s.oneOf ?? s.anyOf;
    if (alternatives) {
      const matches = alternatives.filter(v=>visit(v,x,path).length===0).length;
      if (s.oneOf ? matches!==1 : matches===0) return issue('union mismatch');
    }
    if (s.type === 'object') {
      if (!record(x)) return issue('expected object');
      const p = s.properties ?? {}, keys = Object.keys(x);
      const errors = (s.required ?? []).filter(k=>!Object.hasOwn(x,k)).map(k=>`${path}.${k}: missing required property`);
      if (s.additionalProperties===false) errors.push(...keys.filter(k=>!Object.hasOwn(p,k)).map(k=>`${path}.${k}: unexpected property`));
      for (const k of keys) if (Object.hasOwn(p,k)) errors.push(...visit(p[k],x[k],`${path}.${k}`));
      return errors;
    }
    if (s.type === 'array') {
      if (!Array.isArray(x)) return issue('expected array');
      const errors: string[] = [];
      if (s.minItems!==undefined && x.length<s.minItems) errors.push(...issue('too few items'));
      if (s.maxItems!==undefined && x.length>s.maxItems) errors.push(...issue('too many items'));
      if (s.uniqueItems && new Set(x.map(stable)).size!==x.length) errors.push(...issue('duplicate items'));
      x.forEach((v,i)=>{const child=s.prefixItems?.[i] ?? s.items;if(child) errors.push(...visit(child,v,`${path}[${i}]`));});
      return errors;
    }
    if (s.type === 'string') {
      if (typeof x!=='string') return issue('expected string');
      if (s.minLength!==undefined && [...x].length<s.minLength) return issue('string too short');
      if (s.pattern && !new RegExp(s.pattern,'u').test(x)) return issue('pattern mismatch');
    }
    if (s.type === 'integer') {
      if (typeof x!=='number' || !Number.isInteger(x)) return issue('expected integer');
      if ((s.minimum!==undefined && x<s.minimum) || (s.maximum!==undefined && x>s.maximum)) return issue('integer out of range');
    }
    return [];
  };
  return visit(root,value,'$');
};
