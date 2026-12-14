import {readFileSync} from 'node:fs';
import {createKnowledgeSelector} from '../src/knowledge.ts';
const json=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const canonical=json('spec/pinned/linear-workflow.schema.json');
const select=createKnowledgeSelector(json('knowledge/catalog.json'),canonical.properties.provenance.properties.vocabularyCommit.const);
const selection=select(json('fixtures/double-numbers.clauses.json'));
if(selection.kind==='rejected'){console.error(JSON.stringify(selection,null,2));process.exitCode=1;}
else console.log(JSON.stringify({policy:selection.policy,records:selection.entries.length,serializedBytes:selection.serializedBytes,unmatchedClauseIds:selection.unmatchedClauseIds,entries:selection.entries},null,2));
