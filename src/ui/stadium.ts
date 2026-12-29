import * as THREE from 'three';
import { buildBall } from './ball';

/** What the logo should do. `slam`: a pitch just hit it. `launch`: it just sent one into the seats. */
export type LogoMove = 'slam' | 'launch';
interface Options { still: boolean; logo: () => DOMRect | null; onLogo: (move: LogoMove) => void }

const TAU = Math.PI * 2;
const lerp = THREE.MathUtils.lerp;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const TOWERS = 13;
const AIM = 14; // how far in front of the camera the logo sits

/** A ballpark at night, drawn from nothing: a crowd, banks of lights, drifting confetti, and one very hard-hit ball. */
export class Stadium {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(58, 1, 0.1, 400);
  private readonly park = new THREE.Group();
  private readonly options: Options;
  private readonly time = { value: 0 };
  private readonly flash = { value: 0 };
  private readonly wave = { value: 9 };
  private readonly power = { value: 0 };
  private readonly glows: THREE.Sprite[] = [];
  private readonly bulbs: THREE.PointsMaterial[] = [];
  private readonly clouds: THREE.Mesh[] = [];
  private readonly beams: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly ball = buildBall();
  private readonly trail: THREE.Sprite[] = [];
  private readonly ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly sparks: THREE.InstancedMesh;
  private readonly sparkSeeds: { angle: number; speed: number; size: number; tilt: number }[] = [];
  private readonly confetti: THREE.InstancedMesh;
  private readonly bits: { x: number; y: number; z: number; fall: number; spin: number; phase: number }[] = [];
  private frame = 0;
  private last = 0;
  private live = false;
  private calmUntil = 0;
  private act: { kind: 'pitch' | 'homer'; start: number; long: number; struck: boolean; seat: THREE.Vector3 } | null = null;
  private nextAct = 0;
  private turn = 0;
  private burst = 9;
  private shake = 0;
  private waveFrom = 0;
  private look = new THREE.Vector2();
  private size = { w: 1, h: 1 };
  private clip = false;

