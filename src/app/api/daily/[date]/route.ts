import { NextResponse } from "next/server";
import { loadDailyMovie } from "@/lib/dailyMovie";
import { createPublicClient } from "@/lib/supabase/server";

/** Cached so the daily opens without waiting for a server start and database reads. */
export const dynamic = "force-static";
export const revalidate = 300;

export function generateStaticParams() {
  return []; // Each date is cached on its first request.
}

export async function GET(_request: Request, { params }: { params: Promise<{ date: string }> }) {
  const { date } = await params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NextResponse.json(null, { status: 404 });
  const result = await loadDailyMovie(createPublicClient(), date);
  // Throwing keeps a failure out of the cache; the page then falls back to the getDailyMovie action.
  if ("missing" in result) throw new Error(`Daily ${date}: ${result.missing}`);
  return NextResponse.json(result.payload);
}
