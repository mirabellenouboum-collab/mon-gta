import * as THREE from 'three';
import { BLOCK, ROAD_W, GRID, HALF, CITY_SIZE } from './constants';
import { rnd, buildingTexture, roadTexture, grassTexture, rockTexture, sandTexture, facadeShopTexture, billboardTexture } from './textures';

export interface TrafficLight {
  post: THREE.Group;
  red: THREE.MeshStandardMaterial;
  green: THREE.MeshStandardMaterial;
  yellow: THREE.MeshStandardMaterial;
  phaseOffset: number;
}

export interface WorldRefs {
  trafficLights: TrafficLight[];
  lampPosts: THREE.Vector3[];
  streetLampMats: THREE.MeshStandardMaterial[];
  buildingBoxes: { box: THREE.Box3 }[];
  ocean: THREE.Mesh;
  waterMat: THREE.MeshStandardMaterial;
}

function cellCenter(i: number) {
  return -HALF + ROAD_W / 2 + i * (BLOCK + ROAD_W) + BLOCK / 2 + ROAD_W / 2 - ROAD_W / 2;
}

// grid of block start positions (left edge of sidewalk area)
function blockOrigin(i: number) {
  return -HALF + ROAD_W + i * (BLOCK + ROAD_W);
}

export function buildWorld(scene: THREE.Scene): WorldRefs {
  const world: WorldRefs = { trafficLights: [], lampPosts: [], streetLampMats: [], buildingBoxes: [], ocean: null!, waterMat: null! };

  // ---------- lighting & sky ----------
  const sun = new THREE.DirectionalLight(0xfff2dd, 3.2);
  sun.position.set(180, 320, 120);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -420;
  sun.shadow.camera.right = 420;
  sun.shadow.camera.top = 420;
  sun.shadow.camera.bottom = -420;
  sun.shadow.camera.far = 1400;
  sun.shadow.bias = -0.0004;
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(0xbcd8ff, 0x51503f, 0.9));
  const fill = new THREE.DirectionalLight(0x88aaff, 0.35);
  fill.position.set(-100, 120, -150);
  scene.add(fill);

  // ---------- ground ----------
  const grass = grassTexture();
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(9000, 9000),
    new THREE.MeshStandardMaterial({ map: grass, roughness: 1 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // ---------- ocean (south-east) ----------
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x1a6f9e,
    roughness: 0.08,
    metalness: 0.6,
    transparent: true,
    opacity: 0.94,
  });
  const ocean = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), waterMat);
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.set(2600, 0.15, 2600);
  scene.add(ocean);
  world.ocean = ocean;
  world.waterMat = waterMat;

  // ---------- beach strip ----------
  const sand = new THREE.Mesh(
    new THREE.PlaneGeometry(900, 900),
    new THREE.MeshStandardMaterial({ map: sandTexture(), roughness: 1 })
  );
  sand.rotation.x = -Math.PI / 2;
  sand.position.set(HALF + 220, 0.05, HALF + 220);
  sand.receiveShadow = true;
  scene.add(sand);

  // ---------- roads ----------
  const roadMat = new THREE.MeshStandardMaterial({ map: roadTexture(), roughness: 0.85 });
  roadMat.map!.repeat.set(1, GRID + 2);
  const roadLen = CITY_SIZE + ROAD_W * 2;
  for (let i = 0; i <= GRID; i++) {
    const p = -HALF - ROAD_W / 2 + i * (BLOCK + ROAD_W);
    const horiz = new THREE.Mesh(new THREE.PlaneGeometry(roadLen, ROAD_W), roadMat);
    horiz.rotation.x = -Math.PI / 2;
    horiz.position.set(0, 0.02, p);
    horiz.receiveShadow = true;
    scene.add(horiz);

    const vert = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W, roadLen), roadMat);
    vert.rotation.x = -Math.PI / 2;
    vert.position.set(p, 0.02, 0);
    vert.receiveShadow = true;
    scene.add(vert);

    // sidewalks
    const swMat = new THREE.MeshStandardMaterial({ color: 0x9a9a95, roughness: 0.95 });
    for (const dir of [-1, 1]) {
      const sw1 = new THREE.Mesh(new THREE.PlaneGeometry(roadLen, 3), swMat);
      sw1.rotation.x = -Math.PI / 2;
      sw1.position.set(0, 0.03, p + dir * (ROAD_W / 2 + 1.5));
      sw1.receiveShadow = true;
      scene.add(sw1);
      const sw2 = new THREE.Mesh(new THREE.PlaneGeometry(3, roadLen), swMat);
      sw2.rotation.x = -Math.PI / 2;
      sw2.position.set(p + dir * (ROAD_W / 2 + 1.5), 0.03, 0);
      sw2.receiveShadow = true;
      scene.add(sw2);
    }

    // traffic lights at intersections (animated)
    if (i % 2 === 0) {
      for (let j = 0; j <= GRID; j += 2) {
        const q = -HALF - ROAD_W / 2 + j * (BLOCK + ROAD_W);
        addTrafficLight(world, scene, p + ROAD_W / 2 + 1.2, q + ROAD_W / 2 + 1.2, (i + j) * 0.37);
      }
    }
  }

  // ---------- city blocks ----------
  const facadePalettes = [
    ['#8a8478', '#ffe9b0'], ['#6f7d86', '#dff1ff'], ['#9c8f7a', '#ffdfae'],
    ['#7b7f6e', '#e8ffd9'], ['#8d7d6d', '#ffe2c2'], ['#75716c', '#fff3d6'],
  ];
  for (let i = 0; i < GRID; i++) {
    for (let j = 0; j < GRID; j++) {
      const x = blockOrigin(i) + BLOCK / 2;
      const z = blockOrigin(j) + BLOCK / 2;
      const distC = Math.hypot(x, z) / HALF;
      const isPark = rnd() < 0.07;
      if (isPark) {
        const park = new THREE.Mesh(new THREE.PlaneGeometry(BLOCK - 6, BLOCK - 6), new THREE.MeshStandardMaterial({ color: 0x4d7038, roughness: 1 }));
        park.rotation.x = -Math.PI / 2;
        park.position.set(x, 0.04, z);
        park.receiveShadow = true;
        scene.add(park);
        for (let t = 0; t < 7; t++) addTree(scene, x + (rnd() - 0.5) * (BLOCK - 20), z + (rnd() - 0.5) * (BLOCK - 20));
        continue;
      }
      const count = distC < 0.35 ? 2 : 3;
      const w = distC < 0.35 ? 24 : 15;
      for (let b = 0; b < count; b++) {
        const [base, win] = facadePalettes[Math.floor(rnd() * facadePalettes.length)];
        const h = distC < 0.3 ? 60 + rnd() * 110 : distC < 0.6 ? 25 + rnd() * 50 : 12 + rnd() * 22;
        const bw = w + rnd() * 4;
        const bd = w + rnd() * 4;
        const bx = x + (b % 2 === 0 ? -1 : 1) * (b === 0 || b === 1 ? 12 : 0) * 0.9;
        const bz = z + (b < 2 ? (b === 0 ? -12 : 12) : (rnd() - 0.5) * 8);
        const t = buildingTexture(base, win, 0.35 + rnd() * 0.3);
        const mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.75, metalness: 0.12, envMapIntensity: 1 });
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(bw, h, bd), mat);
        mesh.position.set(bx, h / 2, bz);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        scene.add(mesh);
        world.buildingBoxes.push({ box: new THREE.Box3().setFromObject(mesh) });
        // roof detail
        const roof = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.3, 3, bd * 0.3), new THREE.MeshStandardMaterial({ color: 0x4a4a4a, roughness: 0.9 }));
        roof.position.set(bx, h + 1.5, bz);
        roof.castShadow = true;
        scene.add(roof);
      }
    }
  }

  // ---------- villas on the hills (north) ----------
  for (let v = 0; v < 8; v++) {
    const x = -300 + v * 90;
    const z = -HALF - 60 - rnd() * 120;
    addVilla(scene, world, x, z);
  }
  // a few inside city
  addVilla(scene, world, -60, -430, true);
  addVilla(scene, world, 220, -350, true);
  addVilla(scene, world, -350, 330, true);

  // ---------- mount Chilliad ----------
  buildChilliad(scene);

  // ---------- street lamps along roads ----------
  const lampMat = new THREE.MeshStandardMaterial({ color: 0x2c2f33, roughness: 0.6, metalness: 0.7 });
  for (let i = 0; i <= GRID; i += 1) {
    for (let j = 0; j < GRID * 2; j++) {
      const p = -HALF + j * ((CITY_SIZE) / (GRID * 2));
      if (j % 2 === 0) continue;
      addLamp(world, scene, lampMat, p, -HALF - ROAD_W / 2 + i * (BLOCK + ROAD_W) + (i % 2 === 0 ? 9 : -9));
    }
  }
  for (let i = 0; i <= GRID; i += 1) {
    for (let j = 0; j < GRID * 2; j++) {
      if (j % 2 === 0) continue;
      const p = -HALF + j * ((CITY_SIZE) / (GRID * 2));
      addLamp(world, scene, lampMat, -HALF - ROAD_W / 2 + i * (BLOCK + ROAD_W) + (i % 2 === 0 ? 9 : -9), p, true);
    }
  }

  // ---------- billboards ----------
  const billboards: [string, string, string, number, number, number][] = [
    ['VINEWOOD', '#101418', '#f5c518', -80, 12, 60],
    ['LIFEINVADER', '#1a6fd4', '#ffffff', 160, 10, -140],
    ['BAWSAQ', '#d41a4f', '#ffffff', -240, 14, 160],
  ];
  for (const [title, bg, fg, x, y, z] of billboards) {
    const bMat = new THREE.MeshStandardMaterial({ map: billboardTexture(title, bg, fg), emissive: 0x555555, emissiveMap: billboardTexture(title, bg, fg), roughness: 0.6 });
    const board = new THREE.Mesh(new THREE.PlaneGeometry(26, 13), bMat);
    board.position.set(x, y + 8, z);
    board.castShadow = true;
    scene.add(board);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, y + 8, 8), lampMat);
    pole.position.set(x, (y + 8) / 2, z);
    scene.add(pole);
  }

  return world;
}

