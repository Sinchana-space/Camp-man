import { createAvatar } from "@dicebear/core";
import * as openPeeps from "@dicebear/open-peeps";

const BACKGROUNDS = ["ffe5d2", "fde68a", "bae6fd", "c7d2fe", "bbf7d0", "fbcfe8", "e7e5e4"];

/** Deterministic Open Peeps (CC0) avatar for a worker, keyed by employee code. */
export async function GET(_request: Request, context: { params: Promise<{ seed: string }> }): Promise<Response> {
  const { seed: rawSeed } = await context.params;
  const seed = decodeURIComponent(rawSeed).slice(0, 64) || "camp-man";
  const svg = createAvatar(openPeeps, {
    seed,
    size: 96,
    backgroundColor: BACKGROUNDS,
    backgroundType: ["solid"],
    scale: 90,
  }).toString();

  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
    },
  });
}
