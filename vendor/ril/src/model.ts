import type { Intention, ArrayBinding, ProjectionBinding } from "./constructors.js";
import type { Workflow } from "./grammar.js";
import { vocabularySource } from "./vocabulary.js";

export const rimVersion = "0.2.0";
export type BindingKind = "array" | "projection";
export type BindingDeclaration = Readonly<{ ref: string; kind: BindingKind }>;
export type RimNode = Readonly<{ id: string; dependsOn: readonly string[]; intention: Intention }>;
export type RimModel = Readonly<{
  schemaVersion: typeof rimVersion;
  profile: "linear-workflow";
  rxjsVersion: typeof vocabularySource.targetRxjs;
  name: string;
  topology: "0 → 1";
  provenance: Readonly<{ authoring: string; vocabularyCommit: typeof vocabularySource.commit }>;
  nodes: readonly RimNode[];
  bindings: readonly BindingDeclaration[];
  outputNode: string;
}>;
export type RuntimeBinding = ArrayBinding<unknown> | ProjectionBinding<never, unknown>;
export type BindingEnvironment = readonly RuntimeBinding[];
export type ImportedRim = Readonly<{ origin: "imported"; model: RimModel; bindings: BindingEnvironment }>;
export type AuthoredRim<T> = Readonly<{
  origin: "typed-workflow";
  model: RimModel;
  bindings: BindingEnvironment;
  // Compile-time witness inherited from the authored workflow, never serialized.
  _outputType?: T;
}>;
export type RimOutput<R extends AuthoredRim<unknown>> = R extends AuthoredRim<infer T> ? T : never;

export const bindingFor = (i: Intention): BindingDeclaration | undefined => {
  switch (i.kind) {
    case "array-source": return { ref: i.parameterization.input.ref, kind: "array" };
    case "projection": return { ref: i.parameterization.fn.ref, kind: "projection" };
    case "take-prefix": return undefined;
  }
};

// Build an unvalidated portable draft. The public constructor validates it
// and resolves its environment before returning an AuthoredRim.
export const draftModel = (workflow: Workflow<unknown>): RimModel => {
  const declarations = new Map<string, BindingDeclaration>();
  const nodes = workflow.intentions.map((intention, index): RimNode => {
    const b = bindingFor(intention);
    if (b) {
      const previous = declarations.get(b.ref);
      if (previous && previous.kind !== b.kind) throw new TypeError(`Conflicting binding kind: ${b.ref}`);
      declarations.set(b.ref, b);
    }
    return { id: `n${index + 1}`, dependsOn: index === 0 ? [] : [`n${index}`], intention };
  });
  return {
    schemaVersion: rimVersion, profile: "linear-workflow", rxjsVersion: vocabularySource.targetRxjs,
    name: workflow.name, topology: "0 → 1",
    provenance: { authoring: "RIL/TypeScript", vocabularyCommit: vocabularySource.commit },
    nodes, bindings: [...declarations.values()], outputNode: `n${nodes.length}`
  };
};
