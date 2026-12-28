import * as THREE from 'three';
import { BUNDLE_SIZE, getBreakdown } from './currencies.js';
import { NOTE_MAP } from './note-assets.js';
import { bundleSurfaces, shadowSurface } from './banknotes.js';

const clamp = x => Math.max(0, Math.min(x, 1));
const thickness = 0.092;

function paperGeometry() {
  const geo = new THREE.PlaneGeometry(1, 1, 40, 8);
  geo.addGroup(0, geo.index.count, 0);
  geo.addGroup(0, geo.index.count, 1);
  return geo;
}

function curl(geo, bend) {
  if (geo.userData.bend === bend) return;
  geo.userData.bend = bend;
  const p = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = uv.getX(i) - .5, y = uv.getY(i) - .5;
    const k = bend * (1 + .45 * y + .42 * x);
    const ripple = .12 * x * x + .017 * Math.sin(7 * x + y) + .05 * x * y + .018;
    p.setXYZ(i, k ? Math.sin(k * x) / k : x, ripple + (k ? (1 - Math.cos(k * x)) / k : 0), -y);
  }
  p.needsUpdate = true;
  geo.computeVertexNormals();
}

export class MoneyScene {
  constructor(container, { reducedMotion = false } = {}) {
    this.reducedMotion = reducedMotion;
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(0, 1, 0, -1, 1, 5000);
    this.camera.position.z = 2000;
    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    const canvas = this.renderer.domElement;
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'width:100%;height:100%;display:block;pointer-events:none';
    container.append(canvas);
    this.pile = new THREE.Group();
    const light = new THREE.DirectionalLight(0xfffaf3, 2.1);
    light.position.set(-4, 7, 4);
    this.scene.add(this.pile, light, new THREE.HemisphereLight(0xffffff, 0xe2e1ed, 1.36));
    this.paper = paperGeometry();
    this.departing = new THREE.Mesh(paperGeometry(), []);
    this.departing.visible = false;
    this.departing.frustumCulled = false;
    this.scene.add(this.departing);
    this.box = new THREE.BoxGeometry();
    this.brick = this.box.clone();
    const { uv, normal } = this.brick.attributes;
    for (let i = 0; i < uv.count; i++) {
      if (!normal.getY(i)) uv.setY(i, 10 * uv.getY(i));
    }
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry().rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shadowSurface()), transparent: true, depthWrite: false }));
    this.pile.add(this.shadow);
    this.assets = new Map();
    this.batches = [];
    this.visible = true;
    this.pointer = new THREE.Vector2();
    this.target = new THREE.Vector2();
    this.tick = this.tick.bind(this);
  }

  setReducedMotion(value) {
    this.reducedMotion = value;
    if (value) this.pointer.set(0, 0);
    this.requestFrame();
  }

  setPointer(x, y) {
    this.target.set(x, y);
    this.requestFrame();
  }

  setVisible(value) {
    this.visible = value;
    this.requestFrame();
  }

  resize(width, height, top) {
    if (!width || !height) return;
    this.width = width;
    this.compact = width <= 640;
    this.centerY = this.compact ? (top - 88) / 2 : top / 2;
    this.camera.right = width;
    this.camera.bottom = -height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(width, height, false);
    this.rebuild({ instant: true });
  }

  material(image) {
    const map = new THREE.Texture(image);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    map.needsUpdate = true;
    return new THREE.MeshLambertMaterial({ map });
  }

  async setMoney(amount, currency) {
    this.updating = this.sentAt == null && this.batches.length > 0 && this.currency === currency;
    this.sentAt = null;
    this.amount = amount;
    if (this.currency !== currency) {
      this.departing.visible = false;
      this.currency = currency;
      this.clearBatches();
      this.renderer.clear();
      this.disposeAssets();
      const assets = this.assets;
      const loader = new THREE.ImageLoader();
      this.loading = Promise.all(currency.notes.map(async denom => {
        const meta = NOTE_MAP.get(`${currency.code}:${denom}`);
        try {
          const url = new URL(import.meta.env.DEV ? `../${meta.file}` : meta.file, import.meta.url);
          const [image, reverse] = await Promise.all([
            loader.loadAsync(url.href), loader.loadAsync(url.href.replace('.webp', '-back.webp')).catch(() => null),
          ]);
          if (this.destroyed || this.assets !== assets) return;
          const face = this.material(image);
          const back = this.material(reverse || image);
          back.side = THREE.BackSide;
          back.map.repeat.y = -1;
          back.map.offset.y = 1;
          assets.set(denom, { face, back, aspect: meta.aspect });
        } catch (error) {
          console.warn(`Cannot load ${currency.code} ${denom}`, error);
        }
      }));
    }
    await this.loading;
    if (this.currency === currency && this.amount === amount) this.rebuild();
  }

  clearBatches() {
    for (const { mesh } of this.batches) {
      this.pile.remove(mesh);
      mesh.dispose();
    }
    this.batches = [];
    this.shadow.visible = false;
  }

  disposeAssets() {
    for (const { face, back, surfaces = [] } of this.assets.values()) {
      for (const mat of [face, back, ...surfaces]) {
        mat.map.dispose();
        mat.dispose();
      }
    }
    this.assets = new Map();
  }

  rebuild({ instant = false } = {}) {
    if (!this.width || !this.currency || this.destroyed) return;
    const { items, topCount, largest } = getBreakdown(this.amount, this.currency);
    const old = this.batches.at(-1);
    const last = old?.states.at(-1);
    const exit = this.departing;
    exit.visible = !instant && !this.reducedMotion && this.updating && old?.mesh.geometry === this.paper &&
      (items.find(item => item.denom === last.denom)?.count ?? 0) < old.states.length;
    if (exit.visible) {
      exit.material = old.mesh.material;
      exit.scale.set(this.pile.scale.x, this.pile.scale.x, last.d * this.pile.scale.x);
      this.exitOrigin = this.pile.localToWorld(new THREE.Vector3(last.x, last.y, last.z));
      this.exitAngle = this.angle + last.angle;
    }
    const previous = new Map();
    if (this.updating) {
      for (const { states } of this.batches) previous.set(states[0].denom, states.length);
    }
    this.clearBatches();
    this.startedAt = instant ? -Infinity : performance.now();
    this.requestFrame();
    this.updating = previous.has(largest);
    const asset = this.assets.get(largest);
    if (!asset) return;
    const packs = Math.min(1000, Math.floor(topCount / BUNDLE_SIZE));
    const loose = items.flatMap(({ denom, count }) => Array(count % BUNDLE_SIZE).fill(denom));
    const cols = packs < 24 ? 1 : Math.max(2, Math.round(Math.cbrt(packs / 16)));
    const rows = packs < 7 ? 1 : Math.max(2, Math.round(Math.cbrt(packs / 7)));
    const layers = Math.ceil(packs / (cols * rows));
    const depth = 1 / asset.aspect;
    const pitch = packs ? 0.79 - 0.11 * Math.log10(packs) : 0.88;
    const angle = packs ? -0.34 : -0.245;
    const height = layers * thickness;
    const spanX = cols * 1.03, spanZ = rows * depth * 1.05;
    const projectedWidth = spanX * Math.cos(angle) - spanZ * Math.sin(angle);
    const projectedHeight = (spanZ * Math.cos(angle) - spanX * Math.sin(angle)) * Math.sin(pitch) + height * Math.cos(pitch);
    const maxWidth = this.compact ? Math.min(246, this.width * 0.69) : this.width * 0.265;
    const unit = Math.min(maxWidth / projectedWidth, (this.compact ? 156 : this.centerY * 1.55) / projectedHeight);
    this.pitch = pitch;
    this.angle = angle;
    this.pile.scale.setScalar(unit);
    this.pile.position.set(this.width * (this.compact ? 0.5 : 0.18), -this.centerY - unit * height * Math.cos(pitch) / 2, 0);
    this.shadow.visible = true;
    this.shadow.scale.set(spanX * 1.5, 1, spanZ * 1.75);
    this.shadow.position.set(height * 0.09, -0.004, height * 0.025);
    this.shadowStrength = packs ? 1 : .48 + .25 * Math.min(1, loose.length / 10);
    const batches = new Map();
    let support;
    if (packs) {
      asset.surfaces ??= bundleSurfaces(asset.face.map.image, this.currency).map(image => this.material(image));
      const [edge, front, top] = asset.surfaces;
      edge.map.wrapT = front.map.wrapT = THREE.RepeatWrapping;
      const material = [edge, edge, top, top, front, front];
      const floor = cols * rows;
      const grouped = packs >= 200 ? Math.floor(packs / (10 * floor)) * 10 * floor : 0;
      for (let i = 0; i < packs; i++) {
        const size = i < grouped ? 10 : 1;
        if (Math.floor(i / floor) % size !== 0) continue;
        const geometry = size === 10 ? this.brick : this.box;
        if (!batches.has(geometry)) batches.set(geometry, { geometry, material, states: [] });
        const level = Math.floor(i / (cols * rows));
        const col = i % cols, row = Math.floor(i / cols) % rows;
        support = {
          x: (col - (cols - 1) / 2) * 1.03 + Math.sin(i * 4) * 0.008,
          z: (row - (rows - 1) / 2) * depth * 1.05 + Math.sin(i * 7) * 0.006,
          y: (level + size / 2) * thickness, angle: Math.sin(i * 5) * (packs < 12 ? 0.025 : 0.014),
          w: 1, h: size * thickness, d: depth, index: i, shade: 0.79 + 0.21 * (level + size) / layers + 0.07 * Math.sin(i * 4.6),
        };
        batches.get(geometry).states.push(support);
      }
    }
    const step = Math.min(0.016, 0.125 / loose.length);
    loose.forEach((denom, i) => {
      const note = this.assets.get(denom);
      if (!note) return;
      if (!batches.has(denom)) batches.set(denom, { geometry: this.paper, material: [note.face, note.back], states: [] });
      const fan = loose.length === 1 ? 0 : i / (loose.length - 1) - 0.5;
      const spread = Math.min(1, 18 / loose.length);
      const retained = batches.get(denom).states.length < (previous.get(denom) ?? 0);
      batches.get(denom).states.push({
        x: (support?.x ?? 0) + 0.12 * fan + 0.031 * Math.sin(i * 7),
        y: height + i * step + 0.004, z: (support?.z ?? 0) - fan * 0.09,
        angle: 0.33 * fan + 0.11 * Math.sin(i * 4.1) * spread,
        w: 1, h: loose.length === 1 ? 0.87 : step * 26, d: 1 / note.aspect,
        denom, retained, index: packs + i, shade: i === loose.length - 1 ? 1 : 0.68 + 0.16 * Math.sin(i * 4),
      });
    });
    this.count = packs + loose.length;
    for (const { geometry, material, states } of batches.values()) {
      const mesh = new THREE.InstancedMesh(geometry, material, states.length);
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      states.forEach(({ shade }, i) => mesh.setColorAt(i, new THREE.Color().setScalar(shade)));
      this.pile.add(mesh);
      this.batches.push({ mesh, states });
    }
  }

  send() {
    this.sentAt = performance.now();
    this.requestFrame();
  }

  requestFrame() {
    if (!this.raf && this.visible && !this.destroyed) this.raf = requestAnimationFrame(this.tick);
  }

  tick(now) {
    this.raf = 0;
    if (!this.visible || !this.width) return;
    const age = this.reducedMotion ? Infinity : Math.max(0, now - this.startedAt);
    const exit = this.departing;
    if (exit.visible) {
      const t = clamp(age / 580);
      const flip = (1 - Math.cos(Math.PI * clamp(t / .75))) / 2;
      exit.visible = t < 1;
      exit.position.copy(this.exitOrigin);
      exit.position.x += exit.scale.x * .37 * Math.sin(t * Math.PI);
      exit.position.y += (this.centerY + exit.scale.x * .75) * t ** 2.55;
      exit.position.z += 80 * t;
      exit.rotation.set(.88 - 2.18 * flip, this.exitAngle + .75 * flip, -.28 * Math.sin(Math.PI * t));
      curl(exit.geometry, 3.4 * Math.sin(Math.PI * t) ** 2);
    }
    if (!this.batches.length && !exit.visible) {
      this.renderer.clear();
      return;
    }
    this.pointer.lerp(this.target, 0.34);
    this.pile.rotation.set(this.pitch + this.pointer.y * 0.045, this.angle + this.pointer.x * 0.055, 0);
    const sending = this.sentAt != null;
    const elapsed = this.reducedMotion ? Infinity : now - this.sentAt;
    const stagger = Math.min(520, (this.count - 1) * 44);
    const animating = sending ? elapsed < stagger + 820 : age < stagger + 680;
    const single = this.count === 1 && this.batches[0]?.mesh.geometry === this.paper;
    const sweep = single && !this.updating ? Math.sin(clamp(age / 680) * Math.PI) : 0;
    curl(this.paper, 2.45 * sweep ** 2);
    const ratio = animating && this.count >= 30 ? 1 : Math.min(devicePixelRatio, 2);
    if (this.renderer.getPixelRatio() !== ratio) this.renderer.setPixelRatio(ratio);
    const unit = this.pile.scale.x;
    const inverse = this.pile.quaternion.clone().invert();
    const transform = new THREE.Object3D();
    const offset = new THREE.Vector3();
    const contact = this.updating ? 1 : .12 + .88 * clamp((age - 290) / 360) ** 2;
    this.shadow.material.opacity = this.shadowStrength * (sending ? 1 - clamp((elapsed - stagger) / 240) : contact);
    for (const { mesh, states } of this.batches) {
      const pack = mesh.geometry !== this.paper;
      states.forEach((s, i) => {
        const delay = stagger * s.index / Math.max(1, this.count - 1);
        const lift = s.retained ? 0 : 1;
        const fall = lift * (1 - clamp((age - delay) / 680)) ** 2;
        const fly = sending ? clamp((elapsed - stagger + delay) / 820) : 0;
        const wave = Math.sin(s.index * 2.41 + 1);
        const arc = Math.sin(fly * Math.PI);
        offset.set(fly ** 2 * this.width * 1.35 + (single ? -unit * .24 * sweep : wave * fall * 58),
          fall * (this.centerY + 180) + arc * (76 + wave * 52), arc * 130 + fall * 80);
        offset.applyQuaternion(inverse).divideScalar(unit);
        transform.position.set(s.x, s.y, s.z).add(offset);
        transform.rotation.set((pack ? .18 : 1.35) * (fall + arc) * wave, s.angle + wave * (fall + fly) * .62 - .48 * sweep, -fly * .55);
        transform.scale.set(s.w, s.h + (pack ? 0 : .5 * (fall + arc)), s.d);
        transform.updateMatrix();
        mesh.setMatrixAt(i, transform.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
    this.renderer.render(this.scene, this.camera);
    if (animating || this.pointer.distanceTo(this.target) > 0.002) this.requestFrame();
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.clearBatches();
    this.disposeAssets();
    this.paper.dispose();
    this.departing.geometry.dispose();
    this.box.dispose();
    this.brick.dispose();
    this.shadow.geometry.dispose();
    this.shadow.material.map.dispose();
    this.shadow.material.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
