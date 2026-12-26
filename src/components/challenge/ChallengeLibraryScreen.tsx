"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { DbChallenge } from "@/types/challenges";
import { getPortalChallengeProgress, loadChallengeRun, totalGuessesForRun } from "@/lib/challengeRunStorage";
import { getTodayDateKey } from "@/lib/generateChallengeDailyLegs";
import { FONT_DM, FONT_PLAYFAIR } from "@/lib/fontStacks";

export interface ChallengeLibraryScreenProps {
  challenges: DbChallenge[];
}

type ChallengeTileStatusIcon = "done" | "failed" | null;

type ChallengeTileStatus = {
  label: string;
  icon: ChallengeTileStatusIcon;
};

function completionTileStatus(
  challenge: DbChallenge,
  storageReady: boolean
): ChallengeTileStatus {
  if (!storageReady) return { label: "Start →", icon: null };
  const progress = getPortalChallengeProgress(challenge.slug, challenge.leg_count);
  const run = loadChallengeRun(challenge.slug);
  if (progress.isNotStarted) return { label: "Start →", icon: null };
  if (run?.status === "finished") {
    return { label: `Completed · ${totalGuessesForRun(run)} guesses`, icon: "done" };
  }
  if (run?.status === "failed") {
    return { label: "Didn't finish · try again", icon: "failed" };
  }
  const legNum = run ? Math.min(run.currentLegIndex + 1, challenge.leg_count) : 1;
  return {
    label: `In progress · leg ${legNum} of ${challenge.leg_count}`,
    icon: null,
  };
}

function dailyPoolTileStatus(challenge: DbChallenge, storageReady: boolean): ChallengeTileStatus {
  if (!storageReady) return { label: "Start →", icon: null };
  const dateKey = getTodayDateKey();
  const progress = getPortalChallengeProgress(challenge.slug, challenge.leg_count, dateKey);
  const run = loadChallengeRun(challenge.slug, dateKey);
  if (progress.isNotStarted) return { label: "Start →", icon: null };
  if (run?.status === "finished") {
    return { label: `Completed · ${totalGuessesForRun(run)} guesses`, icon: "done" };
  }
  if (run?.status === "failed") {
    return { label: "Didn't finish · try again tomorrow", icon: "failed" };
  }
  const legNum = run ? Math.min(run.currentLegIndex + 1, challenge.leg_count) : 1;
  return {
    label: `In progress · leg ${legNum} of ${challenge.leg_count}`,
    icon: null,
  };
}

/** Everything beyond the daily: challenge sets, daily challenge pools and practice. Reached from the menu only. */
export function ChallengeLibraryScreen({ challenges }: ChallengeLibraryScreenProps) {
  const [storageReady, setStorageReady] = useState(false);

  useEffect(() => {
    setStorageReady(true);
  }, []);

  const completionChallenges = challenges.filter(
    (c) => c.type === "completion" || c.type === "one_off"
  );
  const dailyPoolChallenges = challenges.filter((c) => c.type === "daily_pool");

  return (
    <div
      className="relative min-h-screen w-full"
      style={{
        background: "var(--background)",
        fontFamily: FONT_DM,
      }}
    >
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at 30% 0%, rgba(201,169,110,0.07), transparent 55%)",
        }}
        aria-hidden
      />

      <div className="mx-auto w-full max-w-2xl px-4 md:px-6">
        <main className="relative pb-10 pt-4">
          <h1
            className="leading-tight"
            style={{
              fontFamily: FONT_PLAYFAIR,
              fontWeight: 700,
              fontSize: 22,
              color: "var(--foreground)",
            }}
          >
            More challenges
          </h1>
          <p className="mt-1 text-[13px]" style={{ color: "#9a968c" }}>
            Extras for when one tagline a day isn&apos;t enough.
          </p>

          {completionChallenges.length > 0 ? (
            <section className="mt-6">
              <ChallengeSectionHeader
                title="Challenges"
                subtitle="Work through the full set at your own pace"
              />
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                {completionChallenges.map((challenge) => {
                  const tileStatus = completionTileStatus(challenge, storageReady);
                  return (
                    <ChallengeTile
                      key={challenge.id}
                      href={`/challenges/${challenge.slug}`}
                      eyebrow={challenge.eyebrow ?? "Completion"}
                      title={challenge.title}
                      legCount={challenge.leg_count}
                      status={tileStatus.label}
                      statusIcon={tileStatus.icon}
                      backgroundUrl={parseChallengeBackgroundUrl(challenge.art_config)}
                    />
                  );
                })}
              </div>
            </section>
          ) : null}

          {dailyPoolChallenges.length > 0 ? (
            <section className="mt-6">
              <ChallengeSectionHeader
                title="Daily challenges"
                subtitle="5 rounds · resets every day"
              />
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                {dailyPoolChallenges.map((challenge) => {
                  const tileStatus = dailyPoolTileStatus(challenge, storageReady);
                  return (
                    <ChallengeTile
                      key={challenge.id}
                      href={`/challenges/${challenge.slug}`}
                      eyebrow={challenge.eyebrow ?? "Decade"}
                      title={challenge.title}
                      legCount={challenge.leg_count}
                      status={tileStatus.label}
                      statusIcon={tileStatus.icon}
                      backgroundUrl={parseChallengeBackgroundUrl(challenge.art_config)}
                    />
                  );
                })}
              </div>
            </section>
          ) : null}

          <div className="mt-8 flex flex-col items-center gap-4 text-[13px]">
            <Link
              href="/play/practice"
              className="no-underline transition hover:opacity-80"
              style={{ color: "#A8A49C" }}
            >
              Practice with a random film
            </Link>
            <Link
              href="/"
              className="no-underline transition hover:opacity-80"
              style={{ color: "var(--gold)" }}
            >
              ← Today&apos;s tagline
            </Link>
          </div>
        </main>
      </div>
    </div>
  );
}

