import { GameScreen } from "@/components/GameScreen";
import { DAILY_PRELOAD_SCRIPT } from "@/lib/dailyPreload";

export default function Home() {
  return (
    <div className="relative min-h-screen bg-background">
      <script dangerouslySetInnerHTML={{ __html: DAILY_PRELOAD_SCRIPT }} />
      <GameScreen mode="daily" />
    </div>
  );
}
