interface ImportMetaEnv {
  readonly VITE_SERVER_URL?: string;
  /** Address of the game lobby this build belongs to; unset = no link back to it. */
  readonly VITE_LOBBY_URL?: string;
  /** JSON list of the site's other games (see switchGame.ts); unset = no switching. */
  readonly VITE_OTHER_GAMES?: string;
}

/** Injected by vite.config.ts: this build's id (also written to dist/version.json). */
declare const __BUILD_ID__: string;
/** Shown in the settings: the run number of the deploy, or a local build id. */
declare const __DEPLOY_VERSION__: string;
