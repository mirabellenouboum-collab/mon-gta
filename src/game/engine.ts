import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { LOCATIONS, VEHICLE_CATALOG, HALF, CITY_SIZE, BLOCK, ROAD_W, GRID } from './constants';
import type { WorldLocation } from './constants';
import { buildWorld, updateTrafficLights, isOnRoad } from './world';
import type { WorldRefs } from './world';
import { createVehicle, updateWheels, policeFlash, createPed, createDog, createPoliceHeli } from './vehicles';
import type { Vehicle, Ped, Dog, Heli } from './vehicles';
import { WEAPONS, WEAPON_ORDER } from './types';
import type { WeaponId, HudState } from './types';
import { loadSave, saveGame } from './save';
import { rnd } from './textures';

const GRAVITY = 22;

interface Bullet {
  mesh: THREE.Mesh;
  dir: THREE.Vector3;
  speed: number;
  life: number;
  damage: number;
  fromPlayer: boolean;
}

export class Game {
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  world!: WorldRefs;
  hud: HudState;
  onHud: (h: HudState) => void;

  keys: Record<string, boolean> = {};
  mouseDown = false;
  clock = new THREE.Clock();
  raycaster = new THREE.Raycaster();

  player = {
    pos: new THREE.Vector3(0, 0, 20),
    vel: new THREE.Vector3(),
    heading: 0,
    onGround: true,
    health: 100,
    group: new THREE.Group() as THREE.Group,
    aimYaw: 0,
  };

  playerVehicles: Vehicle[] = [];
  trafficVehicles: Vehicle[] = [];
  copCars: Vehicle[] = [];
  peds: Ped[] = [];
  dogs: Dog[] = [];
  helis: Heli[] = [];
  bullets: Bullet[] = [];

  activeVehicle: Vehicle | null = null;
  cameraMode: 'chase' | 'orbit' | 'interior' = 'chase';
  camYaw = 0;
  camPitch = 0.3;
  time = 0;
  wantedTimer = 0;
  fireCooldown = 0;
  camShake = 0;

  ownedProps = new Set<string>();
  ownedVehicles = new Set<string>();
  weaponAmmo: Record<WeaponId, number> = { fist: Infinity, pistol: 0, smg: 0, rifle: 0 };
  weapon: WeaponId = 'fist';

  nearbyLocation: WorldLocation | null = null;
  missionState: { kind: 'taxi' | 'truck' | 'rob' | 'chase' | 'race' | null; target: THREE.Vector3 | null; reward: number } = { kind: null, target: null, reward: 0 };
  waypointMarker: THREE.Mesh | null = null;

  sun!: THREE.DirectionalLight;

  constructor(canvas: HTMLCanvasElement, onHud: (h: HudState) => void) {
    this.onHud = onHud;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.camera = new THREE.PerspectiveCamera(66, window.innerWidth / window.innerHeight, 0.1, 3000);

    this.hud = {
      money: 500, stars: 0, speed: 0, inVehicle: false, vehicleName: '', weapon: 'fist', ammo: Infinity,
      health: 100, prompt: null, notification: null, phoneOpen: false, weaponWheelOpen: false, speedoOpen: false,
      mission: null, waypoint: null, playerPos: { x: 0, z: 0, heading: 0 }, minimapEntities: [], ownedProps: [],
      ownedVehicles: [], phoneTab: 'contacts', gameHour: 10, wantedCooldown: 0, dead: false, busted: false,
    };

    this.buildScene();
    this.bindInput();
    this.spawnWorldPopulation();
    this.load();
    this.animate();
  }

