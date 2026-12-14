import type { ArrayIntention, ArraySource, Projection, ProjectionBinding, ProjectionIntention, ArrayBinding, Take, TakeIntention } from "./constructors.js";

// `never` in the input position is a safe existential bound for function nodes.
// It is not a value that we ever pass to a projection.
export type Transformation = Projection<never, unknown> | Take;
type SourceValue<S> = S extends ArraySource<infer T> ? T : never;
type Next<T, Step> = Step extends Projection<never, infer R> ? R : T;

// Check the entire current value type (including unions) against each possible
// stage. Only statically known finite tuples are supported by this grammar.
type Legal<T, Steps extends readonly Transformation[]> =
  number extends Steps["length"] ? false :
  Steps extends readonly [] ? true :
  Steps extends readonly [infer Head extends Transformation, ...infer Tail extends readonly Transformation[]]
    ? [Head] extends [Projection<T, unknown> | Take]
      ? Legal<Next<T, Head>, Tail>
      : false
    : false;

type Output<T, Steps extends readonly Transformation[]> =
  Steps extends readonly [infer Head extends Transformation, ...infer Tail extends readonly Transformation[]]
    ? Output<Next<T, Head>, Tail>
    : T;

export type Workflow<T> = Readonly<{
  kind: "linear-workflow";
  name: string;
  topology: "0 → 1";
  intentions: readonly [ArrayIntention, ...(ProjectionIntention | TakeIntention)[]];
  bindings: readonly (ArrayBinding<unknown> | ProjectionBinding<never, unknown>)[];
  // Compile-time witness only. No values are stored or produced by this field.
  _outputType?: T;
}>;
export type WorkflowOutput<W extends Workflow<unknown>> = W extends Workflow<infer T> ? T : never;

export const workflow = <S extends ArraySource<unknown>, const Steps extends readonly Transformation[]>(
  name: string,
  first: S,
  ...steps: Steps & (Legal<SourceValue<NoInfer<S>>, NoInfer<Steps>> extends true ? unknown : never)
): Workflow<Output<SourceValue<S>, Steps>> => {
  if (typeof name !== "string" || !name || name.trim() !== name)
    throw new TypeError("Workflow name must be a nonempty, trimmed string.");
  if (first?.intention?.kind !== "array-source")
    throw new TypeError("Workflow requires one array source first.");
  if (steps.some(step => step?.intention?.kind !== "projection" && step?.intention?.kind !== "take-prefix"))
    throw new TypeError("Only projections and prefix limits may follow the source.");

  const intentions: Workflow<unknown>["intentions"] = Object.freeze([
    first.intention, ...steps.map(step => step.intention)
  ]);
  const bindings: Workflow<unknown>["bindings"] = Object.freeze([
    ...first.bindings, ...steps.flatMap(step => [...step.bindings])
  ]);
  return Object.freeze({ kind: "linear-workflow", name, topology: "0 → 1", intentions, bindings });
};
