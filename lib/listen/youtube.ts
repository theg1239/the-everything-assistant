/** The part of YouTube's own player this app uses. */
export type Video = {
  loadVideoById(id: string, from?: number): void
  cueVideoById(id: string, from?: number): void
  playVideo(): void
  pauseVideo(): void
  seekTo(seconds: number, allowSeekAhead: boolean): void
  mute(): void
  unMute(): void
  getPlayerState(): number
  getCurrentTime(): number
  getDuration(): number
  destroy(): void
}
export const ENDED = 0
export const PLAYING = 1
export const PAUSED = 2
export const BUFFERING = 3

type Options = {
  width: string
  height: string
  playerVars: Record<string, string | number>
  events: {
    onReady: () => void
    onStateChange: (event: { data: number }) => void
    onError: () => void
  }
}
declare global {
  interface Window {
    YT?: { Player?: new (node: HTMLElement, options: Options) => Video }
    onYouTubeIframeAPIReady?: () => void
  }
}

let loading: Promise<void> | undefined
const load = () =>
  (loading ??= new Promise((done, fail) => {
    if (window.YT?.Player) return done()
    window.onYouTubeIframeAPIReady = done
    const script = document.createElement('script')
    script.src = 'https://www.youtube.com/iframe_api'
    script.onerror = () => {
      loading = undefined
      script.remove()
      fail(new Error('youtube did not load'))
    }
    document.head.append(script)
  }))

/** One frame for every song, so a browser that let the first one play lets the rest play too. */
export async function openVideo(
  box: HTMLElement,
  events: { state: (state: number) => void; error: () => void },
  signal: AbortSignal
): Promise<Video> {
  await load()
  signal.throwIfAborted()
  return new Promise(done => {
    const video = new window.YT!.Player!(box.appendChild(document.createElement('div')), {
      width: '100%',
      height: '100%',
      playerVars: {
        controls: 0,
        disablekb: 1,
        fs: 0,
        iv_load_policy: 3,
        origin: location.origin,
        playsinline: 1,
        rel: 0,
      },
      events: {
        onReady: () => done(video),
        onStateChange: event => events.state(event.data),
        onError: events.error,
      },
    })
    signal.addEventListener('abort', () => video.destroy())
  })
}
