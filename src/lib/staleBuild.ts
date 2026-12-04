/**
 * After a new deploy, a tab that was opened earlier still references the old
 * build's code-split files, which no longer exist. Detect that and reload once
 * onto the new build. A 30 s guard (per tab) prevents reload loops if an asset
 * is genuinely broken.
 */
const KEY = 'quizrush:stale-build-reload-at'

export function isStaleBuildError(err: unknown): boolean {
  const msg = err instanceof Error ? `${err.name} ${err.message}` : String(err)
  return /dynamically imported module|Importing a module script failed|module script|MIME type|ChunkLoadError|Loading chunk/i.test(msg)
}

/** Reloads the page unless it already did so in the last 30 s. Returns true when reloading. */
export function reloadOntoNewBuild(): boolean {
  try {
    const last = Number(sessionStorage.getItem(KEY) ?? 0)
    if (Date.now() - last < 30_000) return false
    sessionStorage.setItem(KEY, String(Date.now()))
  } catch {
    return false // no storage → can't guard against loops; let the error screen offer a reload
  }
  window.location.reload()
  return true
}
