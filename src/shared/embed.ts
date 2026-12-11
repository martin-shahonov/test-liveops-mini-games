import { gsap, PIXI } from '@betty-mini-games/test-liveops-sdk'

import { devFlag, devNumber, prefersReducedMotion } from './devParams'

/**
 * The embedded look (`?embed=1` on the frame's address, which only the app's embedded host asks for):
 * a game that feels part of the casino rather than a window over it.
 *
 * - Its stage (the board's colour, the backdrop, the floor, the sides, the back glow) fades out to
 *   nothing at its edges (`SoftEdges`), so the app's blurred lobby shows through around it instead of
 *   being cut off by a hard dark rectangle.
 * - It comes in in steps (`appear`): the stage first, then the piece rises into place, then its title
 *   and button, the top row last; and it goes the other way round (`disappear`) while the app folds it
 *   back into the lobby tile it came from.
 *
 * Without the flag nothing changes: the frame looks as before.
 */
export function embedded(): boolean {
    return devFlag('embed')
}

/** QA: `?slowmo=8` plays the ways in and out 8 times slower, to look at them frame by frame. */
const SLOW = Math.max(1, devNumber('slowmo') ?? 1)
if (SLOW > 1) gsap.globalTimeline.timeScale(1 / SLOW)

/** How far in each edge fades, in points, for a frame of `width` × `height` under a `safeTop` notch. */
export function featherOf(width: number, height: number, safeTop = 0): { side: number; top: number; bottom: number } {
    const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))
    return {
        side: clamp(width * 0.07, 18, 44),
        top: safeTop + clamp(height * 0.06, 36, 72),
        bottom: clamp(height * 0.11, 64, 132),
    }
}

/** Texture size of the eraser: the fade is smooth, so a small texture stretched with linear filtering does. */
const TEX_W = 64
const TEX_H = 160

const smooth = (t: number) => {
    const x = Math.min(1, Math.max(0, t))
    return x * x * (3 - 2 * x)
}

/**
 * The stage's soft edges: a sprite drawn over the stage and under the game's pieces with the `erase`
 * blend, which takes away what is under it by its alpha: nothing in the middle, all of it at the frame's
 * edges, smoothly between. The canvas is transparent, so where the stage is taken away the page shows
 * the app's blurred lobby. One quad a frame: no mask, no extra pass over the screen.
 */
export class SoftEdges {
    readonly eraser = new PIXI.Sprite()
    protected _key = ''

    constructor() {
        this.eraser.blendMode = 'erase'
        this.eraser.eventMode = 'none'
    }

    layout(width: number, height: number, safeTop = 0): void {
        const { side, top, bottom } = featherOf(width, height, safeTop)
        const key = `${Math.round(width)}x${Math.round(height)}:${Math.round(side)}/${Math.round(top)}/${Math.round(bottom)}`
        if (key !== this._key) {
            this._key = key
            const old = this.eraser.texture
            this.eraser.texture = eraserTexture(side / width, top / height, bottom / height)
            if (old !== PIXI.Texture.EMPTY) old.destroy(true)
        }
        this.eraser.position.set(0, 0)
        this.eraser.width = width
        this.eraser.height = height
    }

    /** Its texture freed; the sprite goes with the view it is in. */
    destroy(): void {
        const texture = this.eraser.texture
        if (texture && texture !== PIXI.Texture.EMPTY && !texture.destroyed) texture.destroy(true)
    }
}

function eraserTexture(side: number, top: number, bottom: number): PIXI.Texture {
    const canvas = document.createElement('canvas')
    canvas.width = TEX_W
    canvas.height = TEX_H
    const context = canvas.getContext('2d')!
    const image = context.createImageData(TEX_W, TEX_H)
    for (let y = 0; y < TEX_H; y++) {
        const v = (y + 0.5) / TEX_H
        const vertical = smooth(v / top) * smooth((1 - v) / bottom)
        for (let x = 0; x < TEX_W; x++) {
            const u = (x + 0.5) / TEX_W
            const kept = vertical * smooth(u / side) * smooth((1 - u) / side)
            const i = (y * TEX_W + x) * 4
            image.data[i] = image.data[i + 1] = image.data[i + 2] = 255
            image.data[i + 3] = Math.round((1 - kept) * 255)
        }
    }
    context.putImageData(image, 0, 0)
    const texture = PIXI.Texture.from(canvas)
    texture.source.scaleMode = 'linear'
    return texture
}

/** Pieces that come in together: `at` seconds after the stage starts, rising `rise` points into place. */
export type EntranceGroup = { items: readonly (PIXI.Container | undefined)[]; at: number; rise: number }

