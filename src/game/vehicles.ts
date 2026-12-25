import * as THREE from 'three';
import { rnd } from './textures';

export interface Vehicle {
  id: string;
  group: THREE.Group;
  wheels: THREE.Mesh[];
  steeringWheel: THREE.Object3D | null;
  speed: number;
  heading: number;
  isPolice: boolean;
  isTaxi: boolean;
  isPlayerOwned: boolean;
  catalogKey: string;
  headlights: THREE.SpotLight[];
  ai?: { dir: THREE.Vector2; lane: number; speedTarget: number };
}

const envMap = (() => {
  let cached: THREE.Texture | null = null;
  return () => {
    if (cached) return cached;
    const sc = new THREE.Scene();
    const geo = new THREE.SphereGeometry(100, 16, 16);
    const above = new THREE.Color(0x7ab6f5);
    const below = new THREE.Color(0x4a4a48);
    const mat = new THREE.MeshBasicMaterial({ vertexColors: false });
    const mesh = new THREE.Mesh(geo, mat);
    sc.add(mesh);
    // gradient via canvas
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 32;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 0, 32);
    grad.addColorStop(0, '#6db3f2');
    grad.addColorStop(0.5, '#bcdcff');
    grad.addColorStop(1, '#5a5a55');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 4, 32);
    const t = new THREE.CanvasTexture(c);
    t.mapping = THREE.EquirectangularReflectionMapping;
    t.colorSpace = THREE.SRGBColorSpace;
    cached = t;
    return t;
  };
})();

export function getEnvTexture() {
  return envMap();
}

