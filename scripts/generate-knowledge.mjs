import {readFileSync,writeFileSync} from 'node:fs';
import {buildCatalog} from './build-knowledge.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const manifest=JSON.parse(read('knowledge/pins.json'));
const data=Object.fromEntries(manifest.sources.map(s=>{
  const raw=read(s.snapshot);
  return [s.key,s.snapshot.endsWith('.json')?JSON.parse(raw):raw];
}));
const result=buildCatalog(manifest,data);
writeFileSync(new URL('../knowledge/catalog.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
