# Writes the face index the interface uses: who each portrait is, and how they look in the 3D scene.
import sys; sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from folk import *
o=[]
for k,v in F.items():
    s,l=v['spec'],v['look']; w=s['wear']; f=s['sex']=='female'; h=s.get('hat')
    kind=(w if w in('crop','dress','blazer') else 'ftee') if f else ('cap' if h in('cap','back') else 'beanie' if h=='beanie' else 'tee' if w=='bigtee' else w)
    o.append(f"  {k}: ['{kind}', {round(l[0],2)}, 0x{l[1]:06x}, 0x{l[3]:06x}]")
open(sys.argv[1],'w').write("// Who each portrait is. [figure in the scene, skin tone, top colour, hair colour]\nexport const CAST = {\n"+",\n".join(o)+"\n};\n")
