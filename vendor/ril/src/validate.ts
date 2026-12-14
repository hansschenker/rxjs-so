import type { BindingRef, Intention } from "./constructors.js";
import type { Workflow } from "./grammar.js";
import type { AuthoredRim, ImportedRim, RimModel, RimNode, BindingDeclaration, RuntimeBinding, BindingEnvironment } from "./model.js";
import { bindingFor, draftModel, rimVersion } from "./model.js";
import { vocabularySource } from "./vocabulary.js";

const fail = (path: string, reason: string): never => { throw new TypeError(`${path}: ${reason}`); };
const isRecord = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x) &&
  (Object.getPrototypeOf(x) === Object.prototype || Object.getPrototypeOf(x) === null);
const record = (x: unknown, keys: readonly string[], path: string): Record<string, unknown> => {
  if (!isRecord(x)) return fail(path, "expected record");
  if (Object.keys(x).length !== keys.length || !keys.every(k => Object.hasOwn(x, k)))
    return fail(path, `expected exactly ${keys.join(", ")}`);
  return x;
};
const list = (x: unknown, path: string): readonly unknown[] => Array.isArray(x) ? x : fail(path, "expected array");
const name = (x: unknown, path: string): string =>
  typeof x === "string" && x.length > 0 && x.trim() === x ? x : fail(path, "expected nonempty trimmed string");
const literal = <T extends string>(x: unknown, expected: T, path: string): T =>
  x === expected ? expected : fail(path, `expected ${expected}`);
const ref = (x: unknown, path: string): BindingRef => {
  const r = record(x, ["kind", "ref"], path);
  return Object.freeze({ kind: literal(r.kind, "binding", path), ref: name(r.ref, path) });
};
const count = (x: unknown, path: string): number =>
  typeof x === "number" && Number.isSafeInteger(x) && x >= 0 ? (x === 0 ? 0 : x) : fail(path, "expected nonnegative safe integer");

const intention = (x: unknown, path: string): Intention => {
  if (!isRecord(x)) return fail(path, "expected intention");
  const common = ["kind", "topology", "cardinality", "parameterization"];
  if (x.kind === "array-source") {
    const r = record(x, [...common, "boundaryPolicy"], path);
    const p = record(r.parameterization, ["input"], `${path}.parameterization`);
    return Object.freeze({ kind: "array-source", topology: literal(r.topology, "Production", path),
      cardinality: literal(r.cardinality, "0 → 1", path), boundaryPolicy: literal(r.boundaryPolicy, "source.adapt", path),
      parameterization: Object.freeze({ input: ref(p.input, `${path}.input`) }) });
  }
  if (x.kind === "projection") {
    const r = record(x, [...common, "family", "strategy"], path);
    const p = record(r.parameterization, ["fn"], `${path}.parameterization`);
    return Object.freeze({ kind: "projection", topology: literal(r.topology, "Transformation", path),
      cardinality: literal(r.cardinality, "1 → 1", path), family: literal(r.family, "VAL", path),
      strategy: literal(r.strategy, "VAL.Project", path), parameterization: Object.freeze({ fn: ref(p.fn, `${path}.fn`) }) });
  }
  if (x.kind === "take-prefix") {
    const r = record(x, [...common, "family", "strategy", "position"], path);
    const p = record(r.parameterization, ["n"], `${path}.parameterization`);
    return Object.freeze({ kind: "take-prefix", topology: literal(r.topology, "Transformation", path),
      cardinality: literal(r.cardinality, "1 → 1", path), family: literal(r.family, "LIF", path),
      strategy: literal(r.strategy, "LIF.Take", path), position: literal(r.position, "head", path),
      parameterization: Object.freeze({ n: count(p.n, `${path}.n`) }) });
  }
  return fail(path, "unsupported intention kind");
};

const declaration = (x: unknown, path: string): BindingDeclaration => {
  const r = record(x, ["ref", "kind"], path);
  if (r.kind !== "array" && r.kind !== "projection") return fail(path, "unsupported binding kind");
  return Object.freeze({ ref: name(r.ref, path), kind: r.kind });
};

