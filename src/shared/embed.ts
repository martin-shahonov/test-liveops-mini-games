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

/** How long the way in takes, seconds, to its last piece settled. */
export const APPEAR_SECONDS = 0.62
/** How long the way out takes, seconds. */
export const DISAPPEAR_SECONDS = 0.34

/**
 * The way in: the stage fades up, then each group rises into place, eased to rest. Under Reduce
 * Motion everything only fades, together. Sets the first state at once, so a frame drawn right after
 * shows the start of it, not the game in place.
 */
export function appear({ stage, groups, covered }: Entrance): void {
    const still = prefersReducedMotion()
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
export function disappear({ stage, groups, covered }: Entrance): Promise<void> {
    const still = prefersReducedMotion()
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
