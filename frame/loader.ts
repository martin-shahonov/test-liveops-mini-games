// The Betty loader (betty-loader.js: sparks orbiting a star, then the B monogram) over the frame while
// a played game is still loading. It loops for as long as the game takes: once past its intro, its
// ring repeats exactly every `idle` s, and its ending starts from wherever the ring is, seamlessly.
// Then the game starts under it, and the loader crossfades into the game.
//
// Driven here with its `renderer` rather than its own `start()`: its `start()` removes it at the very
// end of its ending, in one frame, whether the game is drawn under it or not. Here its last frame is
// held until the game is on the screen, then it fades out over the game.
import './betty-loader.js'

/**
 * It comes in over this long, quickly at first and settling softly, from a little larger (its first
 * frame is already dark and opaque: without it, it would cut in over the lobby).
 */
const FADE_IN_MS = 420
const FADE_IN_EASING = 'cubic-bezier(0.33, 1, 0.68, 1)'
const FADE_IN_FROM_SCALE = 1.05
/** It fades out over the game at the end of its ending. */
const CROSSFADE_MS = 450
/** The game starts this long before the crossfade, so it is drawn by then. */
const START_LEAD_MS = 250

export type Loader = {
    /**
     * The game is ready: the loader plays its ending, `reveal` starts the game under it (resolving once
     * it is on the screen), then the loader fades out over it and goes.
     */
    finish(reveal: () => Promise<void>): Promise<void>
    /** Gone at once (the play failed, or the game was already on screen). */
    cancel(): void
}

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, Math.max(0, ms)))

function fadeIn(wrap: HTMLElement, canvas: HTMLCanvasElement): void {
    wrap.style.opacity = '1'
    if (!wrap.animate) return
    const timing = { duration: FADE_IN_MS, easing: FADE_IN_EASING }
    wrap.animate([{ opacity: 0 }, { opacity: 1 }], timing)
    canvas.animate([{ transform: `scale(${FADE_IN_FROM_SCALE})` }, { transform: 'scale(1)' }], timing)
}

function fadeTo(element: HTMLElement, to: number, duration: number): Promise<void> {
    const from = Number(getComputedStyle(element).opacity)
    element.style.opacity = String(to)
    if (!element.animate) return Promise.resolve()
    return element
        .animate([{ opacity: from }, { opacity: to }], { duration, easing: 'ease-out' })
        .finished.then(
            () => undefined,
            () => undefined,
        )
}

/**
 * The loader over the page. `seen`: resolves once the host shows the frame (the app answers `covered`);
 * it fades in from then, its animation starting with it, so neither its fade nor its intro plays unseen.
 */
export function showLoader(seen: Promise<void> = Promise.resolve()): Loader {
    const { config, renderer } = globalThis.BettyLoader
    const wrap = document.createElement('div')
    // Over the game, and it takes the touches until it has gone.
    wrap.style.cssText = 'position:fixed;inset:0;z-index:1000;opacity:0'
    const canvas = document.createElement('canvas')
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'
    canvas.setAttribute('role', 'status')
    canvas.setAttribute('aria-label', 'Loading game')
    wrap.appendChild(canvas)
    document.body.appendChild(wrap)

    // As its own `start()`: the screen's pixels, at most 1080 on the short side and 1800 on the long one.
    const resize = () => {
        const w = canvas.clientWidth || 1
        const h = canvas.clientHeight || 1
        const d = Math.min(devicePixelRatio || 1, 1080 / Math.min(w, h), 1800 / Math.max(w, h))
        const width = Math.round(w * d)
        const height = Math.round(h * d)
        if (canvas.width !== width) canvas.width = width
        if (canvas.height !== height) canvas.height = height
    }
    resize()
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : undefined
    observer?.observe(wrap)

    let draw: BettyLoaderDraw
    try {
        draw = renderer(canvas)
    } catch (error) {
        observer?.disconnect()
        wrap.remove()
        throw error
    }
    /** Its start: when it fades in (its clock waits at 0 until then). */
    let begin = Infinity
    /** When its ending starts, s from its start: never, until `finish`. */
    let exit = Infinity
    /** The latest moment drawn: its last frame before it would end, once its ending is under way. */
    let hold = Infinity
    let frame = 0
    let gone = false
    const tick = (now: number) => {
        if (gone) return
        draw(Math.min(Math.max(0, (now - begin) / 1000), hold), exit)
        frame = requestAnimationFrame(tick)
    }
    draw(0, exit)
    frame = requestAnimationFrame(tick)
    // In once it can be seen, and only after its first frame is on the page (no jank eats the fade).
    const started = seen
        .then(() => new Promise<number>((done) => requestAnimationFrame(done)))
        .then(() => {
            if (gone) return
            begin = performance.now()
            fadeIn(wrap, canvas)
        })

    const remove = () => {
        if (gone) return
        gone = true
        cancelAnimationFrame(frame)
        observer?.disconnect()
        wrap.remove()
        canvas.width = canvas.height = 1
    }

    return {
        async finish(reveal) {
            await started
            if (gone) return reveal()
            const elapsed = (performance.now() - begin) / 1000
            // As its own `ready()`: the ending starts now, but never before its intro and one orbit.
            exit = Math.max(config.intro + config.minOrbit, elapsed)
            const end = exit + config.reveal + config.metalExtra + config.flash
            hold = end - 1 / 120
            const at = (seconds: number) => begin + seconds * 1000 - performance.now()
            await wait(at(end) - CROSSFADE_MS - START_LEAD_MS)
            await reveal()
            // Late game: the loader waited on its last frame; it fades out as soon as the game is there.
            await wait(at(end) - CROSSFADE_MS)
            await fadeTo(wrap, 0, CROSSFADE_MS)
            remove()
        },
        cancel: remove,
    }
}
