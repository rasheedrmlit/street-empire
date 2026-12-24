// Simplify each figure to two levels of detail and pack them all into one compressed file.
const fs = require('fs'), path = require('path');
(async () => {
  const { MeshoptSimplifier: S, MeshoptEncoder: E } = await import('meshoptimizer'); await S.ready; await E.ready; S.useExperimentalFeatures = true;
  const [, , out, near, far, ...names] = process.argv, dir = path.join(__dirname, 'out'), blobs = []; let at = 0;
  const put = (d, count, size, mode) => { const e = mode === 'i' ? E.encodeIndexBuffer(d, count, size) : E.encodeVertexBufferLevel(d, count, size, 2, 0); blobs.push(Buffer.from(e)); const r = [at, e.length]; at += e.length; const p = -at & 3; if (p) { blobs.push(Buffer.alloc(p)); at += p; } return r; };
  const people = {};
  for (const k of names) {
    const f = fs.readFileSync(`${dir}/h_${k}.bin`), b = f.buffer.slice(f.byteOffset, f.byteOffset + f.length), L = new Uint32Array(b, 0, 1)[0], h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, L))), N = h.n; let o = 4 + L;
    const pos = new Int16Array(b, o, N * 4); o += N * 8; const nor = new Int8Array(b, o, N * 4); o += N * 4; const bone = new Uint8Array(b, o, N * 4); o += N * 4; const wt = new Uint8Array(b, o, N * 4); o += N * 4; const c = new Uint8Array(b, o, N * 4); o += N * 4; const idx = new Uint32Array(b, o, h.t * 3);
    const P = new Float32Array(N * 3), A = new Float32Array(N * 8);
    for (let i = 0; i < N; i++) { for (let j = 0; j < 3; j++) { P[i * 3 + j] = pos[i * 4 + j] / 15000; A[i * 8 + j] = nor[i * 4 + j] / 127; } const m = pos[i * 4 + 3], head = m === 0 && P[i * 3 + 1] > 1.35 * (Math.max(1, 1)); A[i * 8 + 3] = m === 0 ? c[i * 4] / 255 : c[i * 4] / 510; A[i * 8 + 4] = m === 0 ? c[i * 4 + 1] / 255 : 0; A[i * 8 + 5] = c[i * 4 + 2] / 255; A[i * 8 + 6] = c[i * 4 + 3] / 255; A[i * 8 + 7] = m === 5 ? 1 : head ? 0.5 : 0; }
    // Skin of the head keeps more triangles: it is what people look at
    const lods = [near, far].map((target, l) => {
      const q = new Float32Array(P); if (l === 0) for (let i = 0; i < N; i++) if (pos[i * 4 + 3] === 0 && P[i * 3 + 1] > 1.35) { /* weight through attributes below */ }
      const [ix, err] = S.simplifyWithAttributes(idx, q, 3, A, 8, l ? [0.25, 0.25, 0.25, 0.3, 0.3, 0.1, 0.1, 0] : [0.5, 0.5, 0.5, 1.2, 1.2, 0.25, 0.4, 0], null, +target * 3, 0.2, ['Prune']);
      const map = new Map(), I = new Uint32Array(ix.length); ix.forEach((v, i) => { if (!map.has(v)) map.set(v, map.size); I[i] = map.get(v); });
      let [remap, n] = E.reorderMesh(I, true, true); const V = new Uint8Array(n * 24), dv = new DataView(V.buffer);
      for (const [v, m0] of map) { const m = remap[m0] * 24; for (let j = 0; j < 4; j++) { dv.setInt16(m + j * 2, pos[v * 4 + j], true); dv.setInt8(m + 8 + j, nor[v * 4 + j]); V[m + 12 + j] = bone[v * 4 + j]; V[m + 16 + j] = wt[v * 4 + j]; V[m + 20 + j] = c[v * 4 + j]; } }
      return { n, i: I.length, v: put(V, n, 24), x: put(new Uint8Array(I.buffer), I.length, 4, 'i'), err };
    });
    people[k] = { joints: h.joints, lods }; console.log(k, h.t, lods.map((l) => `${l.i / 3}t ${l.n}v ${((l.v[1] + l.x[1]) / 1024).toFixed(0)}K e${l.err.toFixed(4)}`).join(' | '));
  }
  const head = Buffer.from(JSON.stringify({ bones: JSON.parse(fs.readFileSync(`${__dirname}/bones.json`)), people })), pad = Buffer.alloc(-head.length & 3, 32), len = Buffer.alloc(4); len.writeUInt32LE(head.length + pad.length);
  const all = Buffer.concat([len, head, pad, ...blobs]); fs.writeFileSync(out, all); console.log('total', (all.length / 1024).toFixed(0), 'KB');
})();
