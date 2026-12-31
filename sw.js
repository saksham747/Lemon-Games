// A do-nothing service worker. Browsers want one before they offer "install" for a web app; the game itself is not cached.
self.addEventListener("fetch", () => {});
