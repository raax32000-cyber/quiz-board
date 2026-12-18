import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ChevronLeft, Plus, X } from "lucide-react";
import { useState } from "react";
import { AppNav } from "@/client/components/AppNav";
import { AppShell } from "@/client/components/AppShell";
import { PageHeader } from "@/client/components/PageHeader";
import { Button } from "@/client/components/ui/button";
import { Checkbox } from "@/client/components/ui/checkbox";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { attempt } from "@/client/lib/errors";
import { panel } from "@/client/lib/styles";
import {
  COLUMNS,
  LIFELINE_NAMES,
  LIFELINES,
  TEAMS,
  TIMER,
  type Lifeline,
} from "@/server/board";
import { createGame, getSetupChoices } from "@/serverFunctions/games";

export const Route = createFileRoute("/games/new")({
  loader: () => getSetupChoices(),
  head: () => ({ meta: [{ title: "New game · Quiz Board" }] }),
  component: NewGamePage,
});

function NewGamePage() {
  const choices = Route.useLoaderData();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [teams, setTeams] = useState(["Team 1", "Team 2"]);
  const [seconds, setSeconds] = useState(String(TIMER.default));
  const [picked, setPicked] = useState<string[]>([]);
  const [lifelines, setLifelines] = useState<Lifeline[]>([...LIFELINES]);
  const [busy, setBusy] = useState(false);
  const timer = Number(seconds);
  const timerValid =
    Number.isInteger(timer) && timer >= TIMER.min && timer <= TIMER.max;

  function toggle(id: string, on: boolean) {
    setPicked((list) => (on ? [...list, id] : list.filter((x) => x !== id)));
  }

  return (
    <AppShell nav={<AppNav />}>
      <PageHeader
        title="New game"
        backLink={
          <Link
            to="/"
            className="inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ChevronLeft className="size-4" aria-hidden />
            Games
          </Link>
        }
      />
      <form
        className="space-y-8"
        onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          await attempt(async () => {
            const { id } = await createGame({
              data: {
                name,
                teams,
                categoryIds: picked,
                lifelines,
                timerSeconds: timer,
              },
            });
            await navigate({ to: "/games/$id", params: { id } });
          });
          setBusy(false);
        }}
      >
        <section
          className={`${panel} grid gap-4 px-5 py-4 sm:grid-cols-[1fr_auto]`}
        >
          <div className="space-y-1.5">
            <Label htmlFor="game-name">Game name</Label>
            <Input
              id="game-name"
              value={name}
              required
              maxLength={80}
              placeholder="Friday quiz"
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="game-seconds">Seconds per question</Label>
            <Input
              id="game-seconds"
              type="number"
              inputMode="numeric"
              min={TIMER.min}
              max={TIMER.max}
              step={1}
              required
              value={seconds}
              className="sm:w-40"
              aria-invalid={!timerValid || undefined}
              onChange={(e) => setSeconds(e.target.value)}
            />
            {!timerValid ? (
              <p className="text-xs text-destructive">
                {TIMER.min} to {TIMER.max} seconds
              </p>
            ) : null}
          </div>
        </section>

        <section className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="text-base font-semibold tracking-tight">Teams</h2>
            <span className="text-sm text-muted-foreground">
              {TEAMS.min} to {TEAMS.max}
            </span>
          </div>
          <div className={`${panel} space-y-2 px-5 py-4`}>
            {teams.map((team, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="w-6 text-sm text-muted-foreground tabular-nums">
                  {i + 1}
                </span>
                <Input
                  value={team}
                  required
                  maxLength={40}
                  aria-label={`Team ${i + 1} name`}
                  onChange={(e) =>
                    setTeams(
                      teams.map((t, j) => (j === i ? e.target.value : t)),
                    )
                  }
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove team ${i + 1}`}
                  disabled={teams.length <= TEAMS.min}
                  onClick={() => setTeams(teams.filter((_, j) => j !== i))}
                >
                  <X />
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={teams.length >= TEAMS.max}
              onClick={() => setTeams([...teams, `Team ${teams.length + 1}`])}
            >
              <Plus />
              Add team
            </Button>
          </div>
        </section>

        <section className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="text-base font-semibold tracking-tight">
              Categories
            </h2>
            <span
              className="text-sm text-muted-foreground tabular-nums"
              data-testid="picked-count"
            >
              {picked.length} of {COLUMNS} picked
            </span>
          </div>
          {choices.length < COLUMNS ? (
            <div className={`${panel} px-5 py-4 text-sm`}>
              <p>
                A game needs {COLUMNS} playable categories; {choices.length}{" "}
                {choices.length === 1 ? "is" : "are"} ready.{" "}
                <Link to="/categories" className="text-primary hover:underline">
                  Add questions to your categories
                </Link>
              </p>
            </div>
          ) : null}
          {choices.length > 0 ? (
            <div
              className={`${panel} grid gap-x-6 gap-y-1 px-5 py-4 sm:grid-cols-2`}
            >
              {choices.map((choice) => {
                const on = picked.includes(choice.id);
                return (
                  <label
                    key={choice.id}
                    className="flex items-center gap-3 py-1.5 text-sm has-disabled:opacity-50"
                  >
                    <Checkbox
                      checked={on}
                      aria-label={choice.name}
                      disabled={!on && picked.length >= COLUMNS}
                      onCheckedChange={(next) => toggle(choice.id, next)}
                    />
                    <span className="min-w-0 flex-1 truncate">
                      {choice.name}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {choice.own ? choice.groupLabel : "Shared"}
                    </span>
                  </label>
                );
              })}
            </div>
          ) : null}
        </section>

        <section className="space-y-3">
          <h2 className="text-base font-semibold tracking-tight">Lifelines</h2>
          <div
            className={`${panel} grid gap-x-6 gap-y-1 px-5 py-4 sm:grid-cols-2`}
          >
            {LIFELINES.map((lifeline) => (
              <label
                key={lifeline}
                className="flex items-center gap-3 py-1.5 text-sm"
              >
                <Checkbox
                  checked={lifelines.includes(lifeline)}
                  aria-label={LIFELINE_NAMES[lifeline]}
                  onCheckedChange={(next) =>
                    setLifelines((list) =>
                      next
                        ? [...list, lifeline]
                        : list.filter((l) => l !== lifeline),
                    )
                  }
                />
                <span className="font-medium">{LIFELINE_NAMES[lifeline]}</span>
                <span className="text-muted-foreground">
                  {LIFELINE_HINTS[lifeline]}
                </span>
              </label>
            ))}
          </div>
        </section>

        <div className="flex justify-end">
          <Button
            type="submit"
            size="lg"
            pending={busy}
            disabled={picked.length !== COLUMNS || !timerValid}
          >
            Start game
          </Button>
        </div>
      </form>
    </AppShell>
  );
}

const LIFELINE_HINTS: Record<Lifeline, string> = {
  double: "next award ×2",
  switch: "swap the open question",
  extend: "+30 seconds",
  steal: "take another team's question",
  pit: "a team loses what this one scores",
};
