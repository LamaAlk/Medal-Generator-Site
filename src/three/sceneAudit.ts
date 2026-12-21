import * as THREE from 'three';

/** a read-only census of what the scene holds and what the GPU holds — for the memory audit */
const HELPER_NAMES = new Set(['StitchShadow', 'StitchHoles', 'BookFoldContactShadow', 'RingPaperHole', 'SnapSocket']);
const TEX_SLOTS = ['map', 'normalMap', 'bumpMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap', 'displacementMap',
  'emissiveMap', 'clearcoatNormalMap', 'clearcoatMap', 'clearcoatRoughnessMap', 'sheenColorMap', 'sheenRoughnessMap',
  'transmissionMap', 'thicknessMap', 'specularIntensityMap', 'specularColorMap', 'envMap', 'lightMap'];

export function auditScene(root: THREE.Object3D, renderer?: THREE.WebGLRenderer) {
  let meshes = 0, visible = 0, hidden = 0, helpers = 0, tris = 0;
  const geos = new Set<string>(), mats = new Set<string>(), texs = new Set<string>(), imgs = new Set<unknown>();
  const names = new Map<string, number>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    meshes++;
    let shown = true;
    for (let q: THREE.Object3D | null = m; q; q = q.parent) if (!q.visible) shown = false;
    if (shown) visible++; else hidden++;
    let helper = false;
    for (let q: THREE.Object3D | null = m; q; q = q.parent) if (HELPER_NAMES.has(q.name)) helper = true;
    if (helper) helpers++;
    const g = m.geometry;
    if (g) {
      geos.add(g.uuid);
      if (!helper && shown) {
        const n = g.index ? g.index.count / 3 : (g.attributes.position?.count ?? 0) / 3;
        tris += n * ((m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1);
      }
    }
    const key = m.name || '(بلا اسم)';
    names.set(key, (names.get(key) ?? 0) + 1);
    (Array.isArray(m.material) ? m.material : [m.material]).forEach((mt) => {
      if (!mt) return;
      mats.add(mt.uuid);
      const rec = mt as unknown as Record<string, unknown>;
      TEX_SLOTS.forEach((k) => {
        const t = rec[k] as THREE.Texture | null | undefined;
        if (t && (t as THREE.Texture).isTexture) { texs.add(t.uuid); if (t.image) imgs.add(t.image); }
      });
    });
  });
  const dup = [...names.entries()].filter(([n, c]) => c > 1 && n !== '(بلا اسم)').map(([n, c]) => `${n}×${c}`);
  return {
    meshes, visible, hidden, helpers,
    logicalParts: meshes - helpers,
    triangles: Math.round(tris),
    geometries: geos.size, materials: mats.size, textures: texs.size, images: imgs.size,
    repeatedNames: dup,
    unnamed: names.get('(بلا اسم)') ?? 0,
    gpu: renderer ? { geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, programs: renderer.info.programs?.length ?? 0 } : null,
  };
}
