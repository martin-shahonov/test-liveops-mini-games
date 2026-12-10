import type { HapticPattern, HapticStep } from './ported/runtime'

/**
 * The games' haptics, as MiniGames plays them (`@betty-gaming/minigames-runtime`'s `Haptics`, and
 * the moments in each game's `hapticCues.ts`), handed to the app that shows the frame: a page in a
 * WebView cannot reach the phone's haptic engine, so each feel goes to FrontendV2 as
 * `haptic:<feel>` (`haptic:[...]` for a pattern, timed there) and FrontendV2 plays it through
 * react-native-haptic-feedback, with MiniGames' own mapping. Outside the app (an iframe on the web,
 * the frame on its own) nothing is played.
 */
export interface Haptics {
    /** Plays a feel or a pattern. A no-op outside the app. */
    play(pattern: HapticPattern): void
    /**
     * True where a feel played while another still is cuts that one short: Android. iOS plays them
     * over each other. The games hold some feels back where it is (MiniGames' `cuts`).
     */
    readonly cuts: boolean
}

type RNWindow = Window & { ReactNativeWebView?: { postMessage(data: string): void } }

function bridge(): ((data: string) => void) | undefined {
    if (typeof window === 'undefined') return undefined
    const rn = (window as RNWindow).ReactNativeWebView
    return rn ? (data) => rn.postMessage(data) : undefined
}

const ANDROID = typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent)

function encode(pattern: HapticPattern): string {
    if (typeof pattern === 'string') return `haptic:${pattern}`
    // Only what the app reads: the feel, and when it is due.
    const steps = (pattern as readonly HapticStep[]).map(({ feel, at }) => (at ? { feel, at } : { feel }))
    return `haptic:${JSON.stringify(steps)}`
}

export const haptics: Haptics = {
    play(pattern) {
        // Read at every play: react-native-webview may inject its bridge after the page's first script.
        const post = bridge()
        if (!post) return
        try {
            post(encode(pattern))
        } catch {
            // A haptic that fails is only a missing tap, never an error for the game.
        }
    },
    cuts: ANDROID,
}

/** MiniGames' `createHapticGate`: lets a feel through at most once every `gapMs`. */
export function createHapticGate(gapMs: number): (now: number) => boolean {
    let last = -Infinity
    return (now) => {
        if (now - last < gapMs) return false
        last = now
        return true
    }
}

/**
 * The win package's haptics (MiniGames' `WIN_HAPTICS`), by the moment they mark: the win by its tier
 * as the landing lights up, the shower's first wave, and a loud coin within it. `max` is MiniGames'
 * jackpot.
 */
export const WIN_HAPTICS = {
    win: {
        nice: 'success',
        mega: [{ feel: 'heavy' }, { feel: 'success', at: 140 }],
        max: [{ feel: 'heavy' }, { feel: 'heavy', at: 110 }, { feel: 'heavy', at: 220 }, { feel: 'success', at: 380 }],
    },
    coinBurst: 'medium',
    coin: 'soft',
} as const satisfies {
    win: Record<'nice' | 'mega' | 'max', HapticPattern>
    coinBurst: HapticPattern
    coin: HapticPattern
}

/** Loud coins within the shower are felt no two closer than this (MiniGames' `COIN_HAPTIC_GAP_MS`). */
export const COIN_HAPTIC_GAP_MS = 120

/** MiniGames' `LONGEST_FEEL_MS`: how long the longest single feel goes on after it is due. */
const LONGEST_FEEL_MS = 250

/**
 * MiniGames' `showerFeltFrom`: from when the shower may be felt after a win's `pattern` played at
 * `now`. Where a feel cuts the one playing, the shower waits for the pattern's last step.
 */
export function showerFeltFrom(pattern: HapticPattern, now: number, cuts: boolean): number {
    if (!cuts) return -Infinity
    const steps = typeof pattern === 'string' ? [] : (pattern as readonly HapticStep[])
    const last = steps.reduce((at, step) => Math.max(at, step.at ?? 0), 0)
    return now + last + LONGEST_FEEL_MS
}

/**
 * The shower's feel, as MiniGames' `createCoinShowerCue` gives it with a baked coin bed: the burst
 * as the first coins show, then a soft tap at each of the bed's loud coins (`loudCoinsMs`, from the
 * skin), through the 120 ms gate, none before `feltFrom`. `stop()` cancels the taps still to come.
 */
export class ShowerHaptics {
    protected _timers = new Set<ReturnType<typeof setTimeout>>()
    protected _gate = createHapticGate(COIN_HAPTIC_GAP_MS)
    protected _feltFrom = -Infinity

    /** The win's own pattern played now: see `showerFeltFrom`. */
    winFelt(pattern: HapticPattern): void {
        haptics.play(pattern)
        this._feltFrom = showerFeltFrom(pattern, performance.now(), haptics.cuts)
    }

    started(loudCoinsMs: readonly number[] | undefined): void {
        this.stop()
        if (performance.now() >= this._feltFrom) haptics.play(WIN_HAPTICS.coinBurst)
        for (const at of loudCoinsMs ?? []) {
            const timer = setTimeout(() => {
                this._timers.delete(timer)
                const now = performance.now()
                if (now >= this._feltFrom && this._gate(now)) haptics.play(WIN_HAPTICS.coin)
            }, at)
            this._timers.add(timer)
        }
    }

    stop(): void {
        for (const timer of this._timers) clearTimeout(timer)
        this._timers.clear()
    }
}
