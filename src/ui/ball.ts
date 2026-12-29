import * as THREE from 'three';

/** A baseball, one unit in radius, with its real seam and all 216 stitches. */
export function buildBall(): THREE.Group {
  const leather = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), new THREE.MeshPhysicalMaterial({ color: '#f3ecdd', roughness: 0.62, clearcoat: 0.25, clearcoatRoughness: 0.55, bumpMap: grain(), bumpScale: 0.6 }));
  // The seam of a baseball is one closed curve on the sphere.
  const at = (t: number, r: number) => new THREE.Vector3(0.7 * Math.cos(t) + 0.3 * Math.cos(3 * t), 0.7 * Math.sin(t) - 0.3 * Math.sin(3 * t), 2 * Math.sqrt(0.21) * Math.sin(2 * t)).normalize().multiplyScalar(r);
  const points = Array.from({ length: 240 }, (_, i) => at((i / 240) * Math.PI * 2, 1.0));
  const curve = new THREE.CatmullRomCurve3(points, true);
  const groove = new THREE.Mesh(new THREE.TubeGeometry(curve, 480, 0.0065, 6, true), new THREE.MeshStandardMaterial({ color: '#a89c86', roughness: 1 }));
  // Two hundred and sixteen stitches, a hundred and eight on each side, like the real thing.
  const count = 108;
  const stitches = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.0125, 0.078, 4, 8), new THREE.MeshStandardMaterial({ color: '#d3202c', roughness: 0.55 }), count * 2);
  const matrix = new THREE.Matrix4();
  const evenly = curve.getSpacedPoints(count);
  for (let i = 0; i < count; i++) {
    const p = evenly[i]!;
    const along = evenly[(i + 1) % count]!.clone().sub(evenly[(i - 1 + count) % count]!).normalize();
    const up = p.clone().normalize();
    const side = new THREE.Vector3().crossVectors(up, along);
    for (const s of [-1, 1]) {
      const lean = along.clone().multiplyScalar(0.62).addScaledVector(side, s).normalize();
      const center = up.clone().addScaledVector(side, s * 0.047).addScaledVector(along, 0.026).normalize().multiplyScalar(1.004);
      matrix.makeBasis(new THREE.Vector3().crossVectors(lean, up), lean, up).setPosition(center);
      stitches.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), matrix);
    }
  }
  const ball = new THREE.Group();
  ball.add(leather, groove, stitches);
  return ball;
}

/** Fine leather grain, drawn once. */
function grain(): THREE.CanvasTexture {
  const el = document.createElement('canvas');
  el.width = el.height = 512;
  const g = el.getContext('2d')!;
  g.fillStyle = '#808080'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 14000; i++) { const v = 96 + Math.random() * 64; g.fillStyle = `rgb(${v} ${v} ${v} / 0.5)`; g.beginPath(); g.arc(Math.random() * 512, Math.random() * 512, 0.6 + Math.random() * 1.7, 0, 7); g.fill(); }
  const texture = new THREE.CanvasTexture(el);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(5, 3);
  return texture;
}
