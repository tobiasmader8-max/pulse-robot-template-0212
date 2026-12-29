import { lazy, Suspense, useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLiveQuery } from "dexie-react-hooks";
import { ChevronRight, Plus, ScanBarcode, Search } from "lucide-react";
import { Choice, Hint, NoticeEmpty, Section, TextButton } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OwnFoodForm } from "@/features/product/OwnFoodForm";
import { RecipeRow } from "@/features/recipes/RecipesPage";
import { addDays, useToday } from "@/lib/dates";
import { db, saveFood, SOURCE_LABEL, useSettings, type Food, type Meal } from "@/lib/db";
import { fmt } from "@/lib/nutrition";
import { drafts, useBatch, type Tab } from "./log";
import { lookupBarcode, rankFoods, refreshOff, type Lookup } from "@/lib/sources";
import { blsAll } from "@/lib/sources/bls";
import { errorText } from "@/lib/sources/http";
import { offSearch } from "@/lib/sources/off";
import { usdaSearch } from "@/lib/sources/usda";
import { USUAL_DAYS, usualFor } from "@/lib/usual";

const Scanner = lazy(() => import("@/features/scanner/Scanner"));

function useDebounced(value: string, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setV(value), ms);
    return () => window.clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** In Listen genügt der kurze Name der Quelle. */
const SHORT: Record<Food["source"], string> = { own: "Eigenes", off: "Open Food Facts", usda: "USDA", bls: "BLS" };

/** onDirect: trägt mit der zuletzt benutzten Menge ein, ohne das Fenster zu öffnen. */
export function FoodRow({ food, onPick, onDirect }: { food: Food; onPick: (f: Food) => void; onDirect?: (f: Food) => void }) {
  const { lastAmount: last, basis } = food, kcal = food.per100.kcal, quick = last && onDirect;
  return (
    <li className="flex items-center border-b last:border-0">
      <button type="button" onClick={() => onPick(food)} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-lg py-2 text-left">
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2">{food.name}</span>
          <span className="block truncate text-sm text-muted-foreground">{food.brand ?? SHORT[food.source]}</span>
        </span>
        <span className="shrink-0 text-right text-sm tabular-nums text-muted-foreground">
          {kcal === undefined ? "keine Angabe" : <><span className="font-medium text-foreground">{fmt(last ? (kcal * last) / 100 : kcal)}</span> kcal</>}<br />{last ? `zuletzt ${fmt(last, 1)} ${basis}` : `je 100 ${basis}`}
        </span>
        {!quick && <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.5} />}
      </button>
      {quick && <button type="button" aria-label={`${food.name}, ${fmt(last, 1)} ${basis} eintragen`} onClick={() => onDirect(food)} className="-mr-3 grid size-11 shrink-0 place-items-center rounded-lg text-needle"><Plus className="size-5" strokeWidth={1.5} /></button>}
    </li>
  );
}
const List = ({ foods, ...p }: { foods: Food[] } & Omit<Parameters<typeof FoodRow>[0], "food">) => (
  <ul className="rounded-2xl border bg-card px-4">{foods.map((f) => <FoodRow key={f.id} food={f} {...p} />)}</ul>
);

const EMPTY: Record<Exclude<Tab, "recipes">, [string, string]> = {
  recent: ["Noch nichts eingetragen", "Suche oben ein Lebensmittel oder scanne einen Barcode"],
  favorite: ["Noch keine Favoriten", "Tippe bei einem Lebensmittel auf den Stern"],
  own: ["Noch keine eigenen Lebensmittel", "Lege an, was in keiner Datenbank steht"],
};

const FOR_MEAL: Record<Meal, string> = { breakfast: "Zum Frühstück", lunch: "Zum Mittagessen", dinner: "Zum Abendessen", snack: "Als Snack" };

