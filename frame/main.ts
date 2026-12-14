// The daily games frame: one page (one iframe on the web, one WebView in the app) for all the daily
// games. The host (FrontendV2) only says what to keep ready and what to show; the frame manages the
// games. Commands, as JSON:
//
//   { "cmd": "preload", "games": [{ "game", "tier"? }, ...] }
//                                         keep these games ready to play, out of sight: their code,
//                                         art and canvas made and drawn once, then asleep. After a
//                                         game is closed it is made again, out of sight, so the next
//                                         `play` is instant too. A new `preload` replaces the list.
//   { "cmd": "play", "game", "tier"? }    show the game and start its play (made first if not ready)
//   { "cmd": "teardown" }                 everything let go, before the host removes the frame
//
// The measuring ladder, one step at a time (the frame on its own shows these as buttons):
//
//   { "cmd": "code" }                     load and run the games' code (PixiJS, Spine, GSAP, XState, sound, particles)
//   { "cmd": "engine" }                   + a PixiJS app made and drawn once, no art (WebGL context, buffers, shaders)
//   { "cmd": "art", "game", "tier"? }     + the game made, its art loaded and drawn once, out of sight
//
// The frame answers `level:<step>` when it reaches one (`level:shell` once the page is up),
// `ready:<game>` each time a game is prepared out of sight, `progress:<game>:<0..1>` while its art
// loads (the host's coin loader fills with it), `level:playing` each time a `play` has the game on
// screen (again too, for a game already shown), `error:<text>` if a step failed, and `closed` when
// the player closes the game.
// Embedded (`?embed=1`): `closing` as the player closes it, while it goes out in steps, then
// `closed`; and `won:<amount>` as a win lands, for the app's coins to the balance.
// `{ "cmd": "tilt", "x", "y" }`: the phone's gravity in g, the game's layers move with it.
// `play` may carry `fade` (ms): the game fades in over it as the app scales it up (the frame's fade:
// Android ignores a view's opacity over a WebView), and fades out at the end of a close.
// `loader`: a played game was not ready LOADER_AFTER_MS after its `play`, so the frame shows the Betty
// loader (loader.ts) until it is, then crossfades into the game: the app shows the frame in place at
// once (its own loader down, no scale up from the tile), then answers `{ "cmd": "covered" }`: the loader
// fades in from then (at most COVER_WAIT_MS later without it), so its fade in is not half gone unseen. DEMO: shown on every `play`, a preloaded game
// too (`?loader=late`: only for a late game; `?loader=0`: never, for measurements).
// `haptic:<feel>` / `haptic:[...]`: a haptic for the app to play (src/shared/haptics.ts). `{ "game", "tier"? }` alone is `play`.
// `?stage=code|engine` climbs that far as the page loads. `?game=`, `?tier=`: the panel's game.
type Games = typeof import('./games')
type Game = InstanceType<Games['DailyWheelGame']> | InstanceType<Games['DailyScratcherGame']>
type RNWindow = Window & { ReactNativeWebView?: { postMessage(data: string): void } }
type Loader = import('./loader').Loader

const LEVELS = ['shell', 'code', 'engine', 'art', 'playing'] as const
type Level = (typeof LEVELS)[number]
type Wanted = { game: string; tier?: string }
type Command = {
    cmd: 'code' | 'engine' | 'art' | 'play' | 'preload' | 'preload-next' | 'teardown'
    game?: string
    tier?: string
    games?: Wanted[]
}

const params = new URLSearchParams(location.search)
/** `?keepArt=1`: keep a closed game's art for the next open, instead of releasing it. */
const keepArt = params.has('keepArt')
/**
 * `?embed=1`: the embedded look (src/shared/embed.ts), which only the app's embedded host asks for:
 * soft stage edges over the app's blurred lobby, the game coming in in steps, and going out the same
 * way (`closing`, then `closed` once it has) while the app folds it back into its lobby tile.
 */
