#!/usr/bin/env node
/**
 * Real-browser smoke check for Mantaray, driven through Orca's embedded browser.
 *
 * Usage (no extra npm dependencies):
 *   npm run dev -- --port 5173 --host 127.0.0.1     # in another terminal
 *   node scripts/browser-smoke.mjs                  # ~25 s smoke run
 *   node scripts/browser-smoke.mjs --soak 60        # + 60 s gameplay soak
 *   node scripts/browser-smoke.mjs --keep-tab       # leave the browser tab open
 *
 * Requirements:
 *   - Orca is running and ORCA_CLI_COMMAND (or `orca-ide`) is on PATH.
 *   - The Vite dev server is running (the script uses the DEV-only
 *     `window.__mantaray` handle that is stripped from production builds).
 *   - Screenshots are copied into /tmp/mantaray-smoke-<timestamp>/.
 *
 * It exercises: title screen, M mute, Enter -> game + BGM, movement/fire,
 * pause freeze (ESC/P), bomb latch while paused + edge-triggered bomb, in-game
 * mute feedback, forced defeat/new-record/tie/victory result screens, Enter
 * back to Title, clean second run (single HUD/audio loop), console errors and
 * optional long-session pool/map growth.
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import path from 'node:path'

const args = process.argv.slice(2)
function argValue(name, fallback) {
  const i = args.indexOf(name)
  if (i >= 0 && i + 1 < args.length && !args[i + 1].startsWith('--')) return args[i + 1]
  return fallback
}
const URL_ARG = argValue('--url', 'http://127.0.0.1:5173/')
const SOAK_SECONDS = Math.max(0, Number(argValue('--soak', '0')) || 0)
const KEEP_TAB = args.includes('--keep-tab')
const ORCA = process.env.ORCA_CLI_COMMAND || 'orca-ide'
const SHOT_DIR = `/tmp/mantaray-smoke-${new Date().toISOString().replace(/[:.]/g, '-')}`

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function httpPing(url) {
  return new Promise((resolve, reject) => {
    let parsed
    try {
      parsed = new URL(url)
    } catch (err) {
      reject(err)
      return
    }
    const client = parsed.protocol === 'https:' ? https : http
    const req = client.get(parsed, { timeout: 4000 }, (res) => {
      res.resume()
      resolve(res.statusCode ?? 0)
    })
    req.on('timeout', () => {
      req.destroy(new Error('timeout'))
    })
    req.on('error', reject)
  })
}

function orca(argv, timeout = 30000) {
  let out
  try {
    out = execFileSync(ORCA, argv, {
      encoding: 'utf8',
      timeout,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
  } catch (err) {
    const detail = err && err.stderr ? String(err.stderr).slice(0, 400) : String(err)
    throw new Error(`orca ${argv[0]} failed: ${detail}`)
  }
  let parsed
  try {
    parsed = JSON.parse(out)
  } catch {
    throw new Error(`orca ${argv[0]} returned non-JSON: ${out.slice(0, 300)}`)
  }
  if (!parsed || parsed.ok !== true) {
    throw new Error(`orca ${argv[0]} failed: ${JSON.stringify(parsed).slice(0, 400)}`)
  }
  return parsed.result
}

let pageId = null
let originalHiScore = undefined
const checks = []
function check(name, ok, detail) {
  checks.push({ name, ok: Boolean(ok), detail })
  const suffix = detail === undefined || detail === '' ? '' : ` — ${detail}`
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${suffix}`)
}

function evalExpr(page, expr) {
  const wrapped = `JSON.stringify((${expr}))`
  const result = orca([
    'eval',
    '--page',
    page,
    '--expression',
    wrapped,
    '--json',
  ])
  const raw = result && result.result
  if (typeof raw !== 'string') {
    throw new Error(`eval returned unexpected result: ${JSON.stringify(result).slice(0, 200)}`)
  }
  return JSON.parse(raw)
}

const STATE_EXPR = `(() => {
  const m = window.__mantaray
  if (!m) return { hook: false }
  const game = m.game
  const active = game.scene.getScenes(true).map((s) => s.scene.key)
  const gs = game.scene.getScene('Game')
  const gameActive = !!gs && gs.sys.isActive()
  const s = gameActive ? gs.getState() : null
  const stats = gameActive ? gs.getDebugStats() : null
  return {
    hook: true,
    active,
    bgm: m.audio.isBgmPlaying(),
    muted: m.audio.isMuted(),
    paused: gameActive ? gs.isPaused() : null,
    settled: stats ? stats.settled : null,
    stats,
    time: s ? s.time : null,
    score: s ? s.score : null,
    hiScore: s ? s.hiScore : null,
    lives: s ? s.lives : null,
    bombs: s ? s.player.bombs : null,
    playerX: s ? s.player.x : null,
    stateCounts: s
      ? { bullets: s.bullets.length, enemies: s.enemies.length, pickups: s.pickups.length }
      : null,
  }
})()`

const TEXTS_EXPR = (key) => `(() => {
  const m = window.__mantaray
  if (!m) return []
  const scene = m.game.scene.getScene(${JSON.stringify(key)})
  if (!scene || !scene.sys.isActive()) return []
  return scene.children.list
    .filter((c) => c.visible && typeof c.text === 'string')
    .map((c) => c.text)
})()`

async function getState(page) {
  return evalExpr(page, STATE_EXPR)
}

async function getTexts(page, key) {
  return evalExpr(page, TEXTS_EXPR(key))
}

async function waitFor(page, predicate, timeoutMs = 6000, label = 'condition') {
  const start = Date.now()
  let last
  while (Date.now() - start < timeoutMs) {
    try {
      last = await getState(page)
      if (predicate(last)) return last
    } catch {
      /* page may still be booting */
    }
    await sleep(120)
  }
  throw new Error(`timed out waiting for ${label} (last=${JSON.stringify(last)})`)
}

