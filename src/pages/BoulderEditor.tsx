import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronsUpDown, Hash, Minus, Plus, Trash2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { GRADES, HOLD_TYPES, KINDS, errorMessage } from "@/lib/holds";
import type { BoulderKind, Hold, HoldType } from "@/lib/types";
import { bounds, contains } from "@/lib/detect";
import { useLockScroll } from "@/hooks/useLockScroll";
import { Switch } from "@/components/ui/switch";
import Segmented from "@/components/Segmented";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import Spinner from "@/components/Spinner";
import WallCanvas from "@/components/WallCanvas";

const KIND_OPTIONS: { value: BoulderKind | ""; label: string }[] = [{ value: "", label: "Keine" }, ...KINDS];

const MIN_R = 0.012;
const MAX_R = 0.12;
const DEFAULT_R = 0.035;

export default function BoulderEditor() {
  const params = useParams();
  const editId = params.boulderId;
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const existing = useQuery({
    queryKey: ["boulder", editId],
    queryFn: () => api.getBoulder(editId!),
    enabled: !!editId,
  });
  const wallId = params.wallId ?? existing.data?.wall_id ?? "";
  // The editor needs the wall's hold outlines, which the lighter wall record leaves out.
  const wall = useQuery({ queryKey: ["wall-shapes", wallId], queryFn: () => api.getWallShapes(wallId), enabled: !!wallId });
  useLockScroll();

  const [holds, setHolds] = useState<Hold[]>([]);
  const [history, setHistory] = useState<Hold[][]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeType, setActiveType] = useState<HoldType>("start");
  const [numbering, setNumbering] = useState(false);
  const [radius, setRadius] = useState(DEFAULT_R);
  const [saveOpen, setSaveOpen] = useState(false);
  const [name, setName] = useState("");
  /** Empty string: an open project without a grade. */
  const [grade, setGrade] = useState("6A");
  const [kind, setKind] = useState<BoulderKind | "">("");
  const [matchAllowed, setMatchAllowed] = useState(true);
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    const b = existing.data;
    if (!b || loaded.current) return;
    loaded.current = true;
    setHolds(b.holds);
    setName(b.name);
    // Edit what the setter chose, not the community's suggestion.
    setGrade(b.set_grade ?? "");
    setKind(b.kind ?? "");
    setMatchAllowed(b.match_allowed);
    setDescription(b.description);
    setNumbering(b.holds.some((h) => h.n != null));
  }, [existing.data]);

  const dirty = history.length > 0;
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const holdsRef = useRef(holds);
  holdsRef.current = holds;

  const snapshot = useCallback(() => setHistory((h) => [...h.slice(-49), holdsRef.current]), []);
  const change = useCallback(
    (next: Hold[]) => {
      snapshot();
      setHolds(next);
    },
    [snapshot],
  );

  const selected = holds.find((h) => h.id === selectedId) ?? null;
  const nextNumber = () => Math.max(0, ...holds.map((h) => h.n ?? 0)) + 1;

  // Outlines of the wall that this boulder does not use yet; tapping one picks that hold.
  const freeOutlines = useMemo(() => {
    const used = new Set(holds.map((h) => h.id));
    return (wall.data?.hold_shapes ?? []).filter((shape) => !used.has(shape.id));
  }, [wall.data?.hold_shapes, holds]);

  const addHold = (p: { x: number; y: number }) => {
    // Smallest outline under the finger wins when holds overlap; elsewhere a ring is placed.
    const shape = freeOutlines.filter((o) => contains(o.pts, p.x, p.y)).sort((a, b) => a.pts.length - b.pts.length)[0];
    const aspect = wall.data ? wall.data.width / wall.data.height : 1;
    const hold: Hold = shape
      ? { id: shape.id, ...bounds(shape.pts, aspect), type: activeType, pts: shape.pts }
      : { id: crypto.randomUUID(), ...p, r: radius, type: activeType };
    if (numbering) hold.n = nextNumber();
    change([...holds, hold]);
    setSelectedId(hold.id);
  };

  const patchSelected = (patch: Partial<Hold>, record = true) => {
    if (!selected) return;
    const next = holds.map((h) => (h.id === selected.id ? { ...h, ...patch } : h));
    if (record) change(next);
    else setHolds(next);
  };

  const pickType = (type: HoldType) => {
    setActiveType(type);
    if (selected && selected.type !== type) patchSelected({ type });
  };

  const setNumber = (n: number | undefined) => {
    if (!selected) return;
    const next = holds.map((h) => {
      if (h.id !== selected.id) return h;
      const { n: _drop, ...rest } = h;
      return n == null ? rest : { ...rest, n };
    });
    change(next);
  };

  const removeSelected = () => {
    if (!selected) return;
    change(holds.filter((h) => h.id !== selected.id));
    setSelectedId(null);
  };

  const undo = () => {
    const prev = history[history.length - 1];
    if (!prev) return;
    setHistory(history.slice(0, -1));
    setHolds(prev);
    if (!prev.some((h) => h.id === selectedId)) setSelectedId(null);
  };

  const onMove = useCallback((id: string, p: { x: number; y: number }) => {
    setHolds((hs) => hs.map((h) => (h.id === id ? { ...h, ...p } : h)));
  }, []);

  const close = () => {
    if (dirty && !window.confirm("Änderungen verwerfen?")) return;
    navigate(editId ? `/boulder/${editId}` : `/wall/${wallId}`);
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const saved = await api.saveBoulder({
        id: editId,
        wall_id: wallId,
        name: name.trim(),
        grade: grade || null,
        kind: kind || null,
        match_allowed: matchAllowed,
        description: description.trim(),
        holds,
      });
      queryClient.setQueryData(["boulder", saved.id], saved);
      await queryClient.invalidateQueries({ queryKey: ["boulders", wallId] });
      queryClient.invalidateQueries({ queryKey: ["walls"] });
      queryClient.invalidateQueries({ queryKey: ["gyms"] });
      queryClient.invalidateQueries({ queryKey: ["wall", wallId] });
      navigate(`/boulder/${saved.id}`, { replace: true });
    } catch (err) {
      toast.error(errorMessage(err));
      setBusy(false);
    }
  };

  if (existing.isLoading || wall.isLoading || (editId && !wallId)) return <Spinner full />;
  const loadError = existing.error ?? wall.error;
  if (loadError || !wall.data) {
    return <p className="text-danger p-6 text-[15px]">{errorMessage(loadError ?? "Wand nicht gefunden.")}</p>;
  }
  if (existing.data && existing.data.created_by !== user?.id) {
    return <p className="text-danger p-6 text-[15px]">Du kannst nur deine eigenen Boulder bearbeiten.</p>;
  }
  const w = wall.data;

  return (
    <div className="flex h-[100dvh] flex-col bg-black">
      <header className="material grid h-11 shrink-0 grid-cols-[1fr_auto_1fr] items-center border-b border-border/50 px-1 pt-[calc(env(safe-area-inset-top)+0.25rem)] [box-sizing:content-box]">
        <button onClick={close} className="flex h-11 items-center justify-self-start px-3 text-[17px] text-primary active:opacity-60">
          Abbrechen
        </button>
        <div className="min-w-0 text-center">
          <h1 className="truncate text-[17px] font-semibold leading-tight">{editId ? "Boulder bearbeiten" : "Neuer Boulder"}</h1>
          <p className="truncate text-[11px] leading-tight text-muted-foreground">
            {w.name} · {holds.length} {holds.length === 1 ? "Ring" : "Ringe"}
          </p>
        </div>
        <button
          disabled={holds.length === 0}
          onClick={() => setSaveOpen(true)}
          className="flex h-11 items-center justify-self-end px-3 text-[17px] font-semibold text-primary active:opacity-60 disabled:opacity-35"
        >
          Weiter
        </button>
      </header>

      <div className="relative min-h-0 flex-1">
        <WallCanvas
          imageUrl={w.image_url}
            placeholderUrl={w.thumb_url}
          width={w.width}
          height={w.height}
          holds={holds}
          outlines={freeOutlines}
          fill
          editable
          selectedId={selectedId}
          onTap={addHold}
          onSelect={(id) => setSelectedId((cur) => (cur === id ? null : id))}
          onMoveStart={snapshot}
          onMove={onMove}
        />
        {holds.length === 0 && (
          <p className="material pointer-events-none absolute left-1/2 top-3 w-max max-w-[90%] -translate-x-1/2 rounded-full px-4 py-2 text-center text-[13px] font-medium shadow-lg">
            {freeOutlines.length ? "Farbe wählen und umrandete Griffe antippen" : "Farbe wählen und auf einen Griff tippen"}
          </p>
        )}
      </div>

      <footer className="material pb-safe shrink-0 border-t border-border/50">
        {selected ? (
          <div className="flex h-[56px] items-center gap-2.5 px-4">
            {selected.pts ? (
              <span className="min-w-0 flex-1 text-[13px] text-muted-foreground">Typ unten ändern, nummerieren oder entfernen</span>
            ) : (
              <>
            <span className="h-2.5 w-2.5 shrink-0 rounded-full border-2 border-muted-foreground" aria-hidden="true" />
            <Slider
              aria-label="Ringgröße"
              min={MIN_R}
              max={MAX_R}
              step={0.002}
              value={[selected.r]}
              onPointerDown={snapshot}
              onValueChange={([r]) => {
                setRadius(r);
                patchSelected({ r }, false);
              }}
              className="min-w-0 flex-1"
            />
            <span className="h-5 w-5 shrink-0 rounded-full border-2 border-muted-foreground" aria-hidden="true" />
              </>
            )}
            <div className="flex h-11 shrink-0 items-center rounded-xl bg-secondary">
              <button
                type="button"
                aria-label="Nummer verringern"
                disabled={selected.n == null}
                onClick={() => setNumber(selected.n! > 1 ? selected.n! - 1 : undefined)}
                className="flex h-11 w-11 items-center justify-center active:opacity-50 disabled:opacity-30"
              >
                <Minus className="h-4 w-4" strokeWidth={2.5} />
              </button>
              <span className="rounded-font tabular w-5 text-center text-[15px] font-semibold" aria-label="Nummer">
                {selected.n ?? "–"}
              </span>
              <button
                type="button"
                aria-label="Nummer erhöhen"
                onClick={() => setNumber(selected.n == null ? nextNumber() : selected.n + 1)}
                className="flex h-11 w-11 items-center justify-center active:opacity-50"
              >
                <Plus className="h-4 w-4" strokeWidth={2.5} />
              </button>
            </div>
            <button
              type="button"
              onClick={removeSelected}
              aria-label="Ring löschen"
              className="text-danger -mr-2 flex h-11 w-11 shrink-0 items-center justify-center active:opacity-50"
            >
              <Trash2 className="h-5 w-5" />
            </button>
          </div>
        ) : (
          <p className="flex h-[56px] items-center justify-center px-4 text-center text-[13px] text-muted-foreground">
            {holds.length > 0
              ? "Ring antippen, dann verschieben, Größe oder Nummer ändern"
              : "Start, Griffe, Tritte und Top in eigenen Farben markieren"}
          </p>
        )}

        <div className="flex items-center gap-2 px-3 pb-2.5">
          <div className="grid min-w-0 flex-1 grid-cols-4 gap-1 rounded-[11px] bg-secondary p-0.5" role="radiogroup" aria-label="Grifftyp">
            {HOLD_TYPES.map(({ type, label, color }) => {
              const active = (selected?.type ?? activeType) === type;
              return (
                <button
                  key={type}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => pickType(type)}
                  className={cn(
                    "flex h-11 items-center justify-center gap-1.5 rounded-[9px] text-[14px] font-medium transition-colors",
                    active && "bg-[hsl(var(--segment))] font-semibold shadow-[0_3px_8px_rgba(0,0,0,0.12),0_3px_1px_rgba(0,0,0,0.04)]",
                  )}
                >
                  <span className="h-3.5 w-3.5 shrink-0 rounded-full border-[3px]" style={{ borderColor: color }} />
                  {label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            aria-pressed={numbering}
            aria-label="Neue Ringe automatisch nummerieren"
            title="Neue Ringe automatisch nummerieren"
            onClick={() => setNumbering((v) => !v)}
            className={cn(
              "flex h-11 w-11 shrink-0 items-center justify-center rounded-full",
              numbering ? "glass-prominent" : "glass text-primary",
            )}
          >
            <Hash className="h-[18px] w-[18px]" strokeWidth={2.4} />
          </button>
          <button
            type="button"
            aria-label="Rückgängig"
            title="Rückgängig"
            disabled={history.length === 0}
            onClick={undo}
            className="glass flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-primary"
          >
            <Undo2 className="h-[18px] w-[18px]" strokeWidth={2.4} />
          </button>
        </div>
      </footer>

      <Dialog open={saveOpen} onOpenChange={(o) => !busy && setSaveOpen(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editId ? "Boulder speichern" : "Boulder benennen"}</DialogTitle>
            <DialogDescription>
              {HOLD_TYPES.map(({ type, label }) => `${holds.filter((h) => h.type === type).length} ${label}`).join(" · ")}
              {!holds.some((h) => h.type === "start") && " — Tipp: Es ist noch kein Startgriff markiert."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={save} className="space-y-4">
            <div className="ios-list">
              <Input
                aria-label="Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Name des Boulders"
                required
                maxLength={80}
              />
              <label className="flex items-center justify-between">
                <span className="shrink-0 pl-4 text-[17px]">Grad (Fb)</span>
                <span className="relative flex items-center text-primary">
                  <select
                    aria-label="Grad"
                    value={grade}
                    onChange={(e) => setGrade(e.target.value)}
                    className="native-select w-auto text-right text-primary"
                  >
                    <option value="">Projekt (ohne Grad)</option>
                    {GRADES.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                  <ChevronsUpDown className="pointer-events-none absolute right-3 h-4 w-4" />
                </span>
              </label>
              <label className="relative flex min-h-[48px] cursor-pointer items-center justify-between gap-3 px-4">
                <span className="text-[17px]">Matchen erlaubt</span>
                <Switch checked={matchAllowed} onCheckedChange={setMatchAllowed} />
              </label>
            </div>
            <div>
              <h3 className="section-label">Art (optional)</h3>
              <Segmented
                label="Boulder-Art"
                className="mt-1.5"
                value={kind}
                onChange={(v) => setKind(v)}
                options={KIND_OPTIONS}
              />
            </div>
            <div className="ios-list">
              <Textarea
                aria-label="Beschreibung"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Beschreibung (optional), z. B. Sitzstart, Tritte frei"
                maxLength={500}
                rows={3}
              />
            </div>
            <Button type="submit" size="lg" className="w-full" disabled={busy || !name.trim()}>
              {busy ? "Wird gespeichert…" : "Sichern"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
