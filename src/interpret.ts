import { Observable } from 'rxjs';
import type { InterpretationOutcome, createContract } from './contract.ts';
import { inputIssues, snapshotInput, toContext, type InterpretationInput, type Provider } from './provider.ts';

export type Interpret = (input: InterpretationInput) => Observable<InterpretationOutcome>;
type Contract = ReturnType<typeof createContract>;

// Construct a dataflow description; no request occurs until subscription.
export const createInterpreter = (contract: Contract, provider: Provider): Interpret => input => {
  const snapshot = snapshotInput(input);
  const issues = inputIssues(snapshot);
  return new Observable<InterpretationOutcome>(subscriber => {
    if (issues.length) {
      subscriber.next({kind: 'invalid-context', issues: [...issues]});
      subscriber.complete();
      return;
    }
    const controller = new AbortController();
    const request = {input: snapshotInput(snapshot), wireSchema: structuredClone(contract.wireSchema)};
    const context = toContext(snapshot);
    let settled = false;
    const teardown = () => { if (!settled) controller.abort(); };
    // Register ownership before activating the provider, including synchronous failures.
    subscriber.add(teardown);
    try {
      void provider(request, controller.signal).then(result => {
        settled = true;
        if (subscriber.closed) return;
        try {
          const outcome = contract.decode(result, context);
          subscriber.next(outcome);
          subscriber.complete();
        } catch (error) { subscriber.error(error); }
      }, error => {
        settled = true;
        if (!subscriber.closed) subscriber.error(error);
      });
    } catch (error) {
      // A broken provider may have started work before throwing. Teardown requests abort.
      subscriber.error(error);
    }
  });
};
