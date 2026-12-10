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
 * How the pieces come in. `fade: false` (with the morph, which draws the whole game from the tile):
 * every piece is drawn from the first frame, and only settles, `rise` of its group's height and
 * `delay` seconds later, as the morph lands; the top row alone still fades in.
 */
export type EntranceOptions = { fade?: boolean; delay?: number; rise?: number }

/** The pieces with the morph: drawn at once, settling as it lands. */
export const MORPH_ENTRANCE: EntranceOptions = { fade: false, delay: 0.34, rise: 0.4 }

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
    const fade = options.fade ?? true
    const later = options.delay ?? 0
    const riseBy = options.rise ?? 1
    if (!fade) {
        for (const item of present(stage)) {
            gsap.killTweensOf(item)
            item.alpha = restOf(item).alpha
        }
        for (const group of groups) {
            for (const item of present(group.items)) {
                const rest = restOf(item)
                gsap.killTweensOf(item)
                if (!group.rise) {
                    // The top row: its buttons come once the game is in place.
                    item.alpha = 0
                    gsap.to(item, { alpha: rest.alpha, duration: 0.24, delay: still ? 0 : later + group.at, ease: 'power1.out' })
                    continue
                }
                item.alpha = rest.alpha
                item.y = rest.y
                if (still) continue
                item.y = rest.y + group.rise * riseBy
                gsap.to(item, { y: rest.y, duration: 0.46, delay: later + group.at, ease: 'back.out(2.2)' })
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
        // With the morph: the game shrinks back whole; only the top row goes first.
        for (const group of groups) {
            if (group.rise) continue
            for (const item of present(group.items)) {
                gsap.killTweensOf(item)
                gsap.to(item, { alpha: 0, duration: 0.12, ease: 'power1.in' })
            }
        }
        return Promise.resolve()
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

/** A box on the screen, in the frame's points (the app's root coordinates: the frame fills it). */
export type Box = { x: number; y: number; width: number; height: number }

/** The way in from the tile: out past the screen a touch and back (`back.out`), seconds. */
export const MORPH_IN_SECONDS = 0.62
/** The way back into the tile: a small swell first (`back.in`), seconds. */
export const MORPH_OUT_SECONDS = 0.44
/** The lobby tiles' gold, for the rim the morph starts and ends with. */
const RIM_GOLD = 0xffc700

/**
 * The game opening out of the lobby tile the player tapped, drawn by the game itself so it is sharp
 * on every platform: a mask (a stencil) that starts as the tile's circle, over the tile, with the
 * whole game drawn inside it as the tile would show it (scaled to cover it), and opens out to the full
 * screen while its corners straighten, past the screen a touch and back; a gold rim like the tile's
 * fades as it opens. `out` is the same reversed: a swell, then back into the tile's circle. Without a
 * tile (For You, the FTUX), it opens from a rounded card in the middle of the screen.
 */
export class Morph {
    protected _mask = new PIXI.Graphics()
    protected _rim = new PIXI.Graphics()
    protected _progress = { p: 1 }
    protected _start: Box & { r: number } = { x: 0, y: 0, width: 0, height: 0, r: 0 }

    constructor(
        protected _app: PIXI.Application,
        protected _view: PIXI.Container,
    ) {
        this._mask.eventMode = 'none'
        this._rim.eventMode = 'none'
    }

    protected get size(): { width: number; height: number } {
        return { width: this._app.screen.width, height: this._app.screen.height }
    }

    protected from(box: Box | undefined): Box & { r: number } {
        const { width, height } = this.size
        if (box && box.width > 0 && box.height > 0) return { ...box, r: Math.min(box.width, box.height) / 2 }
        const w = width * 0.6
        const h = height * 0.6
        return { x: (width - w) / 2, y: (height - h) / 2, width: w, height: h, r: 28 }
    }

    /** The game at `p` (0: the tile; 1: the screen; past 1, a touch past the screen). */
    protected draw(): void {
        const { p } = this._progress
        const { width: W, height: H } = this.size
        const start = this._start
        const lerp = (a: number, b: number) => a + (b - a) * p
        const x = lerp(start.x, 0)
        const y = lerp(start.y, 0)
        const w = Math.max(1, lerp(start.width, W))
        const h = Math.max(1, lerp(start.height, H))
        const r = Math.max(0, start.r * (1 - Math.min(1, Math.max(0, p))))
        // The whole game, scaled to cover the box, centred on it.
        const scale = Math.max(w / W, h / H)
        this._view.scale.set(scale)
        this._view.position.set(x + w / 2 - (W * scale) / 2, y + h / 2 - (H * scale) / 2)
        this._mask.clear().roundRect(x, y, w, h, r).fill(0xffffff)
        const rim = 1 - Math.min(1, Math.max(0, p / 0.6))
        this._rim.clear()
        if (rim > 0.01) {
            this._rim
                .roundRect(x, y, w, h, r)
                .stroke({ width: 8, color: RIM_GOLD, alpha: 0.22 * rim })
                .roundRect(x, y, w, h, r)
                .stroke({ width: 2, color: RIM_GOLD, alpha: 0.95 * rim })
        }
    }

    protected attach(): void {
        const stage = this._app.stage
        if (this._mask.parent !== stage) stage.addChild(this._mask)
        if (this._rim.parent !== stage) stage.addChild(this._rim)
        this._view.mask = this._mask
    }

    /** Back to a plain full-screen game: no mask, no transform. */
    protected detach(): void {
        this._view.mask = null
        this._view.scale.set(1)
        this._view.position.set(0, 0)
        this._mask.removeFromParent()
        this._rim.removeFromParent()
    }

    /** Opens out of `tile`: its first frame set at once. Settles when the game is in place. */
    in(tile: Box | undefined): Promise<void> {
        gsap.killTweensOf(this._progress)
        if (prefersReducedMotion()) {
            this.detach()
            this._view.alpha = 0
            return new Promise((resolve) =>
                gsap.to(this._view, { alpha: 1, duration: 0.2, onComplete: () => resolve() }),
            )
        }
        this._view.alpha = 1
        this._rim.alpha = 1
        this._start = this.from(tile)
        this._progress.p = 0
        this.attach()
        this.draw()
        return new Promise((resolve) => {
            gsap.to(this._progress, {
                p: 1,
                duration: MORPH_IN_SECONDS,
                ease: 'back.out(1.35)',
                onUpdate: () => this.draw(),
                onComplete: () => {
                    this.detach()
                    resolve()
                },
            })
        })
    }

    /** Folds back into `tile` (where it came from, if it moved since). */
    out(tile: Box | undefined): Promise<void> {
        gsap.killTweensOf(this._progress)
        if (prefersReducedMotion()) {
            return new Promise((resolve) =>
                gsap.to(this._view, { alpha: 0, duration: 0.2, onComplete: () => resolve() }),
            )
        }
        this._start = this.from(tile)
        this._progress.p = 1
        this.attach()
        this.draw()
        return new Promise((resolve) => {
            gsap.to(this._progress, {
                p: 0,
                duration: MORPH_OUT_SECONDS,
                ease: 'back.in(1.25)',
                onUpdate: () => this.draw(),
            })
            // Gone into the tile: its last frames fade, so the tile under it takes over.
            gsap.to(this._view, { alpha: 0, duration: 0.1, delay: MORPH_OUT_SECONDS - 0.1, ease: 'none' })
            gsap.to(this._rim, { alpha: 0, duration: 0.1, delay: MORPH_OUT_SECONDS - 0.1, ease: 'none', onComplete: () => resolve() })
        })
    }
}
