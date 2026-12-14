import {readFileSync,writeFileSync} from 'node:fs';
import {deriveWireSchema,strictWireIssues} from '../src/schema.ts';
const canonical=JSON.parse(readFileSync(new URL('../spec/pinned/linear-workflow.schema.json',import.meta.url),'utf8'));
const wire=deriveWireSchema(canonical);
const issues=strictWireIssues(wire);
if(issues.length) throw Error(issues.join('; '));
writeFileSync(new URL('../spec/linear-workflow.wire.schema.json',import.meta.url),JSON.stringify(wire,null,2)+'\n');
