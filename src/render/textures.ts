/**
 * Procedural pixel-art textures. OWNER: W4 (render-audio).
 *
 * buildTextures(scene) is called once in BootScene before any scene needs them.
 * It MUST create every texture key listed below (names are a contract with the sim):
 *
 *  - 'player'
 *  - bullets:  'bullet-vulcan' | 'bullet-laser' | 'missile' | 'enemy-orb' | 'enemy-needle' | 'enemy-big'
 *  - enemies:  'enemy-fighter' | 'enemy-diver' | 'enemy-heli' | 'enemy-turret' | 'enemy-tank' | 'boss'
 *  - pickups:  'pickup-red' | 'pickup-blue' | 'pickup-missile' | 'pickup-bomb' | 'pickup-medal'
 *
 * Free to add more keys (particles, background tiles, etc.).
 * All textures are centered when rendered; keep them symmetric around their center.
 */
import Phaser from 'phaser'

/** Texture keys required by the contract. */
export const REQUIRED_TEXTURES = [
  'player',
  'bullet-vulcan',
  'bullet-laser',
  'missile',
  'enemy-orb',
  'enemy-needle',
  'enemy-big',
  'enemy-fighter',
  'enemy-diver',
  'enemy-heli',
  'enemy-turret',
  'enemy-tank',
  'boss',
  'pickup-red',
  'pickup-blue',
  'pickup-missile',
  'pickup-bomb',
  'pickup-medal',
] as const

const PLACEHOLDER_COLORS: Record<string, string> = {
  player: '#67e8f9',
  'bullet-vulcan': '#ff4d4d',
  'bullet-laser': '#4d9dff',
  missile: '#ffd24d',
  'enemy-orb': '#ff8c42',
  'enemy-needle': '#ff5ea8',
  'enemy-big': '#ff3b3b',
  'enemy-fighter': '#8b93a7',
  'enemy-diver': '#a3e635',
  'enemy-heli': '#6b7280',
  'enemy-turret': '#b45309',
  'enemy-tank': '#78716c',
  boss: '#dc2626',
  'pickup-red': '#ef4444',
  'pickup-blue': '#3b82f6',
  'pickup-missile': '#eab308',
  'pickup-bomb': '#f97316',
  'pickup-medal': '#facc15',
}

// TODO(W4): replace placeholders with real procedural pixel art (Graphics / CanvasTexture),
// glow-friendly shapes, additive blend where appropriate. Keep REQUIRED_TEXTURES keys.
export function buildTextures(scene: Phaser.Scene): void {
  const sizes: Record<string, [number, number]> = {
    player: [28, 32],
    'bullet-vulcan': [6, 12],
    'bullet-laser': [6, 22],
    missile: [8, 16],
    'enemy-orb': [10, 10],
    'enemy-needle': [6, 14],
    'enemy-big': [18, 18],
    'enemy-fighter': [26, 26],
    'enemy-diver': [22, 24],
    'enemy-heli': [34, 28],
    'enemy-turret': [28, 28],
    'enemy-tank': [34, 26],
    boss: [160, 110],
    'pickup-red': [20, 20],
    'pickup-blue': [20, 20],
    'pickup-missile': [20, 20],
    'pickup-bomb': [20, 20],
    'pickup-medal': [20, 20],
  }
  for (const key of REQUIRED_TEXTURES) {
    if (scene.textures.exists(key)) continue
    const [w, h] = sizes[key] ?? [16, 16]
    const g = scene.make.graphics({ x: 0, y: 0 }, false)
    g.fillStyle(Phaser.Display.Color.HexStringToColor(PLACEHOLDER_COLORS[key] ?? '#ffffff').color, 1)
    g.fillRect(0, 0, w, h)
    g.generateTexture(key, w, h)
    g.destroy()
  }
}