function addLamp(world: WorldRefs, scene: THREE.Scene, lampMat: THREE.MeshStandardMaterial, x: number, z: number, flip = false) {
  const g = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 7, 6), lampMat);
  post.position.y = 3.5;
  post.castShadow = true;
  g.add(post);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(flip ? 2.2 : 0.3, 0.25, flip ? 0.3 : 2.2), lampMat);
  arm.position.set(flip ? -1.1 : 0, 7, flip ? 0 : -1.1);
  g.add(arm);
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfff4c0, emissive: 0xffe98a, emissiveIntensity: 1.4 });
  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.2, 0.8), bulbMat);
  bulb.position.set(flip ? -2.1 : 0, 6.9, flip ? 0 : -2.1);
  g.add(bulb);
  g.position.set(x, 0, z);
  scene.add(g);
  world.lampPosts.push(new THREE.Vector3(x, 0, z));
  world.streetLampMats.push(bulbMat);
}

function addTrafficLight(world: WorldRefs, scene: THREE.Scene, x: number, z: number, phaseOffset: number) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 5.4, 6), new THREE.MeshStandardMaterial({ color: 0x1f2225, roughness: 0.5, metalness: 0.7 }));
  pole.position.y = 2.7;
  pole.castShadow = true;
  g.add(pole);
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.7, 0.5), new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.4, metalness: 0.6 }));
  box.position.y = 5.9;
  g.add(box);
  const mk = (c: number, y: number) => {
    const m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.05 });
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 12), m);
    s.position.set(0.31, y, 0);
    s.rotation.y = Math.PI / 2;
    g.add(s);
    return m;
  };
  const red = mk(0xff2222, 6.5);
  const yellow = mk(0xffcc00, 5.9);
  const green = mk(0x22dd44, 5.3);
  g.position.set(x, 0, z);
  scene.add(g);
  world.trafficLights.push({ post: g, red, green, yellow, phaseOffset });
}

