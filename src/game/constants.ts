export const BLOCK = 60;
export const ROAD_W = 14;
export const GRID = 12; // city blocks along each axis
export const CITY_SIZE = GRID * (BLOCK + ROAD_W); // 888 world units
export const HALF = CITY_SIZE / 2;

export interface WorldLocation {
  id: string;
  name: string;
  x: number;
  z: number;
  kind: 'shop' | 'food' | 'concession' | 'garage' | 'parking' | 'villa' | 'job' | 'event' | 'mission' | 'park' | 'landmark';
  price?: number;
  payout?: number;
  desc?: string;
}

const S = CITY_SIZE * 0.5;

export const LOCATIONS: WorldLocation[] = [
  { id: 'burger', name: 'Burger Shot', x: -120, z: 90, kind: 'food', payout: 180, desc: 'Travail : serveur' },
  { id: 'cluck', name: 'Cluckin\u2019 Bell', x: 140, z: -180, kind: 'food', payout: 200, desc: 'Travail : cuisine' },
  { id: 'pizzeria', name: 'Pizza This', x: -260, z: -260, kind: 'food', payout: 170, desc: 'Travail : livreur' },
  { id: 'shop1', name: '24/7 Vinewood', x: 60, z: 220, kind: 'shop', desc: 'Vol : caisse (illegal)' },
  { id: 'shop2', name: '24/7 Mirror Park', x: -300, z: 200, kind: 'shop', desc: 'Vol : caisse (illegal)' },
  { id: 'shop3', name: 'Ammu-Nation', x: 260, z: 120, kind: 'shop', desc: 'Armes & munitions' },
  { id: 'concession1', name: 'Premium Deluxe Motorsport', x: 320, z: -60, kind: 'concession', desc: 'Concession de sportives' },
  { id: 'concession2', name: 'Simeon Autos', x: -340, z: -60, kind: 'concession', desc: 'Voitures abordables' },
  { id: 'garage1', name: 'Garage Vinewood', x: 180, z: 300, kind: 'garage', price: 25000, desc: 'Range 4 v\u00e9hicules' },
  { id: 'garage2', name: 'Garage Downtown', x: -200, z: 320, kind: 'garage', price: 18000, desc: 'Range 4 v\u00e9hicules' },
  { id: 'parking1', name: 'Parking Central', x: 20, z: -40, kind: 'parking', price: 8000, desc: 'Parking 6 places' },
  { id: 'parking2', name: 'Parking Plage', x: 420, z: 240, kind: 'parking', price: 6000, desc: 'Parking 6 places' },
  { id: 'villa1', name: 'Villa Vinewood Hills', x: -60, z: -430, kind: 'villa', price: 250000, desc: 'La villa des stars' },
  { id: 'villa2', name: 'Maison Deluxe', x: 220, z: -350, kind: 'villa', price: 120000, desc: 'Grande maison moderne' },
  { id: 'villa3', name: 'Maison Mirror Park', x: -350, z: 330, kind: 'villa', price: 85000, desc: 'Jardin + garage' },
  { id: 'job_taxi', name: 'D\u00e9p\u00f4t Taxi', x: 90, z: -280, kind: 'job', payout: 350, desc: 'Mission : chauffeur de taxi' },
  { id: 'job_truck', name: 'D\u00e9p\u00f4t Camions', x: -280, z: 60, kind: 'job', payout: 450, desc: 'Mission : livraisons' },
  { id: 'event_race', name: 'Course de rue', x: 380, z: 330, kind: 'event', payout: 2000, desc: '\u00c9v\u00e9nement l\u00e9gal : course' },
  { id: 'event_arena', name: 'Warehouse Party', x: -400, z: -400, kind: 'event', payout: 900, desc: '\u00c9v\u00e9nement : soirée' },
  { id: 'mission_rob', name: 'Entrep\u00f4t de vols', x: 420, z: -320, kind: 'mission', payout: 3500, desc: 'Mission ill\u00e9gale : braquage' },
  { id: 'mission_chase', name: 'Casse en ville', x: -420, z: -180, kind: 'mission', payout: 2800, desc: 'Mission ill\u00e9gale : fugue' },
  { id: 'chiliad', name: 'Mont Chilliad', x: 0, z: -760, kind: 'landmark', desc: 'Sommet de la montagne' },
  { id: 'beach', name: 'Plage Vespucci', x: 460, z: 460, kind: 'park', desc: 'Sable & oc\u00e9an' },
  { id: 'spawn', name: 'Downtown', x: 0, z: 0, kind: 'landmark', desc: 'Centre-ville' },
];

export const CHARACTER_NAMES = ['Michael', 'Trevor', 'Franklin', 'Lamar', 'Chop', 'Amanda', 'Jimmy', 'Lester', 'Ron', 'Wade'];

export const VEHICLE_CATALOG: Record<string, { name: string; price: number; topSpeed: number; accel: number; color: number; type: string }> = {
  zentorno: { name: 'Pegassi Zentorno', price: 725000, topSpeed: 68, accel: 30, color: 0xd8e008, type: 'sport' },
  adder: { name: 'Truffade Adder', price: 1000000, topSpeed: 72, accel: 32, color: 0x18b3e0, type: 'sport' },
  banshee: { name: 'Bravado Banshee', price: 105000, topSpeed: 62, accel: 26, color: 0xc7152b, type: 'sport' },
  comet: { name: 'Pfister Comet', price: 100000, topSpeed: 60, accel: 25, color: 0xf2f2f2, type: 'sport' },
  dominator: { name: 'Vapid Dominator', price: 35000, topSpeed: 54, accel: 20, color: 0x222222, type: 'muscle' },
 buffalo: { name: 'Bravado Buffalo', price: 12000, topSpeed: 50, accel: 18, color: 0x2b4c7e, type: 'sedan' },
  sentinel: { name: 'Übermacht Sentinel', price: 9500, topSpeed: 48, accel: 17, color: 0x3a3f45, type: 'sedan' },
  bati: { name: 'Pegassi Bati 801', price: 22000, topSpeed: 58, accel: 34, color: 0xff5a00, type: 'moto' },
};
