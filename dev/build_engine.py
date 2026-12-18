from pathlib import Path
import base64, json, shutil
root=Path(__file__).resolve().parent
src=root/'src'
web=root.parent
def read(n):
    return (src/n).read_text(encoding='utf-8')
def write(n,t):
    (web/n).write_text(t,encoding='utf-8')
wasm=base64.b64encode((root/'engine/dj.wasm').read_bytes()).decode()
bridge=read('song-dsp.js')+'\n'+read('piano-dsp.js')+'\n'+read('station-dsp.js')+'\n'+read('bridge.js')
write('engine.js','// Generated offline audio bundle. See src/bridge.js, src/worklet.js and src/tracks.js.\nconst DSP64="'+wasm+'";\n'+bridge+'\nconst workletCode='+json.dumps(bridge+'\n'+read('worklet.js'))+';\nconst trackCode='+json.dumps(read('tracks.js'))+';\n')
