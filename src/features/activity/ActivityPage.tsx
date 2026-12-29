import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useNavigate } from "react-router-dom";
import { Card, Choice, Field, Hint, NumField, Page, Select, Total } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { useSlot } from "@/features/add/AddPage";
import { relativeDay } from "@/lib/dates";
import { db, latestWeight, newId } from "@/lib/db";
import { notSaved, undoable } from "@/lib/notify";
import { FitUpload } from "./FitUpload";
import { activityKcal, fmt } from "@/lib/nutrition";

/** Gerundete MET-Werte nach dem Compendium of Physical Activities. */
const SPORTS: [string, number][] = [
  ["Spazieren", 3], ["Zügig gehen", 4.3], ["Wandern", 6], ["Joggen, 8 km/h", 8.3], ["Laufen, 10 km/h", 9.8], ["Laufen, 12 km/h", 11.8],
  ["Radfahren, gemütlich", 5.8], ["Radfahren, zügig", 8], ["Ergometer", 7], ["Krafttraining, leicht", 3.5], ["Krafttraining, intensiv", 6],
  ["Schwimmen", 6], ["Rudergerät", 7], ["Crosstrainer", 5], ["HIIT", 8], ["Yoga", 2.5], ["Pilates", 3], ["Tanzen", 5], ["Fußball", 7],
  ["Tennis", 7.3], ["Badminton", 5.5], ["Klettern", 6.5], ["Skifahren", 5.3], ["Seilspringen", 11], ["Hausarbeit", 3.3], ["Gartenarbeit", 3.8],
];

const indexOf = (name: string) => SPORTS.findIndex(([label]) => label === name);

export function ActivityPage() {
  const { date, home, today } = useSlot();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"met" | "manual">("met");
  const [picked, setSport] = useState<number>();
  const [typed, setMinutes] = useState<number | null>();
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [kcal, setKcal] = useState<number>();
  const data = useLiveQuery(async () => {
    const last = await db.activities.orderBy("date").reverse().filter((a) => !a.fit && indexOf(a.name) >= 0).limit(60).toArray();
    return { weight: await latestWeight(), last: last.sort((a, b) => b.createdAt - a.createdAt) };
  });
  if (!data) return null;
  // Zuletzt eingetragene Sportarten stehen oben, die letzte ist mit ihrer Dauer schon ausgefüllt.
  const recent = [...new Set(data.last.map((a) => indexOf(a.name)))].slice(0, 5);
  const sport = picked ?? recent[0] ?? 0, weight = data.weight ?? 75;
  const minutes = typed === null ? undefined : typed ?? (mode === "met" ? data.last.find((a) => indexOf(a.name) === sport)?.minutes ?? 30 : undefined);
  const met = mode === "met";
  const value = met ? minutes && activityKcal(SPORTS[sport][1], weight, minutes) : kcal;
  const ok = !!value && value > 0 && value <= 10_000 && (minutes === undefined || minutes <= 1440);
  const save = async () => {
    const title = met ? SPORTS[sport][0] : name.trim() || "Sport";
    const id = newId();
    setSaving(true);
    try {
      await db.activities.add({ id, date, name: title, minutes, kcal: Math.round(value!), createdAt: Date.now() });
    } catch {
      setSaving(false);
      return notSaved();
    }
    undoable(`${title} eingetragen${date === today ? "" : `: ${relativeDay(date, today)}`}`, () => db.activities.delete(id));
    navigate(home, { replace: true });
  };
  return (
    <Page title="Sport eintragen" subtitle={relativeDay(date, today)} back={home}>
      <FitUpload weight={weight} today={today} />
      <Card className="grid gap-4">
        <Total kcal={value || undefined} />
        <Choice<"met" | "manual"> wide hideLabel label="Kalorien" value={mode} onChange={(m) => { setMode(m); setMinutes(undefined); }} options={[{ value: "met", label: "Schätzen" }, { value: "manual", label: "Selbst eingeben" }]} />
        {met ? (
          <Select label="Aktivität" value={String(sport)} onChange={(v) => { setSport(Number(v)); setMinutes(undefined); }} options={[...recent, ...SPORTS.keys()].filter((i, n, all) => all.indexOf(i) === n).map((i) => ({ value: String(i), label: SPORTS[i][0] }))} />
        ) : (
          <>
            <Field label="Bezeichnung" value={name} onChange={(e) => setName(e.target.value)} />
            <NumField label="Verbrannt" suffix="kcal" max={10_000} value={kcal} onValue={setKcal} />
          </>
        )}
        <NumField label={met ? "Dauer" : "Dauer, optional"} suffix="Minuten" max={1440} value={minutes} onValue={(n) => setMinutes(n ?? null)} />
        <Button className="h-12 text-base" disabled={!ok || saving} onClick={save}>Eintragen</Button>
      </Card>
      <div className="mt-3"><Hint>{met ? `${data.weight ? `Geschätzt für ${fmt(weight, 1)} kg` : "75 kg angenommen, noch kein Gewicht eingetragen"}, ohne Ruheverbrauch` : "Zum Beispiel die aktiven Kalorien aus der Fitness-App"}</Hint></div>
    </Page>
  );
}