export function updateTrafficLights(lights: TrafficLight[], time: number) {
  for (const tl of lights) {
    const t = (time * 0.25 + tl.phaseOffset) % 10;
    tl.red.emissiveIntensity = t < 4.5 ? 2.2 : 0.05;
    tl.green.emissiveIntensity = t >= 4.5 && t < 9 ? 2.2 : 0.05;
    tl.yellow.emissiveIntensity = t >= 9 ? 2.2 : 0.05;
  }
}

function addTree(scene: THREE.Scene, x: number, z: number) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, 3.4, 6), new THREE.MeshStandardMaterial({ color: 0x5a4128, roughness: 1 }));
  trunk.position.y = 1.7;
  trunk.castShadow = true;
  g.add(trunk);
  const leaf = new THREE.MeshStandardMaterial({ color: 0x2f6b2c, roughness: 1 });
  for (let i = 0; i < 3; i++) {
    const s = 2.6 - i * 0.55;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(s, 2.4, 8), leaf);
    cone.position.y = 3.6 + i * 1.5;
    cone.castShadow = true;
    g.add(cone);
  }
  g.position.set(x, 0, z);
  scene.add(g);
}

export function addTreePublic(scene: THREE.Scene, x: number, z: number) {
  addTree(scene, x, z);
}

