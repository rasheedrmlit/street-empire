// Copies one figure out of people.bin into its own small file: node soldier.cjs swat ../../public/meridian/soldier.bin
const fs = require('fs'), path = require('path'), [, , kind, out] = process.argv, b = fs.readFileSync(path.join(__dirname, '../../public/models/people.bin'));
const L = b.readUInt32LE(0), h = JSON.parse(b.subarray(4, 4 + L)), base = 4 + L, p = h.people[kind], blobs = []; let at = 0;
for (const l of p.lods) for (const k of ['v', 'x']) { const [o, n] = l[k]; blobs.push(b.subarray(base + o, base + o + n)); l[k] = [at, n]; at += n; const pad = -at & 3; blobs.push(Buffer.alloc(pad)); at += pad; }
const head = Buffer.from(JSON.stringify({ bones: h.bones, ...p })), pad = Buffer.alloc(-head.length & 3, 32), len = Buffer.alloc(4); len.writeUInt32LE(head.length + pad.length); fs.writeFileSync(out, Buffer.concat([len, head, pad, ...blobs])); console.log(out, fs.statSync(out).size);