async function keyEvent(page, type, key, code, keyCode) {
  const expr = `(() => { window.dispatchEvent(new KeyboardEvent(${JSON.stringify(type)}, {
    key: ${JSON.stringify(key)},
    code: ${JSON.stringify(code)},
    keyCode: ${keyCode},
    which: ${keyCode},
    bubbles: true,
    cancelable: true
  })); return true })()`
  return evalExpr(page, expr)
}

async function tapKey(page, key, code, keyCode, holdMs = 120) {
  await keyEvent(page, 'keydown', key, code, keyCode)
  await sleep(holdMs)
  await keyEvent(page, 'keyup', key, code, keyCode)
  await sleep(120)
}

async function realKeypress(page, key) {
  orca(['keypress', '--page', page, '--key', key, '--json'])
  await sleep(150)
}

function consoleProblems(page) {
  const result = orca(['console', '--page', page, '--limit', '300', '--json'])
  const entries = (result && result.entries) || []
  return entries.filter((e) => /^(error|warning|warn)$/i.test(String(e.level || '')))
}

async function screenshot(page, name) {
  const result = orca(['screenshot', '--page', page, '--json'])
  const src = result && result.path
  if (!src) return null
  const dest = path.join(SHOT_DIR, `${name}.png`)
  try {
    fs.copyFileSync(src, dest)
    return dest
  } catch {
    return src
  }
}

async function forceGameOver(page, patch = '') {
  const expr = `(() => {
    const g = window.__mantaray.game.scene.getScene('Game')
    const s = g.getState()
    ${patch}
    s.gameOver = true
    return true
  })()`
  return evalExpr(page, expr)
}

async function forceVictory(page, score) {
  return evalExpr(
    page,
    `(() => {
      const g = window.__mantaray.game.scene.getScene('Game')
      const s = g.getState()
      s.score = ${Number(score)}
      s.hiScore = Math.max(s.hiScore, ${Number(score)})
      s.phase = 'clear'
      return true
    })()`,
  )
}

async function startGameFromTitle(page) {
  await waitFor(page, (s) => s.active.length === 1 && s.active[0] === 'Title', 6000, 'Title')
  await realKeypress(page, 'Enter')
  await waitFor(
    page,
    (s) =>
      s.active.includes('Game') &&
      s.active.includes('Hud') &&
      !s.active.includes('Title'),
    6000,
    'Game+Hud',
  )
  await sleep(250)
}