const embed = params.has('embed') && params.get('embed') !== '0'
/** The Betty loader's code, fetched with the page (it is drawn only for a game that runs late). */
const loaderCode = params.get('loader') !== '0' ? import('./loader') : undefined
/** DEMO: the loader on every `play`, even for a game ready at once (`?loader=late`: only when late). */
const loaderAlways = params.get('loader') !== 'late'
/** A played game not ready this long after its `play`: the loader comes up until it is. */
const LOADER_AFTER_MS = 250
/** The longest the loader waits for the host's `covered` before it fades in anyway. */
const COVER_WAIT_MS = 200
/** The host showed the frame for the loader (`covered`): the loader waiting for it fades in. */
let covered: (() => void) | undefined
/**
 * Embedded: how long the game fades in as the app scales it up from its tile, ms (`play`'s `fade`).
 * The fade is the frame's own, on the game's element in the page: Android does not apply a view's
 * opacity to the WebView inside it, so the app's own fade never showed there.
 */
let fadeInMs = 0
/** Embedded: the fade out at the end of the app's fold back into the tile (its `LEAVE_MS`, 380). */
const FADE_OUT = { delay: 210, duration: 170 }

/** The game's element faded to `to`; settled to it once done, so nothing is left animating. */
function fade(element: HTMLElement, from: number, to: number, duration: number, delay = 0): void {
    element.getAnimations().forEach((animation) => animation.cancel())
    element.style.opacity = String(from)
    if (duration <= 0 || !element.animate) {
        element.style.opacity = String(to)
        return
    }
    const animation = element.animate([{ opacity: from }, { opacity: to }], { duration, delay, easing: 'linear', fill: 'forwards' })
    animation.onfinish = () => {
        element.style.opacity = String(to)
        animation.cancel()
    }
}
const inHost = Boolean((window as RNWindow).ReactNativeWebView) || window.parent !== window

function tellHost(data: string): void {
    const rn = (window as RNWindow).ReactNativeWebView
    if (rn) rn.postMessage(data)
    else if (window.parent !== window) window.parent.postMessage(data, '*')
}

/** A step reached: a performance mark (`stage:<name>`, see `__perf.marks()`) and a console line. */
function mark(name: string): void {
    // The latest of each: one open after another would otherwise pile marks up for good.
    performance.clearMarks(`stage:${name}`)
    performance.mark(`stage:${name}`)
    console.info(`[daily-games] ${name} at ${Math.round(performance.now())} ms`)
}

let level: Level = 'shell'
function reach(next: Level): void {
    level = next
    tellHost(`level:${next}`)
    panel?.render()
}

type Entry = { id: string; tier?: string; instance: Game; container: HTMLElement }

let code: Games | undefined
/** The engine was started on the ladder: after the last game goes, the frame warms it again. */
let engineWanted = false
let engineWarm = false
/** The games made and loaded: out of sight and asleep, or (`shown`) on screen. */
const games = new Map<string, Entry>()
let shown: Entry | undefined
/** What the host asked to keep ready (`preload`). */
let wanted: Wanted[] = []
/** A closed game being let go: the next step waits for it. */
let releasing: Promise<void> = Promise.resolve()

async function toCode(): Promise<Games> {
    if (code) return code
    code = await import('./games')
    mark('code-ready')
    reach('code')
    return code
}

async function toEngine(): Promise<Games> {
    const lib = await toCode()
    engineWanted = true
    if (engineWarm || games.size) return lib
    await releasing
    await lib.warmEngine()
    engineWarm = true
    mark('engine-ready')
    reach('engine')
    return lib
}

