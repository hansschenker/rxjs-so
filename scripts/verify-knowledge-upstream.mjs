// Optional network audit of public, pinned upstream bytes. No API key or user data.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const read=p=>readFileSync(new URL('../'+p,import.meta.url));
const manifest=JSON.parse(read('knowledge/pins.json'));
const blob=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
for(const s of manifest.sources){
  const response=await fetch('https://raw.githubusercontent.com/'+s.repository+'/'+s.revision+'/'+s.path,{signal:AbortSignal.timeout(60_000)});
  if(!response.ok)throw Error('Upstream read failed: '+s.repository+'/'+s.path+' '+response.status);
  const bytes=Buffer.from(await response.arrayBuffer());
  assert.equal(blob(bytes),s.blob,'Upstream blob mismatch');
  if(s.key==='rag'){
    const all=JSON.parse(bytes), slice=JSON.parse(read(s.snapshot));
    assert.equal(all.length,manifest.sourceRecordCount);
    assert.deepEqual(slice,manifest.selectionPlan.map(p=>all.find(r=>r.id===p.id)));
  }else assert.deepEqual(read(s.snapshot),bytes);
  console.log('Verified '+s.repository+'@'+s.revision+' '+s.path);
}