async function main() {
  console.log(`Mantaray browser smoke check via ${ORCA}`)
  console.log(`URL: ${URL_ARG}`)
  fs.mkdirSync(SHOT_DIR, { recursive: true })

  // 1. Dev server reachable (node http, avoids Vite's h2c curl quirk).
  try {
    const status = await httpPing(URL_ARG)
    check('dev server responds', status >= 200 && status < 500, `HTTP ${status}`)
  } catch (err) {
    check('dev server responds', false, String(err.message || err))
    throw new Error('dev server is not reachable — start it with `npm run dev`')
  }

  // 2. Open a tab owned by this run.
  const tab = orca(['tab', 'create', '--url', URL_ARG, '--json'])
  pageId = tab.browserPageId
  console.log(`browser tab: ${pageId}`)
  await waitFor(
    pageId,
    (s) => s.hook === true && s.active.includes('Title'),
    15000,
    'Title scene + DEV hook (is the dev server + Vite dev build running?)',
  )
  await sleep(400)

  // 3. Title screen.
  let st = await getState(pageId)
  const canvasInfo = evalExpr(
    pageId,
    `(() => {
      const c = document.querySelector('canvas')
      if (!c) return null
      const r = c.getBoundingClientRect()
      return { width: c.width, height: c.height, cssW: Math.round(r.width), cssH: Math.round(r.height) }
    })()`,
  )
  check('title scene active', st.active.length === 1 && st.active[0] === 'Title', st.active.join(','))
  check(
    'canvas is 480x800 and visible',
    canvasInfo && canvasInfo.width === 480 && canvasInfo.height === 800 && canvasInfo.cssW > 0,
    JSON.stringify(canvasInfo),
  )
  check('BGM does not start before a gesture', st.bgm === false)
  const titleTexts = await getTexts(pageId, 'Title')
  check(
    'title copy is rendered',
    titleTexts.includes('MANTARAY') &&
      titleTexts.some((t) => t.includes('PRESS ENTER')) &&
      titleTexts.some((t) => t.includes('MOVE')) &&
      titleTexts.some((t) => t.includes('HI-SCORE')),
    `${titleTexts.length} text objects`,
  )
  const shotTitle = await screenshot(pageId, '01-title')
  check('title screenshot captured', Boolean(shotTitle), shotTitle || '')
  // Keep the pre-existing hi-score so the smoke run does not pollute the profile.
  originalHiScore = evalExpr(
    pageId,
    `(() => localStorage.getItem('mantaray.hiscore.v1'))()`,
  )

  // 4. Mute toggle on Title.
  await realKeypress(pageId, 'm')
  st = await getState(pageId)
  let texts = await getTexts(pageId, 'Title')
  check('M mutes on Title', st.muted === true)
  check(
    'Title shows SOUND: OFF',
    texts.some((t) => t.includes('SOUND: OFF')),
    texts.filter((t) => t.includes('SOUND')).join(' | '),
  )
  await realKeypress(pageId, 'm')
  st = await getState(pageId)
  check('M unmutes on Title', st.muted === false)

  // 5. Start game with a known high bar (900000) so score 1000 is NOT a record.
  evalExpr(
    pageId,
    `(() => { localStorage.setItem('mantaray.hiscore.v1', '900000'); return true })()`,
  )
  await realKeypress(pageId, 'Enter')
  st = await waitFor(
    pageId,
    (s) =>
      s.active.includes('Game') &&
      s.active.includes('Hud') &&
      !s.active.includes('Title') &&
      s.time !== null,
    6000,
    'Game+Hud after Enter',
  )
  check(
    'Enter starts Game + HUD only',
    st.active.length === 2 && st.active.includes('Game') && st.active.includes('Hud'),
    st.active.join(','),
  )
  check('BGM starts on Enter', st.bgm === true)
  const hudTexts0 = await getTexts(pageId, 'Hud')
  check(
    'HUD shows single score bar and mute indicator',
    hudTexts0.filter((t) => t.startsWith('SCORE ')).length === 1 &&
      hudTexts0.some((t) => t.includes('SOUND: ON')),
    hudTexts0.filter((t) => t.includes('SCORE') || t.includes('SOUND')).join(' | '),
  )

  // 6. Move + hold fire (poll rather than assume real time: background tabs
  // can have requestAnimationFrame throttled by the browser).
  const beforeMove = await getState(pageId)
  await keyEvent(pageId, 'keydown', 'ArrowRight', 'ArrowRight', 39)
  await keyEvent(pageId, 'keydown', 'z', 'KeyZ', 90)
  st = await waitFor(
    pageId,
    (s) =>
      s.playerX !== null &&
      s.playerX > beforeMove.playerX + 40 &&
      s.time > beforeMove.time + 0.25 &&
      s.stats.bullets > 0,
    8000,
    'movement + firing + sim time advancing',
  )
  const shotGame = await screenshot(pageId, '02-gameplay')
  await keyEvent(pageId, 'keyup', 'z', 'KeyZ', 90)
  await keyEvent(pageId, 'keyup', 'ArrowRight', 'ArrowRight', 39)
  await sleep(200)
  check(
    'ship moves right with ArrowRight',
    st.playerX !== null && st.playerX > beforeMove.playerX + 40,
    `x ${beforeMove.playerX.toFixed(0)} -> ${st.playerX.toFixed(0)}`,
  )
  check(
    'sim time advances during play',
    st.time > beforeMove.time + 0.25,
    `t=${beforeMove.time.toFixed(2)} -> ${st.time.toFixed(2)}`,
  )
  check(
    'holding Z fires player bullets',
    st.stats.bullets > 0 && st.stats.pooledBullets >= 0,
    `bullets=${st.stats.bullets} pooled=${st.stats.pooledBullets}`,
  )
  check('gameplay screenshot captured', Boolean(shotGame), shotGame || '')

  // 6b. Window blur clears held keys (no stuck movement/fire after focus loss).
  await keyEvent(pageId, 'keydown', 'ArrowLeft', 'ArrowLeft', 37)
  const movingLeft = await waitFor(
    pageId,
    (s) => s.playerX !== null && s.playerX < st.playerX - 20,
    5000,
    'moving left before blur',
  )
  await evalExpr(pageId, `(() => { window.dispatchEvent(new Event('blur')); return true })()`)
  await keyEvent(pageId, 'keyup', 'ArrowLeft', 'ArrowLeft', 37)
  await sleep(120)
  const blurStateA = await getState(pageId)
  const leftStillDown = evalExpr(
    pageId,
    `(() => {
      const g = window.__mantaray.game.scene.getScene('Game')
      return !!g.keys && g.keys.LEFT.isDown
    })()`,
  )
  await sleep(450)
  const blurStateB = await getState(pageId)
  check(
    'window blur resets held keys',
    leftStillDown === false &&
      blurStateA.playerX !== null &&
      blurStateB.playerX !== null &&
      Math.abs(blurStateB.playerX - blurStateA.playerX) < 4,
    `LEFT.isDown=${leftStillDown} x ${movingLeft.playerX.toFixed(0)} -> ${blurStateA.playerX.toFixed(0)} -> ${blurStateB.playerX.toFixed(0)}`,
  )
  // Simulate the user returning to the window (restores Phaser's focus state).
  await evalExpr(pageId, `(() => { window.dispatchEvent(new Event('focus')); return true })()`)
  await sleep(150)

  // 7. Pause with ESC: HUD overlay visible + sim time frozen.
  await tapKey(pageId, 'Escape', 'Escape', 27)
  st = await waitFor(pageId, (s) => s.paused === true, 3000, 'paused')
  texts = await getTexts(pageId, 'Hud')
  check('ESC pauses the game', st.paused === true)
  check('HUD shows PAUSED', texts.includes('PAUSED'), texts.filter((t) => t.includes('PAUSED')).join(''))
  const tPaused = st.time
  await sleep(500)
  const stStill = await getState(pageId)
  check('paused sim time is frozen', Math.abs(stStill.time - tPaused) < 0.001, `${tPaused} -> ${stStill.time}`)
  const shotPaused = await screenshot(pageId, '03-paused')
  check('paused screenshot captured', Boolean(shotPaused), shotPaused || '')

  // 8. Regression (W7): a bomb pressed while paused must NOT fire on resume.
  const bombsBefore = st.bombs
  await tapKey(pageId, 'x', 'KeyX', 88)
  await sleep(150)
  st = await getState(pageId)
  check('X while paused does not use a bomb', st.bombs === bombsBefore, `bombs=${st.bombs}`)
  await tapKey(pageId, 'p', 'KeyP', 80)
  st = await waitFor(pageId, (s) => s.paused === false, 3000, 'resumed')
  await sleep(500)
  st = await getState(pageId)
  check('P resumes the game', st.paused === false)
  check(
    'no stale bomb fires after resume',
    st.bombs === bombsBefore,
    `bombs ${bombsBefore} -> ${st.bombs}`,
  )

  // 9. Bomb edge latch: one press (including an OS key-repeat) = one bomb.
  const bombsAfterResume = st.bombs
  await keyEvent(pageId, 'keydown', 'x', 'KeyX', 88)
  st = await waitFor(
    pageId,
    (s) => s.bombs === bombsAfterResume - 1,
    4000,
    'bomb to fire once',
  )
  const bombsAfterTap = st.bombs
  // Simulate the OS key-repeat while the key is still held; must not re-fire.
  await evalExpr(
    pageId,
    `(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'x', code: 'KeyX', keyCode: 88, which: 88, repeat: true,
        bubbles: true, cancelable: true
      }))
      return true
    })()`,
  )
  await sleep(600)
  st = await getState(pageId)
  check('X triggers exactly one bomb', bombsAfterTap === bombsAfterResume - 1, `bombs=${bombsAfterTap}`)
  check('holding X does not repeat bombs', st.bombs === bombsAfterTap, `bombs=${st.bombs}`)
  await keyEvent(pageId, 'keyup', 'x', 'KeyX', 88)
  await sleep(150)

  // 10. Mute feedback inside the game HUD.
  await realKeypress(pageId, 'm')
  st = await getState(pageId)
  texts = await getTexts(pageId, 'Hud')
  check('M mutes in game', st.muted === true)
  check(
    'game HUD shows SOUND: OFF',
    texts.some((t) => t.includes('SOUND: OFF')),
    texts.filter((t) => t.includes('SOUND')).join(' | '),
  )
  await realKeypress(pageId, 'm')
  st = await getState(pageId)
  check('M unmutes in game', st.muted === false)

  // 11. Defeat result: score 1000 < previous 900000 -> no NEW RECORD.
  await forceGameOver(
    pageId,
    `s.score = 1000; s.hiScore = Math.max(s.hiScore, 1000);`,
  )
  st = await waitFor(
    pageId,
    (s) => s.active.length === 1 && s.active[0] === 'GameOver',
    6000,
    'GameOver defeat',
  )
  texts = await getTexts(pageId, 'GameOver')
  check(
    'defeat GameOver replaces Game+HUD',
    st.active.length === 1 && st.active[0] === 'GameOver',
    st.active.join(','),
  )
  check('BGM stops on GameOver', st.bgm === false)
  check(
    'defeat result shows score/hi-score/rank',
    texts.includes('GAME OVER') &&
      texts.includes('0001000') &&
      texts.includes('0900000') &&
      texts.some((t) => t.includes('RANK')),
    texts.join(' | '),
  )
  check(
    'lower score does NOT show NEW RECORD',
    !texts.some((t) => t.includes('NEW RECORD')),
    texts.filter((t) => t.includes('RECORD')).join(' | '),
  )
  const shotDefeat = await screenshot(pageId, '04-gameover-defeat')
  check('defeat screenshot captured', Boolean(shotDefeat), shotDefeat || '')

  // 12. Enter -> Title -> Game (tie against previous best = no NEW RECORD).
  await realKeypress(pageId, 'Enter')
  await waitFor(pageId, (s) => s.active.length === 1 && s.active[0] === 'Title', 5000, 'Title')
  check('Enter returns GameOver -> Title', true)
  evalExpr(pageId, `(() => { localStorage.setItem('mantaray.hiscore.v1', '500'); return true })()`)
  await startGameFromTitle(pageId)
  await forceGameOver(pageId, `s.score = 500; s.hiScore = 500;`)
  await waitFor(pageId, (s) => s.active.length === 1 && s.active[0] === 'GameOver', 6000, 'tie GameOver')
  texts = await getTexts(pageId, 'GameOver')
  check(
    'tie with previous best does NOT show NEW RECORD',
    !texts.some((t) => t.includes('NEW RECORD')),
    texts.filter((t) => t.includes('RECORD')).join(' | '),
  )

  // 13. Victory + NEW RECORD against a lower previous best (100).
  await realKeypress(pageId, 'Enter')
  await waitFor(pageId, (s) => s.active.length === 1 && s.active[0] === 'Title', 5000, 'Title')
  evalExpr(pageId, `(() => { localStorage.setItem('mantaray.hiscore.v1', '100'); return true })()`)
  await startGameFromTitle(pageId)
  await forceVictory(pageId, 123456)
  await waitFor(pageId, (s) => s.active.length === 1 && s.active[0] === 'GameOver', 6000, 'victory')
  texts = await getTexts(pageId, 'GameOver')
  check(
    'victory shows STAGE CLEAR + MISSION COMPLETE',
    texts.some((t) => t.includes('STAGE CLEAR')) &&
      texts.some((t) => t.includes('MISSION COMPLETE')),
    texts.slice(0, 3).join(' | '),
  )
  check(
    'beating previous best shows NEW RECORD',
    texts.some((t) => t.includes('NEW RECORD')),
    texts.filter((t) => t.includes('RECORD')).join(' | '),
  )
  const shotVictory = await screenshot(pageId, '05-gameover-victory')
  check('victory screenshot captured', Boolean(shotVictory), shotVictory || '')

  // 14. A later zero-score run must not animate a stale destroyed NEW RECORD Text.
  await realKeypress(pageId, 'Enter')
  await waitFor(pageId, (s) => s.active.length === 1 && s.active[0] === 'Title', 5000, 'Title')
  evalExpr(pageId, `(() => { localStorage.setItem('mantaray.hiscore.v1', '999999'); return true })()`)
  await startGameFromTitle(pageId)
  await forceGameOver(pageId, `s.score = 0; s.hiScore = 999999;`)
  await waitFor(pageId, (s) => s.active.length === 1 && s.active[0] === 'GameOver', 6000, 'zero GameOver')
  await sleep(350)
  texts = await getTexts(pageId, 'GameOver')
  check(
    'new-record Text reset on subsequent result screen',
    !texts.some((t) => t.includes('NEW RECORD')) && texts.includes('0000000'),
    texts.filter((t) => t.includes('RECORD') || t.includes('0000000')).join(' | '),
  )

  // 15. Restart cleanly: GameOver -> Title -> Game (no duplicate HUD, fresh sim/audio).
  await realKeypress(pageId, 'Enter')
  await waitFor(pageId, (s) => s.active.length === 1 && s.active[0] === 'Title', 5000, 'Title')
  await startGameFromTitle(pageId)
  st = await getState(pageId)
  texts = await getTexts(pageId, 'Hud')
  const scTexts = evalExpr(
    pageId,
    `(() => {
      const m = window.__mantaray
      const active = m.game.scene.getScenes(true).map((s) => s.scene.key)
      const hud = m.game.scene.getScene('Hud')
      return {
        active,
        hudInstances: active.filter((k) => k === 'Hud').length,
        scoreTexts: hud ? hud.children.list.filter((c) => typeof c.text === 'string' && c.text.startsWith('SCORE ')).length : 0,
      }
    })()`,
  )
  check(
    'second run has a single HUD instance',
    scTexts.hudInstances === 1 && scTexts.scoreTexts === 1,
    JSON.stringify(scTexts),
  )
  check(
    'second run starts with fresh state and audio',
    st.time < 2.5 &&
      st.score === 0 &&
      st.lives === 2 &&
      st.bombs === 2 &&
      st.bgm === true,
    `t=${st.time.toFixed(2)} score=${st.score} lives=${st.lives} bombs=${st.bombs} bgm=${st.bgm}`,
  )
  check(
    'HUD has no duplicate labels',
    texts.filter((t) => t.startsWith('SCORE ')).length === 1 &&
      texts.filter((t) => t === 'VULCAN Lv1').length === 1,
    texts.filter((t) => t.includes('SCORE') || t.includes('Lv')).join(' | '),
  )
  const shotRestart = await screenshot(pageId, '06-restart-gameplay')
  check('restart screenshot captured', Boolean(shotRestart), shotRestart || '')

  // 16. Console errors/warnings from the whole run.
  const badConsole = consoleProblems(pageId)
  check(
    'no console errors/warnings',
    badConsole.length === 0,
    badConsole
      .slice(0, 4)
      .map((e) => `${e.level}: ${String(e.text).slice(0, 100)}`)
      .join(' || '),
  )

  // 17. Optional soak: invulnerable ship fires continuously; sample pools/maps.
  if (SOAK_SECONDS > 0) {
    console.log(`\nSoak ${SOAK_SECONDS}s (invulnerable, continuous fire + sweeping movement)...`)
    await evalExpr(
      pageId,
      `(() => {
        const s = window.__mantaray.game.scene.getScene('Game').getState()
        s.player.invuln = 9999
        return true
      })()`,
    )
    await keyEvent(pageId, 'keydown', 'z', 'KeyZ', 90)
    const samples = []
    const started = Date.now()
    let dir = 1
    let lastSwitch = Date.now()
    while (Date.now() - started < SOAK_SECONDS * 1000) {
      const now = Date.now()
      if (now - lastSwitch > 1500) {
        const out = dir > 0 ? 'ArrowRight' : 'ArrowLeft'
        const inn = dir > 0 ? 'ArrowLeft' : 'ArrowRight'
        await keyEvent(pageId, 'keyup', inn, inn, dir > 0 ? 37 : 39)
        await keyEvent(pageId, 'keydown', out, out, dir > 0 ? 39 : 37)
        dir = -dir
        lastSwitch = now
      }
      await sleep(5000)
      const s = await getState(pageId)
      const sample = {
        seconds: Math.round((Date.now() - started) / 100) / 10,
        active: s.active.join('+'),
        elapsed: s.time === null ? null : Math.round(s.time * 10) / 10,
        score: s.score,
        lives: s.lives,
        bullets: s.stats ? s.stats.bullets : null,
        enemies: s.stats ? s.stats.enemies : null,
        pickups: s.stats ? s.stats.pickups : null,
        stateCounts: s.stateCounts,
        pooledBullets: s.stats ? s.stats.pooledBullets : null,
        pooledEnemies: s.stats ? s.stats.pooledEnemies : null,
        pooledPickups: s.stats ? s.stats.pooledPickups : null,
        effectsActive: s.stats ? s.stats.effectsActive : null,
        effectsPooled: s.stats ? s.stats.effectsPooled : null,
      }
      samples.push(sample)
      console.log(`  soak ${JSON.stringify(sample)}`)
      if (!s.active.includes('Game')) break
    }
    await keyEvent(pageId, 'keyup', 'z', 'KeyZ', 90)
    const numericKeys = [
      'pooledBullets',
      'pooledEnemies',
      'pooledPickups',
      'effectsPooled',
      'bullets',
      'enemies',
      'pickups',
    ]
    const maxima = {}
    for (const k of numericKeys) {
      maxima[k] = Math.max(0, ...samples.map((s) => Number(s[k]) || 0))
    }
    check(
      'soak stayed in gameplay',
      samples.length > 0 && samples.every((s) => s.active.includes('Game')),
      `${samples.length} samples`,
    )
    // Pools may grow to the peak concurrent burst then must stay bounded.
    check(
      'soak pools/maps stay bounded',
      maxima.effectsPooled < 5000 &&
        maxima.pooledBullets < 1000 &&
        maxima.pooledEnemies < 500 &&
        maxima.pooledPickups < 200 &&
        maxima.enemies < 200 &&
        maxima.bullets < 500,
      JSON.stringify(maxima),
    )
    const badConsoleAfterSoak = consoleProblems(pageId)
    check(
      'soak has no console errors/warnings',
      badConsoleAfterSoak.length === 0,
      badConsoleAfterSoak
        .slice(0, 4)
        .map((e) => `${e.level}: ${String(e.text).slice(0, 120)}`)
        .join(' || '),
    )
  }
}