/** The game made, its art loaded and drawn once, out of sight and asleep: `start()` shows it at once. */
async function prepare(id: string, tier?: string): Promise<Entry> {
    const have = games.get(id)
    if (have && have.tier === tier) return have
    if (have) discard(have)
    // Nothing preloaded (the ladder, a bare `play`): one game at a time, as before.
    if (!wanted.length) for (const other of [...games.values()]) discard(other)
    const lib = await toCode()
    await releasing
    // The warm engine goes: the games make their own PixiJS apps.
    if (engineWarm) {
        await lib.dropEngine()
        engineWarm = false
    }
    const container = document.createElement('div')
    container.className = 'game'
    // Out of sight until `play`, its canvas laid out for the screen all the same.
    container.style.visibility = 'hidden'
    document.body.appendChild(container)
    const onClose = () => void closeByPlayer(entry)
    const instance: Game =
        id === 'daily-scratcher'
            ? new lib.DailyScratcherGame({ base: lib.scratcherBase, placement: 'daily', container, onClose })
            : new lib.DailyWheelGame({ base: lib.wheelBase, loyaltyTier: tier, container, onClose })
    const entry: Entry = { id, tier, instance, container }
    games.set(id, entry)
    mark(`art-loading:${id}`)
    // Its videos wait for `play`.
    lib.ownVideos(id)
    lib.holdVideos(id, true)
    lib.runSharedTicker(true)
    // How far its art has loaded, for the host's loader: in steps of 2 %, so the bridge stays quiet.
    let told = -1
    const progress = (value: number) => {
        const step = Math.floor(Math.min(1, Math.max(0, value)) * 50) / 50
        if (step <= told) return
        told = step
        tellHost(`progress:${id}:${step}`)
    }
    progress(0)
    const preparing = instance.prepare(progress)
    // Its sounds and its win screen's art download after the art it shows with, not alongside it.
    lib.holdExtrasWhile(preparing)
    try {
        await preparing
    } catch (error) {
        discard(entry)
        throw error
    } finally {
        lib.ownVideos(undefined)
        if (!shown) lib.runSharedTicker(false)
    }
    // Nothing draws while it waits.
    instance.sleep()
    mark(`art-ready:${id}`)
    tellHost(`ready:${id}`)
    if (!shown) reach('art')
    return entry
}

/** A game that was never shown (or was replaced) let go: its canvas and views. */
function discard(entry: Entry): void {
    if (games.get(entry.id) !== entry) return
    games.delete(entry.id)
    if (shown === entry) shown = undefined
    entry.instance.destroy()
    const { container } = entry
    setTimeout(() => container.remove(), 0)
}

/** Two animation frames: what was drawn before is on the screen. At most `atMostMs`, never stuck. */
function painted(atMostMs = 400): Promise<void> {
    return new Promise((resolve) => {
        let done = false
        const finish = () => {
            if (done) return
            done = true
            resolve()
        }
        requestAnimationFrame(() => requestAnimationFrame(finish))
        setTimeout(finish, atMostMs)
    })
}

/** The `play` waiting for its game: the loader's timer, and the loader once it is up. */
type Opening = { timer?: ReturnType<typeof setTimeout>; loader?: Promise<Loader | undefined> }
let opening: Opening | undefined

/** A `play` came in: if its game is not on screen LOADER_AFTER_MS later, the loader comes up. */
function armLoader(): void {
    if (!loaderCode || opening) return
    const state: Opening = {}
    state.timer = setTimeout(() => {
        state.loader = showLoaderNow(() => opening === state)
    }, LOADER_AFTER_MS)
    opening = state
}

/** The loader up now, and the host told (`loader`); none if `still()` says the play no longer waits. */
function showLoaderNow(still: () => boolean = () => true): Promise<Loader | undefined> {
    if (!loaderCode) return Promise.resolve(undefined)
    return loaderCode
        .then((module) => {
            if (!still()) return undefined
            // In a host, seen only once the host has shown the frame (`covered`); on its own, at once.
            const seen = inHost
                ? new Promise<void>((done) => {
                      const go = () => {
                          covered = undefined
                          done()
                      }
                      covered = go
                      setTimeout(go, COVER_WAIT_MS)
                  })
                : undefined
            const loader = module.showLoader(seen)
            mark('loader-up')
            tellHost('loader')
            return loader
        })
        .catch((error: unknown) => {
            console.warn('[daily-games] the loader could not show', error)
            return undefined
        })
}

/**
 * The played game is ready (or failed): the loader shown for it, if one is, and no more timer.
 * `demo`: with `loaderAlways`, a game ready at once gets the loader too (its intro, one orbit, its ending).
 */
async function takeLoader(demo = false): Promise<Loader | undefined> {
    const state = opening
    opening = undefined
    if (state) clearTimeout(state.timer)
    const late = state?.loader ? await state.loader : undefined
    if (late || !demo || !loaderAlways) return late
    return showLoaderNow()
}

