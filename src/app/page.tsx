"use client";

import { useState } from "react";
import { Sidebar, type PageId } from "@/components/sidebar";
import { CommandCenter } from "@/components/command-center";
import { StudioPage, type StudioPreFill } from "@/components/studio-page";
import { ModelsPage } from "@/components/models-page";
import { AnalyticsPage } from "@/components/analytics-page";
import { TrendsPage } from "@/components/trends-page";
import { StrategyPage } from "@/components/strategy-page";

export default function Home() {
  const [activePage, setActivePage] = useState<PageId>("command");
  const [studioPreFill, setStudioPreFill] = useState<StudioPreFill | null>(null);

  const handleCreateVideo = (preFill: StudioPreFill) => {
    setStudioPreFill(preFill);
    setActivePage("studio");
  };

  return (
    <div className="app-shell">
      <Sidebar activePage={activePage} onNavigate={setActivePage} />
      <main className="main-content">
        {activePage === "command" && <CommandCenter onNavigate={setActivePage} />}
        {activePage === "studio" && <StudioPage preFill={studioPreFill} onPreFillConsumed={() => setStudioPreFill(null)} />}
        {activePage === "models" && <ModelsPage />}
        {activePage === "analytics" && <AnalyticsPage />}
        {activePage === "trends" && <TrendsPage onCreateVideo={handleCreateVideo} />}
        {activePage === "strategy" && <StrategyPage />}
      </main>
    </div>
  );
}
