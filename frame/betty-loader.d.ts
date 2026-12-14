// Types for betty-loader.js: a plain script that sets `globalThis.BettyLoader` (see loader.ts).
export {}

declare global {
    /** `draw(time, exit)`: the picture at `time` s; `exit` (s) is when its ending starts, `Infinity` loops. */
    type BettyLoaderDraw = (time: number, exit?: number) => void
    var BettyLoader: {
        renderer(canvas: HTMLCanvasElement): BettyLoaderDraw
        /** Its timings, in seconds (among its other settings). */
        config: Readonly<{ intro: number; minOrbit: number; idle: number; reveal: number; metalExtra: number; flash: number }>
    }
}