  constructor(canvas: HTMLCanvasElement, options: Options) {
    this.options = options;
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    this.buildSky();
    this.buildStands();
    this.buildLights();
    this.scene.add(this.park);
    const key = new THREE.DirectionalLight('#fff4e0', 3.2);
    key.position.set(-4, 6, 8);
    const rim = new THREE.DirectionalLight('#6d9bff', 2.6);
    rim.position.set(6, -2, -4);
    this.ball.visible = false;
    this.scene.add(this.ball, key, rim, new THREE.HemisphereLight('#b9ccff', '#1a1020', 0.7));
    const streak = glow(false);
    for (let i = 0; i < 14; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: streak, color: i < 4 ? '#fff3dc' : '#ff5a4d', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      s.visible = false;
      this.trail.push(s);
      this.scene.add(s);
    }
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.975, 1, 96), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
    this.sparks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 0.06), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }), 150);
    const shades = ['#ffffff', '#ff4a55', '#ffcf5a'].map((c) => new THREE.Color(c));
    for (let i = 0; i < 150; i++) { this.sparkSeeds.push({ angle: Math.random() * TAU, speed: 0.35 + Math.random() ** 2 * 1.5, size: 0.35 + Math.random(), tilt: (Math.random() - 0.5) * 0.3 }); this.sparks.setColorAt(i, shades[i % 3]!); }
    this.confetti = this.buildConfetti();
    this.scene.add(this.ring, this.sparks, this.confetti);
    addEventListener('resize', this.resize);
    document.addEventListener('visibilitychange', this.wake);
    this.resize();
  }

  // --- Building ---------------------------------------------------------------------------------------

  /** The bowl: far away in center, close on both sides, so its rim sweeps up past the camera. */
  private static rim(angle: number, out = 0, up = 0) { return new THREE.Vector3(Math.sin(angle) * (52 + out), 15 + up + Math.sin(angle) ** 4 * 5, -Math.cos(angle) * (80 + out)); }

  private buildSky() {
    const texture = cloudTexture();
    for (const [i, [y, scale, opacity]] of ([[62, 1, 0.55], [48, 0.7, 0.35]] as const).entries()) {
      const map = texture.clone();
      map.repeat.set(2 * scale, 1);
      map.offset.set(i * 0.37, 0);
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(420, 190), new THREE.MeshBasicMaterial({ map, color: i ? '#3f6ea8' : '#28497c', transparent: true, opacity, depthWrite: false }));
      sheet.position.set(0, y, -165 + i * 10);
      this.clouds.push(sheet);
      this.park.add(sheet);
    }
    const haze = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(false), color: '#4b8ad8', transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false }));
    haze.scale.set(280, 95, 1);
    haze.position.set(0, 20, -115);
    this.park.add(haze);
  }

  private buildStands() {
    const spread = 1.72;
    const strip = (low: [number, number], high: [number, number], color: string) => {
      const points: number[] = [];
      for (let i = 0; i < 72; i++) {
        const [a, b] = [i, i + 1].map((k) => -spread + (k / 72) * spread * 2) as [number, number];
        const [p, q, r, s] = [Stadium.rim(a, ...low), Stadium.rim(b, ...low), Stadium.rim(b, ...high), Stadium.rim(a, ...high)];
        for (const v of [p, q, r, p, r, s]) points.push(v.x, v.y, v.z);
      }
      const mesh = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3)), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
      this.park.add(mesh);
    };
    strip([-20, -13.5], [0, -1.5], '#070d1c');
    strip([0, -1.5], [0.5, 0.4], '#1c2c4c');
    strip([-9.4, -7.4], [-9.2, -6.6], '#22365e');
    strip([-20.2, -20], [-20, -13.6], '#0c2c33');
    strip([-20.3, -13.7], [-20.2, -13.3], '#d9b04e');
    // Fans, most of them in shadow and a few catching the light.
    const [n, positions, colors, phases] = [9500, [] as number[], [] as number[], [] as number[]];
    const shades = ['#5a72a8', '#7f93c2', '#a9bae0', '#b83a49', '#e0b45c', '#f0f4ff', '#40598f', '#4aa892'].map((c) => new THREE.Color(c));
    for (let i = 0; i < n; i++) {
      const row = Math.random();
      const p = Stadium.rim((Math.random() * 2 - 1) * spread, -20 + row * 20, -13.2 + row * 11.4 + Math.random() * 0.5);
      positions.push(p.x, p.y, p.z);
      const c = shades[Math.floor(Math.random() ** 1.7 * shades.length)]!;
      const light = 0.35 + Math.random() * 0.65;
      colors.push(c.r * light, c.g * light, c.b * light);
      phases.push(Math.random() * 100);
    }
    const crowd = new THREE.BufferGeometry();
    crowd.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    crowd.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    crowd.setAttribute('phase', new THREE.Float32BufferAttribute(phases, 1));
    this.park.add(new THREE.Points(crowd, new THREE.ShaderMaterial({
      uniforms: { time: this.time, flash: this.flash, power: this.power, scale: { value: 1 } },
      transparent: true, depthWrite: false,
      vertexShader: `attribute float phase; attribute vec3 color; uniform float time, flash, power; varying vec3 c; varying float a;
        void main() {
          vec3 p = position; p.y += max(0.0, sin(time * 5.0 + phase * 7.0)) * flash * 0.9;
          float pop = step(0.9965 - flash * 0.05, fract(sin(floor(time * 9.0 + phase) * 12.9898 + phase * 78.233) * 43758.5453));
          c = color * (0.25 + 1.0 * power) * (1.0 + 0.25 * sin(time * 1.3 + phase)) + vec3(pop) * power;
          a = 1.0; vec4 m = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * m;
          gl_PointSize = (185.0 + pop * 520.0) / -m.z;
        }`,
      fragmentShader: 'varying vec3 c; varying float a; void main() { float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(c, a * smoothstep(0.5, 0.2, d)); }',
    })));
    // The roof truss, reaching back over the seats.
    const beams: number[] = [];
    const line = (a: THREE.Vector3, b: THREE.Vector3) => beams.push(a.x, a.y, a.z, b.x, b.y, b.z);
    for (let i = 0; i < 96; i++) {
      const [a, b] = [i, i + 1].map((k) => -spread + (k / 96) * spread * 2) as [number, number];
      line(Stadium.rim(a, 1, 1.4), Stadium.rim(b, 1, 1.4));
      line(Stadium.rim(a, 9, 5), Stadium.rim(b, 9, 5));
      line(Stadium.rim(a, 1, 1.4), Stadium.rim(b, 9, 5));
      line(Stadium.rim(b, 1, 1.4), Stadium.rim(a, 9, 5));
    }
    this.park.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(beams, 3)), new THREE.LineBasicMaterial({ color: '#4c6aa3', transparent: true, opacity: 0.4 })));
    // Grass, lit in the outfield and fading to dark at your feet.
    const turf = new THREE.PlaneGeometry(260, 110, 1, 12);
    const [far, near] = [new THREE.Color('#1c6a52'), new THREE.Color('#081226')];
    const tint = Array.from({ length: turf.attributes.position!.count }, (_, i) => near.clone().lerp(far, clamp01((turf.attributes.position!.getY(i) + 38) / 90) ** 1.6).toArray()).flat();
    turf.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
    const grass = new THREE.Mesh(turf, new THREE.MeshBasicMaterial({ vertexColors: true }));
    grass.rotation.x = -Math.PI / 2;
    grass.position.set(0, -4.9, -40);
    this.park.add(grass);
  }

  private buildLights() {
    const flare = glow(true);
    const dot = glow(false);
    for (let t = 0; t < TOWERS; t++) {
      const angle = -1.62 + (t / (TOWERS - 1)) * 3.24;
      const spots: number[] = [];
      for (let col = -2; col <= 2; col++) for (let row = 0; row < 3; row++) { const p = Stadium.rim(angle + col * 0.0145, 0, 1 + row * 1.15); spots.push(p.x, p.y, p.z); }
      const material = new THREE.PointsMaterial({ map: dot, color: '#fff6e4', size: 3.6, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 });
      this.bulbs.push(material);
      this.park.add(new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(spots, 3)), material));
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flare, color: '#dfeaff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
      s.position.copy(Stadium.rim(angle, -1, 2.2));
      this.glows.push(s);
      this.park.add(s);
    }
    // Searchlights crossing the sky.
    const ray = beamTexture();
    for (let i = 0; i < 6; i++) {
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(15, 120).translate(0, 60, 0), new THREE.MeshBasicMaterial({ map: ray, color: i % 3 === 1 ? '#ff5a62' : '#8fb8ff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      beam.position.copy(Stadium.rim(-1.05 + i * 0.42, 6, 2));
      this.beams.push(beam);
      this.park.add(beam);
    }
  }

  private buildConfetti() {
    const n = 130;
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.2, 0.11), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), n);
    const shades = ['#ffcf5a', '#e02a37', '#f6f8fd', '#4f86e8'].map((c) => new THREE.Color(c));
    for (let i = 0; i < n; i++) {
      this.bits.push({ x: (Math.random() - 0.5) * 34, y: Math.random() * 22 - 4, z: -10 - Math.random() * 24, fall: 0.7 + Math.random() * 1.3, spin: 1 + Math.random() * 4, phase: Math.random() * TAU });
      mesh.setColorAt(i, shades[i % shades.length]!);
    }
    return mesh;
  }

  // --- Control ----------------------------------------------------------------------------------------

  /** On the front page it plays. Everywhere else it holds still, behind the game. */
  show(playing: boolean) {
    if (playing === this.live) { if (!playing) this.draw(0); return; }
    this.live = playing;
    this.act = null;
    if (playing) {
      if (this.options.still) { this.power.value = 1; this.options.onLogo('slam'); this.draw(0); return; }
      this.power.value = 0;
      this.nextAct = this.time.value + 0.15;
      this.turn = 0;
    } else { this.power.value = 1; this.burst = 9; this.shake = 0; this.wave.value = 9; this.flash.value = 0; }
    this.last = performance.now();
    this.wake();
    if (!playing) this.draw(0);
  }

  /** When a real clip is playing, it brings its own stadium. This keeps the sparks and confetti on top of it. */
  withClip(on: boolean) {
    if (on === this.clip) return;
    this.clip = on;
    this.act = null;
    this.ball.visible = false;
    this.nextAct = this.time.value + 0.15;
    this.drawTrail(this.ball.position, 1, 0);
    for (const part of this.park.children) part.visible = !on;
    for (const beam of this.beams) beam.visible = true;
    if (on) this.power.value = 1;
  }

  /** A hit on cue, for moments in a clip. */
  hit() { if (this.options.still || !this.live) return; this.strike(); this.options.onLogo('slam'); }

  /** Something good happened in the game: the lights run round the park. 1 is a home run. */
  cheer(strength: number) {
    if (this.options.still || strength < 0.5) return;
    this.wave.value = 0; this.waveFrom = 0;
    this.flash.value = strength;
    this.calmUntil = performance.now() + 2200;
    this.wake();
  }

  private strike() { this.burst = 0; this.shake = 1; this.wave.value = 0; this.waveFrom = 0; this.flash.value = 1; }

  private readonly wake = () => {
    cancelAnimationFrame(this.frame);
    if (document.hidden || this.options.still) return;
    this.last = performance.now();
    if (this.live || performance.now() < this.calmUntil) this.frame = requestAnimationFrame(this.loop);
  };

  private readonly loop = () => {
    const now = performance.now();
    // Scrolled past the top, there's nothing to see, so save the battery.
    const away = this.live && scrollY > innerHeight;
    if (!away) this.draw(Math.min(0.05, (now - this.last) / 1000));
    this.last = now;
    if (this.live || now < this.calmUntil) this.frame = requestAnimationFrame(this.loop);
  };

  // --- Drawing ----------------------------------------------------------------------------------------

  /** Where the logo is, as a point in the scene, and how big the ball has to be to fill it. */
  private target(): { at: THREE.Vector3; radius: number } {
    const box = this.options.logo();
    const { w, h } = this.size;
    const [x, y, r] = box ? [box.left + box.width / 2, box.top + box.height * 0.42, box.width * 0.3] : [w / 2, h * 0.35, w * 0.12];
    const tall = Math.tan((this.camera.fov * Math.PI) / 360) * AIM;
    const at = new THREE.Vector3((x / w * 2 - 1) * tall * this.camera.aspect, (1 - y / h * 2) * tall, -AIM);
    return { at: at.applyMatrix4(this.camera.matrixWorld), radius: (r / h) * 2 * tall };
  }

  private draw(dt: number) {
    const t = (this.time.value += dt);
    const { still } = this.options;
    if (this.live && !still && !this.clip) this.choreograph(t);
    this.power.value = still || !this.live ? 1 : Math.min(1, this.power.value + (this.turn > 0 ? dt * 1.5 : 0));
    this.wave.value += dt * 1.5;
    this.flash.value *= Math.exp(-dt * 1.7);
    this.shake *= Math.exp(-dt * 7);
    this.burst += dt;

    // Hand-held sway, a kick when something is hit, and a glance after a home run.
    const jolt = this.shake * 0.5;
    const flying = this.act?.kind === 'homer' && this.act.struck;
    this.look.x = lerp(this.look.x, flying ? this.act!.seat.x * 0.045 : 0, 1 - Math.exp(-dt * 2.2));
    this.look.y = lerp(this.look.y, flying ? 1.6 : 0, 1 - Math.exp(-dt * 2.2));
    this.camera.position.set(Math.sin(t * 0.31) * 0.5 + (Math.random() - 0.5) * jolt, 1 + Math.sin(t * 0.23) * 0.2 + (Math.random() - 0.5) * jolt, 6);
    this.camera.lookAt(this.look.x + Math.sin(t * 0.17) * 0.6, (this.size.w < this.size.h ? 1 : 8.5) + this.look.y, -60);
    this.camera.rotateZ((Math.random() - 0.5) * jolt * 0.06);
    this.camera.updateMatrixWorld();

    for (const [i, sheet] of this.clouds.entries()) ((sheet.material as THREE.MeshBasicMaterial).map!).offset.x += dt * (0.004 + i * 0.004);
    for (let i = 0; i < TOWERS; i++) {
      // Towers switch on from the middle out, and a hit sends a bright ripple the same way.
      const from = Math.abs(i / (TOWERS - 1) - 0.5) * 2;
      const lit = clamp01((this.power.value * 1.7 - from) * 2.4);
      const stutter = lit < 1 && lit > 0 ? (Math.sin(t * 60 + i * 9) > 0 ? 1 : 0.35) : 1;
      const ripple = Math.exp(-(((this.wave.value - Math.abs(from - this.waveFrom)) * 5) ** 2));
      const level = lit * stutter * (0.78 + 0.06 * Math.sin(t * 2.1 + i * 1.7)) + ripple * 0.7;
      this.bulbs[i]!.opacity = Math.min(1, level * 1.3);
      const s = this.glows[i]!;
      s.material.opacity = Math.min(1, level * 0.85);
      s.scale.setScalar(22 + ripple * 34 + level * 9);
    }
    for (const [i, beam] of this.beams.entries()) {
      beam.rotation.z = Math.sin(t * (0.42 + i * 0.05) + i * 1.9) * 0.62;
      beam.material.opacity = this.power.value * ((this.clip ? 0.1 : 0.2) + this.flash.value * 0.35);
    }
    this.drawConfetti(dt, t);
    this.drawBurst();
    this.renderer.render(this.scene, this.camera);
  }

  /** First a pitch into the logo, then home runs off it, with another pitch now and then. */
  private choreograph(t: number) {
    if (!this.act) {
      if (t < this.nextAct) return;
      const kind = this.turn % 3 === 0 ? 'pitch' : 'homer';
      const angle = (Math.random() * 2 - 1) * 0.62;
      this.act = { kind, start: t, long: kind === 'pitch' ? 0.85 : 1.9, struck: false, seat: Stadium.rim(angle, -6, -3) };
      if (kind === 'homer') { this.options.onLogo('launch'); this.act.struck = true; this.burst = 0; this.shake = 0.7; }
    }
    const { kind, start, long, seat } = this.act;
    const u = clamp01((t - start) / long);
    const { at, radius } = this.target();
    let p: THREE.Vector3;
    let size: number;
    if (kind === 'pitch') {
      // Out of the lights, from a speck to the size of the logo.
      const near = u ** 3.2;
      p = new THREE.Vector3(3, 13, -96).lerp(at, near);
      p.y += Math.sin(u * Math.PI) * 1.5 * (1 - near);
      size = lerp(0.55, radius, near ** 1.3);
    } else {
      const far = 1 - (1 - u) ** 2.4;
      p = at.clone().lerp(seat, far);
      p.y += Math.sin(far ** 0.8 * Math.PI) * 17;
      size = lerp(radius * 0.8, 0.7, Math.min(1, far * 1.3) ** 0.55);
    }
    this.ball.visible = u < 1;
    this.ball.position.copy(p);
    this.ball.scale.setScalar(size);
    this.ball.rotation.set(t * 13, t * 9, t * 3);
    this.drawTrail(p, size, u < 1 ? (kind === 'pitch' ? 0.8 : 1 - u * 0.5) : 0);
    if (u < 1) return;
    this.act = null;
    this.turn++;
    if (kind === 'pitch') { this.strike(); this.options.onLogo('slam'); this.nextAct = t + (this.turn === 1 ? 2 : 1.7); } else { this.flash.value = 1; this.wave.value = 0; this.waveFrom = Math.min(1, Math.abs(seat.x) / 60); this.nextAct = t + 1.3; }
  }

  private readonly tail: THREE.Vector3[] = [];
  private drawTrail(p: THREE.Vector3, size: number, strength: number) {
    if (strength === 0) this.tail.length = 0; else { this.tail.unshift(p.clone()); this.tail.length = Math.min(this.tail.length, 28); }
    for (const [i, s] of this.trail.entries()) {
      const at = this.tail[(i + 1) * 2 - 1];
      s.visible = Boolean(at);
      if (!at) continue;
      s.position.copy(at);
      s.scale.setScalar(size * 2.7 * (1 - i / this.trail.length));
      s.material.opacity = strength * 0.6 * (1 - i / this.trail.length);
    }
  }

  private drawBurst() {
    const on = this.burst < 0.85;
    this.ring.visible = this.sparks.visible = on;
    if (!on) return;
    const { at, radius } = this.target();
    const u = this.burst / 0.85;
    const out = 1 - (1 - u) ** 3;
    this.ring.position.copy(at);
    this.ring.quaternion.copy(this.camera.quaternion);
    this.ring.scale.setScalar(radius * (1.2 + out * 6));
    this.ring.material.opacity = (1 - u) ** 2 * 0.8;
    this.sparks.position.copy(at);
    this.sparks.quaternion.copy(this.camera.quaternion);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const axis = new THREE.Vector3(0, 0, 1);
    for (const [i, s] of this.sparkSeeds.entries()) {
      const d = radius * (1 + out * s.speed * 5.5);
      m.compose(new THREE.Vector3(Math.cos(s.angle) * d, Math.sin(s.angle) * d, 0), q.setFromAxisAngle(axis, s.angle + s.tilt * u), new THREE.Vector3(s.size * radius * (1 - u) * 0.95 + 0.001, 0.9, 1));
      this.sparks.setMatrixAt(i, m);
    }
    this.sparks.instanceMatrix.needsUpdate = true;
    (this.sparks.material as THREE.MeshBasicMaterial).opacity = 1 - u ** 2;
  }

  private drawConfetti(dt: number, t: number) {
    const m = new THREE.Matrix4();
    const e = new THREE.Euler();
    const q = new THREE.Quaternion();
    const one = new THREE.Vector3(1, 1, 1);
    this.confetti.visible = this.live && this.power.value > 0.25;
    if (!this.confetti.visible) return;
    const gust = this.flash.value;
    for (const [i, b] of this.bits.entries()) {
      b.y -= b.fall * dt * (1 - gust * 1.6);
      b.x += Math.sin(t * 0.7 + b.phase) * dt * 0.6;
      if (b.y < -5) b.y = 18 + Math.random() * 3;
      m.compose(new THREE.Vector3(b.x, b.y, b.z), q.setFromEuler(e.set(t * b.spin + b.phase, t * b.spin * 0.7, b.phase)), one);
      this.confetti.setMatrixAt(i, m);
    }
    this.confetti.instanceMatrix.needsUpdate = true;
  }

  private readonly resize = () => {
    this.size = { w: innerWidth, h: innerHeight };
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = innerWidth / innerHeight;
    // Tall screens need a wider lens to keep the bowl in view.
    this.camera.fov = innerWidth < innerHeight ? 70 : 54;
    this.camera.updateProjectionMatrix();
    this.draw(0);
  };

  dispose() {
    cancelAnimationFrame(this.frame);
    removeEventListener('resize', this.resize);
    document.removeEventListener('visibilitychange', this.wake);
    this.scene.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.LineSegments) { o.geometry.dispose(); for (const m of [o.material].flat() as THREE.Material[]) m.dispose(); } });
    this.renderer.dispose();
  }
}