function addVilla(scene: THREE.Scene, world: WorldRefs, x: number, z: number, landmark = false) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(20, 8, 15), new THREE.MeshStandardMaterial({ color: 0xe8e2d5, roughness: 0.7 }));
  body.position.y = 4;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);
  const second = new THREE.Mesh(new THREE.BoxGeometry(13, 6, 11), new THREE.MeshStandardMaterial({ color: 0xf2ede2, roughness: 0.7 }));
  second.position.set(-2, 11, 0);
  second.castShadow = true;
  g.add(second);
  // windows band
  const glass = new THREE.MeshStandardMaterial({ color: 0x88ccee, roughness: 0.1, metalness: 0.8 });
  const win = new THREE.Mesh(new THREE.BoxGeometry(20.3, 2.2, 15.3), glass);
  win.position.y = 5;
  g.add(win);
  const win2 = new THREE.Mesh(new THREE.BoxGeometry(13.3, 1.8, 11.3), glass);
  win2.position.set(-2, 12, 0);
  g.add(win2);
  // pool
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(10, 6), new THREE.MeshStandardMaterial({ color: 0x2fa8d8, roughness: 0.05, metalness: 0.4 }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(16, 0.06, 0);
  g.add(pool);
  g.position.set(x, 0, z);
  scene.add(g);
  world.buildingBoxes.push({ box: new THREE.Box3().setFromObject(g) });
  if (landmark) addTreePublic(scene, x + 18, z + 10);
}

function buildChilliad(scene: THREE.Scene) {
  const geo = new THREE.CylinderGeometry(10, 420, 300, 24, 6);
  // jitter vertices for a natural mountain look
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y < 140) {
      pos.setX(i, pos.getX(i) + (rnd() - 0.5) * 60);
      pos.setZ(i, pos.getZ(i) + (rnd() - 0.5) * 60);
    }
  }
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ map: rockTexture(), roughness: 1 });
  const mountain = new THREE.Mesh(geo, mat);
  mountain.position.set(0, 148, -HALF - 560);
  mountain.castShadow = true;
  mountain.receiveShadow = true;
  scene.add(mountain);
  // snow cap
  const snow = new THREE.Mesh(new THREE.ConeGeometry(16, 40, 16), new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.4 }));
  snow.position.set(0, 296, -HALF - 560);
  scene.add(snow);
  // cable-car style tower at summit
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 12, 6), new THREE.MeshStandardMaterial({ color: 0x8a2f2f }));
  tower.position.set(6, 300, -HALF - 560);
  scene.add(tower);
}

export function isOnRoad(x: number, z: number) {
  const step = BLOCK + ROAD_W;
  const fx = ((x + HALF + ROAD_W / 2) % step + step) % step;
  const fz = ((z + HALF + ROAD_W / 2) % step + step) % step;
  return fx < ROAD_W || fz < ROAD_W;
}

export { CITY_SIZE, HALF };
