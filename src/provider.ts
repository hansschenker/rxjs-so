import type { Binding, Context, ProviderResult } from './contract.ts';
import type { Schema } from './schema.ts';

export type Clause = Readonly<{id: string; text: string}>;
export type InterpretationInput = Readonly<{
  workflowName: string;
  clauses: readonly Clause[];
  bindings: readonly Readonly<Binding>[];
  knowledge: readonly Clause[];
}>;
export type ProviderRequest = Readonly<{input: InterpretationInput; wireSchema: Schema}>;
export type Provider = (request: ProviderRequest, signal: AbortSignal) => Promise<ProviderResult>;

const nonempty = (value: string) => typeof value === 'string' && value.length > 0 && value.trim() === value;
const unique = (ids: readonly string[]) => ids.every(nonempty) && new Set(ids).size === ids.length;

// Copy only the declared metadata, not runtime domain values or arbitrary properties.
export const snapshotInput = (input: InterpretationInput): InterpretationInput => ({
  workflowName: input.workflowName,
  clauses: input.clauses.map(({id, text}) => ({id, text})),
  bindings: input.bindings.map(({ref, kind}) => ({ref, kind})),
  knowledge: input.knowledge.map(({id, text}) => ({id, text})),
});
export const inputIssues = (input: InterpretationInput): string[] => {
  const issues: string[] = [];
  if (!nonempty(input.workflowName)) issues.push('invalid workflow name');
  if (!input.clauses.length || !unique(input.clauses.map(c => c.id)) || !input.clauses.every(c => nonempty(c.text))) issues.push('invalid authored clauses');
  if (!unique(input.knowledge.map(k => k.id)) || !input.knowledge.every(k => nonempty(k.text))) issues.push('invalid knowledge records');
  if (!unique(input.bindings.map(b => b.ref)) || !input.bindings.every(b => b.kind === 'array' || b.kind === 'projection')) issues.push('invalid binding declarations');
  return issues;
};
export const toContext = (input: InterpretationInput): Context => ({
  workflowName: input.workflowName,
  clauseIds: input.clauses.map(c => c.id),
  knowledgeIds: input.knowledge.map(k => k.id),
  bindings: input.bindings.map(b => ({...b})),
});