// Parse a JSON-shaped document. Rebuild frozen metadata rather than trust an
// assertion about an arbitrary object. TypeScript value types are erased.
export const parseRim = (raw: unknown): RimModel => {
  const r = record(raw, ["schemaVersion", "profile", "rxjsVersion", "name", "topology", "provenance", "nodes", "bindings", "outputNode"], "RIM");
  const schemaVersion = literal(r.schemaVersion, rimVersion, "schemaVersion");
  const profile = literal(r.profile, "linear-workflow", "profile");
  const rxjsVersion = literal(r.rxjsVersion, vocabularySource.targetRxjs, "rxjsVersion");
  const topology = literal(r.topology, "0 → 1", "topology");
  const p = record(r.provenance, ["authoring", "vocabularyCommit"], "provenance");
  const provenance = Object.freeze({ authoring: name(p.authoring, "provenance.authoring"),
    vocabularyCommit: literal(p.vocabularyCommit, vocabularySource.commit, "provenance.vocabularyCommit") });
  const ids = new Set<string>();
  const required = new Map<string, BindingDeclaration>();
  let previous: string | undefined;
  const nodes = Array.from(list(r.nodes, "nodes"), (rawNode, index): RimNode => {
    const path = `nodes[${index}]`;
    const n = record(rawNode, ["id", "dependsOn", "intention"], path);
    const id = name(n.id, `${path}.id`);
    if (ids.has(id)) return fail(path, `duplicate node ID ${id}`);
    const deps = list(n.dependsOn, `${path}.dependsOn`);
    if (index === 0 ? deps.length !== 0 : deps.length !== 1 || deps[0] !== previous)
      return fail(path, "expected exactly the immediately preceding node dependency (none for source)");
    const i = intention(n.intention, `${path}.intention`);
    if ((index === 0) !== (i.kind === "array-source")) return fail(path, "exactly one source first");
    const b = bindingFor(i);
    if (b) {
      const old = required.get(b.ref);
      if (old && old.kind !== b.kind) return fail(path, `conflicting binding kind ${b.ref}`);
      required.set(b.ref, b);
    }
    ids.add(id);
    const dependsOn = Object.freeze(previous === undefined ? [] : [previous]);
    previous = id;
    return Object.freeze({ id, dependsOn, intention: i });
  });
  if (nodes.length === 0 || r.outputNode !== previous) return fail("outputNode", "expected last node of nonempty workflow");
  const outputNode = name(r.outputNode, "outputNode");
  const declared = new Set<string>();
  const bindings = Array.from(list(r.bindings, "bindings"), (x, index) => {
    const b = declaration(x, `bindings[${index}]`);
    if (declared.has(b.ref)) return fail("bindings", `duplicate declaration ${b.ref}`);
    if (required.get(b.ref)?.kind !== b.kind) return fail("bindings", `unexpected declaration or wrong kind ${b.ref}`);
    declared.add(b.ref);
    return b;
  });
  if (declared.size !== required.size) return fail("bindings", "missing declaration");
  return Object.freeze({ schemaVersion, profile, rxjsVersion, name: name(r.name, "name"), topology, provenance,
    nodes: Object.freeze(nodes), bindings: Object.freeze(bindings), outputNode });
};

// A function shape is not a proof of its domain, result, or behavior.
// The never input is a heterogeneous storage bound, not an invocation API.
const isProjection = (x: unknown): x is (value: never) => unknown => typeof x === "function";
const resolve = (model: RimModel, raw: unknown): BindingEnvironment => {
  const declarations = new Map(model.bindings.map(b => [b.ref, b.kind]));
  const resolved = new Map<string, RuntimeBinding>();
  for (const x of list(raw, "runtime bindings")) {
    const r = record(x, ["kind", "ref", "value"], "runtime binding");
    const d = declaration({ kind: r.kind, ref: r.ref }, "runtime binding");
    if (declarations.get(d.ref) !== d.kind) return fail("runtime bindings", `unexpected binding or wrong kind ${d.ref}`);
    let b: RuntimeBinding;
    if (d.kind === "array" && Array.isArray(r.value)) b = Object.freeze({ ...d, kind: "array", value: r.value });
    else if (d.kind === "projection" && isProjection(r.value)) b = Object.freeze({ ...d, kind: "projection", value: r.value });
    else return fail("runtime bindings", `wrong operand shape ${d.ref}`);
    const old = resolved.get(d.ref);
    if (old && old.value !== b.value) return fail("runtime bindings", `conflicting values for ${d.ref}`);
    if (!old) resolved.set(d.ref, b);
  }
  return Object.freeze(model.bindings.map(d => resolved.get(d.ref) ?? fail("runtime bindings", `missing binding ${d.ref}`)));
};

export const loadRim = (raw: unknown, bindings: unknown): ImportedRim => {
  const model = parseRim(raw);
  return Object.freeze({ origin: "imported", model, bindings: resolve(model, bindings) });
};

export const constructRim = <T>(workflow: Workflow<T>): AuthoredRim<T> => {
  if (workflow?.kind !== "linear-workflow" || workflow.topology !== "0 → 1") return fail("workflow", "expected RIL linear workflow");
  const model = parseRim(draftModel(workflow));
  return Object.freeze({ origin: "typed-workflow", model, bindings: resolve(model, workflow.bindings) });
};
