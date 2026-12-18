class DJMixer extends AudioWorkletProcessor {
  constructor(opts){
    super();
    this.bridge=new EngineBridge(opts.processorOptions.module,sampleRate,(v,x=[])=>this.port.postMessage(v,x));
    this.port.onmessage=ev=>this.bridge.message(ev.data);
  }
  process(ins,outs){this.bridge.process(outs[0],ins[0]);return true;}
}
registerProcessor("dj-mix",DJMixer);
