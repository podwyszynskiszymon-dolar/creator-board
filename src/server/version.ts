import "server-only";

import packageJson from "../../package.json";

/** The app's version and build, as the sidebar and Settings show them. */
export type AppVersion = {
  /** From package.json, e.g. "0.2.0". */
  version: string;
  /** The first 7 characters of the deployed Git commit, or "dev" on a local machine. */
  build: string;
};

/**
 * Read on the server only, so no new NEXT_PUBLIC_ variable is needed (CLAUDE.md
 * allows only three). VERCEL_GIT_COMMIT_SHA is set by Vercel on every
 * deployment; it is not a secret (it is the public commit id).
 */
export function appVersion(): AppVersion {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA;
  return {
    version: packageJson.version,
    build: sha && /^[0-9a-f]{7,40}$/.test(sha) ? sha.slice(0, 7) : "dev",
  };
}
