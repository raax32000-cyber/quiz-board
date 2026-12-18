import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { Plus, Trash2 } from "lucide-react";
import { AppNav } from "@/client/components/AppNav";
import { AppShell } from "@/client/components/AppShell";
import { ConfirmDialog } from "@/client/components/ConfirmDialog";
import { PageHeader } from "@/client/components/PageHeader";
import { Badge } from "@/client/components/ui/badge";
import { Button, buttonVariants } from "@/client/components/ui/button";
import { attempt } from "@/client/lib/errors";
import { resultLine } from "@/client/lib/result";
import { panel } from "@/client/lib/styles";
import { deleteGame, getGames } from "@/serverFunctions/games";

export const Route = createFileRoute("/")({
  loader: () => getGames(),
  head: () => ({ meta: [{ title: "Games · Quiz Board" }] }),
  component: GamesPage,
});

const dateFormat = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeStyle: "short",
});

function GamesPage() {
  const games = Route.useLoaderData();
  const router = useRouter();

  return (
    <AppShell nav={<AppNav />}>
      <PageHeader
        title="Games"
        actions={
          <Link to="/games/new" className={buttonVariants()}>
            <Plus />
            New game
          </Link>
        }
      />
      {games.length === 0 ? (
        <div className={`${panel} px-5 py-8 text-center`}>
          <p className="font-medium">No games yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Set one up and it will appear here.
          </p>
        </div>
      ) : (
        <ul className={`${panel} divide-y divide-border`}>
          {games.map((game) => {
            const finished = game.status === "finished";
            return (
              <li
                key={game.id}
                data-testid="game-row"
                className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{game.name}</span>
                    <Badge variant={finished ? "secondary" : "info"}>
                      {finished ? "Finished" : "In progress"}
                    </Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {game.state.teams.map((team, i) => (
                      <span key={i}>
                        {i > 0 ? " · " : ""}
                        {team.name}{" "}
                        <span className="font-medium text-foreground tabular-nums">
                          {team.score}
                        </span>
                      </span>
                    ))}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {dateFormat.format(new Date(game.createdAt))}
                    {finished ? <> · {resultLine(game.winners)}</> : null}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Link
                    to="/games/$id"
                    params={{ id: game.id }}
                    className={buttonVariants({
                      variant: "outline",
                      size: "sm",
                    })}
                  >
                    {finished ? "View" : "Resume"}
                  </Link>
                  <ConfirmDialog
                    trigger={
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Delete ${game.name}`}
                        className="text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 />
                      </Button>
                    }
                    title={`Delete ${game.name}?`}
                    description="Its questions become available for new boards again."
                    confirmLabel="Delete"
                    onConfirm={() =>
                      attempt(async () => {
                        await deleteGame({ data: { id: game.id } });
                        await router.invalidate();
                      })
                    }
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </AppShell>
  );
}
