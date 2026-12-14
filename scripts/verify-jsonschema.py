"""Optional independent Draft 2020-12 fixture validation (jsonschema==4.26.0)."""
from pathlib import Path
from json import loads
from copy import deepcopy
from jsonschema import Draft202012Validator
root=Path(__file__).resolve().parents[1]
def read(path): return loads((root/path).read_text())
canonical=read('spec/pinned/linear-workflow.schema.json')
wire=read('spec/linear-workflow.wire.schema.json')
for schema in [canonical,wire]: Draft202012Validator.check_schema(schema)
cv,wv=map(Draft202012Validator,[canonical,wire]); m=read('fixtures/double-numbers.expected.json'); w=read('fixtures/double-numbers.wire.json'); checks=[]
for f in ['double-numbers.canonical.json','double-numbers.expected.json']: checks.append((cv,read('fixtures/'+f),True,f))
for f in ['double-numbers.wire.json','unresolved.wire.json','invalid-dependency.wire.json']: checks.append((wv,read('fixtures/'+f),True,f))
for label,mutate in [('extra key',lambda x:x.update(bad=0)),('wrong version',lambda x:x.update(wireVersion='2')),('missing result',lambda x:x.pop('result'))]:
 x=deepcopy(w);mutate(x);checks.append((wv,x,False,label))
for label,mutate in [('negative n',lambda x:x['nodes'][2]['intention']['parameterization'].update(n=-1)),('unsafe n',lambda x:x['nodes'][2]['intention']['parameterization'].update(n=9007199254740992)),('source deps',lambda x:x['nodes'][0]['dependsOn'].append('x')),('no nodes',lambda x:x.update(nodes=[])),('duplicate binding',lambda x:x['bindings'].append(deepcopy(x['bindings'][0]))),('wrong source',lambda x:x['nodes'].reverse())]:
 x=deepcopy(m);mutate(x);checks.append((cv,x,False,label))
for validator,x,valid,label in checks: assert validator.is_valid(x)==valid,label
print(f'Draft 2020-12: both schemas valid; {len(checks)}/{len(checks)} fixture/mutation checks passed.')
