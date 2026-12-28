// Copies one figure out of people.bin into a plain JSON file, already unpacked:
// node tools/characters/soldier.cjs swat public/meridian/soldier.json
const fs = require('fs'), path = require('path'), [, , kind, out] = process.argv, b = fs.readFileSync(path.join(__dirname, '../../public/models/people.bin'));
(async () => {
  const { MeshoptDecoder: D } = await import('three/examples/jsm/libs/meshopt_decoder.module.js'); await D.ready;
  const L = b.readUInt32LE(0), h = JSON.parse(b.subarray(4, 4 + L)), base = 4 + L, p = h.people[kind], part = ([o, n]) => new Uint8Array(b.subarray(base + o, base + o + n)), text = (a) => Buffer.from(a.buffer).toString('base64');
  p.lods = p.lods.map((l) => {
    const v = new Uint8Array(l.n * 24), x = new Uint8Array(l.i * 4); D.decodeVertexBuffer(v, l.n, 24, part(l.v)); D.decodeIndexBuffer(x, l.i, 4, part(l.x)); const w = new Uint32Array(x.buffer);
    return { ...l, v: text(v), x: text(l.n < 65536 ? new Uint16Array(w) : w) };
  });
  fs.writeFileSync(out, JSON.stringify({ bones: h.bones, ...p })); console.log(out, fs.statSync(out).size);
})();
