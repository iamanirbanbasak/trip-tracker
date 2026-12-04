/**
 * Leave with a full page load. After sign-out nothing of the last person may
 * survive in memory (data caches, the router cache, the Back button), which a
 * client-side navigation would keep.
 */
export const hardNavigate = (path: string): void => {
  window.location.replace(path)
}
