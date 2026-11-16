import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { api } from "@/lib/api";
import { GRADES, errorMessage, formatDate } from "@/lib/holds";
import { Button } from "@/components/ui/button";
import { ErrorNote, GradeBadge, StyleTag } from "@/components/Legend";
import Spinner from "@/components/Spinner";

export default function Logbook() {
  const { data, isLoading, error } = useQuery({ queryKey: ["my-ascents"], queryFn: () => api.listMyAscents() });

  const stats = useMemo(() => {
    const sends = (data ?? []).filter((a) => a.style !== "project" && a.boulder);
    const unique = new Map(sends.filter((a) => a.boulder!.grade).map((a) => [a.boulder_id, a.boulder!.grade as string]));
    const perGrade = new Map<string, number>();
    unique.forEach((g) => perGrade.set(g, (perGrade.get(g) ?? 0) + 1));
    const grades = GRADES.filter((g) => perGrade.has(g));
    return {
      tops: unique.size,
      flashes: new Set(sends.filter((a) => a.style === "flash").map((a) => a.boulder_id)).size,
      hardest: grades[grades.length - 1] ?? "–",
      sessions: new Set((data ?? []).map((a) => a.climbed_at)).size,
      bars: grades.map((g) => ({ grade: g, count: perGrade.get(g)! })),
      max: Math.max(1, ...perGrade.values()),
    };
  }, [data]);

  const days = useMemo(() => {
    const groups = new Map<string, NonNullable<typeof data>>();
    data?.forEach((a) => groups.set(a.climbed_at, [...(groups.get(a.climbed_at) ?? []), a]));
    return [...groups.entries()];
  }, [data]);

  return (
    <>
      <h1 className="title-large">Logbuch</h1>

      {isLoading && <Spinner />}
      {error && (
        <div className="mt-5">
          <ErrorNote>{errorMessage(error)}</ErrorNote>
        </div>
      )}

      {data && (
        <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(
            [
              ["Getoppt", stats.tops],
              ["Flash", stats.flashes],
              ["Schwerster Grad", stats.hardest],
              ["Klettertage", stats.sessions],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="rounded-2xl bg-card px-4 py-3">
              <dt className="text-[13px] font-medium text-muted-foreground">{label}</dt>
              <dd className="rounded-font tabular mt-0.5 text-[28px] font-bold leading-tight">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {stats.bars.length > 0 && (
        <section className="mt-3 rounded-2xl bg-card p-4">
          <h2 className="text-[13px] font-medium text-muted-foreground">Getoppte Boulder nach Grad</h2>
          <ul className="mt-3 space-y-2">
            {stats.bars.map(({ grade, count }) => (
              <li key={grade} className="flex items-center gap-2 text-[15px]">
                <span className="rounded-font tabular w-9 shrink-0 font-semibold">{grade}</span>
                <span
                  className="h-2 rounded-full bg-primary"
                  style={{ width: `calc((100% - 5rem) * ${count / stats.max})`, minWidth: 8 }}
                />
                <span className="tabular text-muted-foreground">{count}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data && days.length === 0 && (
        <div className="mt-14 flex flex-col items-center px-6 text-center">
          <h2 className="text-[22px] font-bold">Noch keine Einträge</h2>
          <p className="mt-1 max-w-[18rem] text-[15px] text-muted-foreground">
            Öffne einen Boulder und tippe auf „Begehung loggen“.
          </p>
          <Button asChild className="mt-6">
            <Link to="/">Zu den Hallen</Link>
          </Button>
        </div>
      )}

      {days.map(([day, entries]) => (
        <section key={day} className="mt-7">
          <h2 className="section-label">{formatDate(day)}</h2>
          <ul className="ios-list mt-1.5" style={{ "--separator-inset": "4.65rem" } as React.CSSProperties}>
            {entries.map((a) => (
              <li key={a.id}>
                <Link
                  to={a.boulder ? `/boulder/${a.boulder.id}` : "#"}
                  className="flex min-h-[60px] items-center gap-3 px-4 py-2 active:bg-secondary"
                >
                  <GradeBadge grade={a.boulder ? (a.boulder.grade ?? "Proj.") : "?"} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[17px]">{a.boulder?.name ?? "Gelöschter Boulder"}</p>
                    {(a.attempts || a.notes) && (
                      <p className="truncate text-[13px] text-muted-foreground">
                        {[a.attempts && `${a.attempts} ${a.attempts === 1 ? "Versuch" : "Versuche"}`, a.notes]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    )}
                  </div>
                  <StyleTag style={a.style} />
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" strokeWidth={2.5} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