export function createVehicle(key: string, opts: { police?: boolean; taxi?: boolean; color?: number } = {}): Vehicle {
  const g = new THREE.Group();
  const color = opts.police ? 0x0d0d14 : opts.taxi ? 0xf7c400 : opts.color ?? 0xb03030;
  const paint = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.18,
    metalness: 0.75,
    envMap: envMap(),
    envMapIntensity: 1.6,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.35, metalness: 0.5 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x18222c,
    roughness: 0.05,
    metalness: 0.9,
    envMap: envMap(),
    envMapIntensity: 2.2,
    transparent: true,
    opacity: 0.85,
  });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xd8dde2, roughness: 0.1, metalness: 1, envMap: envMap(), envMapIntensity: 2 });

  const moto = key === 'bati';
  if (moto) {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.6, 2.2), paint);
    body.position.y = 0.75;
    g.add(body);
    const tank = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 12), paint);
    tank.position.set(0, 1.05, 0.2);
    tank.scale.set(1, 0.7, 1.6);
    g.add(tank);
    const bars = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.1, 0.1), chrome);
    bars.position.set(0, 1.25, 1.1);
    g.add(bars);
  } else {
    // main body
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.62, 4.7), paint);
    body.position.y = 0.72;
    body.castShadow = true;
    g.add(body);
    // cabin
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.58, 2.4), paint);
    cabin.position.set(0, 1.3, -0.15);
    cabin.castShadow = true;
    g.add(cabin);
    // greenhouse glass
    const gh = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.44, 2.44), glassMat);
    gh.position.set(0, 1.38, -0.15);
    g.add(gh);
    // hood scoop for sport
    if (key === 'zentorno' || key === 'adder') {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 0.5), darkMat);
      wing.position.set(0, 1.35, -2.2);
      wing.castShadow = true;
      g.add(wing);
      const wl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.35, 0.3), darkMat);
      wl.position.set(0.8, 1.15, -2.15);
      const wr = wl.clone();
      wr.position.x = -0.8;
      g.add(wl, wr);
    }
    // bumpers
    const fb = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.3, 0.35), darkMat);
    fb.position.set(0, 0.5, 2.4);
    const rb = fb.clone();
    rb.position.z = -2.4;
    g.add(fb, rb);
    // grill + lights
    const grill = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.25, 0.08), chrome);
    grill.position.set(0, 0.75, 2.56);
    g.add(grill);
  }

  // headlights (real spot lights, on at all times for visibility)
  const headlights: THREE.SpotLight[] = [];
  if (!moto) {
    for (const sx of [-0.75, 0.75]) {
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.1), new THREE.MeshStandardMaterial({ color: 0xfff8d8, emissive: 0xfff2b0, emissiveIntensity: 0.8 }));
      housing.position.set(sx, 0.82, 2.53);
      g.add(housing);
      const sl = new THREE.SpotLight(0xfff0c0, 60, 60, 0.55, 0.4, 1.4);
      sl.position.set(sx, 0.85, 2.5);
      sl.target.position.set(sx * 2, -0.4, 14);
      g.add(sl);
      g.add(sl.target);
      headlights.push(sl);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.15, 0.08), new THREE.MeshStandardMaterial({ color: 0x550000, emissive: 0xff2211, emissiveIntensity: 1.2 }));
      tail.position.set(sx, 0.82, -2.53);
      g.add(tail);
    }
  } else {
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), new THREE.MeshStandardMaterial({ color: 0xfff8d8, emissive: 0xfff2b0, emissiveIntensity: 1 }));
    hl.position.set(0, 1, 1.3);
    g.add(hl);
  }

  // police lightbar
  if (opts.police) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.16, 0.35), new THREE.MeshStandardMaterial({ color: 0x111111 }));
    bar.position.set(0, 1.65, 0.1);
    g.add(bar);
    const blue = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.18, 0.36), new THREE.MeshStandardMaterial({ color: 0x1144ff, emissive: 0x2244ff, emissiveIntensity: 3 }));
    blue.position.set(-0.4, 1.66, 0.1);
    const redL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.18, 0.36), new THREE.MeshStandardMaterial({ color: 0xff1111, emissive: 0xff2222, emissiveIntensity: 3 }));
    redL.position.set(0.4, 1.66, 0.1);
    blue.name = 'copBlue';
    redL.name = 'copRed';
    g.add(blue, redL);
    // livery
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.17, 0.3, 2.5), new THREE.MeshStandardMaterial({ color: 0xffffff }));
    stripe.position.set(0, 0.85, 0.1);
    g.add(stripe);
  }
  if (opts.taxi) {
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.25, 0.3), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffcc00, emissiveIntensity: 0.6 }));
    sign.position.set(0, 1.7, 0.3);
    g.add(sign);
  }

  // ---- interior: seats + dashboard + steering wheel ----
  let steeringWheel: THREE.Object3D | null = null;
  if (!moto) {
    const intMat = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.85 });
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.25, 0.5), intMat);
    dash.position.set(0, 1.22, 0.85);
    g.add(dash);
    for (const sx of [-0.48, 0.48]) {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.2, 0.6), intMat);
      seat.position.set(sx, 1.02, 0.1);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.65, 0.18), intMat);
      back.position.set(sx, 1.3, -0.2);
      g.add(seat, back);
    }
    const swGroup = new THREE.Group();
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.045, 10, 24), darkMat);
    swGroup.add(rim);
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.04), darkMat);
    swGroup.add(spoke);
    swGroup.position.set(-0.48, 1.28, 0.62);
    swGroup.rotation.x = -1.1;
    g.add(swGroup);
    steeringWheel = swGroup;
  }

  // ---- wheels ----
  const wheels: THREE.Mesh[] = [];
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.95 });
  const rimMat = chrome;
  const mkWheel = (x: number, z: number, r: number) => {
    const w = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.28, 18), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    w.add(tire);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.55, 0.3, 12), rimMat);
    rim.rotation.z = Math.PI / 2;
    w.add(rim);
    for (let s = 0; s < 4; s++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.32, r * 1.0, 0.06), rimMat);
      spoke.rotation.x = (s * Math.PI) / 4;
      w.add(spoke);
    }
    w.position.set(x, r, z);
    g.add(w);
    wheels.push(w as unknown as THREE.Mesh);
    return w;
  };
  if (moto) {
    mkWheel(0, 0.95, 0.42);
    mkWheel(0, -0.95, 0.42);
  } else {
    mkWheel(-1.05, 1.55, 0.42);
    mkWheel(1.05, 1.55, 0.42);
    mkWheel(-1.05, -1.55, 0.42);
    mkWheel(1.05, -1.55, 0.42);
  }

  return {
    id: `${key}-${Math.floor(rnd() * 1e9)}`,
    group: g,
    wheels: wheels,
    steeringWheel,
    speed: 0,
    heading: 0,
    isPolice: !!opts.police,
    isTaxi: !!opts.taxi,
    isPlayerOwned: false,
    catalogKey: key,
    headlights,
  };
}

export function updateWheels(v: Vehicle, dt: number, steer: number) {
  const spin = (v.speed * dt) / 0.42;
  for (let i = 0; i < v.wheels.length; i++) {
    const w = v.wheels[i] as unknown as THREE.Group;
    w.rotation.x -= spin;
    if (i < 2) w.rotation.y = steer * 0.55;
  }
  if (v.steeringWheel) v.steeringWheel.rotation.z = -steer * 2.4;
}

export function policeFlash(v: Vehicle, time: number) {
  const b = v.group.getObjectByName('copBlue');
  const r = v.group.getObjectByName('copRed');
  if (!b || !r) return;
  const on = Math.sin(time * 14) > 0;
  const bm = (b as THREE.Mesh).material;
  const rm = (r as THREE.Mesh).material;
  if (bm instanceof THREE.MeshStandardMaterial) bm.emissiveIntensity = on ? 6 : 0.2;
  if (rm instanceof THREE.MeshStandardMaterial) rm.emissiveIntensity = on ? 0.2 : 6;
}

