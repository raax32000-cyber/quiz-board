import {
  createFileRoute,
  Link,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { ChevronRight, Plus } from "lucide-react";
import { useState } from "react";
import { AppNav } from "@/client/components/AppNav";
import { AppShell } from "@/client/components/AppShell";
import {
  CategoryFields,
  type CategoryDraft,
} from "@/client/components/CategoryFields";
import { PageHeader } from "@/client/components/PageHeader";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/client/components/ui/dialog";
import { Switch } from "@/client/components/ui/switch";
import { attempt } from "@/client/lib/errors";
import { panel } from "@/client/lib/styles";
import {
  createCategory,
  getCategories,
  setCategoryHidden,
} from "@/serverFunctions/categories";

export const Route = createFileRoute("/categories/")({
  loader: () => getCategories(),
  head: () => ({ meta: [{ title: "Categories · Quiz Board" }] }),
  component: CategoriesPage,
});

type Category = Awaited<ReturnType<typeof getCategories>>["categories"][number];

function CategoriesPage() {
  const { categories } = Route.useLoaderData();
  const mine = categories.filter((c) => c.own);
  const others = categories.filter((c) => !c.own);

  return (
    <AppShell nav={<AppNav />}>
      <PageHeader title="Categories" actions={<NewCategoryButton />} />

      <section className="space-y-3">
        <h2 className="text-base font-semibold tracking-tight">Yours</h2>
        {mine.length === 0 ? (
          <div className={`${panel} px-5 py-8 text-center`}>
            <p className="font-medium">No categories yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              A category needs 2 questions at each of 200, 400 and 600 points
              before it can go on a board.
            </p>
          </div>
        ) : (
          <ul className={`${panel} divide-y divide-border`}>
            {mine.map((category) => (
              <CategoryRow key={category.id} category={category} />
            ))}
          </ul>
        )}
      </section>

      {others.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-base font-semibold tracking-tight">
            Shared with everyone
          </h2>
          <ul className={`${panel} divide-y divide-border`}>
            {others.map((category) => (
              <SharedRow key={category.id} category={category} />
            ))}
          </ul>
        </section>
      ) : null}
    </AppShell>
  );
}

function Counts({ category }: { category: Category }) {
  return (
    <span className="tabular-nums">
      {([200, 400, 600] as const)
        .map((p) => `${p}: ${category.counts[p]}`)
        .join(" · ")}
    </span>
  );
}

function CategoryRow({ category }: { category: Category }) {
  return (
    <li data-testid="category-row">
      <Link
        to="/categories/$id"
        params={{ id: category.id }}
        className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-muted/50"
      >
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{category.name}</span>
            {category.groupLabel ? (
              <Badge variant="outline">{category.groupLabel}</Badge>
            ) : null}
            <Badge variant={category.playable ? "success" : "warning"}>
              {category.playable ? "Playable" : "Needs questions"}
            </Badge>
            {category.shared ? <Badge variant="soft">Shared</Badge> : null}
          </div>
          <p className="text-sm text-muted-foreground">
            <Counts category={category} />
          </p>
        </div>
        <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
      </Link>
    </li>
  );
}

function SharedRow({ category }: { category: Category }) {
  const router = useRouter();
  const [offered, setOffered] = useState(!category.hidden);
  return (
    <li data-testid="shared-row" className="flex items-center gap-3 px-5 py-3">
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          {category.canEdit ? (
            <Link
              to="/categories/$id"
              params={{ id: category.id }}
              className="font-medium hover:underline"
            >
              {category.name}
            </Link>
          ) : (
            <span className="font-medium">{category.name}</span>
          )}
          {category.groupLabel ? (
            <Badge variant="outline">{category.groupLabel}</Badge>
          ) : null}
          {!category.playable ? (
            <Badge variant="warning">Needs questions</Badge>
          ) : null}
        </div>
        <p className="text-sm text-muted-foreground">
          {category.description || category.ownerEmail}
        </p>
      </div>
      <label className="flex shrink-0 items-center gap-2 text-sm text-muted-foreground">
        Offer in setup
        <Switch
          checked={offered}
          aria-label={`Offer ${category.name} in setup`}
          onCheckedChange={async (next) => {
            setOffered(next);
            const ok = await attempt(() =>
              setCategoryHidden({ data: { id: category.id, hidden: !next } }),
            );
            if (!ok) setOffered(!next);
            else await router.invalidate();
          }}
        />
      </label>
    </li>
  );
}

const EMPTY: CategoryDraft = { name: "", description: "", groupLabel: "" };

function NewCategoryButton() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setDraft(EMPTY);
      }}
    >
      <DialogTrigger render={<Button />}>
        <Plus />
        New category
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <form
          className="space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            setBusy(true);
            await attempt(async () => {
              const { id } = await createCategory({ data: draft });
              setOpen(false);
              setDraft(EMPTY);
              await navigate({ to: "/categories/$id", params: { id } });
            });
            setBusy(false);
          }}
        >
          <DialogHeader>
            <DialogTitle>New category</DialogTitle>
          </DialogHeader>
          <CategoryFields value={draft} onChange={setDraft} idPrefix="new" />
          <DialogFooter>
            <DialogClose render={<Button variant="outline" type="button" />}>
              Cancel
            </DialogClose>
            <Button type="submit" pending={busy}>
              Create
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
