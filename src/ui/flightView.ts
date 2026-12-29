import * as THREE from 'three';
import { bonusDistance, type Homer } from '../engine/derby';
import { crossing, fly, wall, type Flight } from '../engine/flight';
import type { Stadium } from '../engine/types';

export const TAGS = ['speed', 'launch', 'height', 'wall', 'distance'] as const;
export type Tag = (typeof TAGS)[number];
/** Where each number belongs on the canvas, in CSS pixels. `null` means it isn't up yet. */
export type TagSpots = Record<Tag, { x: number; y: number } | null>;

const COLORS = { track: '#0b1730', side: '#060d1d', grass: '#1f6b50', dirt: '#0f2036', line: '#dfe8fb', path: '#e8323f', far: '#ffcf5a', chalk: '#f6f8fd' };
const SEGMENTS = 72;
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, -z);
const flat = (color: string, more: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ color, ...more });

interface Shot { homer: Homer; flight: Flight; index: number; points: THREE.Vector3[]; group: THREE.Group; draw: (share: number) => void; dot: THREE.Mesh }
interface Camera { azimuth: number; tilt: number; center: THREE.Vector3; distance: number }

/** A tilted model of the park that draws home runs: the flight as a curtain, its path on the ground, and a camera that swings round to watch it land. */
export class FlightView {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(26, 1, 150, 6000);
  private readonly park = new THREE.Group();
  private readonly ball = new THREE.Group();
  private readonly canvas: HTMLCanvasElement;
  private readonly still: boolean;
  private readonly onTags: (spots: TagSpots) => void;
  private readonly watcher: ResizeObserver;
  private readonly corners: THREE.Vector3[];
  private readonly fence: ReturnType<typeof wall>;
  private readonly stadium: Stadium;
  private past: THREE.Group[] = [];
  private shot: Shot | null = null;
  private mode: 'quick' | 'full' = 'quick';
  private started = 0;
  private from: Camera;
  private view: Camera;
  private frame = 0;
  private size = { w: 1, h: 1 };

  constructor(canvas: HTMLCanvasElement, stadium: Stadium, still: boolean, onTags: (spots: TagSpots) => void) {
    this.canvas = canvas; this.stadium = stadium; this.still = still; this.onTags = onTags;
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.fence = wall(stadium);
    this.corners = [v3(0, 0, -70), ...this.fence.filter((_, i) => i % 7 === 0).map((p) => v3(p.x, p.height, p.z))];
    this.buildPark();
    this.buildBall();
    this.scene.add(this.park, this.ball);
    this.view = this.home();
    this.from = this.view;
    this.watcher = new ResizeObserver(() => this.resize());
    this.watcher.observe(canvas);
    this.resize();
  }

  // --- Building ---------------------------------------------------------------------------------------

