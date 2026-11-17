import { useState } from "react";
import { Info } from "lucide-react";
import { HOLD_META } from "@/lib/holds";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { NoMatchIcon } from "./BoulderMeta";

const TERMS: { term: string; text: string }[] = [
  { term: "Fb", text: "Fontainebleau-Skala, nach der die Grade angegeben sind (6A, 6A+, 6B …)." },
  { term: "Proj.", text: "Boulder ohne Grad. Sobald mindestens drei Logs einen Grad vorschlagen, gilt der mittlere Vorschlag." },
  { term: "Flash", text: "Im ersten Versuch geschafft." },
  { term: "Top", text: "Geschafft, aber nicht im ersten Versuch." },
  { term: "Projekt (Log)", text: "Probiert, aber noch nicht geschafft." },
  { term: "Max", text: "Maximalkraft: wenige, sehr harte Züge." },
  { term: "TOKT", text: "Technik-orientiertes Krafttraining." },
  { term: "Ausdauer", text: "Viele Züge am Stück." },
];

/** A small "Begriffe" link that explains the app's climbing vocabulary in a compact sheet. */
export default function GlossaryLink({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={
          className ?? "flex h-11 items-center gap-1.5 text-[15px] text-primary active:opacity-60"
        }
      >
        <Info className="h-4 w-4" />
        Begriffe
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Begriffe</DialogTitle>
            <DialogDescription>Was die Abkürzungen und Zeichen bedeuten.</DialogDescription>
          </DialogHeader>
          <dl className="ios-list text-[13px] leading-snug">
            {TERMS.map(({ term, text }) => (
              <div key={term} className="flex gap-3 px-4 py-2">
                <dt className="w-[5.75rem] shrink-0 font-semibold">{term}</dt>
                <dd className="min-w-0 text-muted-foreground">{text}</dd>
              </div>
            ))}
            <div className="flex gap-3 px-4 py-2">
              <dt className="flex w-[5.75rem] shrink-0 items-center gap-1.5 font-semibold">
                <NoMatchIcon /> Matchen
              </dt>
              <dd className="min-w-0 text-muted-foreground">
                Beide Hände am selben Griff. Die durchgestrichene Hand heißt: nicht erlaubt.
              </dd>
            </div>
            <div className="flex gap-3 px-4 py-2">
              <dt className="w-[5.75rem] shrink-0 font-semibold">Farben</dt>
              <dd className="min-w-0 text-muted-foreground">
                <span style={{ color: HOLD_META.start.color }}>Start</span>,{" "}
                <span style={{ color: HOLD_META.hold.color }}>Griff</span>,{" "}
                <span style={{ color: HOLD_META.foot.color }}>Tritt</span>,{" "}
                <span style={{ color: HOLD_META.top.color }}>Top</span>. Ein Griff in zwei Farben zählt für beide, etwa
                Start und Griff.
              </dd>
            </div>
            <div className="flex gap-3 px-4 py-2">
              <dt className="w-[5.75rem] shrink-0 font-semibold">Mond / Sonne</dt>
              <dd className="min-w-0 text-muted-foreground">
                Mond: Wand abgedunkelt, Nummern zeigen die Reihenfolge. Sonne: Foto hell, ohne Nummern.
              </dd>
            </div>
          </dl>
        </DialogContent>
      </Dialog>
    </>
  );
}
