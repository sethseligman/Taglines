import type { DailyPayload } from "@/types/movie";

declare global {
  interface Window {
    __taglinesDaily?: { dateKey: string; response: Promise<DailyPayload | null> };
  }
}

/** Runs from the page HTML, so today's film is on its way before the game code has loaded. */
export const DAILY_PRELOAD_SCRIPT = `(function(){var d=new Date(),k=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");window.__taglinesDaily={dateKey:k,response:fetch("/api/daily/"+k).then(function(r){return r.ok?r.json():null}).catch(function(){return null})}})()`;

/** Today's film from the cached endpoint. Null when it is unavailable. */
export async function fetchCachedDaily(dateKey: string): Promise<DailyPayload | null> {
  const preloaded = window.__taglinesDaily;
  if (preloaded?.dateKey === dateKey) return preloaded.response;
  try {
    const response = await fetch(`/api/daily/${dateKey}`);
    return response.ok ? ((await response.json()) as DailyPayload) : null;
  } catch {
    return null;
  }
}
