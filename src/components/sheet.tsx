import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { matchPath, useNavigate, type Location } from "react-router-dom";
import { Drawer } from "vaul";

/** Im Fenster: schließt es. Außerhalb: undefined. named: Der Inhalt bringt seine Überschrift selbst mit. */
const SheetContext = createContext<{ close: () => void; named: (on: boolean) => void } | undefined>(undefined);
export const SheetTitle = Drawer.Title;
export const useSheet = () => useContext(SheetContext);
/** Liegt gerade ein Fenster über der Seite? Die Kamera pausiert dann. */
export const CoveredContext = createContext(false);

const MS = 500;
const isSheet = (l: Location) => ["/food/:id", "/entry/:id"].some((p) => matchPath(p, l.pathname));

/** Lebensmittel und Einträge liegen als Fenster über der Seite, von der sie geöffnet wurden. Direkt geöffnet liegt das Tagebuch darunter. */
export function splitLocation(location: Location): { page: Location; sheet?: Location } {
  if (!isSheet(location)) return { page: location };
  const date = new URLSearchParams(location.search).get("date");
  return { sheet: location, page: location.state?.under ?? { pathname: "/", search: date ? `?date=${date}` : "", hash: "", state: null, key: "under" } };
}

export function SheetHost({ location, children }: { location?: Location; children: (l: Location) => ReactNode }) {
  const navigate = useNavigate();
  const content = useRef<HTMLDivElement>(null);
  const closing = useRef(false);
  // Beim Schließen bleibt der Inhalt stehen, bis das Fenster unten ist.
  const [shown, setShown] = useState(location);
  if (location && location !== shown) setShown(location);
  const open = !!location;
  const [named, setNamed] = useState(false);
  useEffect(() => {
    closing.current = false;
    if (location) return;
    const t = window.setTimeout(() => setShown(undefined), MS);
    return () => window.clearTimeout(t);
  }, [location]);
  if (!shown) return null;

  const close = () => {
    if (!location || closing.current) return;
    closing.current = true;
    if (location.state?.under) return navigate(-1);
    const { page } = splitLocation(location);
    navigate(page.pathname + page.search, { replace: true });
  };
  return (
    // Das Sperren des Hintergrunds übernimmt der Dialog. Die Safari-Umwege von vaul würden die Seite darunter nach oben springen lassen.
    <Drawer.Root open={open} onOpenChange={(o) => { if (!o) close(); }} noBodyStyles disablePreventScroll={false} repositionInputs={false}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <Drawer.Content ref={content} aria-describedby={undefined}
          onOpenAutoFocus={(e) => { e.preventDefault(); content.current?.focus({ preventScroll: true }); }}
          onCloseAutoFocus={(e) => { if (matchMedia("(pointer: coarse)").matches) e.preventDefault(); }}
          className="glass fixed inset-x-0 bottom-0 z-50 mx-auto flex h-[calc(100dvh-env(safe-area-inset-top)-2.5rem)] max-w-lg flex-col rounded-t-[1.75rem] outline-none [--glass-fill:0.88]">
          {!named && <Drawer.Title className="sr-only">Lebensmittel</Drawer.Title>}
          <SheetContext.Provider value={{ close, named: setNamed }}>{children(shown)}</SheetContext.Provider>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
