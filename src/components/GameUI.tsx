import { useEffect, useRef, useState } from 'react';
import type { HudState } from '../game/types';
import { WEAPONS, WEAPON_ORDER, fmtMoney } from '../game/types';
import { LOCATIONS, VEHICLE_CATALOG } from '../game/constants';
import { Game } from '../game/engine';

const HALF = 500; // world half-extent shown on minimap

function Stars({ n }: { n: number }) {
  return (
    <div className="flex gap-0.5">
      {[0, 1, 2, 3, 4].map((i) => (
        <svg key={i} viewBox="0 0 24 24" className={`w-6 h-6 drop-shadow-lg transition-all ${i < n ? 'fill-white' : 'fill-white/15'}`} style={i < n ? { filter: 'drop-shadow(0 0 6px rgba(255,255,255,0.9))' } : undefined}>
          <path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7L12 17.3 5.8 20.9l1.6-7L2 9.2l7.1-.6z" />
        </svg>
      ))}
    </div>
  );
}

function Minimap({ hud }: { hud: HudState }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    const W = c.width, H = c.height;
    const scale = W / (2 * 240); // 240 world units visible radius-ish
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    // clip rounded
    ctx.beginPath();
    ctx.roundRect(0, 0, W, H, 14);
    ctx.clip();
    // background ground
    ctx.fillStyle = '#12341f';
    ctx.fillRect(0, 0, W, H);
    const px = hud.playerPos.x, pz = hud.playerPos.z;
    const toMap = (x: number, z: number): [number, number] => [
      W / 2 + (x - px) * scale,
      H / 2 + (z - pz) * scale,
    ];
    // city bounds
    const [cx1, cz1] = toMap(-HALF, -HALF);
    const [cx2, cz2] = toMap(HALF, HALF);
    ctx.fillStyle = '#1d2b35';
    ctx.fillRect(cx1, cz1, cx2 - cx1, cz2 - cz1);
    // roads grid
    ctx.strokeStyle = '#5a5f66';
    const step = 74; // BLOCK+ROAD_W
    for (let i = 0; i <= 12; i++) {
      const p = -HALF + i * step;
      let [x1, z1] = toMap(p, -HALF);
      let [x2, z2] = toMap(p, HALF);
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x1, z1); ctx.lineTo(x2, z2); ctx.stroke();
      [x1, z1] = toMap(-HALF, p);
      [x2, z2] = toMap(HALF, p);
      ctx.beginPath(); ctx.moveTo(x1, z1); ctx.lineTo(x2, z2); ctx.stroke();
    }
    // locations icons
    for (const loc of LOCATIONS) {
      const [x, z] = toMap(loc.x, loc.z);
      if (x < -20 || z < -20 || x > W + 20 || z > H + 20) continue;
      const colors: Record<string, string> = {
        food: '#f5a623', shop: '#4fc3f7', concession: '#66bb6a', garage: '#8d6e63',
        parking: '#90a4ae', villa: '#ffd54f', job: '#ba68c8', event: '#ef5350',
        mission: '#ef5350', park: '#81c784', landmark: '#b0bec5',
      };
      ctx.fillStyle = colors[loc.kind] ?? '#fff';
      ctx.beginPath();
      ctx.arc(x, z, 4.5, 0, Math.PI * 2);
      ctx.fill();
      if (hud.ownedProps.includes(loc.id)) {
        ctx.strokeStyle = '#7cffab';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    // entities
    for (const e of hud.minimapEntities) {
      const [x, z] = toMap(e.x, e.z);
      if (x < 0 || z < 0 || x > W || z > H) continue;
      ctx.fillStyle = e.kind === 'cop' ? '#3b6dff' : e.kind === 'car' ? '#e8e8e8' : e.kind === 'ped' ? '#c8c8a0' : '#ff3355';
      ctx.beginPath();
      ctx.arc(x, z, e.kind === 'cop' ? 4 : 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // waypoint
    if (hud.waypoint) {
      const [x, z] = toMap(hud.waypoint.x, hud.waypoint.z);
      const dx = Math.max(8, Math.min(W - 8, x));
      const dz = Math.max(8, Math.min(H - 8, z));
      ctx.fillStyle = '#ff3355';
      ctx.beginPath();
      ctx.moveTo(dx, dz - 7);
      ctx.lineTo(dx + 5.5, dz);
      ctx.lineTo(dx, dz + 7);
      ctx.lineTo(dx - 5.5, dz);
      ctx.closePath();
      ctx.fill();
      const dist = Math.hypot(hud.waypoint.x - px, hud.waypoint.z - pz);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 10px Arial';
      ctx.fillText(`${Math.round(dist)}m`, dx + 8, dz + 3);
    }
    // player arrow
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(-hud.playerPos.heading);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(5.5, 7);
    ctx.lineTo(0, 4);
    ctx.lineTo(-5.5, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.restore();
    // border
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(1.5, 1.5, W - 3, H - 3, 14);
    ctx.stroke();
  }, [hud]);
  return <canvas ref={ref} width={210} height={210} className="absolute bottom-4 left-4 z-20 shadow-2xl" style={{ borderRadius: 14 }} />;
}

function Speedo({ hud }: { hud: HudState }) {
  if (!hud.speedoOpen || !hud.inVehicle) return null;
  const kmh = Math.round(hud.speed);
  const max = 260;
  const angle = -120 + (Math.min(kmh, max) / max) * 240;
  return (
    <div className="absolute bottom-6 right-6 z-20 w-40 h-40 rounded-full bg-black/75 border-2 border-white/25 flex flex-col items-center justify-center backdrop-blur">
      <svg viewBox="0 0 100 60" className="w-32">
        <path d="M10 55 A40 40 0 0 1 90 55" fill="none" stroke="#ffffff22" strokeWidth="7" strokeLinecap="round" />
        <path d="M10 55 A40 40 0 0 1 90 55" fill="none" stroke="#f5c518" strokeWidth="7" strokeLinecap="round"
          strokeDasharray="126" strokeDashoffset={126 - (Math.min(kmh, max) / max) * 126} />
        <line x1="50" y1="55" x2={50 + 32 * Math.cos(((angle + 0) * Math.PI) / 180)} y2={55 + 32 * Math.sin(((angle + 0) * Math.PI) / 180)}
          stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
        <circle cx="50" cy="55" r="4" fill="#f5c518" />
      </svg>
      <div className="text-white font-bold text-2xl -mt-2">{kmh}</div>
      <div className="text-white/60 text-[10px] tracking-widest">KM/H</div>
      <div className="text-white/50 text-[10px] mt-1">{hud.vehicleName}</div>
    </div>
  );
}

function Phone({ hud, game }: { hud: HudState; game: Game | null }) {
  if (!hud.phoneOpen || !game) return null;
  const [tab, setTab] = [hud.phoneTab ?? 'contacts', (t: string) => game.setPhoneTab(t)];
  return (
    <div className="absolute top-1/2 right-8 -translate-y-1/2 z-30 w-72 bg-zinc-900 rounded-[2.2rem] border-4 border-zinc-700 shadow-2xl p-4 text-white" style={{ fontFamily: 'system-ui' }}>
      <div className="flex justify-center mb-2"><div className="w-14 h-1.5 bg-zinc-700 rounded-full" /></div>
      <div className="text-center text-sm font-semibold mb-3 flex items-center justify-center gap-2">
        <span className="text-green-400">●</span> iFruit <span className="text-white/40 text-xs">{fmtMoney(hud.money)}</span>
      </div>
      <div className="grid grid-cols-3 gap-2 mb-3 text-[11px]">
        {['contacts', 'concessions', 'immobilier'].map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className={`rounded-lg py-2 capitalize transition-colors ${tab === t ? 'bg-yellow-500 text-black font-bold' : 'bg-zinc-800 hover:bg-zinc-700'}`}>
            {t === 'concessions' ? 'Voitures' : t === 'immobilier' ? 'Maisons' : 'Appels'}
          </button>
        ))}
      </div>
      <div className="h-64 overflow-y-auto space-y-2 pr-1">
        {tab === 'contacts' && (
          <>
            <button className="w-full bg-zinc-800 hover:bg-zinc-700 rounded-xl p-3 text-left transition-colors" onClick={() => { game.callTaxi(); game.hud.phoneOpen = false; }}>
              <div className="font-bold text-yellow-400">Taxi</div><div className="text-white/50 text-xs">Appeler un taxi</div>
            </button>
            <button className="w-full bg-zinc-800 hover:bg-zinc-700 rounded-xl p-3 text-left transition-colors" onClick={() => { game.callPersonalCar(); game.hud.phoneOpen = false; }}>
              <div className="font-bold text-blue-400">Mécanicien</div><div className="text-white/50 text-xs">Livrer mon véhicule</div>
            </button>
            <button className="w-full bg-zinc-800 hover:bg-zinc-700 rounded-xl p-3 text-left transition-colors" onClick={() => { game.doSave(); game.notify('Sauvegarde', 'Progression enregistrée'); game.hud.phoneOpen = false; }}>
              <div className="font-bold text-green-400">Sauvegarde</div><div className="text-white/50 text-xs">Enregistrer la progression</div>
            </button>
          </>
        )}
        {tab === 'concessions' && Object.entries(VEHICLE_CATALOG).map(([k, v]) => (
          <button key={k}
            className={`w-full rounded-xl p-3 text-left transition-colors ${hud.money >= v.price ? 'bg-zinc-800 hover:bg-zinc-700' : 'bg-zinc-800/40 opacity-50'}`}
            onClick={() => game.buyVehicle(k)}>
            <div className="flex justify-between"><span className="font-bold">{v.name}</span><span className="text-green-400">{fmtMoney(v.price)}</span></div>
            <div className="text-white/50 text-xs capitalize">{v.type} — {v.topSpeed * 3.6} km/h</div>
          </button>
        ))}
        {tab === 'immobilier' && LOCATIONS.filter((l) => ['villa', 'garage', 'parking'].includes(l.kind)).map((l) => {
          const owned = hud.ownedProps.includes(l.id);
          return (
            <div key={l.id} className="bg-zinc-800 rounded-xl p-3">
              <div className="flex justify-between"><span className="font-bold">{l.name}</span>
                <span className={owned ? 'text-green-400' : 'text-yellow-400'}>{owned ? 'Possédé' : fmtMoney(l.price ?? 0)}</span></div>
              <div className="text-white/50 text-xs">{l.desc}</div>
              {!owned && (
                <button className="mt-2 w-full bg-green-600 hover:bg-green-500 rounded-lg py-1.5 text-sm font-bold disabled:opacity-40"
                  disabled={hud.money < (l.price ?? 0)}
                  onClick={() => { game.buyProperty(l.id); }}>
                  Acheter
                </button>
              )}
            </div>
          );
        })}
      </div>
      <div className="text-center text-white/30 text-[10px] mt-2">[T] pour fermer</div>
    </div>
  );
}

