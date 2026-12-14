// Synthetic positive-control responses, derived from the fixture oracle.
// Never use these as evidence of live model quality or send the oracle to OpenAI.
export const fixtureWire=(c)=>{
  if(c.expected.kind==='unresolved')return {wireVersion:'0.1.0',result:{kind:'unresolved',diagnostics:[{code:c.expected.allowedCodes[0],message:'Fixture diagnostic for '+c.id,clauseIds:[...c.expected.requiredClauseIds],knowledgeIds:[]}]}};
  const nodes=c.expected.steps.map((s,i)=>{
    const intention=s.kind==='source'?{kind:'array-source',topology:'Production',cardinality:'0 → 1',boundaryPolicy:'source.adapt',parameterization:{input:{kind:'binding',ref:s.ref}}}
      :s.kind==='project'?{kind:'projection',topology:'Transformation',cardinality:'1 → 1',family:'VAL',strategy:'VAL.Project',parameterization:{fn:{kind:'binding',ref:s.ref}}}
      :{kind:'take-prefix',topology:'Transformation',cardinality:'1 → 1',family:'LIF',strategy:'LIF.Take',position:'head',parameterization:{n:s.count}};
    return {id:'fixture-'+i,dependsOn:i?['fixture-'+(i-1)]:[],intention};
  });
  const refs=new Set(c.expected.steps.filter(s=>s.kind!=='take').map(s=>s.ref));
  return {wireVersion:'0.1.0',result:{kind:'candidate',workflow:{name:c.input.workflowName,source:nodes[0],transformations:nodes.slice(1),bindings:c.input.bindings.filter(b=>refs.has(b.ref)),outputNode:nodes.at(-1).id},evidence:nodes.map((n,i)=>({nodeId:n.id,status:'specified',clauseIds:[...c.expected.steps[i].clauseIds],knowledgeIds:[]}))}};
};
export const fixtureProvider=(suite)=>key=>({provider:async()=>({kind:'completed',text:JSON.stringify(fixtureWire(suite.cases.find(c=>c.id===key.caseId)))})});
