/**
 * When what a game does not need to show may start downloading: its sounds and its win screen's
 * art. On a phone's connection they are more than half of a game's bytes, and they would share the
 * bandwidth with the art the player is waiting to see: the frame holds them back while a game's art
 * loads (`holdExtrasWhile`), so they come right after it. A game shows without them; each sound
 * plays once it is in (the ambience fades in), and the win screen is built long before a win.
 * Outside the frame nothing holds them.
 */
let gate: Promise<void> = Promise.resolve()

/** Resolves once the extras may download. */
export function extrasMayLoad(): Promise<void> {
    return gate
}

/**
 * Holds the extras asked for from now until `work` settles, or `atMostMs` at the latest, so a load
 * that hangs never leaves a game without them.
 */
export function holdExtrasWhile(work: Promise<unknown>, atMostMs = 8000): void {
    const settled = work.then(
        () => undefined,
        () => undefined,
    )
    const timeout = new Promise<void>((done) => setTimeout(done, atMostMs))
    const previous = gate
    gate = Promise.all([previous, Promise.race([settled, timeout])]).then(() => undefined)
}
