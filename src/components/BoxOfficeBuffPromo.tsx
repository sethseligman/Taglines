"use client";

import { useEffect, useState } from "react";
import { trackEvent } from "@/lib/analytics";
import { FONT_DM, FONT_PLAYFAIR } from "@/lib/fontStacks";

const PROMO_ENABLED = process.env.NEXT_PUBLIC_BOX_OFFICE_BUFF_PROMO === "on";
const PROMO_URL =
  "https://box-office-buff.vercel.app/?utm_source=taglines&utm_medium=popup&utm_campaign=try_box_office_buff";
const KEY_SNOOZED_UNTIL = "taglines-bob-promo-snoozed-until";
const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;
/** Let the result land before anything slides over it. */
const SHOW_DELAY_MS = 1500;

function isSnoozed(): boolean {
  try {
    return Number(localStorage.getItem(KEY_SNOOZED_UNTIL) ?? 0) > Date.now();
  } catch {
    return false;
  }
}

function snooze(): void {
  try {
    localStorage.setItem(KEY_SNOOZED_UNTIL, String(Date.now() + SNOOZE_MS));
  } catch {
    // ignore
  }
}

/** Small bottom card inviting players who finished the daily to try Box Office Buff. */
export function BoxOfficeBuffPromo() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!PROMO_ENABLED || isSnoozed()) return;
    const id = window.setTimeout(() => {
      setVisible(true);
      trackEvent("bob_promo_shown");
    }, SHOW_DELAY_MS);
    return () => window.clearTimeout(id);
  }, []);

  if (!visible) return null;

  const close = (event: "bob_promo_clicked" | "bob_promo_dismissed") => {
    trackEvent(event);
    snooze();
    setVisible(false);
  };

  return (
    <>
      {/* Keeps the end of the page scrollable clear of the card. */}
      <div aria-hidden className="h-28 shrink-0" />
      <aside
        aria-label="Try Box Office Buff"
        className="fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 motion-safe:animate-[promoSlideUp_0.35s_var(--ease-out)_both]"
        style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))", fontFamily: FONT_DM }}
      >
        <div
          className="flex w-full max-w-md items-center gap-3 rounded-xl border py-3 pl-4 pr-1"
          style={{
            background: "#171513",
            borderColor: "rgba(201,169,110,0.4)",
            boxShadow: "0 8px 28px rgba(0, 0, 0, 0.6)",
          }}
        >
          <div className="min-w-0 flex-1 text-left">
            <p
              className="leading-tight text-foreground"
              style={{ fontFamily: FONT_PLAYFAIR, fontSize: 17, fontWeight: 700 }}
            >
              Try Box Office Buff
            </p>
            <p className="mt-1 text-[12px] leading-snug" style={{ color: "#A8A49C" }}>
              Our other daily: rank five films by box office.
            </p>
          </div>
          <a
            href={PROMO_URL}
            target="_blank"
            rel="noopener"
            onClick={() => close("bob_promo_clicked")}
            className="shrink-0 rounded-lg px-4 py-2.5 text-[13px] font-semibold no-underline transition hover:opacity-90 active:scale-[0.98]"
            style={{ background: "var(--gold)", color: "#0D0D0D" }}
          >
            Play
          </a>
          <button
            type="button"
            onClick={() => close("bob_promo_dismissed")}
            aria-label="Dismiss"
            className="flex size-11 shrink-0 cursor-pointer items-center justify-center border-0 bg-transparent text-xl leading-none transition hover:opacity-80"
            style={{ color: "#A8A49C" }}
          >
            ×
          </button>
        </div>
      </aside>
    </>
  );
}
