// Exercise exactly the ORT Web bundle and SCNet weights shipped in this ZIP.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'../..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
async function main(){
 const lib={};
 for(const f of ['model','runtime','wasm'])new Function('self',read('ai/'+f+'.js'))(lib);
 const ort=await import('data:text/javascript;base64,'+Buffer.from(lib.DJ_runtime).toString('base64'));
 const tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'scnet-'));
 const glue=path.join(tmp,'ort-wasm-simd-threaded.mjs');fs.writeFileSync(glue,lib.DJ_glue);
 process.on('exit',()=>{fs.unlinkSync(glue);fs.rmdirSync(tmp)});
 ort.env.wasm.wasmPaths={mjs:require('node:url').pathToFileURL(glue).href};
 ort.env.wasm.wasmBinary=Buffer.from(lib.DJ_wasm,'base64');
 const api=new Function('self',read('dev/src/ai-worker.js')+'\nreturn {separate,features,inverse}')({});
 const x=Float32Array.from({length:173*1024},(_,i)=>Math.sin(i*.037));
 const y=api.inverse(api.features([x,x]),0);
 assert(y.every((a,i)=>Math.abs(x[i]-a)<1.e-5));
 const {music}=new Function('self',read('dev/src/tracks.js')+'\nreturn {music}')({});
 const t=music(5),sr=t.sr,seconds=process.argv[3]==='4'?4:5;
 const src=t.pcm.slice(0,sr*2*seconds);
 const orig=music(0).pcm;const ref=Float64Array.from(src,(x,i)=>x-.65*orig[i]);
 const out=await api.separate(ort,Buffer.from(lib.DJ_model,'base64'),src,sr,(i,n)=>console.log('SCNet chunks',i,n));
 const rms=a=>Math.sqrt(a.reduce((s,v)=>s+v*v,0)/a.length);
 assert(out.length===4&&out.every(a=>a.length===src.length&&rms(a)>10));
 const err=Float32Array.from(src,(v,i)=>v-out.reduce((s,f)=>s+f[i],0));
 console.log('RMS input/stems',rms(src),out.map(rms),'reconstruction error fraction',rms(err)/rms(src));
 assert(rms(err)/rms(src)<.48);
 assert(out.every((a,j)=>out.every((b,k)=>k===j||rms(Int16Array.from(a,(q,i)=>q-b[i]))>100)));
 const corr=(a,b)=>a.reduce((v,q,i)=>v+q*b[i],0)/(a.length*rms(a)*rms(b));
 const scores=out.map(x=>corr(ref,x));
 console.log('Synthetic voice reference correlation, vocals/drums/bass/other',scores);
 assert(scores[0]>.5&&scores[0]>Math.max(...scores.slice(1)));
 console.log('PASS four outputs, '+seconds+' s at 24 kHz, stereo length and signal');
 if(process.argv[2])for(const [i,f] of [src,...out].entries())fs.writeFileSync(process.argv[2]+i+'.pcm',f);
}
main().catch(e=>{console.error(String(e).slice(0,1000));process.exitCode=1});
