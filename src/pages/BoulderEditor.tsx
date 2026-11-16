import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Hash, Minus, Plus, Trash2, Undo2, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { GRADES, HOLD_TYPES, errorMessage } from "@/lib/holds";
import type { Hold, HoldType } from "@/lib/types";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import Spinner from "@/components/Spinner";
import WallCanvas from "@/components/WallCanvas";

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
  const wall = useQuery({ queryKey: ["wall", wallId], queryFn: () => api.getWall(wallId), enabled: !!wallId });

  const [holds, setHolds] = useState<Hold[]>([]);
  const [history, setHistory] = useState<Hold[][]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeType, setActiveType] = useState<HoldType>("start");
  const [numbering, setNumbering] = useState(false);
  const [radius, setRadius] = useState(DEFAULT_R);
  const [saveOpen, setSaveOpen] = useState(false);
  const [name, setName] = useState("");
  const [grade, setGrade] = useState("6A");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    const b = existing.data;
    if (!b || loaded.current) return;
    loaded.current = true;
    setHolds(b.holds);
    setName(b.name);
    setGrade(b.grade);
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

  const addHold = (p: { x: number; y: number }) => {
    const hold: Hold = { id: crypto.randomUUID(), ...p, r: radius, type: activeType };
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
        grade,
        description: description.trim(),
        holds,
      });
      queryClient.setQueryData(["boulder", saved.id], saved);
      await queryClient.invalidateQueries({ queryKey: ["boulders", wallId] });
      queryClient.invalidateQueries({ queryKey: ["walls"] });
      queryClient.invalidateQueries({ queryKey: ["wall", wallId] });
      toast.success(editId ? "Boulder gespeichert." : "Boulder erstellt.");
      navigate(`/boulder/${saved.id}`, { replace: true });
    } catch (err) {
      toast.error(errorMessage(err));
      setBusy(false);
    }
  };

  if (existing.isLoading || wall.isLoading || (editId && !wallId)) return <Spinner full />;
  const loadError = existing.error ?? wall.error;
  if (loadError || !wall.data) {
    return <p className="p-6 text-sm text-red-300">{errorMessage(loadError ?? "Wand nicht gefunden.")}</p>;
  }
  if (existing.data && existing.data.created_by !== user?.id) {
    return <p className="p-6 text-sm text-red-300">Du kannst nur deine eigenen Boulder bearbeiten.</p>;
  }
  const w = wall.data;

  return (
    <div className="flex h-[100dvh] flex-col bg-background">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b px-2">
        <Button variant="ghost" size="icon" onClick={close} aria-label="Editor schließen">
          <X className="h-5 w-5" />
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-sm font-semibold">{editId ? "Boulder bearbeiten" : "Neuer Boulder"}</h1>
          <p className="truncate text-xs text-muted-foreground">
            {w.name} · {holds.length} {holds.length === 1 ? "Ring" : "Ringe"}
          </p>
        </div>
        <Button size="sm" disabled={holds.length === 0} onClick={() => setSaveOpen(true)}>
          Weiter
        </Button>
      </header>

      <div className="relative min-h-0 flex-1">
        <WallCanvas
          imageUrl={w.image_url}
          width={w.width}
          height={w.height}
          holds={holds}
          fill
          editable
          selectedId={selectedId}
          onTap={addHold}
          onSelect={(id) => setSelectedId((cur) => (cur === id ? null : id))}
          onMoveStart={snapshot}
          onMove={onMove}
        />
        {holds.length === 0 && (
          <p className="pointer-events-none absolute left-1/2 top-3 w-max max-w-[90%] -translate-x-1/2 rounded-full bg-background/90 px-4 py-1.5 text-center text-xs shadow-lg">
            Farbe wählen und auf einen Griff tippen
          </p>
        )}
      </div>

      <footer className="pb-safe shrink-0 border-t bg-card">
        {selected ? (
          <div className="flex items-center gap-3 border-b px-3 py-2">
            <Label htmlFor="hold-size" className="shrink-0 text-xs text-muted-foreground">
              Größe
            </Label>
            <Slider
              id="hold-size"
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
            <div className="flex shrink-0 items-center rounded-md border">
              <button
                type="button"
                aria-label="Nummer verringern"
                disabled={selected.n == null}
                onClick={() => setNumber(selected.n! > 1 ? selected.n! - 1 : undefined)}
                className="p-2 disabled:opacity-30"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="tabular w-7 text-center text-sm" aria-label="Nummer">
                {selected.n ?? "–"}
              </span>
              <button
                type="button"
                aria-label="Nummer erhöhen"
                onClick={() => setNumber(selected.n == null ? nextNumber() : selected.n + 1)}
                className="p-2"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
            <Button variant="outline" size="icon" className="h-9 w-9 shrink-0" onClick={removeSelected} aria-label="Ring löschen">
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ) : (
          holds.length > 0 && (
            <p className="border-b px-3 py-2 text-center text-xs text-muted-foreground">
              Ring antippen zum Auswählen, dann ziehen, Größe oder Nummer ändern
            </p>
          )
        )}

        <div className="flex items-center gap-1.5 px-2 py-2">
          <div className="grid min-w-0 flex-1 grid-cols-4 gap-1.5" role="radiogroup" aria-label="Grifftyp">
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
                    "flex h-11 items-center justify-center gap-1.5 rounded-lg border text-sm font-medium transition-colors",
                    active ? "border-transparent bg-secondary text-foreground" : "text-muted-foreground",
                  )}
                  style={active ? { boxShadow: `inset 0 0 0 2px ${color}` } : undefined}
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
              "flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border",
              numbering ? "border-primary bg-primary/15 text-primary" : "text-muted-foreground",
            )}
          >
            <Hash className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Rückgängig"
            title="Rückgängig"
            disabled={history.length === 0}
            onClick={undo}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border text-muted-foreground disabled:opacity-30"
          >
            <Undo2 className="h-4 w-4" />
          </button>
        </div>
      </footer>

      <Dialog open={saveOpen} onOpenChange={(o) => !busy && setSaveOpen(o)}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editId ? "Boulder speichern" : "Boulder benennen"}</DialogTitle>
            <DialogDescription>
              {HOLD_TYPES.map(({ type, label }) => `${holds.filter((h) => h.type === type).length} ${label}`).join(" · ")}
              {!holds.some((h) => h.type === "start") && " — Tipp: Es ist noch kein Startgriff markiert."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={save} className="space-y-4">
            <div className="grid grid-cols-[1fr_6.5rem] gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="boulder-name">Name</Label>
                <Input id="boulder-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="boulder-grade">Grad (Fb)</Label>
                <Select value={grade} onValueChange={setGrade}>
                  <SelectTrigger id="boulder-grade">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="max-h-64">
                    {GRADES.map((g) => (
                      <SelectItem key={g} value={g}>
                        {g}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="boulder-desc">Beschreibung (optional)</Label>
              <Textarea
                id="boulder-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="z. B. Sitzstart, Tritte frei, ohne Kante"
                maxLength={500}
                rows={3}
              />
            </div>
            <Button type="submit" className="w-full" disabled={busy || !name.trim()}>
              {busy ? "Wird gespeichert…" : "Speichern"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
