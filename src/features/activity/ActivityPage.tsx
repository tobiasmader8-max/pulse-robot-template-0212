import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Card, Choice, Field, Hint, NumField, Page } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { useSlot } from "@/features/add/AddPage";
import { db, latestWeight, newId } from "@/lib/db";
import { FitUpload } from "./FitUpload";
import { activityKcal, fmt } from "@/lib/nutrition";

/** Gerundete MET-Werte nach dem Compendium of Physical Activities. */
const SPORTS: [string, number][] = [
  ["Spazieren", 3], ["Zügig gehen", 4.3], ["Wandern", 6], ["Joggen, 8 km/h", 8.3], ["Laufen, 10 km/h", 9.8], ["Laufen, 12 km/h", 11.8],
  ["Radfahren, gemütlich", 5.8], ["Radfahren, zügig", 8], ["Ergometer", 7], ["Krafttraining, leicht", 3.5], ["Krafttraining, intensiv", 6],
  ["Schwimmen", 6], ["Rudergerät", 7], ["Crosstrainer", 5], ["HIIT", 8], ["Yoga", 2.5], ["Pilates", 3], ["Tanzen", 5], ["Fußball", 7],
  ["Tennis", 7.3], ["Badminton", 5.5], ["Klettern", 6.5], ["Skifahren", 5.3], ["Seilspringen", 11], ["Hausarbeit", 3.3], ["Gartenarbeit", 3.8],
];

export function ActivityPage() {
  const { date, home, today } = useSlot();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"met" | "manual">("met");
  const [sport, setSport] = useState(0);
  const [minutes, setMinutes] = useState<number | undefined>(30);
  const [name, setName] = useState("");
  const [kcal, setKcal] = useState<number>();
  const weight = useLiveQuery(latestWeight) ?? 75;
  const met = mode === "met";
  const value = met ? minutes && activityKcal(SPORTS[sport][1], weight, minutes) : kcal;
  const ok = !!value && value > 0 && value <= 10_000 && (minutes === undefined || minutes <= 1440);
  const save = async () => {
    const title = met ? SPORTS[sport][0] : name.trim() || "Sport";
    await db.activities.add({ id: newId(), date, name: title, minutes, kcal: Math.round(value!), createdAt: Date.now() });
    toast(`${title} eingetragen`);
    navigate(home);
  };
  return (
    <Page title="Sport eintragen" back={home}>
      <FitUpload weight={weight} today={today} />
      <Card className="grid gap-4">
        <p className="text-5xl font-semibold leading-none">{value ? fmt(value) : "–"}<span className="ml-2 text-base font-normal text-muted-foreground">kcal</span></p>
        <Choice<"met" | "manual"> label="Kalorien" value={mode} onChange={(m) => { setMode(m); setMinutes(m === "met" ? 30 : undefined); }} options={[{ value: "met", label: "Schätzen" }, { value: "manual", label: "Selbst eingeben" }]} />
        {met ? (
          <label className="block"><span className="mb-1 block text-sm text-muted-foreground">Aktivität</span>
            <select value={sport} onChange={(e) => setSport(Number(e.target.value))} className="h-12 w-full rounded-lg border border-input bg-card px-3 text-base">
              {SPORTS.map(([n], i) => <option key={n} value={i}>{n}</option>)}
            </select>
          </label>
        ) : (
          <>
            <Field label="Bezeichnung" value={name} onChange={(e) => setName(e.target.value)} />
            <NumField label="Verbrannt" suffix="kcal" value={kcal} onValue={setKcal} />
          </>
        )}
        <NumField label={met ? "Dauer" : "Dauer, optional"} suffix="Minuten" value={minutes} onValue={setMinutes} />
        <Button className="h-12 text-base" disabled={!ok} onClick={save}>Eintragen</Button>
      </Card>
      <div className="mt-4"><Hint>{met ? `Geschätzt für ${fmt(weight, 1)} kg, ohne Ruheverbrauch` : "Zum Beispiel die aktiven Kalorien aus der Fitness-App"}</Hint></div>
    </Page>
  );
}
