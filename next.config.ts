import type { NextConfig } from "next";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** Directory containing this config (TAGLINES), not a parent folder with another lockfile. */
const projectRoot = path.dirname(fileURLToPath(import.meta.url));

/**
 * Box Office Buff pop-up switch. Set BOX_OFFICE_BUFF_PROMO=on (or off) in Vercel and redeploy.
 * Unset, it stays off in production and shows everywhere else so it can be reviewed.
 */
const boxOfficeBuffPromo =
  process.env.BOX_OFFICE_BUFF_PROMO ?? (process.env.VERCEL_ENV === "production" ? "off" : "on");

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_BOX_OFFICE_BUFF_PROMO: boxOfficeBuffPromo,
  },
  async redirects() {
    // The daily moved to the home page; keep old /play links and bookmarks working.
    return [{ source: "/play", destination: "/", permanent: false }];
  },
  turbopack: {
    root: projectRoot,
  },
};

export default nextConfig;