/** Suchen, scannen oder anlegen. Das gewählte Lebensmittel ist beim Aufruf von onPick bereits gespeichert. */
export function FoodPicker({ onPick, onDirect, startScan = false, focusSearch = false, scanKey, usual, tools, recipes }: { /** Stellt nach oben, was sonst in dieser Mahlzeit steht. query: Tag und Mahlzeit für Rezepte */ usual?: { meal: Meal; query: string }; onPick: (f: Food) => void; onDirect?: (f: Food) => void; /** Weitere Wege, unter der Suche */ tools?: ReactNode; recipes?: (term: string) => ReactNode; startScan?: boolean; focusSearch?: boolean; scanKey?: string }) {
  const settings = useSettings();
  const [view, setView] = useState<"list" | "scan" | "create">(startScan ? "scan" : "list");
  const [q, setQ] = useState(() => drafts.get(scanKey ?? "")?.q ?? "");
  const [tab, setTab] = useState<Tab>(() => drafts.get(scanKey ?? "")?.tab ?? "recent");
  useEffect(() => { if (scanKey && scanKey !== "default") drafts.set(scanKey, { q, tab }); }, [scanKey, q, tab]);
  const field = useRef<HTMLInputElement>(null);
  // Nach dem Eintragen ist die Suche leer und bereit für das nächste Lebensmittel.
  const batch = useBatch(), count = useRef(batch.length), typed = useRef(q);
  typed.current = q;
  useEffect(() => {
    const more = batch.length > count.current, searched = !!typed.current;
    count.current = batch.length;
    if (!more || !searched) return;
    setQ("");
    // Erst wenn das Fenster unten ist, sonst holt es sich den Fokus zurück.
    const t = window.setTimeout(() => field.current?.focus({ preventScroll: true }), 550);
    return () => window.clearTimeout(t);
  }, [batch]);
  const today = useToday();
  const meal = usual?.meal;
  const [busy, setBusy] = useState(false);
  const [missing, setMissing] = useState<{ code: string; failed: Extract<Lookup, { status: "missing" }>["failed"] }>();
  // Antwortet eine Datenbank erst nach dem Verlassen der Seite, darf sie nicht mehr navigieren.
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  const [usdaFor, setUsdaFor] = useState<string>();
  useEffect(() => { setView(startScan ? "scan" : "list"); setMissing(undefined); }, [startScan, scanKey]);
  useEffect(() => { if (focusSearch && view === "list") field.current?.focus({ preventScroll: true }); }, [focusSearch, scanKey, view]);

  // Wer durch die Treffer scrollt, tippt nicht mehr: Tastatur schließen.
  useEffect(() => {
    let y = 0;
    const start = (e: TouchEvent) => { y = e.touches[0].clientY; };
    const move = (e: TouchEvent) => {
      const el = field.current;
      if (el && el === document.activeElement && e.target !== el && Math.abs(e.touches[0].clientY - y) > 10) el.blur();
    };
    document.addEventListener("touchstart", start, { passive: true });
    document.addEventListener("touchmove", move, { passive: true });
    return () => {
      document.removeEventListener("touchstart", start);
      document.removeEventListener("touchmove", move);
    };
  }, []);

  const term = useDeferredValue(q.trim());
  const remote = useDebounced(q.trim(), 700);
  const enabled = remote.length >= 3 && remote === q.trim();
  const suggested = useLiveQuery(async () => {
    if (!meal) return [];
    const ids = usualFor(await db.entries.where("date").between(addDays(today, -USUAL_DAYS), today, true, true).toArray(), meal, today);
    // Gebündelt statt einzeln lesen: Die Liste wartet auf dieses Ergebnis.
    const [foods, recipes] = await Promise.all([db.foods.bulkGet(ids), db.recipes.bulkGet(ids)]);
    const by = [...new Set(foods.flatMap((f) => f?.replacedBy ?? []))];
    const newer = new Map((await db.foods.bulkGet(by)).map((f, i) => [by[i], f]));
    // Ein korrigiertes Lebensmittel tritt an die Stelle des Originals.
    const found = ids.map((id, i) => {
      const r = foods[i]?.replacedBy;
      return r ? { id: r, food: newer.get(r), recipe: undefined } : { id, food: foods[i], recipe: recipes[i] };
    });
    return found.filter((f, i) => (f.food || f.recipe) && found.findIndex((x) => x.id === f.id) === i);
  }, [meal, today]);
  const often = useMemo(() => suggested && new Set(suggested.map((s) => s.id)), [suggested]);
  const local = useLiveQuery(async () => {
    if (term) {
      const hits = rankFoods(await db.foods.filter((f) => !f.replacedBy).toArray(), term, 30);
      return [...hits.filter((f) => often?.has(f.id)), ...hits.filter((f) => !often?.has(f.id))].slice(0, 8);
    }
    if (tab === "recent") return db.foods.orderBy("lastUsed").reverse().filter((f) => !f.replacedBy).limit(30).toArray();
    if (tab === "favorite") return db.foods.where("favorite").equals(1).filter((f) => !f.replacedBy).sortBy("name");
    return db.foods.where("source").equals("own").sortBy("name");
  }, [term, tab, term && often]);
  const replaced = useLiveQuery(async () => new Set((await db.foods.filter((f) => !!f.replacedBy).toArray()).map((f) => f.id)));
  const [all, setAll] = useState("");
  const bls = useQuery({ queryKey: ["bls"], queryFn: blsAll, staleTime: Infinity });
  const off = useQuery({ queryKey: ["off", remote], enabled, queryFn: ({ signal }) => offSearch(remote, signal) });
  const usda = useQuery({ queryKey: ["usda", usdaFor], enabled: !!usdaFor && usdaFor === q.trim(), queryFn: ({ signal }) => usdaSearch(usdaFor!, settings?.usdaKey, signal) });

  const pick = async (f: Food) => {
    onPick(await saveFood(f));
    // Suchtreffer sind unvollständig; Bild und Portionsgröße im Hintergrund nachladen.
    if (f.source === "off" && f.barcode) void refreshOff(f.barcode).catch(() => undefined);
  };
  const onCode = async (code: string) => {
    setBusy(true);
    const res = await lookupBarcode(code, settings?.usdaKey);
    if (!alive.current) return;
    setBusy(false);
    if (res.status === "found") onPick(res.food);
    else { setMissing({ code, failed: res.failed }); setView("list"); }
  };

  if (view === "create")
    return <OwnFoodForm initial={{ name: q.trim(), barcode: missing?.code }} onSaved={onPick} onCancel={() => setView("list")} />;
  if (view === "scan")
    return (
      <>
        <Suspense fallback={<div className="aspect-[4/3] w-full rounded-2xl bg-muted" />}><Scanner onCode={onCode} busy={busy} /></Suspense>
        <TextButton className="mt-2" onClick={() => setView("list")}>Stattdessen suchen</TextButton>
      </>
    );

  if (missing)
    return (
      <div className="grid gap-4">
        <NoticeEmpty title={missing.failed.length ? "Gerade nicht auffindbar" : "Dieses Produkt kennt keine Datenbank"}>
          <p className="tabular-nums">Barcode {missing.code}</p>
          {missing.failed.map((f) => <p key={f.source} className="mt-1">{SOURCE_LABEL[f.source]}: {errorText(f.error)}</p>)}
        </NoticeEmpty>
        {missing.failed.length > 0 && <Button className="h-12" disabled={busy} onClick={() => onCode(missing.code)}>Noch einmal versuchen</Button>}
        <Button className="h-12" variant={missing.failed.length ? "secondary" : "default"} onClick={() => setView("create")}>Selbst anlegen</Button>
        <TextButton onClick={() => { setMissing(undefined); setView("scan"); }}>Anderes Produkt scannen</TextButton>
        <TextButton onClick={() => setMissing(undefined)}>Nach dem Namen suchen</TextButton>
      </div>
    );

  const top = suggested?.slice(0, 6) ?? [], topIds = new Set(top.map((s) => s.id));
  const rest = local?.filter((f) => !topIds.has(f.id));
  const localIds = new Set([...(local?.map((f) => f.id) ?? []), ...(replaced ?? [])]);
  const basics = term.length >= 2 ? rankFoods((bls.data ?? []).filter((f) => !localIds.has(f.id)), term, all === term ? 60 : 9) : [];
  const cut = all !== term && basics.length > 8;
  const products = off.data?.filter((f) => !localIds.has(f.id));
  return (
    <>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search aria-hidden className="absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" strokeWidth={1.5} />
          <Input ref={field} type="search" aria-label="Lebensmittel suchen" placeholder="Lebensmittel suchen" autoComplete="off" autoCorrect="off" enterKeyHint="search" value={q} onChange={(e) => setQ(e.target.value)} className="h-12 rounded-lg bg-card pl-10 text-base md:text-base" />
        </div>
        <Button className="size-12 shrink-0" aria-label="Barcode scannen" onClick={() => setView("scan")}><ScanBarcode className="!size-5" strokeWidth={1.5} /></Button>
      </div>

      {!term ? (
        <>
          {tools}
          <div className="mb-3 mt-6"><Choice<Tab> wide hideLabel label="Schnellauswahl" value={tab} onChange={setTab} options={[{ value: "recent", label: "Zuletzt" }, { value: "favorite", label: "Favoriten" }, { value: "own", label: "Eigene" }, ...(recipes ? [{ value: "recipes" as const, label: "Rezepte" }] : [])]} /></div>
          {tab === "recent" && usual && top.length > 0 && suggested && rest ? (
            <>
              <Section title={FOR_MEAL[usual.meal]} className="mt-4">
                <ul className="rounded-2xl border bg-card px-4">{top.map((s) => s.food ? <FoodRow key={s.id} food={s.food} onPick={onPick} onDirect={onDirect} /> : <RecipeRow key={s.id} recipe={s.recipe!} query={usual.query} from="add" />)}</ul>
              </Section>
              {rest.length > 0 && <Section title="Sonst zuletzt"><List foods={rest} onPick={onPick} onDirect={onDirect} /></Section>}
            </>
          ) : tab === "recipes" ? recipes?.("") : suggested && local && (local.length ? <List foods={local} onPick={onPick} onDirect={onDirect} /> : <NoticeEmpty title={EMPTY[tab][0]}>{EMPTY[tab][1]}</NoticeEmpty>)}
        </>
      ) : (
        <>
          {recipes?.(term)}
          {!!local?.length && <Section title="Schon benutzt" className="mt-4"><List foods={local} onPick={onPick} onDirect={onDirect} /></Section>}
          {basics.length > 0 && <Section title="Grundnahrungsmittel" className="mt-4"><List foods={cut ? basics.slice(0, 8) : basics} onPick={pick} />{cut && <TextButton className="mt-1" onClick={() => setAll(term)}>Mehr Grundnahrungsmittel anzeigen</TextButton>}</Section>}
          <Section title="Produkte" className="mt-4">
            <div aria-live="polite">
              {q.trim().length < 3 ? <Hint>Ab drei Buchstaben wird auch Open Food Facts durchsucht</Hint>
                : !enabled || off.isPending ? <Hint>Open Food Facts wird durchsucht</Hint>
                : off.isError ? <><Hint tone="warn">{errorText(off.error)}</Hint><TextButton onClick={() => off.refetch()}>Noch einmal versuchen</TextButton></>
                : products!.length ? <List foods={products!} onPick={pick} /> : <Hint>Keine weiteren Produkte mit diesem Namen</Hint>}
            </div>
          </Section>
          <Section title="USDA, auf Englisch" className="mt-4">
            {usdaFor !== q.trim() ? <TextButton onClick={() => setUsdaFor(q.trim())}>Auch in der US-Datenbank suchen</TextButton>
              : usda.isPending ? <Hint>USDA wird durchsucht</Hint>
              : usda.isError ? <><Hint tone="warn">{errorText(usda.error)}</Hint><TextButton onClick={() => usda.refetch()}>Noch einmal versuchen</TextButton></>
              : usda.data.length ? <List foods={usda.data} onPick={pick} /> : <Hint>Kein Treffer. Die Namen dort sind englisch, zum Beispiel „oats“ statt „Haferflocken“.</Hint>}
          </Section>
        </>
      )}
      {(term || tab === "own") && <TextButton className="mt-2" onClick={() => setView("create")}>Eigenes Lebensmittel anlegen</TextButton>}
    </>
  );
}
