import { Choice, Hint, NumField } from "@/components/kit";
import { bmi, type Goal, type Profile, type Sex } from "@/lib/nutrition";

export type Draft = Partial<Profile> & Pick<Profile, "sex" | "activity" | "goal" | "pace">;
type Props = { value: Draft; onChange: (p: Partial<Draft>) => void };

export function PersonFields({ value, onChange, weight, onWeight }: Props & { weight?: number; onWeight?: (n?: number) => void }) {
  return (
    <div className="grid gap-4">
      <Choice<Sex> label="Grundlage für die Formel" value={value.sex} onChange={(sex) => onChange({ sex })}
        options={[{ value: "f", label: "Weiblich" }, { value: "m", label: "Männlich" }, { value: "x", label: "Mittelwert" }]} />
      <NumField label="Geburtsjahr" inputMode="numeric" placeholder="1990" value={value.birthYear} onValue={(birthYear) => onChange({ birthYear })} />
      <NumField label="Größe" suffix="cm" value={value.height} onValue={(height) => onChange({ height })} />
      {onWeight && <NumField label="Aktuelles Gewicht" suffix="kg" value={weight} onValue={onWeight} />}
    </div>
  );
}

export function GoalFields({ value, onChange }: Props) {
  const low = value.goalWeight && value.height && bmi(value.goalWeight, value.height) < 18.5;
  return (
    <div className="grid gap-4">
      <Choice stacked label="Dein Alltag, ohne Sport" value={value.activity} onChange={(activity) => onChange({ activity })}
        options={[
          { value: 1.2, label: "Kaum Bewegung", hint: "Fast nur sitzen oder liegen" },
          { value: 1.4, label: "Überwiegend sitzend", hint: "Büro, kurze Wege" },
          { value: 1.6, label: "Viel auf den Beinen", hint: "Verkauf, Haushalt, Unterricht" },
          { value: 1.8, label: "Körperliche Arbeit", hint: "Pflege, Handwerk, Bau" },
        ]} />
      <Choice<Goal> label="Ziel" value={value.goal} onChange={(goal) => onChange({ goal })}
        options={[{ value: "lose", label: "Abnehmen" }, { value: "maintain", label: "Halten" }, { value: "gain", label: "Zunehmen" }]} />
      {value.goal !== "maintain" && (
        <>
          <NumField label="Zielgewicht" suffix="kg" value={value.goalWeight} onValue={(goalWeight) => onChange({ goalWeight })} />
          {low && <Hint tone="warn">Dieses Zielgewicht liegt unter einem BMI von 18,5 und gilt damit als Untergewicht. Sprich das bitte vorher ärztlich ab.</Hint>}
          <Choice label="Tempo pro Woche" value={value.pace} onChange={(pace) => onChange({ pace })}
            options={[{ value: 0.25, label: "0,25 kg" }, { value: 0.5, label: "0,5 kg" }, { value: 0.75, label: "0,75 kg" }]} />
        </>
      )}
    </div>
  );
}
