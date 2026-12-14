import type { FamilyStrategy, TopologyName } from "./vocabulary.js";

export type BindingRef = Readonly<{ kind: "binding"; ref: string }>;
export type ArrayIntention = Readonly<{
  kind: "array-source";
  topology: Extract<TopologyName, "Production">;
  cardinality: "0 → 1";
  boundaryPolicy: "source.adapt";
  parameterization: Readonly<{ input: BindingRef }>;
}>;
export type ProjectionIntention = Readonly<{
  kind: "projection";
  topology: Extract<TopologyName, "Transformation">;
  cardinality: "1 → 1";
  parameterization: Readonly<{ fn: BindingRef }>;
}> & Extract<FamilyStrategy, { strategy: "VAL.Project" }>;
export type TakeIntention = Readonly<{
  kind: "take-prefix";
  topology: Extract<TopologyName, "Transformation">;
  cardinality: "1 → 1";
  position: "head";
  parameterization: Readonly<{ n: number }>;
}> & Extract<FamilyStrategy, { strategy: "LIF.Take" }>;
export type Intention = ArrayIntention | ProjectionIntention | TakeIntention;

export type ArrayBinding<T> = Readonly<{ kind: "array"; ref: string; value: readonly T[] }>;
export type ProjectionBinding<T, R> = Readonly<{ kind: "projection"; ref: string; value: (value: T) => R }>;
export type ArraySource<T> = Readonly<{ intention: ArrayIntention; bindings: readonly [ArrayBinding<T>] }>;
export type Projection<T, R> = Readonly<{ intention: ProjectionIntention; bindings: readonly [ProjectionBinding<T, R>] }>;
// Type preserving; the actual value type will be supplied by RIL-02 composition.
export type Take = Readonly<{ intention: TakeIntention; bindings: readonly [] }>;

const bindingRef = (ref: string): BindingRef => {
  if (typeof ref !== "string" || ref.length === 0 || ref.trim() !== ref)
    throw new TypeError("Binding name must be a nonempty, trimmed string.");
  return Object.freeze({ kind: "binding", ref });
};

const array = <T>(ref: string, values: readonly T[]): ArraySource<T> => {
  const input = bindingRef(ref);
  if (!Array.isArray(values)) throw new TypeError("Array source requires an array.");
  const intention: ArrayIntention = Object.freeze({
    kind: "array-source", topology: "Production", cardinality: "0 → 1",
    boundaryPolicy: "source.adapt", parameterization: Object.freeze({ input })
  });
  const binding: ArrayBinding<T> = Object.freeze({ kind: "array", ref, value: values });
  return Object.freeze({ intention, bindings: Object.freeze([binding] as const) });
};

const project = <T, R>(ref: string, fn: (value: T) => R): Projection<T, R> => {
  const fnRef = bindingRef(ref);
  if (typeof fn !== "function") throw new TypeError("Projection requires a function.");
  const intention: ProjectionIntention = Object.freeze({
    kind: "projection", topology: "Transformation", cardinality: "1 → 1",
    family: "VAL", strategy: "VAL.Project", parameterization: Object.freeze({ fn: fnRef })
  });
  const binding: ProjectionBinding<T, R> = Object.freeze({ kind: "projection", ref, value: fn });
  return Object.freeze({ intention, bindings: Object.freeze([binding] as const) });
};

const take = (count: number): Take => {
  if (!Number.isSafeInteger(count) || count < 0)
    throw new RangeError("Prefix count must be a nonnegative safe integer.");
  const intention: TakeIntention = Object.freeze({
    kind: "take-prefix", topology: "Transformation", cardinality: "1 → 1",
    family: "LIF", strategy: "LIF.Take", position: "head",
    parameterization: Object.freeze({ n: count === 0 ? 0 : count })
  });
  return Object.freeze({ intention, bindings: Object.freeze([] as const) });
};

export const source = Object.freeze({ array });
export const value = Object.freeze({ project });
export const lifetime = Object.freeze({ take });