function ChallengeSectionHeader({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <>
      <p
        className="text-[10px] uppercase tracking-[0.22em]"
        style={{ color: "var(--gold)" }}
      >
        {title}
      </p>
      <p className="mt-1 text-[11px]" style={{ color: "var(--muted)" }}>
        {subtitle}
      </p>
    </>
  );
}

function parseChallengeBackgroundUrl(artConfig: Record<string, unknown> | null): string | null {
  if (!artConfig || typeof artConfig.backgroundUrl !== "string") return null;
  const url = artConfig.backgroundUrl.trim();
  return url.length > 0 ? url : null;
}

function ChallengeTile({
  href,
  eyebrow,
  title,
  legCount,
  status,
  statusIcon = null,
  backgroundUrl,
}: {
  href: string;
  eyebrow: string;
  title: string;
  legCount: number;
  status: string;
  statusIcon?: ChallengeTileStatusIcon;
  backgroundUrl?: string | null;
}) {
  const filmLabel = `${legCount} ${legCount === 1 ? "film" : "films"}`;
  const hasBackground = Boolean(backgroundUrl);

  return (
    <Link
      href={href}
      className="relative flex aspect-[5/4] flex-col justify-between overflow-hidden rounded-xl border p-3.5 no-underline transition hover:opacity-95 active:scale-[0.99]"
      style={{
        background: hasBackground ? "#0f0e0c" : "linear-gradient(135deg, #1a1814 0%, #0f0e0c 100%)",
        borderColor: "rgba(255,255,255,0.08)",
      }}
    >
      {hasBackground ? (
        <>
          <img
            src={backgroundUrl!}
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full object-cover"
            style={{ objectPosition: "center 38%" }}
            aria-hidden
          />
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "linear-gradient(to bottom, rgba(0,0,0,0.55) 0%, transparent 38%), linear-gradient(to top, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.5) 42%, rgba(0,0,0,0.08) 68%, rgba(0,0,0,0.2) 100%)",
            }}
            aria-hidden
          />
        </>
      ) : null}
      <div
        className="absolute left-0 top-0 bottom-0 z-[2] w-1 rounded-l-xl"
        style={{ background: "var(--gold)" }}
        aria-hidden
      />
      {statusIcon ? (
        <div
          className="absolute z-[4] flex items-center justify-center rounded-full"
          style={{
            top: 8,
            right: 8,
            width: 28,
            height: 28,
            background: "rgba(0,0,0,0.6)",
          }}
          aria-hidden
        >
          <span
            style={{
              fontSize: "1rem",
              lineHeight: 1,
              color: statusIcon === "done" ? "#22c55e" : "#ef4444",
            }}
          >
            {statusIcon === "done" ? "✓" : "✕"}
          </span>
        </div>
      ) : null}
      <p
        className="relative z-[3] text-[8px] uppercase tracking-[0.22em]"
        style={{
          color: hasBackground ? "rgba(255,255,255,0.82)" : "#9a968c",
          textShadow: hasBackground ? "0 1px 8px rgba(0,0,0,0.85)" : undefined,
        }}
      >
        {eyebrow}
      </p>
      <div className="relative z-[3]">
        <p
          className="text-[17px] leading-tight md:text-[19px]"
          style={{
            fontFamily: FONT_PLAYFAIR,
            fontWeight: 700,
            color: "var(--foreground)",
            textShadow: hasBackground ? "0 2px 12px rgba(0,0,0,0.9), 0 1px 3px rgba(0,0,0,0.8)" : undefined,
          }}
        >
          {title}
        </p>
        <p
          className="mt-0.5 text-[10px] leading-tight"
          style={{
            color: "var(--muted)",
            textShadow: hasBackground ? "0 1px 6px rgba(0,0,0,0.85)" : undefined,
          }}
        >
          {filmLabel}
        </p>
        {status ? (
          <p
            className="mt-1 text-[10px] leading-tight"
            style={{
              color: "var(--gold)",
              textShadow: hasBackground ? "0 1px 6px rgba(0,0,0,0.85)" : undefined,
            }}
          >
            {status}
          </p>
        ) : null}
      </div>
    </Link>
  );
}
