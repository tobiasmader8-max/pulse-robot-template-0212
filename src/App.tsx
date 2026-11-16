import { lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import AppLayout from "@/components/AppLayout";
import Spinner from "@/components/Spinner";

const Auth = lazy(() => import("./pages/Auth"));
const Gyms = lazy(() => import("./pages/Gyms"));
const Gym = lazy(() => import("./pages/Gym"));
const Saved = lazy(() => import("./pages/Saved"));
const PlaylistPage = lazy(() => import("./pages/PlaylistPage"));
const Admin = lazy(() => import("./pages/Admin"));
const WallDetail = lazy(() => import("./pages/WallDetail"));
const BoulderDetail = lazy(() => import("./pages/BoulderDetail"));
const BoulderEditor = lazy(() => import("./pages/BoulderEditor"));
const Logbook = lazy(() => import("./pages/Logbook"));
const Profile = lazy(() => import("./pages/Profile"));
const NotFound = lazy(() => import("./pages/NotFound"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false },
  },
});

function Protected() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Spinner full />;
  if (!user) return <Navigate to="/auth" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <Toaster />
      <BrowserRouter>
        <Suspense fallback={<Spinner full />}>
          <Routes>
            <Route path="/auth" element={<Auth />} />
            <Route element={<Protected />}>
              <Route element={<AppLayout />}>
                <Route path="/" element={<Gyms />} />
                <Route path="/gym/:gymId" element={<Gym />} />
                <Route path="/saved" element={<Saved />} />
                <Route path="/playlist/:playlistId" element={<PlaylistPage />} />
                <Route path="/admin" element={<Admin />} />
                <Route path="/wall/:wallId" element={<WallDetail />} />
                <Route path="/boulder/:boulderId" element={<BoulderDetail />} />
                <Route path="/logbook" element={<Logbook />} />
                <Route path="/profile" element={<Profile />} />
              </Route>
              <Route path="/wall/:wallId/new" element={<BoulderEditor />} />
              <Route path="/boulder/:boulderId/edit" element={<BoulderEditor />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
