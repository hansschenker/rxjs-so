import {defer,map,type Observable} from 'rxjs';
import type {AuthoredInput,InterpretGrounded} from './grounded.ts';
import {authoredSnapshot} from './review.ts';
import type {Resolve,Resolution} from './resolution.ts';

export type InterpretReviewed=(input:AuthoredInput,review:unknown)=>Observable<Resolution>;
// No approval UI or extra model request here. The review is local application data, never
// inserted into provider clauses/knowledge. Cancellation and sharing remain SO-03/04 policies.
export const createReviewedInterpreter=(grounded:InterpretGrounded,resolve:Resolve):InterpretReviewed=>(input,review)=>{
  const snapshot=authoredSnapshot(input),reviewSnapshot=structuredClone(review);
  return defer(()=>grounded(snapshot).pipe(map(outcome=>resolve(snapshot,outcome,reviewSnapshot))));
};