/**
 * What a game's view hands `appear` and `disappear`: its stage, its pieces in the order they come,
 * and what must never be seen through a half-faded cover (the scratcher's symbols under their
 * coatings): it moves with its group but is not drawn until `shownAt` seconds in, once the cover is
 * opaque, and goes at once on the way out.
 */
export type Entrance = {
    stage: readonly (PIXI.Container | undefined)[]
    groups: readonly EntranceGroup[]
    covered?: { items: readonly (PIXI.Container | undefined)[]; shownAt: number }
}

/** Each piece's own resting place and alpha, read the first time it comes in. */
const resting = new WeakMap<PIXI.Container, { y: number; alpha: number }>()

function restOf(item: PIXI.Container): { y: number; alpha: number } {
    let rest = resting.get(item)
    if (!rest) {
        rest = { y: item.y, alpha: item.alpha }
        resting.set(item, rest)
    }
    return rest
}

const present = (items: readonly (PIXI.Container | undefined)[]) =>
    items.filter((item): item is PIXI.Container => !!item && !item.destroyed)

/**
 * The pieces while the app scales the whole game up from its tile: every piece drawn from the first
 * frame (the player sees the game while it is still small). `rise` above 0 lets them settle `delay`
 * seconds in; the top row alone fades in, `delay` seconds in.
 */
export type EntranceOptions = { fade?: boolean; delay?: number; rise?: number }

/**
 * The scale-up's: the game still inside while the app scales it (its own back ease is the only
 * motion: pieces settling on top of it read as the animation starting over); the top row fades in
 * once the scale-up has overshot and settled.
 */
export const SCALED_ENTRANCE: EntranceOptions = { fade: false, delay: 0.5, rise: 0 }

/** How long the app takes to scale a closing game back into its tile, seconds: it stays drawn meanwhile. */
export const SCALED_EXIT_SECONDS = 0.4

/** How long the way in takes, seconds, to its last piece settled. */
export const APPEAR_SECONDS = 0.62
/** How long the way out takes, seconds. */
export const DISAPPEAR_SECONDS = 0.34

/**
 * The way in: the stage fades up, then each group rises into place, eased to rest. Under Reduce
 * Motion everything only fades, together. Sets the first state at once, so a frame drawn right after
 * shows the start of it, not the game in place.
 */
export function appear({ stage, groups, covered }: Entrance, options: EntranceOptions = {}): void {
    const still = prefersReducedMotion()
    if (options.fade === false) {
        const later = options.delay ?? 0
        const riseBy = options.rise ?? 1
        for (const item of present(stage)) {
            gsap.killTweensOf(item)
            item.alpha = restOf(item).alpha
        }
        for (const group of groups) {
            for (const item of present(group.items)) {
                const rest = restOf(item)
                gsap.killTweensOf(item)
                item.y = rest.y
                if (!group.rise) {
                    // The top row: its buttons come once the game is in place.
                    item.alpha = 0
                    gsap.to(item, { alpha: rest.alpha, duration: 0.22, delay: still ? 0 : later + group.at, ease: 'power1.out' })
                    continue
                }
                item.alpha = rest.alpha
                if (still || !riseBy) continue
                item.y = rest.y + group.rise * riseBy
                gsap.to(item, { y: rest.y, duration: 0.5, delay: later + group.at, ease: 'back.out(2)' })
            }
        }
        return
    }
    if (covered) {
        const items = present(covered.items)
        for (const item of items) item.visible = false
        gsap.delayedCall(still ? 0.22 : covered.shownAt, () => {
            for (const item of items) if (!item.destroyed) item.visible = true
        })
    }
    for (const item of present(stage)) {
        const rest = restOf(item)
        gsap.killTweensOf(item)
        item.alpha = 0
        gsap.to(item, { alpha: rest.alpha, duration: still ? 0.2 : 0.32, ease: 'power1.out' })
    }
    for (const group of groups) {
        for (const item of present(group.items)) {
            const rest = restOf(item)
            gsap.killTweensOf(item)
            item.alpha = 0
            item.y = rest.y + (still ? 0 : group.rise)
            gsap.to(item, { alpha: rest.alpha, duration: 0.26, delay: still ? 0 : group.at, ease: 'power1.out' })
            if (!still && group.rise) {
                gsap.to(item, { y: rest.y, duration: 0.5, delay: group.at, ease: 'back.out(1.6)' })
            }
        }
    }
}

