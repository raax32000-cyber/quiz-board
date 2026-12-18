import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronLeft, Minus, Plus, Trophy } from "lucide-react";
import { useEffect, useState } from "react";
import { AppNav } from "@/client/components/AppNav";
import { AppShell } from "@/client/components/AppShell";
import { ConfirmDialog } from "@/client/components/ConfirmDialog";
import { PageHeader } from "@/client/components/PageHeader";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/client/components/ui/dropdown-menu";
import { messageOf } from "@/client/lib/errors";
import { panel } from "@/client/lib/styles";
import {
  ADJUST_STEP,
  LIFELINE_NAMES,
  type Action,
  type GameState,
  type Lifeline,
} from "@/server/board";
import { getGame, playMove } from "@/serverFunctions/games";
import { toast } from "sonner";
import { cn } from "cn";

export const Route = createFileRoute("/games/$id")({
  loader: ({ params }) => getGame({ data: { id: params.id } }),
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.name ?? "Game"} · Quiz Board` }],
  }),
  component: GamePage,
});

type Game = NonNullable<Awaited<ReturnType<typeof getGame>>>;

const backLink = (
  <Link
    to="/"
    className="inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
  >
    <ChevronLeft className="size-4" aria-hidden />
    Games
  </Link>
);

function GamePage() {
  const loaded = Route.useLoaderData();
  if (!loaded) {
    return (
      <AppShell nav={<AppNav />}>
        <PageHeader
          title="Game not found"
          description="It was deleted, or it belongs to someone else."
          backLink={backLink}
        />
      </AppShell>
    );
  }
  return <Host key={loaded.id} initial={loaded} />;
}

function Host({ initial }: { initial: Game }) {
  const [game, setGame] = useState(initial);
  const [busy, setBusy] = useState(false);
  const { state } = game;
  const active = game.status === "active";

  async function move(action: Action) {
    if (busy) return;
    setBusy(true);
    try {
      setGame(await playMove({ data: { id: game.id, action } }));
    } catch (error) {
      toast.error(messageOf(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell nav={<AppNav />}>
      <PageHeader
        title={game.name}
        backLink={backLink}
        description={
          active ? `${state.teams[state.turn]?.name}'s turn` : undefined
        }
        actions={
          active ? (
            <ConfirmDialog
              trigger={<Button variant="outline">End game</Button>}
              title="End the game now?"
              description="The current scores become final."
              confirmLabel="End game"
              onConfirm={() => move({ type: "end" })}
            />
          ) : null
        }
      />

      {!active ? <Result winners={game.winners} /> : null}

      <Scoreboard state={state} active={active} move={move} />

      {active && state.open ? <OpenQuestion state={state} move={move} /> : null}

      <Board state={state} active={active} move={move} />
    </AppShell>
  );
}

function Result({ winners }: { winners: string[] }) {
  return (
    <div
      data-testid="result"
      className={`${panel} flex items-center gap-3 border-primary/30 bg-primary/5 px-5 py-4`}
    >
      <Trophy className="size-6 shrink-0 text-primary" aria-hidden />
      <p className="text-lg font-semibold">
        {winners.length === 1
          ? `${winners[0]} win`
          : `It's a tie: ${winners.join(" and ")}`}
      </p>
    </div>
  );
}

type Move = (action: Action) => Promise<void>;