async function play(id: string, tier?: string): Promise<void> {
    const entry = await prepare(id, tier)
    // (Not for a game already on screen: nothing opens.)
    const loader = await takeLoader(shown !== entry)
    // Already on screen (the host hid the frame while it waited, then asked again): still answered,
    // so the host's loader knows the game is there.
    if (shown === entry) {
        loader?.cancel()
        reach('playing')
        return
    }
    // Another game on screen: it goes first (made again out of sight, if preloaded).
    if (shown) close(shown, false)
    // Late (the loader is up): the loader's ending plays, the game starts under it, then the loader
    // fades out over it. The app shows the frame in place: no fade in of the game's own.
    if (loader) await loader.finish(() => show(entry, id, 0, true))
    else await show(entry, id, fadeInMs)
}

/**
 * The game into sight and started; `playing` once it is on the screen. `fadeMs`: its fade in;
 * `underLoader`: started under the loader, which fades out over it once it is drawn.
 */
async function show(entry: Entry, id: string, fadeMs: number, underLoader = false): Promise<void> {
    // For the probe: the open it measures starts here, at the play.
    window.dispatchEvent(new CustomEvent('daily-games:open', { detail: { game: id } }))
    shown = entry
    // Embedded: its first state set and drawn before it comes into sight (`appear`); transparent
    // until it is on the screen, then faded in with the app's scale up (below).
    if (embed) entry.instance.appear()
    // (An app that sends no `fade`: shown as it is, even after a close faded it out.)
    if (embed) fade(entry.container, fadeMs > 0 ? 0 : 1, fadeMs > 0 ? 0 : 1, 0)
    entry.container.style.visibility = ''
    code?.runSharedTicker(true)
    code?.holdVideos(id, false)
    await entry.instance.start()
    // Embedded: `playing` only once the new game is on the screen. A WebView the app kept off-screen
    // shows its last image (the game closed before) until it draws again, and the app fades the game
    // in and scales it up on `playing`: told sooner, it would scale up that old image and swap to the
    // new game mid-way, the open seeming to play twice. Animation frames tick only once the WebView is
    // on screen again, so two of them mean the new game has been drawn and shown.
    // (Under the loader too: drawn before the loader fades out over it.)
    if (embed || underLoader) await painted()
    mark(`game-on-screen:${id}`)
    // The app starts its scale up on `playing`: the fade in starts with it.
    if (embed && fadeMs > 0) fade(entry.container, 0, 1, fadeMs)
    reach('playing')
    // What it draws with, for the inspector: webgl normally; canvas would mean no WebGL (slow).
    console.info(`[daily-games] ${id} on ${(entry.instance.app.renderer as { name?: string }).name ?? '?'}`)
}

/** Entries on their way out (`closeByPlayer`): a second close while one goes does nothing. */
const leaving = new WeakSet<Entry>()

/**
 * The player closed the game (its close, or the end of its play). Embedded, the host is told it is
 * `closing` and the game goes out in steps (`disappear`) while the host folds it back into the lobby
 * tile, then it closes as before. Otherwise it closes at once.
 */
async function closeByPlayer(entry: Entry): Promise<void> {
    if (!embed || games.get(entry.id) !== entry || shown !== entry) {
        close(entry, true)
        return
    }
    if (leaving.has(entry)) return
    leaving.add(entry)
    tellHost('closing')
    // Gone into its tile: the last part of the fold back fades it out.
    fade(entry.container, 1, 0, FADE_OUT.duration, FADE_OUT.delay)
    try {
        await entry.instance.disappear()
    } catch (error) {
        console.warn('[daily-games] the way out failed', error)
    }
    close(entry, true)
}

/**
 * The game closed (by the player, or replaced by another `play`): it goes (its canvas and views), the host is told at once (it hides the
 * frame), then, if the host wants it ready, the game is made again out of sight, from the art in
 * memory. Otherwise its art is released once no game is left, and the warm engine comes back if the
 * ladder had started it.
 */
