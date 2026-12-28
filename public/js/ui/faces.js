// Portraits: named people have their own, everyone hired gets one that stays theirs.
import { CAST } from './cast.js';
const WOMEN = new Set('Marisol Rosa Ximena Luz Paloma Inez Yadira Carmen Tasha Keisha Nadia Viktoriya Gina Pilar Alma Noor Ines Mina Vera Sol Lena Mama Aunt Night Velvet Lady Laundry Big'.split(' '));
const pool = (p) => Object.keys(CAST).filter((k) => new RegExp(`^${p}\\d+$`).test(k)), M = pool('m'), F = pool('f');
const hash = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h ^ (h >>> 13)) >>> 0; };

export function faceKey(p) {
  if (!p) return null;
  if (CAST[p.id]) return p.id;
  const name = String(p.name || p.fullName || p.id || ''); if (!name) return null;
  const l = WOMEN.has(name.split(' ')[0]) ? F : M; return l[hash(name) % l.length];
}
export const face = (p, cls = '') => { const k = typeof p === 'string' && CAST[p] ? p : faceKey(p); return k ? `<img class="face ${cls}" src="/img/people/${k}.webp" width="256" height="256" alt="" loading="lazy" decoding="async">` : ''; };
/** The same person, dressed for the 3D scene. */
export function figure(p) { const c = CAST[faceKey(p)]; return c && { kind: c[0], look: { tone: c[1], top: c[2], hair: c[3] } }; }
