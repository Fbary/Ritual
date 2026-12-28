// Ritual — riempimento dell'arena: lastricato di pietre irregolari (celle di Voronoi su una griglia sfalsata con jitter), piatte a terra.
// Ogni pietra ha un suo tono attorno al colore del pavimento: alcune più scure, alcune più chiare; tra una e l'altra la fuga
// lascia vedere il piano dell'arena (la malta). Generato una volta con un seme fisso: l'arena è sempre la stessa.
// Va aggiunto al pilastro prima di anelli e raggi (fusi nella stessa mesh: disegnati dopo, ci stanno sopra).
const STEP = 1.6;                      // distanza media tra le pietre (m)
const GAP = 0.08;                      // mezza fuga (m)
const DARK = 0.2, DARK_L = 0.085;      // quota di pietre scure e di quanto (luminosità)
const LIGHT = 0.22, LIGHT_L = 0.06;    // quota di pietre chiare e di quanto
const JIT_L = 0.035;                   // variazione minuta di tutte le altre
const SEED = 11;

// taglia il poligono convesso tenendo la parte con x*nx + z*nz <= d
function clip(poly, nx, nz, d) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const da = a[0] * nx + a[1] * nz - d, db = b[0] * nx + b[1] * nz - d;
    if (da <= 0) out.push(a);
    if ((da < 0) !== (db < 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}
// fuga: ogni lato rientra di g verso l'interno
function shrink(poly, g) {
  let cx = 0, cz = 0; for (const p of poly) { cx += p[0]; cz += p[1]; } cx /= poly.length; cz /= poly.length;
  let q = poly;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    let nx = b[1] - a[1], nz = a[0] - b[0]; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    if ((cx - a[0]) * nx + (cz - a[1]) * nz > 0) { nx = -nx; nz = -nz; }
    q = clip(q, nx, nz, a[0] * nx + a[1] * nz - g); if (q.length < 3) return null;
  }
  return q;
}

// mesh piatta (y = 0, normali in su) a colori dei vertici; r: raggio fin dove arriva (sotto l'anello del bordo), base: colore del pavimento
export function makeFlagstones(r, base) {
  let seed = SEED; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  // siti: griglia sfalsata con jitter (pietre di misura simile)
  const sites = [], rowH = STEP * 0.87, lim = r + STEP;
  for (let z = -lim, row = 0; z <= lim; z += rowH, row++) for (let x = -lim; x <= lim; x += STEP) {
    sites.push([x + (row % 2) * STEP / 2 + (rnd() - 0.5) * STEP * 0.7, z + (rnd() - 0.5) * STEP * 0.7]);
  }
  // celle: un quadrato attorno al sito tagliato dalle bisettrici dei vicini, poi dal bordo (48 lati)
  const near = (STEP * 3) ** 2, pos = [], col = [], c = new THREE.Color(), hsl = {};
  new THREE.Color(base).getHSL(hsl);
  for (const s of sites) {
    let poly = [[s[0] - STEP * 2, s[1] - STEP * 2], [s[0] + STEP * 2, s[1] - STEP * 2], [s[0] + STEP * 2, s[1] + STEP * 2], [s[0] - STEP * 2, s[1] + STEP * 2]];
    for (const t of sites) {
      if (t === s) continue;
      const dx = t[0] - s[0], dz = t[1] - s[1], d2 = dx * dx + dz * dz; if (d2 > near) continue;
      const l = Math.sqrt(d2); poly = clip(poly, dx / l, dz / l, (s[0] * dx + s[1] * dz) / l + l / 2);
      if (poly.length < 3) break;
    }
    for (let k = 0; k < 48 && poly.length >= 3; k++) { const a = k / 48 * Math.PI * 2; poly = clip(poly, Math.cos(a), Math.sin(a), r); }
    const p = poly.length >= 3 ? shrink(poly, GAP) : null;
    const v = rnd(), tone = v < DARK ? -DARK_L * (0.6 + rnd() * 0.4) : v > 1 - LIGHT ? LIGHT_L * (0.6 + rnd() * 0.4) : (rnd() - 0.5) * JIT_L;
    const dh = (rnd() - 0.5) * 0.015, ds = 1 + (rnd() - 0.5) * 0.2;   // (consumati sempre: una pietra tagliata via non sposta le altre)
    if (!p) continue;
    c.setHSL(hsl.h + dh, hsl.s * ds, Math.min(0.95, hsl.l + tone));
    let cx = 0, cz = 0; for (const q of p) { cx += q[0]; cz += q[1]; } cx /= p.length; cz /= p.length;
    for (let i = 0; i < p.length; i++) {   // ventaglio dal baricentro, rivolto in su
      const a = p[i], b = p[(i + 1) % p.length];
      pos.push(cx, 0, cz, b[0], 0, b[1], a[0], 0, a[1]);
      for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({vertexColors: true}));
  m.receiveShadow = true;
  return m;
}
