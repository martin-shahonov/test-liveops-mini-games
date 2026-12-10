type RNWindow = Window & { ReactNativeWebView?: { postMessage(data: string): void } }

/**
 * A message for the app that shows the games: React Native's WebView in the app, the page around the
 * iframe on the web. Nothing outside a host (the frame on its own, a dev page).
 */
export function tellHost(data: string): void {
    if (typeof window === 'undefined') return
    const rn = (window as RNWindow).ReactNativeWebView
    if (rn) rn.postMessage(data)
    else if (window.parent !== window) window.parent.postMessage(data, '*')
}
