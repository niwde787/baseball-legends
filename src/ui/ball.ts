import * as THREE from 'three';
import type { Screen } from './route';

/** Where the ball sits on each screen: across and down as a share of the window, then size as a share of the shorter side. */
interface Pose { x: number; y: number; size: number; dim: number }
const WIDE: Record<Screen, Pose> = {
  home: { x: 0.77, y: 0.42, size: 0.76, dim: 0 }, setup: { x: 1, y: 0, size: 0.8, dim: 0.82 }, game: { x: 0.5, y: 1.3, size: 1.5, dim: 0.86 }, series: { x: 1, y: 0.1, size: 0.95, dim: 0.82 },
  season: { x: 1, y: 0.08, size: 0.9, dim: 0.82 }, derby: { x: 0, y: 1, size: 1.1, dim: 0.82 }, lab: { x: 1, y: 0.1, size: 0.9, dim: 0.82 },
};
const TALL: Record<Screen, Pose> = {
  home: { x: 0.8, y: 0.19, size: 0.98, dim: 0 }, setup: { x: 1.02, y: 0.02, size: 0.8, dim: 0.82 }, game: { x: 0.5, y: 1.22, size: 1.7, dim: 0.86 }, series: { x: 1.02, y: 0.06, size: 0.9, dim: 0.82 },
  season: { x: 1.02, y: 0.05, size: 0.85, dim: 0.82 }, derby: { x: 1.02, y: 0.03, size: 0.85, dim: 0.82 }, lab: { x: 1.02, y: 0.04, size: 0.85, dim: 0.82 },
};

export class Ball {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
  private readonly ball = new THREE.Group();
  private readonly key = new THREE.DirectionalLight('#fff1dc', 3.1);
  private readonly rim = new THREE.DirectionalLight('#5b8dff', 3.4);
  private readonly fill = new THREE.HemisphereLight('#a9c1ff', '#170d18', 0.55);
  private readonly still: boolean;
  private screen: Screen = 'home';
  private now: Pose = { ...WIDE.home };
  private spin = 0.16;
  private frame = 0;
  private tick = 0;
  private last = performance.now();
  private readonly resize = () => { this.renderer.setSize(innerWidth, innerHeight, false); if (this.still) this.draw(100); };

  constructor(canvas: HTMLCanvasElement, still: boolean) {
    this.still = still;
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.build();
    this.key.position.set(-3, 4, 5);
    this.rim.position.set(5, -1.5, -2.5);
    this.scene.add(this.ball, this.key, this.rim, this.fill);
    this.ball.rotation.set(0.5, -0.5, 0.35);
    addEventListener('resize', this.resize);
    this.renderer.setSize(innerWidth, innerHeight, false);
    if (!still) this.loop();
  }

  private build() {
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
    this.ball.add(leather, groove, stitches);
  }

  goTo(screen: Screen, cut = false) {
    if (screen !== this.screen && !cut) this.nudge(0.35);
    this.screen = screen;
    if (cut || this.still) this.draw(100);
  }

  nudge(strength: number) { if (!this.still) this.spin = Math.min(7, this.spin + strength * 6); }

  private readonly loop = () => {
    this.frame = requestAnimationFrame(this.loop);
    // Half the frames are plenty once it's just drifting in the background.
    this.tick++;
    if (this.screen !== 'home' && this.spin < 0.4 && this.tick % 2) return;
    const time = performance.now();
    const dt = Math.min(0.07, (time - this.last) / 1000);
    this.last = time;
    if (!document.hidden) this.draw(dt);
  };

  private draw(dt: number) {
    const [w, h] = [innerWidth, innerHeight];
    const goal = (w / h < 0.85 ? TALL : WIDE)[this.screen];
    const k = dt >= 100 ? 1 : 1 - Math.exp(-dt * 3.2);
    for (const key of ['x', 'y', 'size', 'dim'] as const) this.now[key] += (goal[key] - this.now[key]) * k;
    this.spin += (0.16 - this.spin) * (1 - Math.exp(-dt * 1.5));
    if (dt < 100) { this.ball.rotation.y += this.spin * dt; this.ball.rotation.x += this.spin * 0.35 * dt; }
    Object.assign(this.camera, { left: 0, right: w, top: 0, bottom: -h, near: -2000, far: 2000 });
    this.camera.updateProjectionMatrix();
    // On the front page the ball scrolls away with the headline.
    this.ball.position.set(this.now.x * w, -(this.now.y * h) + scrollY * (this.screen === 'home' ? 0.75 : 0.12), 0);
    this.ball.scale.setScalar((this.now.size * Math.min(w, h)) / 2);
    const light = 1 - this.now.dim;
    this.key.intensity = 3.1 * light; this.rim.intensity = 3.4 * (0.35 + light * 0.65); this.fill.intensity = 0.55 * light;
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    removeEventListener('resize', this.resize);
    this.scene.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
    this.renderer.dispose();
  }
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
