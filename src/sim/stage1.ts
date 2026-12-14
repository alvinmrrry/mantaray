/**
 * Stage 1 data: spawn timeline and boss entry time. OWNER: W3 (enemies-stage).
 * Data-only module (no side effects).
 */
import type { StageDef } from './types'

/**
 * TODO(W3): replace with the real stage 1 timeline (~60-75 s of waves + boss).
 * Design targets documented in docs/ARCHITECTURE.md:
 *  - early fighters (formations), divers, helicopters, ground turrets/tanks
 *  - escalating density; occasional powerup carrier enemies
 *  - bossEnterTime around 60-75 s
 */
export const STAGE1: StageDef = {
  name: 'Stage 1 - Coastal Approach',
  duration: 45,
  spawns: [],
  bossEnterTime: 45,
}
