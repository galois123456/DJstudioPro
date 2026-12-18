"""Resize the segment axis and recompute orthonormal DFT basis tables. Weights are unchanged."""
from onnx import load,save,numpy_helper,checker,shape_inference
import hashlib,numpy as np
name='scnet.int8.onnx'
assert hashlib.sha256(open(name,'rb').read()).hexdigest()=='98228931494151762a1c4ab1ec7899a894b1f81fd4a509921a9d2f9bacc50845'
m=load(name)
T=174
for v in [*m.graph.input,*m.graph.output]:
 v.type.tensor_type.shape.dim[-1].dim_value=T
def tables(L):
 a=2*np.pi/L*np.outer(np.arange(1+L//2),np.arange(L))
 cos=np.cos(a)/np.sqrt(L)
 sin=-np.sin(a)/np.sqrt(L)
 w=np.full((L//2+1,1),2.);w[0]=w[-1]=1.
 return {'_71':w*sin,'_73':w*cos,'_7d':sin.T,'_7e':cos.T}
old,new=tables(476),tables(T)
for t in m.graph.initializer:
 a=numpy_helper.to_array(t).copy()
 if t.name in new:
  assert np.allclose(a,old[t.name],atol=1.e-6)
  t.CopyFrom(numpy_helper.from_array(new[t.name].astype('float32'),t.name))
 if t.data_type in [6,7] and ((a==476)|(a==239)).any():
  a[a==476]=T
  a[a==239]=1+T//2
  t.CopyFrom(numpy_helper.from_array(a,t.name))
checker.check_model(m)
shape_inference.infer_shapes(m,strict_mode=True,data_prop=True)
save(m,'scnet4s.onnx')
