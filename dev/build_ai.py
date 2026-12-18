"""Repack the AI worker after editing dev/src/ai-worker.js. Optionally embed model and ORT."""
import argparse,base64,json
from pathlib import Path
dev=Path(__file__).resolve().parent
root=dev.parent
p=argparse.ArgumentParser()
p.add_argument('--model',type=Path,help='scnet4s.onnx from dev/ai/patchmodel.py')
p.add_argument('--ort',type=Path,help='onnxruntime-web 1.23.2 dist directory')
a=p.parse_args()
s=root/'remix.js'
marker='\nconst AI_WORKER='
text=s.read_text('utf-8')
if text.count(marker)!=1:raise SystemExit('Missing or duplicate marker in remix.js')
code=(dev/'src/ai-worker.js').read_text('utf-8')
s.write_text(text.split(marker)[0]+marker+json.dumps(code)+';\n','utf-8')
def wrap(f,key):
    data=base64.b64encode(f.read_bytes()).decode()
    (root/'ai'/(key+'.js')).write_text('self.DJ_'+key+'="'+data+'";\n','utf-8')
if a.model:wrap(a.model,'model')
if a.ort:
    wrap(a.ort/'ort-wasm-simd-threaded.wasm','wasm')
    rt=(a.ort/'ort.wasm.min.mjs').read_text('utf-8')
    glue=(a.ort/'ort-wasm-simd-threaded.mjs').read_text('utf-8')
    (root/'ai/runtime.js').write_text('self.DJ_runtime='+json.dumps(rt)+';\nself.DJ_glue='+json.dumps(glue)+';\n','utf-8')
