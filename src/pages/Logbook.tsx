import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { GRADES, STYLE_LABEL, errorMessage, formatDate, gradeIndex } from "@/lib/holds";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { GradeBadge } from "@/components/Legend";
import Spinner from "@/components/Spinner";

export default function Logbook() {
  const { data, isLoading, error } = useQuery({ queryKey: ["my-ascents"], queryFn: () => api.listMyAscents() });

  const stats = useMemo(() => {
    const sends = (data ?? []).filter((a) => a.style !== "project" && a.boulder);
    const unique = new Map(sends.map((a) => [a.boulder_id, a.boulder!.grade]));
    const perGrade = new Map<string, number>();
    unique.forEach((g) => perGrade.set(g, (perGrade.get(g) ?? 0) + 1));
    const grades = GRADES.filter((g) => perGrade.has(g));
    return {
      tops: unique.size,
      flashes: new Set(sends.filter((a) => a.style === "flash").map((a) => a.boulder_id)).size,
      hardest: grades[grades.length - 1] ?? "–",
      sessions: new Set((data ?? []).map((a) => a.climbed_at)).size,
      bars: grades.map((g) => ({ grade: g, count: perGrade.get(g)! })).sort((a, b) => gradeIndex(a.grade) - gradeIndex(b.grade)),
      max: Math.max(1, ...perGrade.values()),
    };
  }, [data]);

  const days = useMemo(() => {
    const groups = new Map<string, NonNullable<typeof data>>();
    data?.forEach((a) => groups.set(a.climbed_at, [...(groups.get(a.climbed_at) ?? []), a]));
    return [...groups.entries()];
  }, [data]);

  if (isLoading) return <Spinner />;
  if (error) return <p className="text-sm text-red-300">{errorMessage(error)}</p>;

  return (
    <>
      <h1 className="text-2xl font-bold">Mein Logbuch</h1>

      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Boulder getoppt", stats.tops],
          ["davon Flash", stats.flashes],
          ["Schwerster Grad", stats.hardest],
          ["Klettertage", stats.sessions],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border bg-card p-3">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="tabular mt-1 text-2xl font-bold">{value}</dd>
          </div>
        ))}
      </dl>

      {stats.bars.length > 0 && (
        <section className="mt-6 rounded-xl border bg-card p-4">
          <h2 className="text-sm font-semibold">Getoppte Boulder nach Grad</h2>
          <ul className="mt-3 space-y-1.5">
            {stats.bars.map(({ grade, count }) => (
              <li key={grade} className="flex items-center gap-2 text-sm">
                <span className="tabular w-9 shrink-0 text-muted-foreground">{grade}</span>
                <span className="h-4 rounded-sm bg-primary" style={{ width: `calc((100% - 5rem) * ${count / stats.max})`, minWidth: 4 }} />
                <span className="tabular">{count}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {days.length === 0 && (
        <div className="mt-8 rounded-xl border border-dashed px-6 py-12 text-center">
          <h2 className="font-semibold">Dein Logbuch ist noch leer</h2>
          <p className="mx-auto mt-1 max-w-xs text-sm text-muted-foreground">
            Öffne einen Boulder und tippe auf „Begehung loggen“.
          </p>
          <Button asChild className="mt-5">
            <Link to="/">Zu den Wänden</Link>
          </Button>
        </div>
      )}

      {days.map(([day, entries]) => (
        <section key={day} className="mt-6">
          <h2 className="text-sm font-semibold text-muted-foreground">{formatDate(day)}</h2>
          <ul className="mt-2 divide-y rounded-xl border bg-card">
            {entries.map((a) => (
              <li key={a.id}>
                <Link
                  to={a.boulder ? `/boulder/${a.boulder.id}` : "#"}
                  className="flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-accent"
                >
                  <GradeBadge grade={a.boulder?.grade ?? "?"} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{a.boulder?.name ?? "Gelöschter Boulder"}</p>
                    {(a.attempts || a.notes) && (
                      <p className="truncate text-xs text-muted-foreground">
                        {[a.attempts && `${a.attempts} ${a.attempts === 1 ? "Versuch" : "Versuche"}`, a.notes]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    )}
                  </div>
                  <span
                    className={cn(
                      "shrink-0 rounded px-1.5 py-0.5 text-xs font-medium",
                      a.style === "flash" && "bg-yellow-400/15 text-yellow-300",
                      a.style === "top" && "bg-green-500/15 text-green-400",
                      a.style === "project" && "bg-secondary text-muted-foreground",
                    )}
                  >
                    {STYLE_LABEL[a.style]}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
