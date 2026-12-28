import { lazy, Suspense, useEffect } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { toast } from "sonner";
import { useRegisterSW } from "virtual:pwa-register/react";
import { AppShell } from "@/components/AppShell";
import { Toaster } from "@/components/ui/sonner";
import { AddPage } from "@/features/add/AddPage";
import { ActivityPage } from "@/features/activity/ActivityPage";
import { DiaryPage } from "@/features/diary/DiaryPage";
import { EntryPage, FoodPage } from "@/features/product/FoodPage";
import { OwnFoodPage } from "@/features/product/OwnFoodForm";
import { useSettings } from "@/lib/db";
import { ensureDefaults } from "@/lib/goal";

const BodyPage = lazy(() => import("@/features/body/BodyPage"));
const StatsPage = lazy(() => import("@/features/stats/StatsPage"));
const SettingsPage = lazy(() => import("@/features/settings/SettingsPage"));
const RecipesPage = lazy(() => import("@/features/recipes/RecipesPage"));
const RecipeEditor = lazy(() => import("@/features/recipes/RecipeEditor"));
const RecipePage = lazy(() => import("@/features/recipes/RecipePage"));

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
  useEffect(() => {
    if (settings === null) void ensureDefaults();
  }, [settings]);
  if (!settings) return null;
  return (
    <Suspense fallback={null}>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<DiaryPage />} />
            <Route path="add" element={<AddPage />} />
            <Route path="food/:id" element={<FoodPage />} />
            <Route path="entry/:id" element={<EntryPage />} />
            <Route path="own/:id" element={<OwnFoodPage />} />
            <Route path="activity" element={<ActivityPage />} />
            <Route path="recipes" element={<RecipesPage />} />
            <Route path="recipes/:id" element={<RecipePage />} />
            <Route path="recipes/:id/edit" element={<RecipeEditor />} />
            <Route path="body" element={<BodyPage />} />
            <Route path="stats" element={<StatsPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
    </Suspense>
  );
}

const App = () => (
  <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
    <QueryClientProvider client={queryClient}>
      <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Content />
      </HashRouter>
      <UpdatePrompt />
      <Toaster position="bottom-center" />
    </QueryClientProvider>
  </ThemeProvider>
);

export default App;