function close(entry: Entry, byPlayer: boolean): void {
    if (games.get(entry.id) !== entry) return
    discard(entry)
    // No game on screen: the shared ticker rests (a game made again out of sight runs it while it is made).
    if (!shown) code?.runSharedTicker(false)
    mark(`game-closed:${entry.id}`)
    if (byPlayer) tellHost('closed')
    const lib = code!
    const again = wanted.find((want) => want.game === entry.id)
    releasing = new Promise<void>((done) => setTimeout(done, 0)).then(async () => {
        try {
            if (games.size || again || keepArt) return
            await lib.releaseArt()
            mark('art-released')
            if (engineWanted) {
                await lib.warmEngine()
                engineWarm = true
                mark('engine-ready')
            }
            reach(engineWarm ? 'engine' : 'code')
        } catch (error) {
            console.error('[daily-games] after the game', error)
        }
    })
    if (again) run({ cmd: 'art', game: again.game, tier: again.tier })
    else if (games.size) reach('art')
}

/**
 * Keeps the host's list ready: those games made out of sight, one at a time (`preloadNext`); the
 * others let go.
 */
function preload(list: Wanted[]): void {
    wanted = list
    for (const entry of [...games.values()]) {
        if (entry !== shown && !list.some((want) => want.game === entry.id)) discard(entry)
    }
    run({ cmd: 'preload-next' })
}

/** `play` commands waiting in the queue: the preload steps let them go first. */
let playsWaiting = 0

/**
 * The next game of the host's list made out of sight, then the step after it queued again. A tap
 * never waits behind the whole list: a `play` waiting in the queue goes first (the step queues
 * itself again behind it), so a cold tap waits only for its own game, and at most for one other
 * already being made.
 */
async function preloadNext(): Promise<void> {
    if (playsWaiting > 0) {
        run({ cmd: 'preload-next' })
        return
    }
    // The one on screen is made again after it closes.
    const next = wanted.find((want) => {
        if (shown?.id === want.game) return false
        const have = games.get(want.game)
        return !have || have.tier !== want.tier
    })
    if (!next) return
    await prepare(next.game, next.tier)
    run({ cmd: 'preload-next' })
}

/**
 * Before the host removes the frame: the games, their art, the engine and the sound let go now, so
 * their memory (the GPU's included) goes when the frame does, not whenever the garbage collector
 * gets to them.
 */
async function teardownAll(): Promise<void> {
    wanted = []
    for (const entry of [...games.values()]) discard(entry)
    await releasing
    engineWanted = false
    engineWarm = false
    if (code) await code.teardown()
    mark('torn-down')
    tellHost('torn-down')
}

// The page going without a teardown (the WebView destroyed, the iframe removed, a reload): at least
// the WebGL contexts go at once, with their GPU memory.
window.addEventListener('pagehide', () => {
    for (const entry of games.values()) code?.loseContext(entry.instance.app)
    code?.loseEngineContext()
})

/** One command at a time, in order. */
let queue: Promise<unknown> = Promise.resolve()
function run(command: Command): void {
    if (command.cmd === 'play') {
        playsWaiting += 1
        armLoader()
    }
    queue = queue.then(async () => {
        try {
            if (command.cmd === 'code') await toCode()
            else if (command.cmd === 'engine') await toEngine()
            else if (command.cmd === 'art') await prepare(command.game ?? 'daily-wheel', command.tier)
            else if (command.cmd === 'play') await play(command.game ?? 'daily-wheel', command.tier)
            else if (command.cmd === 'preload') preload(command.games ?? [])
            else if (command.cmd === 'preload-next') await preloadNext()
            else if (command.cmd === 'teardown') await teardownAll()
        } catch (error) {
            console.error(`[daily-games] ${command.cmd} failed`, error)
            if (command.cmd === 'code') code = undefined
            tellHost(`error:${command.cmd}: ${error instanceof Error ? error.message : String(error)}`)
            // A game that could not start must not leave the host's frame over the app.
            if (command.cmd === 'play') {
                void takeLoader().then((loader) => loader?.cancel())
                tellHost('closed')
            }
            reach(level)
        } finally {
            if (command.cmd === 'play') playsWaiting -= 1
        }
    })
}