  private buildScene() {
    const sky = new Sky();
    const skyMat = sky.material as THREE.ShaderMaterial;
    skyMat.uniforms.turbidity.value = 6;
    skyMat.uniforms.rayleigh.value = 1.6;
    skyMat.uniforms.mieCoefficient.value = 0.005;
    skyMat.uniforms.mieDirectionalG.value = 0.8;
    const sunVec = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 42), THREE.MathUtils.degToRad(150));
    skyMat.uniforms.sunPosition.value.copy(sunVec);
    sky.scale.setScalar(4500);
    this.scene.add(sky);

    this.scene.fog = new THREE.Fog(0xbcd2e8, 300, 1600);

    this.world = buildWorld(this.scene);
    this.sun = this.scene.children.find((c) => c instanceof THREE.DirectionalLight) as THREE.DirectionalLight;

    const wm = new THREE.Mesh(
      new THREE.CylinderGeometry(3, 3, 0.4, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xff3355, transparent: true, opacity: 0.7, side: THREE.DoubleSide })
    );
    wm.visible = false;
    this.scene.add(wm);
    this.waypointMarker = wm;

    const pg = this.player.group;
    const skin = new THREE.MeshStandardMaterial({ color: 0xc8956c });
    const jacket = new THREE.MeshStandardMaterial({ color: 0x2b3a4e, roughness: 0.8 });
    const jeans = new THREE.MeshStandardMaterial({ color: 0x37414f, roughness: 0.9 });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.75, 0.32), jacket);
    torso.position.y = 1.2;
    torso.castShadow = true;
    pg.add(torso);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, 0.32), skin);
    head.position.y = 1.76;
    head.castShadow = true;
    pg.add(head);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.36), new THREE.MeshStandardMaterial({ color: 0x14161a }));
    cap.position.y = 1.97;
    pg.add(cap);
    this.playerLimbs = [];
    for (const sx of [-0.18, 0.18]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.62, 0.17), jacket);
      arm.position.set(sx, 1.18, 0);
      pg.add(arm);
      this.playerLimbs.push(arm);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.78, 0.21), jeans);
      leg.position.set(sx, 0.4, 0);
      pg.add(leg);
      this.playerLimbs.push(leg);
    }
    const gun = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.16, 0.3), new THREE.MeshStandardMaterial({ color: 0x18181c, metalness: 0.8, roughness: 0.3 }));
    gun.position.set(0.22, 1.05, 0.3);
    gun.name = 'handGun';
    gun.visible = false;
    pg.add(gun);
    this.scene.add(pg);
  }

  playerLimbs: THREE.Object3D[] = [];

  private bindInput() {
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      this.keys[k] = true;
      if (k === 'p') this.hud.speedoOpen = !this.hud.speedoOpen;
      if (k === 'e' || k === 'f') this.interact();
      if (k === 'tab') {
        e.preventDefault();
        this.hud.weaponWheelOpen = !this.hud.weaponWheelOpen;
      }
      if (k === 't') this.hud.phoneOpen = !this.hud.phoneOpen;
      if (k === 'c') this.cycleCamera();
      if (k === ' ') e.preventDefault();
      if (k >= '1' && k <= '4') {
        const idx = parseInt(k) - 1;
        if (WEAPON_ORDER[idx]) this.selectWeapon(WEAPON_ORDER[idx]);
      }
    });
    window.addEventListener('keyup', (e) => {
      this.keys[e.key.toLowerCase()] = false;
    });
    const canvas = this.renderer.domElement;
    canvas.addEventListener('mousedown', (e) => {
      if (document.pointerLockElement !== canvas) {
        canvas.requestPointerLock();
        return;
      }
      if (e.button === 0) {
        this.mouseDown = true;
        this.shoot();
      }
      if (e.button === 2) this.hornOrHandbrake();
    });
    window.addEventListener('mouseup', () => (this.mouseDown = false));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === canvas) {
        this.camYaw -= e.movementX * 0.0026;
        this.camPitch = THREE.MathUtils.clamp(this.camPitch + e.movementY * 0.0022, -0.5, 1.1);
      }
    });
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  cycleCamera() {
    this.cameraMode = this.cameraMode === 'chase' ? 'interior' : this.cameraMode === 'interior' ? 'orbit' : 'chase';
  }

  hornOrHandbrake() {
    if (this.activeVehicle) this.activeVehicle.speed *= 0.4;
  }

  selectWeapon(w: WeaponId) {
    this.weapon = w;
    const gun = this.player.group.getObjectByName('handGun');
    if (gun) gun.visible = w !== 'fist';
    this.hud.weapon = w;
    this.hud.ammo = this.weaponAmmo[w];
  }

  // ---------------- interactions ----------------
  interact() {
    if (this.hud.phoneOpen || this.hud.weaponWheelOpen) return;
    if (this.activeVehicle) {
      const v = this.activeVehicle;
      v.speed = 0;
      this.activeVehicle = null;
      this.player.pos.copy(v.group.position).add(new THREE.Vector3(2.4, 0, 0));
      this.player.group.visible = true;
      this.hud.inVehicle = false;
      this.hud.vehicleName = '';
      this.hud.prompt = null;
      return;
    }
    const all = [...this.playerVehicles, ...this.trafficVehicles, ...this.copCars];
    let best: Vehicle | null = null;
    let bd = 4;
    for (const v of all) {
      const d = v.group.position.distanceTo(this.player.pos);
      if (d < bd) {
        bd = d;
        best = v;
      }
    }
    if (best) {
      this.enterVehicle(best);
      return;
    }
    const loc = this.nearbyLocation;
    if (!loc) return;
    this.locationAction(loc);
  }

  enterVehicle(v: Vehicle) {
    if (!this.playerVehicles.includes(v) && !v.isPlayerOwned && !v.isPolice) {
      this.addStars(2, 'Vol de véhicule');
      this.removeTraffic(v);
      v.isPlayerOwned = true;
      v.ai = undefined;
      this.playerVehicles.push(v);
      this.notify('Véhicule volé', VEHICLE_CATALOG[v.catalogKey]?.name ?? 'Voiture');
    } else if (v.isPolice) {
      this.addStars(3, 'Vol de voiture de police');
      v.isPlayerOwned = true;
      if (!this.playerVehicles.includes(v)) this.playerVehicles.push(v);
      const i = this.copCars.indexOf(v);
      if (i >= 0) this.copCars.splice(i, 1);
    }
    this.activeVehicle = v;
    this.player.group.visible = false;
    this.hud.inVehicle = true;
    this.hud.vehicleName = VEHICLE_CATALOG[v.catalogKey]?.name ?? (v.isPolice ? 'Police Cruiser' : v.isTaxi ? 'Taxi' : 'Véhicule');
    if (this.cameraMode === 'orbit') this.cameraMode = 'chase';
  }

  removeTraffic(v: Vehicle) {
    const i = this.trafficVehicles.indexOf(v);
    if (i >= 0) this.trafficVehicles.splice(i, 1);
  }

  locationAction(loc: WorldLocation) {
    switch (loc.kind) {
      case 'food':
        this.startJob(loc.name, loc.payout ?? 200, 'Travaillez ! Rendez-vous au point rouge');
        break;
      case 'shop':
        if (loc.id === 'shop3') {
          const w = WEAPONS[this.weapon];
          if (this.weapon === 'fist') {
            this.notify('Ammu-Nation', 'Sélectionnez une arme (Tab) puis revenez');
          } else if (this.hud.money >= w.price) {
            this.addMoney(-w.price);
            this.weaponAmmo[this.weapon] += w.ammoPerBuy;
            this.hud.ammo = this.weaponAmmo[this.weapon];
            this.notify('Ammu-Nation', `+${w.ammoPerBuy} munitions ${w.name}`);
          } else {
            this.notify('Ammu-Nation', `Fonds insuffisants (${w.price}$)`);
          }
        } else {
          this.startRobbery(loc);
        }
        break;
      case 'concession':
        this.hud.phoneOpen = true;
        this.hud.phoneTab = 'concessions';
        this.notify('Concession', 'Choisissez un véhicule dans le téléphone');
        break;
      case 'garage':
      case 'parking':
      case 'villa':
        if (!this.ownedProps.has(loc.id)) {
          this.buyProperty(loc.id);
        } else {
          this.notify(loc.name, 'Bienvenue chez vous ! Progression sauvegardée.');
          this.doSave();
        }
        break;
      case 'job':
        this.startJob(loc.name, loc.payout ?? 300, 'Rendez-vous au point rouge pour la livraison');
        break;
      case 'event':
        if (loc.id === 'event_race') this.startRace();
        else this.startJob(loc.name, loc.payout ?? 500, 'Événement social terminé !');
        break;
      case 'mission':
        if (loc.id === 'mission_rob') this.startRobberyMission();
        else this.startChaseMission();
        break;
      case 'landmark':
      case 'park':
        this.notify(loc.name, loc.desc ?? '');
        break;
    }
  }

  startJob(name: string, reward: number, desc: string) {
    const t = this.randomRoadPoint();
    this.missionState = { kind: rnd() > 0.5 ? 'taxi' : 'truck', target: t, reward };
    this.hud.mission = { title: `Travail : ${name}`, desc };
    this.setWaypoint(t.x, t.z, 'Objectif');
    this.notify('Mission lancée', desc);
  }

  startRobbery(loc: WorldLocation) {
    this.addStars(2, 'Braquage de magasin');
    const gain = 400 + Math.floor(rnd() * 900);
    this.addMoney(gain);
    this.notify('Caisse volée !', `+${gain}$ — la police arrive, fuyez !`);
  }

  startRobberyMission() {
    const reward = 2500 + Math.floor(rnd() * 2500);
    this.missionState = { kind: 'rob', target: this.randomRoadPoint(), reward };
    this.hud.mission = { title: 'Braquage d’entrepôt', desc: 'Ramenez le butin au point de fuite' };
    this.addStars(3, 'Braquage');
    const loot = this.missionState.target!;
    this.setWaypoint(loot.x, loot.z, 'Butin');
    this.addMoney(Math.floor(reward * 0.4));
    this.notify('Butin ramassé', `Acompte : ${Math.floor(reward * 0.4)}$ — fuyez au point rouge`);
  }

  startChaseMission() {
    const reward = 1800 + Math.floor(rnd() * 1800);
    this.missionState = { kind: 'chase', target: this.randomRoadPoint(), reward };
    this.hud.mission = { title: 'Fugue en ville', desc: 'Semez la police pour empocher la prime' };
    this.addStars(4, 'Casse');
    this.wantedTimer = 40;
  }

  startRace() {
    const t = new THREE.Vector3(-CITY_SIZE / 3, 0, CITY_SIZE / 3);
    this.missionState = { kind: 'race', target: t, reward: 2000 };
    this.hud.mission = { title: 'Course de rue', desc: 'Rejoignez la ligne d’arrivée en voiture !' };
    this.setWaypoint(t.x, t.z, 'Arrivée');
    this.notify('Course de rue', 'Soyez le plus rapide : +2000$');
  }

  randomRoadPoint() {
    for (let tries = 0; tries < 60; tries++) {
      const x = (rnd() - 0.5) * CITY_SIZE * 0.9;
      const z = (rnd() - 0.5) * CITY_SIZE * 0.9;
      if (isOnRoad(x, z)) return new THREE.Vector3(x, 0, z);
    }
    return new THREE.Vector3(0, 0, 0);
  }

  setWaypoint(x: number, z: number, name: string) {
    this.hud.waypoint = { x, z, name };
    if (this.waypointMarker) {
      this.waypointMarker.position.set(x, 0.3, z);
      this.waypointMarker.visible = true;
    }
  }

  // ---------------- wanted system ----------------
  addStars(n: number, reason: string) {
    const before = this.hud.stars;
    this.hud.stars = Math.min(5, this.hud.stars + n);
    if (this.hud.stars > before) {
      this.notify(`★ ${reason}`, `Recherche : ${this.hud.stars} étoile(s)`);
      this.spawnCopPursuit(this.hud.stars);
    }
    this.wantedTimer = Math.max(this.wantedTimer, 25 + this.hud.stars * 8);
  }

  spawnCopPursuit(stars: number) {
    const count = Math.min(5, stars);
    for (let i = this.copCars.length; i < count; i++) {
      const v = createVehicle('police', { police: true });
      const ang = rnd() * Math.PI * 2;
      v.group.position.set(this.playerPos().x + Math.cos(ang) * 90, 0, this.playerPos().z + Math.sin(ang) * 90);
      this.scene.add(v.group);
      this.copCars.push(v);
    }
    if (stars >= 3 && this.helis.length < 1) {
      const h = createPoliceHeli();
      h.group.position.set(this.playerPos().x + 60, 55, this.playerPos().z + 60);
      this.scene.add(h.group);
      this.helis.push(h);
    }
  }

  // ---------------- shooting ----------------
  shoot() {
    if (this.hud.phoneOpen || this.hud.weaponWheelOpen) return;
    const w = WEAPONS[this.weapon];
    if (this.fireCooldown > 0) return;
    this.fireCooldown = 1 / w.fireRate;
    if (this.weapon === 'fist') {
      this.meleeHit();
      return;
    }
    if (this.weaponAmmo[this.weapon] <= 0) {
      this.notify('Plus de munitions', 'Achetez-en à Ammu-Nation');
      return;
    }
    this.weaponAmmo[this.weapon]--;
    this.hud.ammo = this.weaponAmmo[this.weapon];
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    const origin = this.activeVehicle ? this.activeVehicle.group.position.clone().setY(1.4) : this.player.pos.clone().setY(1.4);
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffee88 }));
    mesh.position.copy(origin).add(dir.clone().multiplyScalar(1.2));
    this.scene.add(mesh);
    this.bullets.push({ mesh, dir, speed: 220, life: w.range / 220, damage: w.damage, fromPlayer: true });
    this.camShake = 0.12;
  }

  meleeHit() {
    const origin = this.activeVehicle ? this.activeVehicle.group.position : this.player.pos;
    for (const p of this.peds) {
      if (p.group.position.distanceTo(origin) < 2.4) {
        this.hurtPed(p, 25);
        this.addStars(1, 'Agression');
        return;
      }
    }
  }

  hurtPed(p: Ped, dmg: number) {
    p.fleeing = true;
    this.scene.remove(p.group);
    const i = this.peds.indexOf(p);
    if (i >= 0) this.peds.splice(i, 1);
    if (rnd() > 0.55) {
      const drop = 20 + Math.floor(rnd() * 120);
      this.addMoney(drop);
      this.notify('Argent trouvé', `+${drop}$`);
    }
  }

  hitPedByBullet(pos: THREE.Vector3, dmg: number) {
    for (const p of this.peds) {
      if (p.group.position.distanceTo(pos) < 1.4) {
        this.hurtPed(p, dmg);
        this.addStars(2, 'Tir sur civil');
        return true;
      }
    }
    for (const d of this.dogs) {
      if (d.group.position.distanceTo(pos) < 1.2) {
        this.scene.remove(d.group);
        const i = this.dogs.indexOf(d);
        if (i >= 0) this.dogs.splice(i, 1);
        return true;
      }
    }
    return false;
  }

  // ---------------- money ----------------
  addMoney(n: number) {
    this.hud.money = Math.max(0, this.hud.money + n);
  }

  notify(text: string, sub?: string) {
    this.hud.notification = { text, sub, id: Math.random() };
  }

  // ---------------- persistence ----------------
  async load() {
    const data = await loadSave();
    if (data) {
      this.hud.money = Number(data.money);
      this.hud.stars = data.wanted_stars;
      this.ownedProps = new Set(data.owned_properties ?? []);
      this.ownedVehicles = new Set(data.owned_vehicles ?? []);
      this.hud.ownedProps = [...this.ownedProps];
      this.hud.ownedVehicles = [...this.ownedVehicles];
      for (const [k, v] of Object.entries(data.weapon_ammo ?? {})) {
        if (k in this.weaponAmmo) this.weaponAmmo[k as WeaponId] = v === -1 ? Infinity : (v as number);
      }
      if (data.pos_x || data.pos_z) this.player.pos.set(data.pos_x, 0, data.pos_z);
      this.hud.ammo = this.weaponAmmo[this.weapon];
      this.notify('Sauvegarde chargée', `Solde : ${this.hud.money.toLocaleString('fr-FR')}$`);
    } else {
      await saveGame({ money: 500, wanted_stars: 0, owned_properties: [], owned_vehicles: [], weapon_ammo: {}, pos_x: 0, pos_y: 0, pos_z: 20 });
    }
  }

  saveTimer = 0;
  doSave() {
    saveGame({
      money: this.hud.money,
      wanted_stars: this.hud.stars,
      owned_properties: [...this.ownedProps],
      owned_vehicles: [...this.ownedVehicles],
      weapon_ammo: Object.fromEntries(WEAPON_ORDER.map((w) => [w, this.weaponAmmo[w] === Infinity ? -1 : this.weaponAmmo[w]])),
      pos_x: this.player.pos.x,
      pos_y: 0,
      pos_z: this.player.pos.z,
    });
  }

  // ---------------- spawning ----------------
  spawnWorldPopulation() {
    const keys = Object.keys(VEHICLE_CATALOG);
    for (let i = 0; i < 26; i++) {
      const key = keys[Math.floor(rnd() * keys.length)];
      const cat = VEHICLE_CATALOG[key];
      const v = createVehicle(key, { color: cat.color });
      const x = (rnd() - 0.5) * CITY_SIZE * 0.8;
      const z = (rnd() - 0.5) * CITY_SIZE * 0.8;
      v.group.position.set(x, 0, z);
      v.heading = rnd() * Math.PI * 2;
      v.group.rotation.y = v.heading;
      this.scene.add(v.group);
      this.trafficVehicles.push(v);
    }
    for (let i = 0; i < 3; i++) {
      const v = createVehicle('police', { police: true });
      v.group.position.set((rnd() - 0.5) * CITY_SIZE * 0.6, 0, (rnd() - 0.5) * CITY_SIZE * 0.6);
      this.scene.add(v.group);
      this.copCars.push(v);
    }
    for (let i = 0; i < 4; i++) {
      const v = createVehicle('sentinel', { taxi: true, color: 0xf7c400 });
      v.group.position.set((rnd() - 0.5) * CITY_SIZE * 0.6, 0, (rnd() - 0.5) * CITY_SIZE * 0.6);
      this.scene.add(v.group);
      this.trafficVehicles.push(v);
    }
    for (let i = 0; i < 60; i++) {
      const p = createPed();
      p.group.position.set((rnd() - 0.5) * CITY_SIZE * 0.9, 0, (rnd() - 0.5) * CITY_SIZE * 0.9);
      this.scene.add(p.group);
      this.peds.push(p);
    }
    for (let i = 0; i < 10; i++) {
      const d = createDog();
      d.group.position.set((rnd() - 0.5) * CITY_SIZE * 0.8, 0, (rnd() - 0.5) * CITY_SIZE * 0.8);
      this.scene.add(d.group);
      this.dogs.push(d);
    }
  }

  spawnPlayerVehicle(key: string) {
    const cat = VEHICLE_CATALOG[key];
    const v = createVehicle(key, { color: cat.color });
    v.isPlayerOwned = true;
    v.group.position.copy(this.playerPos()).add(new THREE.Vector3(4, 0, 0));
    this.scene.add(v.group);
    this.playerVehicles.push(v);
    this.ownedVehicles.add(key);
    this.hud.ownedVehicles = [...this.ownedVehicles];
    this.notify('Livraison !', cat.name);
    this.doSave();
  }

  callTaxi() {
    const v = createVehicle('sentinel', { taxi: true, color: 0xf7c400 });
    v.group.position.copy(this.playerPos()).add(new THREE.Vector3(5, 0, 0));
    this.scene.add(v.group);
    this.trafficVehicles.push(v);
    this.notify('Taxi appelé', 'Votre taxi arrive juste à côté');
  }

  callPersonalCar() {
    if (this.ownedVehicles.size === 0) {
      this.notify('Aucun véhicule', 'Achetez-en un en concession');
      return;
    }
    const key = [...this.ownedVehicles][this.ownedVehicles.size - 1];
    this.spawnPlayerVehicle(key);
  }

  setPhoneTab(t: string) {
    this.hud.phoneTab = t;
  }

  buyVehicle(key: string) {
    const cat = VEHICLE_CATALOG[key];
    if (!cat) return;
    if (this.ownedVehicles.has(key)) {
      this.spawnPlayerVehicle(key);
      this.hud.phoneOpen = false;
      return;
    }
    if (this.hud.money < cat.price) {
      this.notify('Fonds insuffisants', `${cat.name} coûte ${cat.price.toLocaleString('fr-FR')}$`);
      return;
    }
    this.addMoney(-cat.price);
    this.spawnPlayerVehicle(key);
    this.hud.phoneOpen = false;
  }

  buyProperty(id: string) {
    const loc = LOCATIONS.find((l) => l.id === id);
    if (!loc || this.ownedProps.has(id)) return;
    if (this.hud.money < (loc.price ?? 0)) {
      this.notify('Fonds insuffisants', `${loc.name} coûte ${(loc.price ?? 0).toLocaleString('fr-FR')}$`);
      return;
    }
    this.addMoney(-(loc.price ?? 0));
    this.ownedProps.add(id);
    this.hud.ownedProps = [...this.ownedProps];
    this.notify('Bien acheté !', loc.name);
    this.doSave();
  }

  // ---------------- main loop ----------------
  animate = () => {
    requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.time += dt;
    this.updatePlayer(dt);
    this.updateVehicles(dt);
    this.updateCops(dt);
    this.updateHelis(dt);
    this.updatePeds(dt);
    this.updateBullets(dt);
    this.updateWorld(dt);
    this.updateCamera(dt);
    this.updateHud();
    this.pushHud();
    this.renderer.render(this.scene, this.camera);
  };

  pushTimer = 0;
  pushHud() {
    this.pushTimer += 1;
    if (this.pushTimer % 3 === 0) this.onHud({ ...this.hud });
  }

  updateWorld(dt: number) {
    updateTrafficLights(this.world.trafficLights, this.time);
    this.world.waterMat.roughness = 0.06 + Math.sin(this.time * 0.7) * 0.02;
    this.world.ocean.position.y = 0.15 + Math.sin(this.time * 0.8) * 0.08;
    const hour = (10 + this.time * 0.02) % 24;
    this.hud.gameHour = hour;
    const sunAngle = ((hour - 6) / 12) * Math.PI;
    const dayLight = Math.max(0.1, Math.sin(sunAngle));
    this.sun.position.set(Math.cos(sunAngle) * 300, dayLight * 320 + 20, 140);
    this.sun.intensity = dayLight * 3 + 0.2;

    if (this.hud.stars > 0) {
      this.wantedTimer -= dt;
      const pp = this.playerPos();
      const far = this.copCars.every((c) => c.group.position.distanceTo(pp) > 110) &&
        (this.helis.length === 0 || this.helis[0].group.position.distanceTo(pp) > 130);
      if (this.wantedTimer <= 0 || (far && this.wantedTimer < 40)) {
        this.hud.stars--;
        this.wantedTimer = 15;
        if (this.hud.stars === 0) {
          this.notify('Vous avez semé la police', '');
          for (const c of this.copCars) this.scene.remove(c.group);
          this.copCars.length = 0;
          for (const h of this.helis) this.scene.remove(h.group);
          this.helis.length = 0;
        }
      }
    }
    this.checkMission();
    this.saveTimer += dt;
    if (this.saveTimer > 30) {
      this.saveTimer = 0;
      this.doSave();
    }
  }

  checkMission() {
    const ms = this.missionState;
    if (!ms.kind || !ms.target) return;
    const pos = this.playerPos();
    if (pos.distanceTo(ms.target) < 8) {
      if (ms.kind === 'race' && !this.activeVehicle) return;
      this.addMoney(ms.reward);
      this.notify('Mission réussie !', `+${ms.reward}$`);
      this.hud.mission = null;
      this.missionState = { kind: null, target: null, reward: 0 };
      if (this.waypointMarker) this.waypointMarker.visible = false;
      this.hud.waypoint = null;
      return;
    }
    if (ms.kind === 'chase') {
      this.wantedTimer = Math.max(this.wantedTimer, 1);
      if (this.hud.stars === 0) {
        this.addMoney(ms.reward);
        this.notify('Fugue réussie !', `+${ms.reward}$`);
        this.hud.mission = null;
        this.missionState = { kind: null, target: null, reward: 0 };
      }
    }
    if (ms.kind === 'rob') {
      this.wantedTimer = Math.max(this.wantedTimer, 1);
    }
  }

  playerPos(): THREE.Vector3 {
    return this.activeVehicle ? this.activeVehicle.group.position : this.player.pos;
  }

  // ---------------- player movement ----------------
  updatePlayer(dt: number) {
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.mouseDown && WEAPONS[this.weapon].auto) this.shoot();
    if (this.hud.phoneOpen || this.hud.weaponWheelOpen) return;

    if (this.activeVehicle) {
      this.driveVehicle(this.activeVehicle, dt, true);
      this.player.pos.copy(this.activeVehicle.group.position);
      return;
    }

    const speed = this.keys['shift'] ? 11 : 5.2;
    const f = new THREE.Vector3(Math.sin(this.camYaw), 0, Math.cos(this.camYaw));
    const r = new THREE.Vector3(f.z, 0, -f.x);
    const move = new THREE.Vector3();
    if (this.keys['w'] || this.keys['z']) move.add(f);
    if (this.keys['s']) move.sub(f);
    if (this.keys['a'] || this.keys['q']) move.sub(r);
    if (this.keys['d']) move.add(r);
    if (move.lengthSq() > 0) {
      move.normalize().multiplyScalar(speed * dt);
      this.player.pos.add(move);
      this.player.heading = Math.atan2(move.x, move.z);
    }
    this.player.aimYaw = -this.camYaw;
    this.player.vel.y -= GRAVITY * dt;
    this.player.pos.y += this.player.vel.y * dt;
    const groundY = this.groundHeight(this.player.pos.x, this.player.pos.z);
    if (this.player.pos.y <= groundY) {
      this.player.pos.y = groundY;
      this.player.vel.y = 0;
      this.player.onGround = true;
      if (this.keys[' ']) this.player.vel.y = 7;
    }
    this.resolveBuildingCollision(this.player.pos, 0.5);
    this.player.pos.x = THREE.MathUtils.clamp(this.player.pos.x, -HALF - 900, HALF + 900);
    this.player.pos.z = THREE.MathUtils.clamp(this.player.pos.z, -HALF - 900, HALF + 900);

    this.player.group.position.copy(this.player.pos);
    this.player.group.rotation.y = this.player.heading;
    const walkT = this.time * (this.keys['shift'] ? 14 : 9);
    if (move.lengthSq() > 0) {
      this.playerLimbs.forEach((l, i) => {
        l.rotation.x = Math.sin(walkT + (i % 2 === 0 ? 0 : Math.PI)) * 0.7;
      });
    } else {
      this.playerLimbs.forEach((l) => (l.rotation.x *= 0.85));
    }

    this.nearbyLocation = null;
    let bd = 26;
    for (const loc of LOCATIONS) {
      const d = Math.hypot(loc.x - this.player.pos.x, loc.z - this.player.pos.z);
      if (d < bd) {
        bd = d;
        this.nearbyLocation = loc;
      }
    }
    this.hud.prompt = this.nearbyLocation
      ? `[E] ${this.nearbyLocation.name} — ${this.nearbyLocation.desc ?? ''}`
      : null;
    this.hud.health = this.player.health;
  }

  groundHeight(x: number, z: number): number {
    const mz = -HALF - 560;
    const d = Math.hypot(x, z - mz);
    if (d < 430) {
      const h = Math.max(0, 300 * (1 - d / 430));
      return Math.min(h, 299);
    }
    return 0;
  }

  resolveBuildingCollision(pos: THREE.Vector3, radius: number) {
    for (const { box } of this.world.buildingBoxes) {
      if (pos.y > box.max.y) continue;
      const cx = THREE.MathUtils.clamp(pos.x, box.min.x, box.max.x);
      const cz = THREE.MathUtils.clamp(pos.z, box.min.z, box.max.z);
      const dx = pos.x - cx;
      const dz = pos.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < radius * radius) {
        if (d2 === 0) {
          pos.x = box.max.x + radius;
        } else {
          const d = Math.sqrt(d2);
          pos.x = cx + (dx / d) * radius;
          pos.z = cz + (dz / d) * radius;
        }
      }
    }
  }

  // ---------------- vehicle driving ----------------
  driveVehicle(v: Vehicle, dt: number, isPlayer: boolean) {
    const cat = VEHICLE_CATALOG[v.catalogKey];
    const top = cat?.topSpeed ?? 45;
    const accel = cat?.accel ?? 18;
    let throttle = 0;
    let steer = 0;
    if (isPlayer) {
      if (this.keys['w'] || this.keys['z']) throttle += 1;
      if (this.keys['s']) throttle -= 0.7;
      if (this.keys['a'] || this.keys['q']) steer += 1;
      if (this.keys['d']) steer -= 1;
      if (this.keys[' ']) v.speed *= 1 - dt * 2.4;
    }
    v.speed += throttle * accel * dt;
    if (throttle === 0) v.speed *= 1 - dt * 0.6;
    v.speed = THREE.MathUtils.clamp(v.speed, -top * 0.4, top);

    const grip = isOnRoad(v.group.position.x, v.group.position.z) ? 1 : 0.62;
    const turnRate = 1.9 * (1 - Math.min(0.6, Math.abs(v.speed) / (top * 1.6)));
    v.heading += steer * turnRate * dt * Math.sign(v.speed || 1) * Math.min(1, Math.abs(v.speed) / 6);
    v.group.rotation.y = v.heading;

    const forward = new THREE.Vector3(Math.sin(v.heading), 0, Math.cos(v.heading));
    const next = v.group.position.clone().add(forward.multiplyScalar(v.speed * dt * grip));
    next.y = this.groundHeight(next.x, next.z);
    const pre = next.clone();
    this.resolveBuildingCollision(next, 1.6);
    if (pre.distanceTo(next) > 0.01) v.speed *= 0.4;
    v.group.position.copy(next);

    v.group.rotation.x = THREE.MathUtils.lerp(v.group.rotation.x, -throttle * 0.02, 0.1);
    updateWheels(v, dt, steer);
    this.hud.speed = Math.abs(v.speed) * 3.6;
    if (Math.abs(v.speed) > 8) {
      for (let i = this.peds.length - 1; i >= 0; i--) {
        if (this.peds[i].group.position.distanceTo(v.group.position) < 2.2) {
          this.hurtPed(this.peds[i], 100);
          this.addStars(2, 'Délit de fuite');
          v.speed *= 0.85;
        }
      }
    }
  }

  updateVehicles(dt: number) {
    for (const v of this.trafficVehicles) {
      if (!v.ai) continue;
      const forward = new THREE.Vector3(Math.sin(v.heading), 0, Math.cos(v.heading));
      const next = v.group.position.clone().add(forward.multiplyScalar(v.speed * dt));
      const blocked = !isOnRoad(next.x, next.z);
      if (blocked) {
        v.heading += dt * 5;
        v.speed *= 0.94;
      } else {
        v.group.position.copy(next);
        v.group.rotation.y = v.heading;
      }
      const targetSpeed = this.hud.stars > 0 ? 0 : v.ai.speedTarget;
      v.speed = THREE.MathUtils.lerp(v.speed, targetSpeed * (blocked ? 0.3 : 1), dt);
      updateWheels(v, dt, 0);
    }
    for (const v of this.trafficVehicles) {
      if (!v.ai) v.ai = { dir: new THREE.Vector2(1, 0), lane: 0, speedTarget: 8 + rnd() * 8 };
    }
    for (const v of this.playerVehicles) {
      if (v !== this.activeVehicle) updateWheels(v, dt, 0);
    }
  }

  updateCops(dt: number) {
    const target = this.playerPos();
    for (const cop of this.copCars) {
      policeFlash(cop, this.time);
      if (this.hud.stars === 0) continue;
      const toTarget = new THREE.Vector3().subVectors(target, cop.group.position);
      const dist = toTarget.length();
      const desired = Math.atan2(toTarget.x, toTarget.z);
      let diff = desired - cop.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      cop.heading += THREE.MathUtils.clamp(diff, -1.8 * dt, 1.8 * dt);
      const wantSpeed = dist > 14 ? 30 + this.hud.stars * 5 : 0;
      cop.speed = THREE.MathUtils.lerp(cop.speed, wantSpeed, dt);
      const next = cop.group.position.clone().add(
        new THREE.Vector3(Math.sin(cop.heading), 0, Math.cos(cop.heading)).multiplyScalar(cop.speed * dt)
      );
      next.y = this.groundHeight(next.x, next.z);
      this.resolveBuildingCollision(next, 1.8);
      cop.group.position.copy(next);
      cop.group.rotation.y = cop.heading;
      updateWheels(cop, dt, THREE.MathUtils.clamp(diff, -1, 1));
      if (dist < 4.5 && !this.activeVehicle) {
        this.busted();
      }
      if (dist < 6 && this.activeVehicle && Math.abs(this.activeVehicle.speed) < 4) {
        this.hud.health -= dt * 4;
        if (this.hud.health <= 0) this.busted();
      }
    }
    if (this.hud.stars >= 3 && this.copCars.length > 0 && Math.random() < dt * 0.8) {
      const shooter = this.copCars[0];
      if (shooter.group.position.distanceTo(target) < 45) {
        const dir = new THREE.Vector3().subVectors(target.clone().setY(1.2), shooter.group.position.clone().setY(1.2)).normalize();
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), new THREE.MeshBasicMaterial({ color: 0xff8866 }));
        mesh.position.copy(shooter.group.position).setY(1.2);
        this.scene.add(mesh);
        this.bullets.push({ mesh, dir, speed: 160, life: 0.4, damage: 6, fromPlayer: false });
      }
    }
  }

  busted() {
    if (this.hud.busted) return;
    this.hud.busted = true;
    const fine = Math.min(this.hud.money, 500 * this.hud.stars + 200);
    this.addMoney(-fine);
    this.notify('BUSTED !', `Amende : ${fine.toLocaleString('fr-FR')}$`);
    this.hud.stars = 0;
    for (const c of this.copCars) this.scene.remove(c.group);
    this.copCars.length = 0;
    for (const h of this.helis) this.scene.remove(h.group);
    this.helis.length = 0;
    setTimeout(() => {
      this.hud.busted = false;
      this.player.health = 100;
      this.hud.health = 100;
      if (this.activeVehicle) {
        this.activeVehicle.speed = 0;
        this.activeVehicle = null;
        this.hud.inVehicle = false;
      }
      this.player.pos.set(0, 0, 20);
      this.player.group.visible = true;
    }, 3000);
  }

  updateHelis(dt: number) {
    const target = this.playerPos();
    for (const h of this.helis) {
      h.rotor.rotation.y += dt * 28;
      h.tailRotor.rotation.x += dt * 34;
      if (this.hud.stars === 0) {
        h.group.position.y += dt * 20;
        if (h.group.position.y > 240) {
          this.scene.remove(h.group);
          const i = this.helis.indexOf(h);
          if (i >= 0) this.helis.splice(i, 1);
        }
        continue;
      }
      const flat = new THREE.Vector3(target.x - h.group.position.x, 0, target.z - h.group.position.z);
      const dist = flat.length();
      const desiredHeight = this.groundHeight(target.x, target.z) + 48;
      h.group.position.y = THREE.MathUtils.lerp(h.group.position.y, desiredHeight, dt * 0.8);
      if (dist > 30) {
        flat.normalize();
        h.group.position.add(flat.multiplyScalar(dt * 34));
        h.heading = Math.atan2(flat.x, flat.z);
        h.group.rotation.y = h.heading;
      }
      h.spotlight.target.position.copy(target);
    }
  }

  updatePeds(dt: number) {
    const pp = this.playerPos();
    const playerFierce = this.hud.stars > 0 || this.weapon !== 'fist';
    for (const p of this.peds) {
      const d = p.group.position.distanceTo(pp);
      if (playerFierce && d < 22) p.fleeing = true;
      if (d > 220) {
        p.group.position.set(pp.x + (rnd() - 0.5) * 160, 0, pp.z + (rnd() - 0.5) * 160);
      }
      p.timer -= dt;
      if (p.timer <= 0) {
        p.timer = 2 + rnd() * 3;
        if (!p.fleeing) p.dir.set(rnd() - 0.5, rnd() - 0.5).normalize();
      }
      const spd = p.fleeing ? 6 : p.speed * 0.5;
      const step = new THREE.Vector3(p.dir.x, 0, p.dir.y).multiplyScalar(spd * dt);
      const np = p.group.position.clone().add(step);
      this.resolveBuildingCollision(np, 0.4);
      np.y = this.groundHeight(np.x, np.z);
      p.group.position.copy(np);
      p.group.rotation.y = Math.atan2(p.dir.x, p.dir.y);
      const walkT = this.time * 8;
      const limbs = (p.group.userData.limbs as THREE.Object3D[]) ?? [];
      limbs.forEach((l, i) => (l.rotation.x = Math.sin(walkT + (i % 2 === 0 ? 0 : Math.PI)) * 0.6));
      if (p.fleeing && d > 55) p.fleeing = false;
    }
    for (const dog of this.dogs) {
      const d = dog.group.position.distanceTo(pp);
      dog.timer -= dt;
      if (dog.timer <= 0) {
        dog.timer = 1.5 + rnd() * 3;
        if (d < 10) {
          dog.dir.set(dog.group.position.x - pp.x, dog.group.position.z - pp.z).normalize();
        } else {
          dog.dir.set(rnd() - 0.5, rnd() - 0.5).normalize();
        }
      }
      const spd = d < 10 ? 7 : 2.2;
      const np = dog.group.position.clone().add(new THREE.Vector3(dog.dir.x, 0, dog.dir.y).multiplyScalar(spd * dt));
      this.resolveBuildingCollision(np, 0.3);
      np.y = this.groundHeight(np.x, np.z);
      dog.group.position.copy(np);
      dog.group.rotation.y = Math.atan2(dog.dir.x, dog.dir.y);
      dog.group.children.forEach((c, i) => {
        if (i > 1) c.rotation.x = Math.sin(this.time * 16 + i) * 0.5;
      });
    }
  }

  updateBullets(dt: number) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      const step = b.dir.clone().multiplyScalar(b.speed * dt);
      b.mesh.position.add(step);
      b.life -= dt;
      let hit = false;
      if (b.fromPlayer) {
        hit = this.hitPedByBullet(b.mesh.position, b.damage);
        if (!hit) {
          for (const cop of this.copCars) {
            if (cop.group.position.distanceTo(b.mesh.position) < 2.4) {
              this.addMoney(150);
              this.notify('Policier neutralisé', '+150$ (attention !)');
              this.addStars(1, 'Tir sur police');
              hit = true;
              break;
            }
          }
        }
      } else {
        const pp = this.playerPos();
        if (pp.distanceTo(b.mesh.position) < 1.6) {
          this.hud.health -= b.damage;
          this.camShake = 0.25;
          hit = true;
          if (this.hud.health <= 0) {
            this.hud.health = 100;
            this.addMoney(-Math.min(this.hud.money, 300));
            this.notify('WASTED', 'Hôpital : -300$');
            if (this.activeVehicle) {
              this.activeVehicle.speed = 0;
              this.activeVehicle = null;
              this.hud.inVehicle = false;
              this.player.group.visible = true;
            }
            this.player.pos.set(0, 0, 20);
          }
        }
      }
      if (hit || b.life <= 0) {
        this.scene.remove(b.mesh);
        this.bullets.splice(i, 1);
      }
    }
  }

  // ---------------- camera ----------------
  updateCamera(dt: number) {
    if (this.camShake > 0) this.camShake -= dt;
    const target = this.playerPos();
    const inCar = !!this.activeVehicle;

    if (inCar && this.cameraMode === 'interior' && this.activeVehicle) {
      const v = this.activeVehicle;
      const seat = new THREE.Vector3(-0.48, 1.55, 0.35).applyAxisAngle(new THREE.Vector3(0, 1, 0), v.heading).add(v.group.position);
      this.camera.position.copy(seat);
      const look = new THREE.Vector3(0, 1.4, 12).applyAxisAngle(new THREE.Vector3(0, 1, 0), v.heading).add(v.group.position);
      this.camera.lookAt(look);
      return;
    }

    const dist = inCar ? 9.5 : 5.5;
    const height = inCar ? 3.4 : 2.2;
    const yaw = inCar ? THREE.MathUtils.lerp(this.camYaw, this.activeVehicle!.heading + Math.PI, 0.12) : this.camYaw;
    const off = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(-dist);
    const desired = new THREE.Vector3(target.x + off.x, target.y + height + this.camPitch * 4, target.z + off.z);
    const ground = this.groundHeight(desired.x, desired.z) + 0.6;
    if (desired.y < ground) desired.y = ground;
    this.camera.position.lerp(desired, inCar ? 0.14 : 0.2);
    if (this.camShake > 0) {
      this.camera.position.x += (rnd() - 0.5) * this.camShake;
      this.camera.position.y += (rnd() - 0.5) * this.camShake;
    }
    this.camera.lookAt(target.x, target.y + (inCar ? 1.4 : 1.6), target.z);
  }

  updateHud() {
    this.hud.playerPos = { x: this.playerPos().x, z: this.playerPos().z, heading: this.activeVehicle ? this.activeVehicle.heading : this.player.heading };
    const ents: HudState['minimapEntities'] = [];
    const pp = this.playerPos();
    for (const c of this.copCars) {
      if (c.group.position.distanceTo(pp) < 260) ents.push({ x: c.group.position.x, z: c.group.position.z, kind: 'cop' });
    }
    let carCount = 0;
    for (const v of this.trafficVehicles) {
      if (carCount < 14 && v.group.position.distanceTo(pp) < 200) {
        ents.push({ x: v.group.position.x, z: v.group.position.z, kind: 'car' });
        carCount++;
      }
    }
    let pedCount = 0;
    for (const p of this.peds) {
      if (pedCount < 12 && p.group.position.distanceTo(pp) < 120) {
        ents.push({ x: p.group.position.x, z: p.group.position.z, kind: 'ped' });
        pedCount++;
      }
    }
    if (this.hud.waypoint) ents.push({ x: this.hud.waypoint.x, z: this.hud.waypoint.z, kind: 'waypoint' });
    this.hud.minimapEntities = ents;
  }
}
