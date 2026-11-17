import { lazy, Suspense, useEffect } from "react";
import { QueryClient } from "@tanstack/react-query";
import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister";
import {
  PersistQueryClientProvider,
  removeOldestQuery,
} from "@tanstack/react-query-persist-client";
import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import { api } from "@/lib/api";
import { lastWall } from "@/lib/prefs";
import { AuthProvider, rememberedUser, useAuth } from "@/hooks/useAuth";
import AppLayout from "@/components/AppLayout";
import Spinner from "@/components/Spinner";
// The browse path (gyms → walls → boulders) ships in the first bundle; everything else loads on demand.
import Home, { GymLanding } from "./pages/Home";
import WallDetail from "./pages/WallDetail";
import BoulderDetail from "./pages/BoulderDetail";

const pages = {
  Auth: () => import("./pages/Auth"),
  Saved: () => import("./pages/Saved"),
  SwitchPage: () => import("./pages/SwitchPage"),
  PlaylistPage: () => import("./pages/PlaylistPage"),
  Admin: () => import("./pages/Admin"),
  BoulderEditor: () => import("./pages/BoulderEditor"),
  ShapeEditor: () => import("./pages/ShapeEditor"),
  Logbook: () => import("./pages/Logbook"),
  Profile: () => import("./pages/Profile"),
  NotFound: () => import("./pages/NotFound"),
};

const Auth = lazy(pages.Auth);
const Saved = lazy(pages.Saved);
const SwitchPage = lazy(pages.SwitchPage);
const PlaylistPage = lazy(pages.PlaylistPage);
const Admin = lazy(pages.Admin);
const BoulderEditor = lazy(pages.BoulderEditor);
const ShapeEditor = lazy(pages.ShapeEditor);
const Logbook = lazy(pages.Logbook);
const Profile = lazy(pages.Profile);
const NotFound = lazy(pages.NotFound);

const DAY = 24 * 60 * 60 * 1000;

const queryClient = new QueryClient({
  defaultOptions: {
    // Cached data is shown at once and refreshed in the background when older than staleTime.
    queries: {
      staleTime: 30_000,
      gcTime: 7 * DAY,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

// Keeps lists across visits so the app opens with content instead of spinners.
const persistOptions = {
  persister: createSyncStoragePersister({
    storage: window.localStorage,
    key: "spraylog-cache",
    throttleTime: 250,
    retry: removeOldestQuery,
  }),
  maxAge: 7 * DAY,
  buster: "3",
  dehydrateOptions: {
    shouldDehydrateQuery: (query: {
      state: { status: string };
      queryKey: readonly unknown[];
    }) => query.state.status === "success" && query.queryKey[0] !== "admin",
  },
};

// A returning visitor's first requests start before React has rendered anything.
if (rememberedUser()) {
  const wallId = lastWall();
  if (wallId) {
    queryClient.prefetchQuery({ queryKey: ["wall", wallId], queryFn: () => api.getWall(wallId) });
    queryClient.prefetchQuery({ queryKey: ["boulders", wallId], queryFn: () => api.listBoulders(wallId) });
  } else {
    queryClient.prefetchQuery({ queryKey: ["gyms"], queryFn: () => api.listGyms() });
  }
  queryClient.prefetchQuery({ queryKey: ["my-ascents"], queryFn: () => api.listMyAscents() });
}

/** Fetches the remaining page bundles while the browser is idle, so navigation never waits on them. */
function usePreloadPages() {
  useEffect(() => {
    const load = () =>
      Object.values(pages).forEach((page) => page().catch(() => undefined));
    const idle =
      window.requestIdleCallback?.(load, { timeout: 4000 }) ??
      window.setTimeout(load, 1500);
    return () =>
      window.cancelIdleCallback
        ? window.cancelIdleCallback(idle)
        : window.clearTimeout(idle);
  }, []);
}

function Protected() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Spinner full />;
  if (!user)
    return <Navigate to="/auth" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}

function App() {
  usePreloadPages();
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={persistOptions}
    >
      <AuthProvider>
        <Toaster />
        <BrowserRouter>
          <Suspense fallback={<Spinner full />}>
            <Routes>
              <Route path="/auth" element={<Auth />} />
              <Route element={<Protected />}>
                <Route element={<AppLayout />}>
                  <Route path="/" element={<Home />} />
                  <Route path="/gym/:gymId" element={<GymLanding />} />
                  <Route path="/saved" element={<Saved />} />
                <Route path="/switch" element={<SwitchPage />} />
                  <Route
                    path="/playlist/:playlistId"
                    element={<PlaylistPage />}
                  />
                  <Route path="/admin" element={<Admin />} />
                  <Route path="/wall/:wallId" element={<WallDetail />} />
                  <Route path="/logbook" element={<Logbook />} />
                  <Route path="/profile" element={<Profile />} />
                </Route>
                <Route path="/boulder/:boulderId" element={<BoulderDetail />} />
                <Route path="/wall/:wallId/new" element={<BoulderEditor />} />
              <Route path="/wall/:wallId/shapes" element={<ShapeEditor />} />
                <Route
                  path="/boulder/:boulderId/edit"
                  element={<BoulderEditor />}
                />
              </Route>
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </PersistQueryClientProvider>
  );
}

export default App;
