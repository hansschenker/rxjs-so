// Canonical identifiers: rxjs-vocabulary v1.0, pinned revision.
export const vocabularySource = Object.freeze({
  repository: "hansschenker/rxjs-vocabulary",
  commit: "b3bf982dd375bf14e684d2f0c6307a3de7bcb695",
  version: "1.0",
  targetRxjs: "7.8.2"
} as const);

export const topologies = Object.freeze([
  "Production", "Transformation", "Combination", "Distribution", "Consumption",
  "Dynamic Expansion", "Flattening", "Buffering", "Windowing", "Feedback"
] as const);
export const families = Object.freeze([
  "BND", "CON", "COO", "LIF", "OBS", "PRO", "ERR", "SCH", "SHR", "TIM", "VAL"
] as const);
export const strategies = Object.freeze([
  "BND.Count", "BND.Time", "BND.Signal", "BND.Toggle", "BND.Closing", "BND.Key", "BND.Completion",
  "CON.Overlap", "CON.Latest", "CON.Queue", "CON.Ignore",
  "COO.Concurrent", "COO.Sequential", "COO.Latest", "COO.Pair", "COO.Race", "COO.Join", "COO.Collect",
  "LIF.Take", "LIF.Skip", "LIF.Terminate", "LIF.Repeat", "LIF.Validate",
  "OBS.Values", "OBS.Termination", "OBS.Connection",
  "PRO.Encode", "PRO.Decode",
  "ERR.Propagate", "ERR.Generate", "ERR.Replace", "ERR.Retry", "ERR.Resume",
  "SCH.Connection", "SCH.Notifications",
  "SHR.Live", "SHR.Current", "SHR.Replay", "SHR.Final", "SHR.Connection", "SHR.Reset",
  "TIM.Delay", "TIM.Quiet", "TIM.Limit", "TIM.Audit", "TIM.Sample", "TIM.Deadline", "TIM.Measure",
  "VAL.Project", "VAL.Select", "VAL.Accumulate", "VAL.Deduplicate", "VAL.Compare", "VAL.Evaluate", "VAL.Introduce"
] as const);
export const parameterCategories = Object.freeze([
  "fn", "sel", "cmp", "val", "n", "idx", "dt", "sig$", "src$", "max", "mode", "repr", "dist", "conn", "sched"
] as const);

export type TopologyName = typeof topologies[number];
export type FamilyId = typeof families[number];
export type StrategyId = typeof strategies[number];
export type ParameterCategory = typeof parameterCategories[number];
export type StrategyOf<F extends FamilyId> = Extract<StrategyId, `${F}.${string}`>;
export type FamilyStrategy = {
  [F in FamilyId]: {
    [S in StrategyOf<F>]: Readonly<{ family: F; strategy: S }>
  }[StrategyOf<F>]
}[FamilyId];

export const isStrategyOf = <F extends FamilyId>(family: F, strategy: string): strategy is StrategyOf<F> =>
  families.some(f => f === family) && strategy.startsWith(`${family}.`) && strategies.some(s => s === strategy);
