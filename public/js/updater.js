// Desktop auto-update — checks the signed latest.json the release workflow
// publishes alongside every GitHub Release, and if it names a newer,
// validly-signed build than this one, offers to download, install, and
// relaunch into it. No-op entirely outside the Tauri desktop build (the
// updater plugin and its endpoint config don't exist there), and never
// blocks app startup — a failed check (offline, GitHub unreachable,
// whatever) just logs a warning and the app carries on as normal.
const Updater = {
  async checkOnStartup() {
    if (!IO.isTauri() || !window.__TAURI__.updater) return;
    let update;
    try {
      update = await window.__TAURI__.updater.check();
    } catch (err) {
      console.warn('PATCH.doc: update check failed', err);
      return;
    }
    if (!update) return; // already on the latest version

    const ok = await IO.confirmAsync(
      `A new version is available: ${update.version} (you're on ${update.currentVersion}). ` +
      `Download and install it now? The app will restart.`
    );
    if (!ok) return;

    try {
      App.setStatus('downloading update…');
      await update.downloadAndInstall();
      await window.__TAURI__.process.relaunch();
    } catch (err) {
      console.error('PATCH.doc: update install failed', err);
      App.setStatus('update failed: ' + (err.message || err));
    }
  },
};
