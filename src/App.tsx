import { lazy, Suspense, useEffect, useMemo } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { HashRouter, Navigate, Route, Routes, useLocation, useNavigationType } from "react-router-dom";
import { toast } from "sonner";
import { useRegisterSW } from "virtual:pwa-register/react";
import { AppShell } from "@/components/AppShell";
import { Upright } from "@/components/Upright";
import { useScrollMemory } from "@/components/scroll-memory";
import { CoveredContext, SheetHost, splitLocation } from "@/components/sheet";
import { Toaster } from "@/components/ui/sonner";
import { AddPage } from "@/features/add/AddPage";
import { loadPaste, loadPhoto } from "@/features/add/load";
import { ActivityPage } from "@/features/activity/ActivityPage";
import { DiaryPage } from "@/features/diary/DiaryPage";
import { EntryPage, FoodPage } from "@/features/product/FoodPage";
import { OwnFoodPage } from "@/features/product/OwnFoodForm";
import RecipesPage from "@/features/recipes/RecipesPage";
import { useSettings } from "@/lib/db";
import { ensureDefaults } from "@/lib/goal";
import { pull } from "@/lib/bridge";
import { feed, keepFeeding } from "@/lib/feed";
import { clearSaid, say } from "@/lib/notify";

const loadBody = () => import("@/features/body/BodyPage"), loadStats = () => import("@/features/stats/StatsPage");
const BodyPage = lazy(loadBody);
const StatsPage = lazy(loadStats);
const SettingsPage = lazy(() => import("@/features/settings/SettingsPage"));
const RecipeEditor = lazy(() => import("@/features/recipes/RecipeEditor"));
const RecipePage = lazy(() => import("@/features/recipes/RecipePage"));

const PAGES = { "/": <DiaryPage />, "/recipes": <RecipesPage />, "/body": <BodyPage />, "/stats": <StatsPage /> };

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 60 * 60_000, retry: false, refetchOnWindowFocus: false } },
});

function UpdatePrompt() {
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW();
  useEffect(() => {
    if (needRefresh)
      toast("Eine neue Version ist da", { duration: Infinity, action: { label: "Aktualisieren", onClick: () => updateServiceWorker(true) } });
  }, [needRefresh, updateServiceWorker]);
  return null;
}

function Content() {
  const settings = useSettings();
  const location = useLocation();
  const { page, sheet } = useMemo(() => splitLocation(location), [location]);
  const kind = useNavigationType();
  useScrollMemory(page, kind);
  // Eine alte Meldung läge sonst über dem Knopf des nächsten Formulars. Zurück lässt sie stehen, dort ist sie gerade erst erschienen.
  useEffect(() => {
    if (kind === "PUSH" && (/^\/(food|entry|activity|recipes\/.)/.test(location.pathname) || /[?&](scan|paste|quick|zutat)=/.test(location.search))) clearSaid();
  }, [kind, location]);
  useEffect(() => {
    if (settings === null) void ensureDefaults();
  }, [settings]);
  // Beim Öffnen und bei jeder Rückkehr. Ohne Netz bleibt alles, wie es ist, und das nächste Öffnen holt es nach.
  const linked = !!settings?.bridge;
  useEffect(() => {
    if (!linked) return;
    const get = () => {
      if (document.visibilityState !== "visible") return;
      pull().then((names) => { if (names.length) say(names.length === 1 ? `${names[0]} aus Pulswerk übernommen` : `${names.length} Einträge aus Pulswerk übernommen`); return feed(); }).catch(() => undefined);
    };
    get();
    document.addEventListener("visibilitychange", get);
    const stop = keepFeeding();
    return () => {
      document.removeEventListener("visibilitychange", get);
      stop();
    };
  }, [linked]);
  // Damit beim Wischen die Nachbarseite sofort da ist. Ohne Netz lädt der Tab beim Öffnen erneut.
  // Etwas später, damit das Nachladen den ersten Aufbau des Tagebuchs nicht bremst.
  useEffect(() => {
    const t = setTimeout(() => void Promise.all([loadBody(), loadStats(), loadPhoto(), loadPaste()]).catch(() => undefined), 400);
    return () => clearTimeout(t);
  }, []);
  if (!settings) return null;
  return (
    <CoveredContext.Provider value={!!sheet}>
      <Suspense fallback={null}>
        <Routes location={page}>
          <Route element={<AppShell pages={PAGES} />}>
            <Route index element={null} />
            <Route path="add" element={<AddPage />} />
            <Route path="own/:id" element={<OwnFoodPage />} />
            <Route path="activity" element={<ActivityPage />} />
            <Route path="recipes" element={null} />
            <Route path="recipes/:id" element={<RecipePage />} />
            <Route path="recipes/:id/edit" element={<RecipeEditor />} />
            <Route path="body" element={null} />
            <Route path="stats" element={null} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </Suspense>
      <SheetHost location={sheet}>
        {(l) => (
          <Routes location={l} key={l.pathname}>
            <Route path="food/:id" element={<FoodPage />} />
            <Route path="entry/:id" element={<EntryPage />} />
          </Routes>
        )}
      </SheetHost>
    </CoveredContext.Provider>
  );
}

const App = () => (
  <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
    <QueryClientProvider client={queryClient}>
      <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Content />
      </HashRouter>
      <UpdatePrompt />
      <Upright />
      <Toaster position="bottom-center" visibleToasts={1} />
    </QueryClientProvider>
  </ThemeProvider>
);

export default App;
