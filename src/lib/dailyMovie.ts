import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { movieFromDb, type MovieRow } from "@/lib/movieFromDb";
import type { DailyPayload } from "@/types/movie";
import type { DbMovie } from "@/types/database";

/** Server-side only. */

export async function fetchMovieRow(supabase: SupabaseClient, movieId: string): Promise<MovieRow | null> {
  const [{ data: movie, error }, { data: taglines }, { data: aliasRows }] = await Promise.all([
    supabase
      .from("movies")
      .select("id, title, year, genre, cast_hint, plot_hint, poster_url, poster_path, is_playable, hint_1, hint_2, hint_3, hint_4")
      .eq("id", movieId)
      .single(),
    supabase.from("taglines").select("tagline_text, is_primary").eq("movie_id", movieId),
    supabase.from("accepted_aliases").select("alias").eq("movie_id", movieId),
  ]);
  if (error || !movie) return null;
  return {
    ...(movie as DbMovie),
    taglines: taglines ?? [],
    aliases: (aliasRows ?? []).map((a: { alias: string }) => a.alias),
  };
}

/** The film scheduled for a date (YYYY-MM-DD), or why there is none. */
export async function loadDailyMovie(
  supabase: SupabaseClient,
  dateKey: string
): Promise<{ payload: DailyPayload } | { missing: string }> {
  const { data: schedule, error } = await supabase
    .from("daily_schedule")
    .select("movie_id")
    .eq("scheduled_date", dateKey)
    .single();
  if (error || !schedule?.movie_id) return { missing: "no movie scheduled" };
  const row = await fetchMovieRow(supabase, schedule.movie_id);
  if (!row) return { missing: "scheduled movie not found" };
  if (!row.is_playable) return { missing: "scheduled movie not playable" };
  return { payload: { movie: movieFromDb(row), dateKey } };
}

/** Drop the cached /api/daily responses in play now, after an admin edit. */
export function refreshCachedDailies(extraDateKey?: string): void {
  const dayMs = 24 * 60 * 60 * 1000;
  const inPlay = [-1, 0, 1].map((n) => new Date(Date.now() + n * dayMs).toISOString().slice(0, 10));
  for (const dateKey of new Set([...inPlay, ...(extraDateKey ? [extraDateKey] : [])])) {
    revalidatePath(`/api/daily/${dateKey}`);
  }
}