/** A soft round light, with or without the star streaks a camera adds. */
function glow(star: boolean): THREE.CanvasTexture {
  const n = 256;
  const el = document.createElement('canvas');
  el.width = el.height = n;
  const g = el.getContext('2d')!;
  const soft = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  for (const [stop, a] of (star ? [[0, 1], [0.06, 0.75], [0.2, 0.22], [0.5, 0.06], [1, 0]] : [[0, 1], [0.3, 0.55], [0.65, 0.14], [1, 0]]) as [number, number][]) soft.addColorStop(stop, `rgb(255 255 255 / ${a})`);
  g.fillStyle = soft;
  g.fillRect(0, 0, n, n);
  if (star) for (const [turn, long, wide] of [[0, 1, 3], [Math.PI / 2, 0.8, 2.4], [Math.PI / 4, 0.45, 1.6], [-Math.PI / 4, 0.45, 1.6]] as const) {
    g.save();
    g.translate(n / 2, n / 2);
    g.rotate(turn);
    const beam = g.createLinearGradient(-n / 2 * long, 0, n / 2 * long, 0);
    beam.addColorStop(0, 'rgb(255 255 255 / 0)'); beam.addColorStop(0.5, 'rgb(255 255 255 / 0.85)'); beam.addColorStop(1, 'rgb(255 255 255 / 0)');
    g.fillStyle = beam;
    g.beginPath(); g.ellipse(0, 0, (n / 2) * long, wide, 0, 0, TAU); g.fill();
    g.restore();
  }
  return new THREE.CanvasTexture(el);
}