function receive(data: unknown): void {
    let message = data
    if (typeof message === 'string') {
        try {
            message = JSON.parse(message)
        } catch {
            return
        }
    }
    if (!message || typeof message !== 'object') return
    const { cmd, game: id, tier, games: list, x, y, fade: fadeMs } = message as Record<string, unknown>
    // The fade in of the game this `play` opens: read at once, before the play is run.
    if (cmd === 'play') fadeInMs = typeof fadeMs === 'number' && Number.isFinite(fadeMs) ? Math.max(0, fadeMs) : 0
    // The host shows the frame for the loader: it fades in now. Never queued.
    if (cmd === 'covered') {
        covered?.()
        return
    }
    // The phone's tilt (the app's gravity sensor, ~30 a second): straight to the game on screen, never queued.
    if (cmd === 'tilt') {
        if (embed && shown && typeof x === 'number' && typeof y === 'number') shown.instance.tilt(x, y)
        return
    }
    const named = typeof id === 'string' ? id : undefined
    const tiered = typeof tier === 'string' ? tier : undefined
    if (cmd === 'preload' && Array.isArray(list)) {
        const wants = list
            .filter((want): want is Wanted => typeof want?.game === 'string')
            .map(({ game, tier }) => ({ game, tier: typeof tier === 'string' ? tier : undefined }))
        run({ cmd, games: wants })
    } else if (cmd === 'code' || cmd === 'engine' || cmd === 'art' || cmd === 'play' || cmd === 'teardown') {
        run({ cmd, game: named, tier: tiered })
    } else if (cmd === undefined && named) run({ cmd: 'play', game: named, tier: tiered })
}

window.addEventListener('message', (event) => receive(event.data))
// react-native-webview delivers on `document` on Android.
document.addEventListener('message', (event) => receive((event as MessageEvent).data))

/** The ladder as buttons, for the frame on its own (no host to show them). Plain DOM, no PixiJS. */
const panel = inHost ? undefined : makePanel()

function makePanel() {
    const GAMES: Record<string, string> = { 'daily-wheel': 'Daily Wheel', 'daily-scratcher': 'Daily Scratcher' }
    let id = params.get('game') ?? 'daily-wheel'
    const tier = params.get('tier') ?? undefined
    const root = document.createElement('div')
    root.className = 'ladder'
    document.body.appendChild(root)
    const steps: { level: Level; label: () => string; cmd: Command['cmd'] }[] = [
        { level: 'code', label: () => "Load the games' code", cmd: 'code' },
        { level: 'engine', label: () => 'Start the engine (no art)', cmd: 'engine' },
        { level: 'art', label: () => `Load the ${GAMES[id] ?? id} art (out of sight)`, cmd: 'art' },
        { level: 'playing', label: () => `Play the ${GAMES[id] ?? id}`, cmd: 'play' },
    ]
    let waiting: Level | undefined
    const render = () => {
        root.style.display = level === 'playing' ? 'none' : ''
        root.replaceChildren()
        const title = document.createElement('div')
        title.className = 'title'
        title.textContent = 'The measuring ladder'
        const switcher = document.createElement('button')
        switcher.className = 'switch'
        switcher.textContent = `Game: ${GAMES[id] ?? id} (switch)`
        switcher.onclick = () => {
            id = id === 'daily-wheel' ? 'daily-scratcher' : 'daily-wheel'
            render()
        }
        root.append(title, switcher)
        const at = LEVELS.indexOf(level)
        const page = document.createElement('button')
        page.className = 'step done'
        page.disabled = true
        page.textContent = '✓ The frame page'
        root.append(page)
        for (const step of steps) {
            const button = document.createElement('button')
            const done = LEVELS.indexOf(step.level) <= at && (step.level !== 'art' || games.has(id))
            button.className = `step${done ? ' done' : ''}`
            button.disabled = done || waiting !== undefined
            button.textContent = `${done ? '✓ ' : waiting === step.level ? '… ' : ''}${step.label()}`
            button.onclick = () => {
                waiting = step.level
                render()
                run({ cmd: step.cmd, game: id, tier })
                void queue.then(() => {
                    waiting = undefined
                    render()
                })
            }
            root.append(button)
        }
    }
    render()
    return { render }
}

mark('shell-ready')
reach('shell')
const start = params.get('stage')
if (start === 'code' || start === 'engine') run({ cmd: start })
// In the app (or an iframe), the games' code (PixiJS, Spine, GSAP, sound) loads as soon as the page
// is up rather than with the first command: a tap right after the app opens does not wait for it.
else if (inHost) run({ cmd: 'code' })