/** The way out, the way in reversed and quicker: the pieces drop away, the stage fades last. */
export function disappear({ stage, groups, covered }: Entrance, options: EntranceOptions = {}): Promise<void> {
    const still = prefersReducedMotion()
    if (options.fade === false) {
        // The app scales the whole game back into its tile: it stays drawn till then; the top row goes first.
        for (const group of groups) {
            if (group.rise) continue
            for (const item of present(group.items)) {
                gsap.killTweensOf(item)
                gsap.to(item, { alpha: 0, duration: 0.12, ease: 'power1.in' })
            }
        }
        return new Promise((resolve) => setTimeout(resolve, SCALED_EXIT_SECONDS * 1000 * SLOW))
    }
    if (covered) for (const item of present(covered.items)) item.visible = false
    const last = groups.length - 1
    groups.forEach((group, i) => {
        const delay = still ? 0 : (last - i) * 0.035
        for (const item of present(group.items)) {
            const rest = restOf(item)
            gsap.killTweensOf(item)
            gsap.to(item, { alpha: 0, duration: 0.2, delay, ease: 'power2.in' })
            if (!still && group.rise) gsap.to(item, { y: rest.y + group.rise * 0.6, duration: 0.22, delay, ease: 'power2.in' })
        }
    })
    for (const item of present(stage)) {
        gsap.killTweensOf(item)
        gsap.to(item, { alpha: 0, duration: 0.26, delay: still ? 0 : 0.08, ease: 'power1.in' })
    }
    return new Promise((resolve) => setTimeout(resolve, (still ? 0.22 : DISAPPEAR_SECONDS) * 1000 * SLOW))
}

/** A layer that moves with the phone's tilt: `depth` points of shift per g of tilt, + with it, - against it. */
export type ParallaxLayer = { items: readonly (PIXI.Container | undefined)[]; depth: number }

/** How quickly the layers follow the tilt (per frame at 60 Hz), and how slowly the rest pose re-centres. */
const FOLLOW = 0.16
const RECENTRE = 0.004
/** The most tilt that counts, in g, either way. */
const MAX_TILT = 0.45

/**
 * The game's layers moving with the phone's tilt (the app's gravity sensor, `tilt`): the backdrop the
 * most, the floor less, the piece a little the other way, for depth. The tilt counts from how the
 * phone was held when the game opened, re-centring slowly, so holding it at any angle rests it. The
 * shift is put on each layer's pivot, which nothing else of the game moves. Nothing under Reduce Motion.
 */
export class Parallax {
    protected _target = { x: 0, y: 0 }
    protected _now = { x: 0, y: 0 }
    protected _rest?: { x: number; y: number }
    protected _running = false
    /** How much of the tilt shows, 0 to 1: none while the game opens, then eased in (`reset`). */
    protected _amount = { v: 1 }

    constructor(protected _layers: readonly ParallaxLayer[]) {}

    /** A reading of the phone's gravity, in g: `x` across the screen, `y` along it. */
    tilt(x: number, y: number): void {
        if (prefersReducedMotion()) return
        if (!this._rest) this._rest = { x, y }
        this._rest.x += (x - this._rest.x) * RECENTRE
        this._rest.y += (y - this._rest.y) * RECENTRE
        const clamp = (v: number) => Math.max(-MAX_TILT, Math.min(MAX_TILT, v))
        this._target = { x: clamp(x - this._rest.x), y: clamp(y - this._rest.y) }
        if (!this._running) {
            this._running = true
            PIXI.Ticker.shared.add(this.step, this)
        }
    }

    protected step(ticker: PIXI.Ticker): void {
        const k = 1 - Math.pow(1 - FOLLOW, ticker.deltaTime)
        this._now.x += (this._target.x - this._now.x) * k
        this._now.y += (this._target.y - this._now.y) * k
        const amount = this._amount.v
        for (const layer of this._layers) {
            for (const item of present(layer.items)) {
                item.pivot.set(-this._now.x * layer.depth * amount, -this._now.y * layer.depth * amount)
            }
        }
    }

    /**
     * Still again, every layer back in place (a new open starts from how the phone is held then).
     * With `easeInAfter`, the tilt shows only that many seconds on, eased in over half a second: the
     * game does not drift while it is still scaling up from its tile (two motions at once).
     */
    reset(easeInAfter?: number): void {
        gsap.killTweensOf(this._amount)
        this._amount.v = easeInAfter === undefined ? 1 : 0
        if (easeInAfter !== undefined) {
            gsap.to(this._amount, { v: 1, duration: 0.5, delay: easeInAfter, ease: 'power1.inOut' })
        }
        PIXI.Ticker.shared.remove(this.step, this)
        this._running = false
        this._rest = undefined
        this._target = { x: 0, y: 0 }
        this._now = { x: 0, y: 0 }
        for (const layer of this._layers) for (const item of present(layer.items)) item.pivot.set(0, 0)
    }
}