const PED_COLORS = [0xd46a6a, 0x6a86d4, 0x6ad486, 0xd4c06a, 0x9a6ad4, 0xdddddd, 0x444444];

export interface Ped {
  group: THREE.Group;
  dir: THREE.Vector2;
  timer: number;
  fleeing: boolean;
  speed: number;
}

export function createPed(): Ped {
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0xc8956c, roughness: 0.9 });
  const shirt = new THREE.MeshStandardMaterial({ color: PED_COLORS[Math.floor(rnd() * PED_COLORS.length)], roughness: 0.9 });
  const pants = new THREE.MeshStandardMaterial({ color: rnd() > 0.5 ? 0x2a3140 : 0x3a3a3a, roughness: 0.9 });
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.7, 0.3), shirt);
  torso.position.y = 1.15;
  torso.castShadow = true;
  g.add(torso);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.3), skin);
  head.position.y = 1.68;
  head.castShadow = true;
  g.add(head);
  for (const sx of [-0.16, 0.16]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.6, 0.16), shirt);
    arm.position.set(sx, 1.12, 0);
    g.add(arm);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.75, 0.2), pants);
    leg.position.set(sx, 0.38, 0);
    g.add(leg);
  }
  g.userData.limbs = g.children.slice(2);
  return { group: g, dir: new THREE.Vector2(rnd() - 0.5, rnd() - 0.5).normalize(), timer: 0, fleeing: false, speed: 1.4 + rnd() };
}

export interface Dog {
  group: THREE.Group;
  dir: THREE.Vector2;
  timer: number;
}

export function createDog(): Dog {
  const g = new THREE.Group();
  const fur = new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 1 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.9), fur);
  body.position.y = 0.5;
  body.castShadow = true;
  g.add(body);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.3, 0.35), fur);
  head.position.set(0, 0.68, 0.55);
  g.add(head);
  for (const sx of [-0.12, 0.12]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 6), fur);
    ear.position.set(sx, 0.88, 0.5);
    g.add(ear);
    for (const sz of [0.3, -0.3]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.35, 0.1), fur);
      leg.position.set(sx, 0.17, sz);
      g.add(leg);
    }
  }
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.35), fur);
  tail.position.set(0, 0.62, -0.55);
  g.add(tail);
  return { group: g, dir: new THREE.Vector2(1, 0), timer: 0 };
}

export interface Heli {
  group: THREE.Group;
  rotor: THREE.Object3D;
  tailRotor: THREE.Object3D;
  heading: number;
  speed: number;
  target: THREE.Vector3;
  spotlight: THREE.SpotLight;
}

export function createPoliceHeli(): Heli {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x14161d, roughness: 0.3, metalness: 0.7, envMap: envMap(), envMapIntensity: 1.2 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(1.6, 16, 12), bodyMat);
  body.scale.set(1, 0.9, 1.8);
  body.castShadow = true;
  g.add(body);
  const glass = new THREE.MeshStandardMaterial({ color: 0x223344, roughness: 0.05, metalness: 1, transparent: true, opacity: 0.7 });
  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 10), glass);
  nose.position.set(0, 0.1, 2);
  g.add(nose);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 4.5), bodyMat);
  tail.position.set(0, 0.3, -3.6);
  g.add(tail);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.1, 0.8), bodyMat);
  fin.position.set(0, 0.8, -5.6);
  g.add(fin);
  for (const sx of [-1.2, 1.2]) {
    const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.4, 6), new THREE.MeshStandardMaterial({ color: 0x333333 }));
    skid.rotation.x = Math.PI / 2;
    skid.position.set(sx, -1.7, 0.2);
    g.add(skid);
  }
  const rotor = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.05, 9), new THREE.MeshStandardMaterial({ color: 0x222222 }));
    blade.rotation.y = (i * Math.PI) / 4;
    rotor.add(blade);
  }
  rotor.position.y = 1.9;
  g.add(rotor);
  const tailRotor = new THREE.Group();
  for (let i = 0; i < 2; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.2, 0.25), new THREE.MeshStandardMaterial({ color: 0x222222 }));
    blade.rotation.x = (i * Math.PI) / 2;
    tailRotor.add(blade);
  }
  tailRotor.position.set(0.3, 0.5, -5.6);
  g.add(tailRotor);
  const spotlight = new THREE.SpotLight(0xffffff, 300, 160, 0.32, 0.5, 1.2);
  spotlight.position.set(0, -1, 1);
  g.add(spotlight);
  g.add(spotlight.target);
  return { group: g, rotor, tailRotor, heading: 0, speed: 0, target: new THREE.Vector3(), spotlight };
}