let fatal = null
try {
  await main()
} catch (err) {
  fatal = err
  console.error(`\nFATAL: ${err && err.message ? err.message : err}`)
} finally {
  if (pageId) {
    try {
      if (typeof originalHiScore === 'string' || originalHiScore === null) {
        const expr =
          originalHiScore === null
            ? `(() => { localStorage.removeItem('mantaray.hiscore.v1'); return true })()`
            : `(() => { localStorage.setItem('mantaray.hiscore.v1', ${JSON.stringify(originalHiScore)}); return true })()`
        evalExpr(pageId, expr)
      }
    } catch {
      /* tab may already be gone */
    }
  }
  if (pageId && !KEEP_TAB) {
    try {
      orca(['tab', 'close', '--page', pageId, '--json'])
    } catch (err) {
      console.error(`warning: could not close tab ${pageId}: ${err.message || err}`)
    }
  } else if (pageId && KEEP_TAB) {
    console.log(`kept browser tab open: ${pageId}`)
  }
  const failed = checks.filter((c) => !c.ok)
  console.log(`\nScreenshots: ${SHOT_DIR}`)
  console.log(
    `Summary: ${checks.length - failed.length}/${checks.length} checks passed` +
      (fatal ? ' (fatal error)' : ''),
  )
  if (failed.length > 0) {
    console.log('Failed checks:')
    for (const f of failed) console.log(`  - ${f.name}${f.detail ? ` — ${f.detail}` : ''}`)
  }
}

if (fatal || checks.some((c) => !c.ok)) process.exit(1)
