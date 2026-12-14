import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const read=p=>readFileSync(new URL('../'+p,import.meta.url));
const pins=JSON.parse(read('spec/construction-pins.json'));
const blob=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
for(const s of pins.sources){
  const local=read(s.snapshot);
  assert.equal(blob(local),s.blob,'Local pinned source changed: '+s.snapshot);
  if(process.argv.includes('--online')){
    const r=await fetch('https://raw.githubusercontent.com/'+s.repository+'/'+s.revision+'/'+s.path,{signal:AbortSignal.timeout(60_000)});
    if(!r.ok)throw Error('Pinned upstream unavailable: '+s.repository+'/'+s.path+' '+r.status);
    const bytes=Buffer.from(await r.arrayBuffer());
    assert.equal(blob(bytes),s.blob);
    assert.deepEqual(bytes,local);
  }
  console.log('Verified '+s.repository+'@'+s.revision+' '+s.path);
}
