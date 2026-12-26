import type { Metadata } from "next";
import { getPublishedChallenges } from "@/actions/challenges";
import { ChallengeLibraryScreen } from "@/components/challenge/ChallengeLibraryScreen";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "More challenges — Taglines",
};

export default async function ChallengesPage() {
  const challenges = await getPublishedChallenges();
  return <ChallengeLibraryScreen challenges={challenges} />;
}
