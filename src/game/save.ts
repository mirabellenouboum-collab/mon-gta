// Local save (localStorage) — no external database
export interface SaveData {
  money: number;
  wanted_stars: number;
  owned_properties: string[];
  owned_vehicles: string[];
  weapon_ammo: Record<string, number>;
  pos_x: number;
  pos_y: number;
  pos_z: number;
}

const KEY = 'ls_open_world_save_v1';

export async function loadSave(): Promise<SaveData | null> {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SaveData;
  } catch {
    return null;
  }
}

export async function saveGame(d: SaveData): Promise<void> {
  try {
    localStorage.setItem(KEY, JSON.stringify(d));
  } catch {
    // storage unavailable (private mode): play without saving
  }
}
