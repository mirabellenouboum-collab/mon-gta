export type WeaponId = 'fist' | 'pistol' | 'smg' | 'rifle';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  damage: number;
  fireRate: number; // shots per second
  auto: boolean;
  price: number;
  ammoPerBuy: number;
  range: number;
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  fist: { id: 'fist', name: 'Poings', damage: 8, fireRate: 2.5, auto: false, price: 0, ammoPerBuy: 0, range: 2.2 },
  pistol: { id: 'pistol', name: 'Pistolet', damage: 26, fireRate: 3.5, auto: false, price: 350, ammoPerBuy: 60, range: 70 },
  smg: { id: 'smg', name: 'SMG', damage: 20, fireRate: 9, auto: true, price: 1200, ammoPerBuy: 150, range: 80 },
  rifle: { id: 'rifle', name: 'Fusil d\u2019assaut', damage: 34, fireRate: 7, auto: true, price: 3000, ammoPerBuy: 120, range: 110 },
};

export const WEAPON_ORDER: WeaponId[] = ['fist', 'pistol', 'smg', 'rifle'];

export interface HudState {
  money: number;
  stars: number;
  speed: number;
  inVehicle: boolean;
  vehicleName: string;
  weapon: WeaponId;
  ammo: number;
  health: number;
  prompt: string | null;
  notification: { text: string; id: number; sub?: string } | null;
  phoneOpen: boolean;
  weaponWheelOpen: boolean;
  speedoOpen: boolean;
  mission: { title: string; desc: string } | null;
  waypoint: { x: number; z: number; name: string } | null;
  playerPos: { x: number; z: number; heading: number };
  minimapEntities: { x: number; z: number; kind: 'cop' | 'car' | 'ped' | 'waypoint' | 'dest' }[];
  ownedProps: string[];
  ownedVehicles: string[];
  phoneTab: string;
  gameHour: number;
  wantedCooldown: number;
  dead: boolean;
  busted: boolean;
}

export function fmtMoney(n: number): string {
  return '$' + Math.round(n).toLocaleString('fr-FR');
}
