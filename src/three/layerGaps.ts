import * as THREE from 'three';

/** «تأكد من خلو الفراغات بين الطبقات»: finds air gaps along the medal's thickness (Z) between stacked layers that overlap
 *  in plan, and optionally closes them by sliding each layer back onto the one beneath it. */
export interface LayerGap { name: string; gap: number }

const XY_MIN_OVERLAP = 0.2; // share of the smaller footprint that must overlap for two parts to count as stacked

function collect(root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  const out: { mesh: THREE.Mesh; box: THREE.Box3 }[] = [];
  root.traverse((n) => {
    const m = n as THREE.Mesh;
    if (!m.isMesh || !m.visible) return;
    let v: THREE.Object3D | null = m, vis = true;
    while (v && v !== root) { if (!v.visible) vis = false; v = v.parent; }
    if (!vis) return;
    out.push({ mesh: m, box: new THREE.Box3().setFromObject(m) });
  });
  return out;
}

function xyOverlap(a: THREE.Box3, b: THREE.Box3) {
  const w = Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x);
  const h = Math.min(a.max.y, b.max.y) - Math.max(a.min.y, b.min.y);
  if (w <= 0 || h <= 0) return 0;
  const areaA = (a.max.x - a.min.x) * (a.max.y - a.min.y), areaB = (b.max.x - b.min.x) * (b.max.y - b.min.y);
  return (w * h) / Math.max(1e-9, Math.min(areaA, areaB));
}

export function findLayerGaps(root: THREE.Object3D, eps = 0.002, fix = false): LayerGap[] {
  const parts = collect(root).sort((a, b) => a.box.min.z - b.box.min.z);
  const gaps: LayerGap[] = [];
  for (let i = 1; i < parts.length; i++) {
    const p = parts[i];
    let below = -Infinity, touching = false;
    for (let j = 0; j < i; j++) {
      const q = parts[j];
      if (xyOverlap(p.box, q.box) < XY_MIN_OVERLAP) continue;
      if (q.box.max.z >= p.box.min.z - eps) { touching = true; break; }
      below = Math.max(below, q.box.max.z);
    }
    if (touching || below === -Infinity) continue;
    const gap = p.box.min.z - below;
    if (gap <= eps) continue;
    gaps.push({ name: p.mesh.name || 'طبقة', gap });
    if (fix) {
      // slide this part down onto the one beneath (world −Z by `gap`), expressed in its parent's space
      const parent = p.mesh.parent!;
      const a = parent.worldToLocal(p.mesh.getWorldPosition(new THREE.Vector3()));
      const b = parent.worldToLocal(p.mesh.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0, -gap)));
      p.mesh.position.add(b.sub(a));
      p.mesh.updateMatrixWorld(true);
      p.box.setFromObject(p.mesh);
    }
  }
  return gaps;
}