  private surface(points: [number, number][], color: string, y: number) {
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, z)))), flat(color, { side: THREE.DoubleSide }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = y;
    this.park.add(mesh);
  }

  private strip(a: [number, number], b: [number, number], width: number, y = 1.2, color = COLORS.line) {
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const n = Math.hypot(dx, dz);
    const [px, pz] = [(-dz / n) * (width / 2), (dx / n) * (width / 2)];
    this.surface([[a[0] + px, a[1] + pz], [b[0] + px, b[1] + pz], [b[0] - px, b[1] - pz], [a[0] - px, a[1] - pz]], color, y);
  }

  private disc(x: number, z: number, r: number, color: string, y: number) {
    this.surface(Array.from({ length: 40 }, (_, i): [number, number] => [x + r * Math.cos((i / 40) * 2 * Math.PI), z + r * Math.sin((i / 40) * 2 * Math.PI)]), color, y);
  }

  private buildPark() {
    const { fence } = this;
    const grow = (p: { x: number; z: number }, by: number): [number, number] => { const n = Math.hypot(p.x, p.z); return [p.x * (1 + by / n), p.z * (1 + by / n)]; };
    // The base: fair ground, foul ground, and a rounded backstop.
    const [left, right] = [fence[0]!, fence.at(-1)!];
    const back = Array.from({ length: 13 }, (_, i): [number, number] => { const a = -Math.PI * (0.25 + (i / 12) * 0.5); return [62 * Math.cos(a), 62 * Math.sin(a)]; });
    const base: [number, number][] = [...fence.map((p) => grow(p, 9)), [right.x + 34, right.z - 34], ...back, [left.x - 34, left.z - 34]];
    const slab = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(base.map(([x, z]) => new THREE.Vector2(x, z))), { depth: 16, bevelEnabled: false }), [flat(COLORS.track), flat(COLORS.side)]);
    slab.rotation.x = -Math.PI / 2;
    slab.position.y = -16;
    this.park.add(slab);
    this.surface([[0, 0], ...fence.map((p) => grow(p, -15))], COLORS.grass, 0.5);
    // Infield dirt: a 95-foot arc from the mound, cut off by the foul lines.
    const arc: [number, number][] = [];
    for (let a = -90; a <= 90; a += 4) { const t = (a * Math.PI) / 180; const [x, z] = [95 * Math.sin(t), 60.5 + 95 * Math.cos(t)]; if (Math.abs(x) <= z) arc.push([x, z]); }
    this.surface([[0, 0], ...arc], COLORS.dirt, 0.8);
    const s = 63.6;
    this.surface([[0, 9], [-s + 9, s], [0, 2 * s - 9], [s - 9, s]], COLORS.grass, 1.1);
    this.disc(0, 60.5, 9, COLORS.dirt, 1.4);
    this.disc(0, 0, 13, COLORS.dirt, 1.4);
    this.strip([0, 0], [left.x, left.z], 1.6, 1.7);
    this.strip([0, 0], [right.x, right.z], 1.6, 1.7);
    for (const [x, z] of [[-s, s], [0, 2 * s], [s, s]] as const) this.disc(x, z, 3.2, COLORS.chalk, 1.9);
    this.buildWall();
    for (const p of [left, right]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 55, 6), flat(COLORS.far));
      pole.position.copy(v3(p.x, 27, p.z));
      this.park.add(pole);
    }
  }

  private buildWall() {
    const positions: number[] = [];
    const colors: number[] = [];
    const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, shade: number) => {
      const color = new THREE.Color(COLORS.chalk).multiplyScalar(shade);
      for (const p of [a, b, c, a, c, d]) { positions.push(p.x, p.y, p.z); colors.push(color.r, color.g, color.b); }
    };
    const outer = (p: { x: number; z: number }) => { const n = Math.hypot(p.x, p.z); return { x: p.x * (1 + 6 / n), z: p.z * (1 + 6 / n) }; };
    for (let i = 0; i < this.fence.length - 1; i++) {
      const [a, b] = [this.fence[i]!, this.fence[i + 1]!];
      const h = b.height;
      const [c, d] = [outer(a), outer(b)];
      // Panels facing center are brighter than the ones down the lines.
      const facing = Math.abs(b.x - a.x) / Math.hypot(b.x - a.x, b.z - a.z);
      const shade = 0.42 + facing * 0.3;
      quad(v3(a.x, 0, a.z), v3(b.x, 0, b.z), v3(b.x, h, b.z), v3(a.x, h, a.z), shade);
      quad(v3(c.x, 0, c.z), v3(d.x, 0, d.z), v3(d.x, h, d.z), v3(c.x, h, c.z), shade * 0.55);
      quad(v3(a.x, h, a.z), v3(b.x, h, b.z), v3(d.x, h, d.z), v3(c.x, h, c.z), 1);
      quad(v3(a.x, 0, a.z), v3(c.x, 0, c.z), v3(c.x, h, c.z), v3(a.x, h, a.z), shade * 0.8);
      quad(v3(b.x, 0, b.z), v3(d.x, 0, d.z), v3(d.x, h, d.z), v3(b.x, h, b.z), shade * 0.8);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    this.park.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  }

  private buildBall() {
    for (let i = 0; i < 9; i++) this.ball.add(new THREE.Mesh(new THREE.SphereGeometry(i === 0 ? 6 : 4.6 - i * 0.4, 16, 12), flat(COLORS.chalk, { transparent: i > 0, opacity: 0.7 - i * 0.065 })));
    this.ball.visible = false;
  }

  private buildShot(homer: Homer, full: boolean): Shot {
    const flight = fly(homer, this.stadium.elevation);
    const cross = crossing(flight, this.stadium);
    const last = flight.path.length - 1;
    const points = Array.from({ length: SEGMENTS + 1 }, (_, i) => {
      const f = (i / SEGMENTS) * last;
      const [a, b] = [flight.path[Math.floor(f)]!, flight.path[Math.min(last, Math.floor(f) + 1)]!];
      const u = f - Math.floor(f);
      return v3(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, a.z + (b.z - a.z) * u);
    });
    const index = Math.round(((cross?.index ?? last) / last) * SEGMENTS);
    const group = new THREE.Group();
    const arc = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), SEGMENTS, full ? 1.5 : 1.1, 5), flat(COLORS.chalk, { transparent: true, opacity: full ? 1 : 0.95 }));
    const parts = [{ mesh: arc, per: 30 }];
    group.add(arc);
    if (full) {
      const curtain: number[] = [];
      const ground: number[] = [];
      const tint: number[] = [];
      for (let i = 0; i < SEGMENTS; i++) {
        const [a, b] = [points[i]!, points[i + 1]!];
        curtain.push(a.x, 2, a.z, b.x, 2, b.z, b.x, b.y, b.z, a.x, 2, a.z, b.x, b.y, b.z, a.x, a.y, a.z);
        const n = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        const [px, pz] = [(-(b.z - a.z) / n) * 4, ((b.x - a.x) / n) * 4];
        ground.push(a.x + px, 2.6, a.z + pz, b.x + px, 2.6, b.z + pz, b.x - px, 2.6, b.z - pz, a.x + px, 2.6, a.z + pz, b.x - px, 2.6, b.z - pz, a.x - px, 2.6, a.z - pz);
        const color = new THREE.Color(i < index ? COLORS.path : COLORS.far);
        for (let k = 0; k < 6; k++) tint.push(color.r, color.g, color.b);
      }
      const sheet = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(curtain, 3));
      const track = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(ground, 3)).setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
      const veil = new THREE.Mesh(sheet, flat('#9fc0ff', { transparent: true, opacity: 0.26, side: THREE.DoubleSide, depthWrite: false }));
      const trail = new THREE.Mesh(track, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
      veil.renderOrder = 2;
      parts.push({ mesh: veil as never, per: 6 }, { mesh: trail as never, per: 6 });
      group.add(trail, veil);
    }
    const dot = new THREE.Mesh(new THREE.CircleGeometry(full ? 7 : 6, 24), flat(homer.distance >= bonusDistance(this.stadium) ? COLORS.far : COLORS.chalk));
    dot.rotation.x = -Math.PI / 2;
    dot.position.copy(points.at(-1)!).setY(3);
    group.add(dot);
    const draw = (share: number) => { for (const { mesh, per } of parts) mesh.geometry.setDrawRange(0, Math.round(share * SEGMENTS) * per); dot.visible = share >= 1; };
    draw(0);
    return { homer, flight, index, points, group, draw, dot };
  }

  // --- Cameras ----------------------------------------------------------------------------------------

  /** Pulls back just far enough to fit these points, leaving room at the edges for the numbers. */
  private fit(azimuth: number, tilt: number, points: THREE.Vector3[], room: { x: number; top: number; bottom: number }): Camera {
    const center = new THREE.Box3().setFromPoints(points).getCenter(new THREE.Vector3());
    const camera: Camera = { azimuth, tilt, center, distance: 1500 };
    const p = new THREE.Vector3();
    for (let round = 0; round < 14; round++) {
      this.place(camera);
      let [x0, x1, y0, y1] = [9, -9, 9, -9];
      for (const q of points) { p.copy(q).project(this.camera); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
      const scale = Math.max((x1 - x0) / (2 - 2 * room.x), (y1 - y0) / (2 - room.top - room.bottom));
      const half = Math.tan((this.camera.fov * Math.PI) / 360) * camera.distance;
      const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
      const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
      center.addScaledVector(right, ((x0 + x1) / 2) * half * this.camera.aspect).addScaledVector(up, ((y0 + y1) / 2 - (room.bottom - room.top) / 2) * half);
      camera.distance *= scale;
    }
    return camera;
  }

  private place({ azimuth, tilt, center, distance }: Camera) {
    const [a, e] = [(azimuth * Math.PI) / 180, (tilt * Math.PI) / 180];
    this.camera.position.copy(center).add(v3(-Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)).multiplyScalar(distance));
    this.camera.lookAt(center);
    this.camera.updateMatrixWorld();
    this.camera.updateProjectionMatrix();
  }

  private readonly home = () => this.fit(0, 36, [...this.corners, v3(0, 118, 270), v3(-190, 105, 200), v3(190, 105, 200), v3(0, 8, 455)], { x: 0.06, top: 0.07, bottom: 0.08 });

  /** Beside the flight, from inside the park, so the ball crosses the screen on its way out. */
  private side(shot: Shot): Camera {
    const turn = shot.homer.angle < 0 ? -1 : 1;
    const narrow = this.camera.aspect < 1.15;
    return this.fit(shot.homer.angle + turn * (narrow ? 42 : 56), 27, shot.points, { x: narrow ? 0.24 : 0.26, top: narrow ? 0.62 : 0.46, bottom: narrow ? 0.4 : 0.34 });
  }

  // --- Playing ----------------------------------------------------------------------------------------

  /** Shows one home run. `quick` leaves a line behind and moves on. `full` is the long look with every number. */
  show(homer: Homer, mode: 'quick' | 'full') {
    this.settle();
    this.mode = mode;
    this.shot = this.buildShot(homer, mode === 'full');
    this.scene.add(this.shot.group);
    this.from = { ...this.view, center: this.view.center.clone() };
    this.started = performance.now();
    for (const old of this.past) old.visible = mode === 'quick';
    this.run();
  }

  /** Clears the field for the next hitter. */
  clear() {
    this.settle();
    for (const old of this.past) this.discard(old);
    this.past = [];
    this.run();
  }

  /** Puts away the current home run: a quick one stays as a faint line, a long look is taken down. */
  private settle() {
    if (!this.shot) return;
    if (this.mode === 'full') this.discard(this.shot.group);
    else {
      this.shot.draw(1);
      this.shot.group.traverse((o) => { if (o instanceof THREE.Mesh && o.geometry instanceof THREE.TubeGeometry) (o.material as THREE.MeshBasicMaterial).opacity = 0.28; });
      this.past.push(this.shot.group);
    }
    this.shot = null;
    this.ball.visible = false;
  }

  private discard(group: THREE.Group) {
    this.scene.remove(group);
    group.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
  }

  private run() { cancelAnimationFrame(this.frame); this.frame = requestAnimationFrame(this.tick); }

  private readonly tick = () => {
    const { shot, mode } = this;
    const age = this.still ? 1e6 : performance.now() - this.started;
    const airtime = mode === 'full' ? 2600 : 380;
    // It leaves the bat quickly and seems to hang at the top.
    const share = shot ? Math.min(1, age / airtime) : 1;
    const goal = shot && mode === 'full' ? this.side(shot) : this.home();
    const move = Math.min(1, age / (mode === 'full' ? 3300 : 700));
    const ease = move < 0.5 ? 4 * move ** 3 : 1 - (-2 * move + 2) ** 3 / 2;
    this.view = {
      azimuth: THREE.MathUtils.lerp(this.from.azimuth, goal.azimuth, ease), tilt: THREE.MathUtils.lerp(this.from.tilt, goal.tilt, ease),
      center: this.from.center.clone().lerp(goal.center, ease), distance: THREE.MathUtils.lerp(this.from.distance, goal.distance, ease),
    };
    this.place(this.view);
    const spots: TagSpots = { speed: null, launch: null, height: null, wall: null, distance: null };
    if (shot) {
      shot.draw(share);
      this.ball.visible = share < 1 || mode === 'full';
      this.ball.children.forEach((ghost, i) => {
        const at = shot.points[Math.max(0, Math.round((share - (share < 1 ? i * 0.014 : 0)) * SEGMENTS))]!;
        ghost.position.copy(at);
        ghost.visible = i === 0 || share < 1;
      });
      if (mode === 'full') {
        const top = shot.points.reduce((best, p, i) => (p.y > shot.points[best]!.y ? i : best), 0);
        const pin = (p: THREE.Vector3) => { const q = p.clone().project(this.camera); return { x: ((q.x + 1) / 2) * this.size.w, y: ((1 - q.y) / 2) * this.size.h }; };
        const plate = v3(0, 0, 0);
        spots.speed = pin(plate);
        if (share > 0.1) spots.launch = pin(v3(0, 3, 0));
        if (share * SEGMENTS >= top) spots.height = pin(shot.points[top]!);
        if (share * SEGMENTS >= shot.index) spots.wall = pin(shot.points[shot.index]!.clone().setY(0));
        if (share >= 1) spots.distance = pin(shot.points.at(-1)!);
      }
    }
    this.onTags(spots);
    this.renderer.render(this.scene, this.camera);
    if (share < 1 || move < 1) this.frame = requestAnimationFrame(this.tick);
  };

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.size = { w, h };
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (!this.shot) this.from = this.home();
    this.run();
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.watcher.disconnect();
    this.scene.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); for (const m of [o.material].flat() as THREE.Material[]) m.dispose(); } });
    this.renderer.dispose();
  }
}