function WeaponWheel({ hud, game }: { hud: HudState; game: Game | null }) {
  if (!hud.weaponWheelOpen || !game) return null;
  return (
    <div className="absolute inset-0 z-30 bg-black/50 flex items-center justify-center" onClick={() => (game.hud.weaponWheelOpen = false)}>
      <div className="grid grid-cols-2 gap-4" onClick={(e) => e.stopPropagation()}>
        {WEAPON_ORDER.map((w, i) => {
          const def = WEAPONS[w];
          const active = hud.weapon === w;
          return (
            <button key={w}
              onClick={() => { game.selectWeapon(w); game.hud.weaponWheelOpen = false; }}
              className={`w-36 h-36 rounded-full border-4 flex flex-col items-center justify-center transition-all ${active ? 'border-yellow-400 bg-yellow-400/20 scale-105' : 'border-white/25 bg-black/60 hover:border-white/50'}`}>
              <span className="text-3xl">{w === 'fist' ? '👊' : w === 'pistol' ? '🔫' : w === 'smg' ? '🔪' : '🎯'}</span>
              <span className="text-white font-bold text-sm mt-1">{def.name}</span>
              <span className="text-white/60 text-xs">{w === 'fist' ? '∞' : `${hud.ammo !== undefined && w === hud.weapon ? hud.ammo : ''}`}</span>
              <span className="text-white/40 text-[10px]">Touche {i + 1}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function DeathOverlay({ hud }: { hud: HudState }) {
  if (!hud.dead && !hud.busted) return null;
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60">
      <div className="text-center">
        <div className={`text-7xl font-black tracking-widest ${hud.busted ? 'text-blue-300' : 'text-red-500'}`} style={{ fontFamily: 'Arial Black, sans-serif' }}>
          {hud.busted ? 'BUSTED' : 'WASTED'}
        </div>
      </div>
    </div>
  );
}

export default function GameUI() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const [hud, setHud] = useState<HudState | null>(null);

  useEffect(() => {
    if (!canvasRef.current) return;
    const g = new Game(canvasRef.current, (h) => setHud(h));
    gameRef.current = g;
    return () => {
      // keep engine alive across StrictMode double-mounts
      g.hud.phoneOpen = false;
    };
  }, []);

  const game = gameRef.current;

  return (
    <div className="fixed inset-0 overflow-hidden bg-black select-none" style={{ cursor: 'crosshair' }}>
      <canvas ref={canvasRef} className="block w-full h-full" />
      {hud && (
        <>
          {/* top-right: money + stars */}
          <div className="absolute top-4 right-6 z-20 text-right">
            <div className="text-3xl font-black text-green-400 drop-shadow-[0_2px_2px_rgba(0,0,0,0.9)]" style={{ fontFamily: 'Arial Black, sans-serif' }}>
              {fmtMoney(hud.money)}
            </div>
            <div className="mt-1 flex justify-end"><Stars n={hud.stars} /></div>
            <div className="text-white/70 text-xs mt-1 drop-shadow">
              {String(Math.floor(hud.gameHour)).padStart(2, '0')}:{String(Math.floor((hud.gameHour % 1) * 60)).padStart(2, '0')}
            </div>
            <div className="mt-1 flex justify-end gap-2 text-white/80 text-xs">
              <span>❤ {Math.round(hud.health)}</span>
              <span className="text-yellow-400">{WEAPONS[hud.weapon].name}{hud.weapon !== 'fist' ? ` (${hud.ammo === Infinity ? '∞' : hud.ammo})` : ''}</span>
            </div>
          </div>
          {/* crosshair */}
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10 pointer-events-none">
            <div className="w-1.5 h-1.5 rounded-full bg-white/80 shadow" />
          </div>
          {/* interaction prompt */}
          {hud.prompt && (
            <div className="absolute bottom-28 left-1/2 -translate-x-1/2 z-20 bg-black/70 text-white px-4 py-2 rounded-lg text-sm backdrop-blur">
              {hud.prompt}
            </div>
          )}
          {/* notification */}
          {hud.notification && (
            <div key={hud.notification.id} className="absolute top-24 left-6 z-20 bg-black/75 border-l-4 border-yellow-500 text-white px-4 py-3 rounded-r-lg backdrop-blur animate-[fadeIn_0.2s]">
              <div className="font-bold text-sm">{hud.notification.text}</div>
              {hud.notification.sub && <div className="text-white/70 text-xs">{hud.notification.sub}</div>}
            </div>
          )}
          {/* mission banner */}
          {hud.mission && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 bg-black/70 px-5 py-2 rounded-full text-white text-sm backdrop-blur border border-white/20">
              <span className="font-bold text-yellow-400">{hud.mission.title}</span> — {hud.mission.desc}
            </div>
          )}
          <Minimap hud={hud} />
          <Speedo hud={hud} />
          <Phone hud={hud} game={game} />
          <WeaponWheel hud={hud} game={game} />
          <DeathOverlay hud={hud} />
          {/* controls help */}
          <div className="absolute bottom-4 right-4 z-10 text-white/50 text-[11px] leading-relaxed text-right pointer-events-none">
            <div>ZQSD/WASD déplacer · Souris regarder · Clic tirer</div>
            <div>E/F entrer-sortir · Tab armes · T téléphone · P compteur · C caméra · Espace sauter/frein</div>
          </div>
          {!hud.speedoOpen && hud.inVehicle && (
            <div className="absolute bottom-6 right-6 z-20 bg-black/70 rounded-xl px-4 py-2 text-right">
              <div className="text-white font-bold text-xl">{Math.round(hud.speed)} <span className="text-xs text-white/60">km/h</span></div>
              <div className="text-white/50 text-[10px]">[P] compteur détaillé</div>
            </div>
          )}
        </>
      )}
      {/* click to play overlay */}
      {!hud && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 text-white text-xl font-bold">
          Chargement de Los Santos...
        </div>
      )}
      <div className="absolute inset-0 z-40 pointer-events-none" onClick={() => canvasRef.current?.requestPointerLock()} style={{ zIndex: 5 }} />
    </div>
  );
}