/** A beam of light: bright at the lamp, soft at the sides, gone by the top. */
function beamTexture(): THREE.CanvasTexture {
  const el = document.createElement('canvas');
  el.width = 64; el.height = 256;
  const g = el.getContext('2d')!;
  for (let y = 0; y < 256; y++) {
    const up = 1 - y / 255;
    const wide = 3 + up * 29;
    const across = g.createLinearGradient(32 - wide, 0, 32 + wide, 0);
    across.addColorStop(0, 'rgb(255 255 255 / 0)'); across.addColorStop(0.5, `rgb(255 255 255 / ${(1 - up) ** 1.4})`); across.addColorStop(1, 'rgb(255 255 255 / 0)');
    g.fillStyle = across;
    g.fillRect(0, y, 64, 1);
  }
  return new THREE.CanvasTexture(el);
}

/** Tileable night clouds, built up from soft puffs. */
function cloudTexture(): THREE.CanvasTexture {
  const [w, h] = [1024, 256];
  const el = document.createElement('canvas');
  el.width = w; el.height = h;
  const g = el.getContext('2d')!;
  for (let i = 0; i < 210; i++) {
    const [x, y, r] = [Math.random() * w, h * (0.12 + Math.random() * 0.76), 24 + Math.random() * 78];
    for (const dx of [-w, 0, w]) {
      const puff = g.createRadialGradient(x + dx, y, 0, x + dx, y, r);
      puff.addColorStop(0, `rgb(255 255 255 / ${0.05 + Math.random() * 0.1})`); puff.addColorStop(1, 'rgb(255 255 255 / 0)');
      g.fillStyle = puff;
      g.fillRect(x + dx - r, y - r, r * 2, r * 2);
    }
  }
  // Fade the top and bottom edges away.
  g.globalCompositeOperation = 'destination-in';
  const edge = g.createLinearGradient(0, 0, 0, h);
  edge.addColorStop(0, 'rgb(0 0 0 / 0)'); edge.addColorStop(0.35, '#000'); edge.addColorStop(0.7, '#000'); edge.addColorStop(1, 'rgb(0 0 0 / 0)');
  g.fillStyle = edge;
  g.fillRect(0, 0, w, h);
  const texture = new THREE.CanvasTexture(el);
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}
