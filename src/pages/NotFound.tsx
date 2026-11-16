import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-2 px-6 text-center">
      <h1 className="text-[22px] font-bold">Seite nicht gefunden</h1>
      <p className="text-[15px] text-muted-foreground">Diese Adresse gibt es nicht (mehr).</p>
      <Button asChild className="mt-4">
        <Link to="/">Zu den Wänden</Link>
      </Button>
    </div>
  );
}