function Scoreboard({
  state,
  active,
  move,
}: {
  state: GameState;
  active: boolean;
  move: Move;
}) {
  return (
    <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {state.teams.map((team, i) => {
        const turn = active && state.turn === i;
        const available = (kind: Lifeline) =>
          active && state.lifelines.includes(kind) && !team.used.includes(kind);
        const open = state.open;
        return (
          <div
            key={i}
            data-testid={`team-${i}`}
            data-turn={turn ? "true" : "false"}
            className={cn(
              panel,
              "space-y-3 px-4 py-3",
              turn && "border-primary ring-2 ring-primary/20",
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <p className="min-w-0 truncate font-medium">{team.name}</p>
              {turn ? <Badge>Turn</Badge> : null}
            </div>
            <div className="flex items-center justify-between gap-2">
              <span
                data-testid={`score-${i}`}
                className="text-3xl font-semibold tabular-nums"
              >
                {team.score}
              </span>
              {active ? (
                <div className="flex gap-1">
                  <Button
                    variant="outline"
                    size="icon-sm"
                    aria-label={`Take ${ADJUST_STEP} from ${team.name}`}
                    onClick={() =>
                      move({ type: "adjust", team: i, delta: -ADJUST_STEP })
                    }
                  >
                    <Minus />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon-sm"
                    aria-label={`Add ${ADJUST_STEP} to ${team.name}`}
                    onClick={() =>
                      move({ type: "adjust", team: i, delta: ADJUST_STEP })
                    }
                  >
                    <Plus />
                  </Button>
                </div>
              ) : null}
            </div>
            {active && (team.double || team.pitTarget !== null) ? (
              <div className="flex flex-wrap gap-1">
                {team.double ? (
                  <Badge variant="soft">×2 on next award</Badge>
                ) : null}
                {team.pitTarget !== null ? (
                  <Badge variant="soft">
                    Pit: {state.teams[team.pitTarget]?.name}
                  </Badge>
                ) : null}
              </div>
            ) : null}
            {active && state.lifelines.length > 0 ? (
              <div className="flex flex-wrap gap-1">
                {state.lifelines.map((kind) => {
                  const used = team.used.includes(kind);
                  const label = LIFELINE_NAMES[kind];
                  const style = cn("h-6 px-2 text-xs", used && "line-through");
                  if (kind === "pit") {
                    return (
                      <DropdownMenu key={kind}>
                        <DropdownMenuTrigger
                          disabled={!available("pit")}
                          render={
                            <Button
                              variant="outline"
                              size="xs"
                              className={style}
                            />
                          }
                        >
                          {label}
                        </DropdownMenuTrigger>
                        <DropdownMenuContent className="w-auto">
                          {state.teams.map((other, j) =>
                            j === i ? null : (
                              <DropdownMenuItem
                                key={j}
                                onClick={() =>
                                  move({ type: "pit", team: i, target: j })
                                }
                              >
                                Take from {other.name}
                              </DropdownMenuItem>
                            ),
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    );
                  }
                  const enabled =
                    available(kind) &&
                    (kind === "double" ||
                      (kind === "steal" && open !== null && !turn) ||
                      (kind === "extend" && open !== null && turn) ||
                      (kind === "switch" &&
                        open !== null &&
                        turn &&
                        !open.revealed));
                  return (
                    <Button
                      key={kind}
                      variant="outline"
                      size="xs"
                      className={style}
                      disabled={!enabled}
                      onClick={() => move({ type: kind, team: i })}
                    >
                      {label}
                    </Button>
                  );
                })}
              </div>
            ) : null}
          </div>
        );
      })}
    </section>
  );
}

function useSecondsLeft(endsAt: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

function OpenQuestion({ state, move }: { state: GameState; move: Move }) {
  const open = state.open!;
  const cell = state.cells[open.cell]!;
  const left = useSecondsLeft(open.endsAt);
  const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  return (
    <section
      data-testid="open-question"
      className={`${panel} space-y-5 px-5 py-5`}
    >
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="text-muted-foreground">
          {state.columns[cell.column]?.name} ·{" "}
          <span className="font-medium text-foreground">{cell.points}</span>
        </span>
        <span
          className={cn(
            "rounded-md px-2 py-0.5 font-mono text-lg tabular-nums",
            left === 0 ? "bg-destructive/10 text-destructive" : "bg-muted",
          )}
        >
          <span data-testid="countdown">{clock}</span>
          {left === 0 ? <span className="ml-2 text-sm">Time's up</span> : null}
        </span>
      </div>
      <p
        data-testid="question-text"
        className="text-xl font-medium text-balance"
      >
        {cell.question}
      </p>
      {open.revealed ? (
        <p
          data-testid="answer-text"
          className="rounded-lg bg-success/10 px-3 py-2 text-lg font-medium text-success"
        >
          {cell.answer}
        </p>
      ) : (
        <Button variant="secondary" onClick={() => move({ type: "reveal" })}>
          Show answer
        </Button>
      )}
      <div className="flex flex-wrap gap-2 border-t border-border pt-4">
        {state.teams.map((team, i) => (
          <Button key={i} onClick={() => move({ type: "award", team: i })}>
            Award to {team.name}
          </Button>
        ))}
        <Button
          variant="outline"
          onClick={() => move({ type: "award", team: null })}
        >
          No one
        </Button>
      </div>
    </section>
  );
}

function Board({
  state,
  active,
  move,
}: {
  state: GameState;
  active: boolean;
  move: Move;
}) {
  return (
    <section data-testid="board" className="grid grid-cols-6 gap-1.5 sm:gap-2">
      {state.columns.map((column, col) => (
        <div key={col} className="flex min-w-0 flex-col gap-1.5 sm:gap-2">
          <div
            className="flex h-12 items-center justify-center rounded-lg bg-muted px-1 text-center text-[0.65rem] leading-tight font-medium sm:text-xs"
            title={column.name}
          >
            <span className="line-clamp-3 break-words">{column.name}</span>
          </div>
          {state.cells
            .map((cell, index) => ({ cell, index }))
            .filter(({ cell }) => cell.column === col)
            .map(({ cell, index }) => (
              <button
                key={index}
                type="button"
                data-testid={`cell-${col}-${cell.row}`}
                disabled={!active || cell.used || state.open !== null}
                onClick={() => move({ type: "open", cell: index })}
                className={cn(
                  "h-12 rounded-lg border text-sm font-semibold tabular-nums transition-colors sm:h-14 sm:text-base",
                  cell.used
                    ? "border-border bg-transparent text-muted-foreground/50 line-through"
                    : "border-primary/30 bg-primary/10 text-primary enabled:hover:bg-primary/20 disabled:opacity-60",
                  state.open?.cell === index &&
                    "bg-primary text-primary-foreground opacity-100",
                )}
              >
                {cell.points}
              </button>
            ))}
        </div>
      ))}
    </section>
  );
}
