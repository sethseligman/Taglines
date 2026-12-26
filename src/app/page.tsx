import { GameScreen } from "@/components/GameScreen";

export default function Home() {
  return (
    <div className="relative min-h-screen bg-background">
      <GameScreen mode="daily" />
    </div>
  );
}
