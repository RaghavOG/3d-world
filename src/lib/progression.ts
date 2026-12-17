import type { GameId } from './types';

export type HornStyle = 'classic' | 'cyber' | 'siren';

export interface UpgradeDef {
  id: string;
  name: string;
  description: string;
  cost: number;
  icon: string;
  hornStyle?: HornStyle;
}

export const GARAGE_UPGRADES: UpgradeDef[] = [
  {
    id: 'turbo-stage',
    name: 'Turbo Stage II',
    description: '+12% top boost speed across every vehicle',
    cost: 250,
    icon: '🚀',
  },
  {
    id: 'twin-nitro',
    name: 'Twin Nitro Core',
    description: '+50% faster Nitro recharge on roads & drifts',
    cost: 200,
    icon: '⚡',
  },
  {
    id: 'horn-cyber',
    name: 'Cyber Synth Horn',
    description: 'Futuristic retro-wave dual synth horn [H]',
    cost: 120,
    icon: '📣',
    hornStyle: 'cyber',
  },
  {
    id: 'horn-siren',
    name: 'Interceptor Siren',
    description: 'Tactical police interceptor chirp horn [H]',
    cost: 180,
    icon: '🚨',
    hornStyle: 'siren',
  },
];

export interface ProgressionState {
  coins: number;
  xp: number;
  orbsCollected: string[];
  missionsCompleted: number;
  rampsHit: string[];
  trapsBeaten: string[];
  gamesWon: GameId[];
  ownedUpgrades: string[];
  equippedHorn: HornStyle;
}

const STORAGE_KEY = 'iraya_progression_v1';

const DEFAULT_STATE: ProgressionState = {
  coins: 200,
  xp: 0,
  orbsCollected: [],
  missionsCompleted: 0,
  rampsHit: [],
  trapsBeaten: [],
  gamesWon: [],
  ownedUpgrades: [],
  equippedHorn: 'classic',
};

export function getDriverLevel(xp: number): { level: number; title: string; nextLevelXp: number; progressPct: number } {
  const level = 1 + Math.floor(Math.max(0, xp) / 250);
  const titles = ['Rookie Driver', 'Street Cruiser', 'Drift Ace', 'District Champ', 'Grandmaster', 'IRAYA Legend'];
  const title = titles[Math.min(titles.length - 1, level - 1)];
  const remainder = Math.max(0, xp) % 250;
  return { level, title, nextLevelXp: level * 250, progressPct: Math.round((remainder / 250) * 100) };
}

export function getProgression(): ProgressionState {
  if (typeof window === 'undefined') return { ...DEFAULT_STATE };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STATE };
    const parsed = JSON.parse(raw) as Partial<ProgressionState>;
    return {
      coins: typeof parsed.coins === 'number' ? parsed.coins : DEFAULT_STATE.coins,
      xp: typeof parsed.xp === 'number' ? parsed.xp : 0,
      orbsCollected: Array.isArray(parsed.orbsCollected) ? parsed.orbsCollected : [],
      missionsCompleted: typeof parsed.missionsCompleted === 'number' ? parsed.missionsCompleted : 0,
      rampsHit: Array.isArray(parsed.rampsHit) ? parsed.rampsHit : [],
      trapsBeaten: Array.isArray(parsed.trapsBeaten) ? parsed.trapsBeaten : [],
      gamesWon: Array.isArray(parsed.gamesWon) ? parsed.gamesWon : [],
      ownedUpgrades: Array.isArray(parsed.ownedUpgrades) ? parsed.ownedUpgrades : [],
      equippedHorn: parsed.equippedHorn === 'cyber' || parsed.equippedHorn === 'siren' ? parsed.equippedHorn : 'classic',
    };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

function saveProgression(next: ProgressionState): ProgressionState {
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent('iraya:progression', { detail: next }));
    } catch {
      /* ignore storage quota errors */
    }
  }
  return next;
}

export function addCoinsAndXp(coins: number, xp: number): ProgressionState {
  const s = getProgression();
  return saveProgression({
    ...s,
    coins: Math.max(0, s.coins + Math.round(coins)),
    xp: Math.max(0, s.xp + Math.round(xp)),
  });
}

export function recordOrbCollected(orbId: string): { isNew: boolean; state: ProgressionState } {
  const s = getProgression();
  if (s.orbsCollected.includes(orbId)) return { isNew: false, state: s };
  const next = saveProgression({
    ...s,
    coins: s.coins + 80,
    xp: s.xp + 75,
    orbsCollected: [...s.orbsCollected, orbId],
  });
  return { isNew: true, state: next };
}

export function recordRampStunt(rampId: string): ProgressionState {
  const s = getProgression();
  const isNew = !s.rampsHit.includes(rampId);
  return saveProgression({
    ...s,
    coins: s.coins + (isNew ? 100 : 25),
    xp: s.xp + (isNew ? 80 : 20),
    rampsHit: isNew ? [...s.rampsHit, rampId] : s.rampsHit,
  });
}

export function recordSpeedTrapHit(trapId: string): ProgressionState {
  const s = getProgression();
  const isNew = !s.trapsBeaten.includes(trapId);
  return saveProgression({
    ...s,
    coins: s.coins + (isNew ? 120 : 30),
    xp: s.xp + (isNew ? 100 : 25),
    trapsBeaten: isNew ? [...s.trapsBeaten, trapId] : s.trapsBeaten,
  });
}

export function recordMissionCompleted(rewardCoins = 220, rewardXp = 200): ProgressionState {
  const s = getProgression();
  return saveProgression({
    ...s,
    coins: s.coins + rewardCoins,
    xp: s.xp + rewardXp,
    missionsCompleted: s.missionsCompleted + 1,
  });
}

export function recordArenaWin(gameId: GameId): ProgressionState {
  const s = getProgression();
  const isFirst = !s.gamesWon.includes(gameId);
  return saveProgression({
    ...s,
    coins: s.coins + (isFirst ? 150 : 60),
    xp: s.xp + (isFirst ? 140 : 60),
    gamesWon: isFirst ? [...s.gamesWon, gameId] : s.gamesWon,
  });
}

export function purchaseUpgrade(upgradeId: string): { ok: boolean; message: string; state: ProgressionState } {
  const s = getProgression();
  const def = GARAGE_UPGRADES.find((u) => u.id === upgradeId);
  if (!def) return { ok: false, message: 'Unknown upgrade', state: s };
  if (s.ownedUpgrades.includes(upgradeId)) {
    const updated = def.hornStyle ? saveProgression({ ...s, equippedHorn: def.hornStyle }) : s;
    return { ok: true, message: def.hornStyle ? `Equipped ${def.name}` : 'Already installed', state: updated };
  }
  if (s.coins < def.cost) {
    return { ok: false, message: `Need ${def.cost - s.coins} more Coins!`, state: s };
  }
  const next = saveProgression({
    ...s,
    coins: s.coins - def.cost,
    ownedUpgrades: [...s.ownedUpgrades, upgradeId],
    equippedHorn: def.hornStyle ?? s.equippedHorn,
  });
  return { ok: true, message: `Unlocked ${def.name}!`, state: next };
}

export function equipHornStyle(style: HornStyle): ProgressionState {
  const s = getProgression();
  return saveProgression({ ...s, equippedHorn: style });
}
