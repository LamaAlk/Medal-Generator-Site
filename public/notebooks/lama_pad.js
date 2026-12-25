// الآيباد على المكتب: مجسم خفيف بالطول، شاشته سوداء مكتوب عليها «استيراد PDF». القراءة نفسها في صفحة مستقلة بدقة الجهاز
import * as THREE from 'three';
const W = .1785, H = .2476, T = .0062, R = .0125, lin = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);
const round = (w, h, r) => { const s = new THREE.Shape(), x = w / 2, y = h / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2); s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5); return s; };
export function makePad({ react, env, font = '"IBM Plex Sans Arabic",Tahoma,sans-serif' }) {
  const G = new THREE.Group(), up = g => g.rotateX(-Math.PI / 2), c = document.createElement('canvas'); c.width = 834; c.height = 1194; const x = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const metal = react(new THREE.MeshStandardMaterial({ color: lin(.72, .42, .44), metalness: 1, roughness: .34, envMap: env, envMapIntensity: .8 })), glass = react(new THREE.MeshStandardMaterial({ color: 0x050505, roughness: .16, envMap: env, envMapIntensity: .5 })), screen = react(new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 1, roughness: .1, envMap: env, envMapIntensity: .06 }));
  const b = .0011, body = new THREE.Mesh(up(new THREE.ExtrudeGeometry(round(W - 2 * b, H - 2 * b, R - b), { depth: T - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 10 }).translate(0, 0, b)), metal);
  const face = new THREE.Mesh(up(new THREE.ShapeGeometry(round(W - .0026, H - .0026, R - .0013), 10)), glass); face.position.y = T + .00008;
  const w = W - .0165, h = H - .0165, sg = new THREE.ShapeGeometry(round(w, h, .006), 10), p = sg.attributes.position, uv = sg.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + .5, p.getY(i) / h + .5); const show = new THREE.Mesh(up(sg), screen); show.position.y = T + .00016;
  const home = new THREE.Mesh(new THREE.CylinderGeometry(.0011, .0011, .0002, 16), react(new THREE.MeshStandardMaterial({ color: 0x0d1420, roughness: .05, envMap: env }))); home.position.set(0, T + .0002, -H / 2 + .0046);
  const side = new THREE.Mesh(new THREE.BoxGeometry(.0009, .0022, .0092).translate(W / 2 + .0002, T * .55, -H / 2 + .021), metal);
  for (const o of [body, face, show, home, side]) { o.castShadow = o === body; o.receiveShadow = true; G.add(o); }
  function draw() { x.fillStyle = '#000'; x.fillRect(0, 0, 834, 1194); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = 'rtl'; x.font = `600 104px ${font}`; x.fillText('استيراد PDF', 417, 597); t.needsUpdate = true; }
  draw();
  return { group: G, mats: [metal, glass, screen, home.material], draw: () => document.fonts.load('600 100px "IBM Plex Sans Arabic"', 'استيراد PDF').catch(() => {}).then(draw) };
}
