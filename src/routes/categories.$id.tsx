import {
  createFileRoute,
  Link,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { ChevronLeft, Pencil, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { AppNav } from "@/client/components/AppNav";
import { AppShell } from "@/client/components/AppShell";
import { CategoryFields } from "@/client/components/CategoryFields";
import { ConfirmDialog } from "@/client/components/ConfirmDialog";
import { PageHeader } from "@/client/components/PageHeader";
import {
  PointsPicker,
  type PointValue,
} from "@/client/components/PointsPicker";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/client/components/ui/dialog";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { Switch } from "@/client/components/ui/switch";
import { Textarea } from "@/client/components/ui/textarea";
import { attempt } from "@/client/lib/errors";
import { panel } from "@/client/lib/styles";
import {
  addQuestion,
  deleteCategory,
  deleteQuestion,
  getCategory,
  setCategoryShared,
  updateCategory,
  updateQuestion,
} from "@/serverFunctions/categories";

export const Route = createFileRoute("/categories/$id")({
  loader: ({ params }) => getCategory({ data: { id: params.id } }),
  head: ({ loaderData }) => ({
    meta: [
      { title: `${loaderData?.category?.name ?? "Category"} · Quiz Board` },
    ],
  }),
  component: CategoryPage,
});

type Category = NonNullable<
  Awaited<ReturnType<typeof getCategory>>["category"]
>;
type Question = Category["questions"][number];

const backLink = (
  <Link
    to="/categories"
    className="inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
  >
    <ChevronLeft className="size-4" aria-hidden />
    Categories
  </Link>
);

function CategoryPage() {
  const { category, admin } = Route.useLoaderData();
  if (!category) {
    return (
      <AppShell nav={<AppNav />}>
        <PageHeader
          title="Category not found"
          description="It was deleted, or it isn't yours to edit."
          backLink={backLink}
        />
      </AppShell>
    );
  }
  return <CategoryEditor key={category.id} category={category} admin={admin} />;
}

function CategoryEditor({
  category,
  admin,
}: {
  category: Category;
  admin: boolean;
}) {
  const router = useRouter();
  const navigate = useNavigate();
  const [draft, setDraft] = useState({
    name: category.name,
    description: category.description,
    groupLabel: category.groupLabel,
  });
  const [saving, setSaving] = useState(false);
  const [shared, setShared] = useState(category.shared);

  return (
    <AppShell nav={<AppNav />}>
      <PageHeader
        title={category.name}
        description={category.description || undefined}
        backLink={backLink}
        actions={
          <>
            <Badge
              data-testid="playable-status"
              variant={category.playable ? "success" : "warning"}
            >
              {category.playable ? "Playable" : "Needs questions"}
            </Badge>
            <ConfirmDialog
              trigger={
                <Button variant="outline" size="sm">
                  <Trash2 />
                  Delete category
                </Button>
              }
              title={`Delete ${category.name}?`}
              description="Its questions are deleted too. Games already played keep theirs."
              confirmLabel="Delete"
              onConfirm={() =>
                attempt(async () => {
                  await deleteCategory({ data: { id: category.id } });
                  await navigate({ to: "/categories" });
                })
              }
            />
          </>
        }
      />

      <section className="space-y-3">
        <h2 className="text-base font-semibold tracking-tight">Details</h2>
        <form
          className={`${panel} space-y-4 px-5 py-4`}
          onSubmit={async (event) => {
            event.preventDefault();
            setSaving(true);
            await attempt(async () => {
              await updateCategory({ data: { id: category.id, ...draft } });
              await router.invalidate();
            });
            setSaving(false);
          }}
        >
          <CategoryFields value={draft} onChange={setDraft} idPrefix="edit" />
          <div className="flex flex-wrap items-center justify-between gap-3">
            {admin ? (
              <label className="flex items-center gap-2 text-sm">
                <Switch
                  checked={shared}
                  aria-label="Shared with all members"
                  onCheckedChange={async (next) => {
                    setShared(next);
                    const ok = await attempt(() =>
                      setCategoryShared({
                        data: { id: category.id, shared: next },
                      }),
                    );
                    if (!ok) setShared(!next);
                  }}
                />
                Shared with all members
              </label>
            ) : (
              <span />
            )}
            <Button type="submit" pending={saving}>
              Save
            </Button>
          </div>
        </form>
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold tracking-tight">Questions</h2>
        <AddQuestionForm categoryId={category.id} />
        {([200, 400, 600] as const).map((points) => {
          const list = category.questions.filter((q) => q.points === points);
          return (
            <div key={points} className="space-y-2">
              <div className="flex items-baseline justify-between text-sm">
                <h3 className="font-medium">{points} points</h3>
                <span
                  className={
                    list.length >= 2
                      ? "text-muted-foreground"
                      : "text-warning-foreground dark:text-warning"
                  }
                >
                  {list.length} of 2 needed
                </span>
              </div>
              {list.length > 0 ? (
                <ul className={`${panel} divide-y divide-border`}>
                  {list.map((question) => (
                    <QuestionRow key={question.id} question={question} />
                  ))}
                </ul>
              ) : null}
            </div>
          );
        })}
      </section>
    </AppShell>
  );
}

function QuestionForm({
  initial,
  submitLabel,
  onSubmit,
  testId,
  idPrefix,
  footer,
}: {
  initial: { text: string; answer: string; points: PointValue };
  submitLabel: string;
  onSubmit: (value: {
    text: string;
    answer: string;
    points: PointValue;
  }) => Promise<boolean>;
  testId?: string;
  idPrefix: string;
  footer?: ReactNode;
}) {
  const [value, setValue] = useState(initial);
  const [busy, setBusy] = useState(false);
  return (
    <form
      data-testid={testId}
      className="space-y-4"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        const ok = await onSubmit(value);
        setBusy(false);
        if (ok && testId) setValue({ ...initial, points: value.points });
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-text`}>Question</Label>
        <Textarea
          id={`${idPrefix}-text`}
          value={value.text}
          required
          maxLength={500}
          rows={2}
          onChange={(e) => setValue({ ...value, text: e.target.value })}
        />
      </div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <div className="flex-1 space-y-1.5">
          <Label htmlFor={`${idPrefix}-answer`}>Answer</Label>
          <Input
            id={`${idPrefix}-answer`}
            value={value.answer}
            required
            maxLength={300}
            onChange={(e) => setValue({ ...value, answer: e.target.value })}
          />
        </div>
        <PointsPicker
          value={value.points}
          onChange={(points) => setValue({ ...value, points })}
        />
      </div>
      <div className="flex justify-end gap-2">
        {footer}
        <Button type="submit" pending={busy}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

function AddQuestionForm({ categoryId }: { categoryId: string }) {
  const router = useRouter();
  return (
    <div className={`${panel} px-5 py-4`}>
      <QuestionForm
        testId="add-question"
        idPrefix="add"
        initial={{ text: "", answer: "", points: 200 }}
        submitLabel="Add question"
        onSubmit={(value) =>
          attempt(async () => {
            await addQuestion({ data: { categoryId, ...value } });
            await router.invalidate();
          })
        }
      />
    </div>
  );
}

function QuestionRow({ question }: { question: Question }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  return (
    <li
      data-testid="question-row"
      className="flex items-start gap-3 py-3 pr-2 pl-5"
    >
      <div className="min-w-0 flex-1">
        <p>{question.text}</p>
        <p className="text-sm text-muted-foreground">{question.answer}</p>
      </div>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Edit"
        className="text-muted-foreground"
        onClick={() => setEditing(true)}
      >
        <Pencil />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Delete"
        className="text-muted-foreground hover:text-destructive"
        onClick={() =>
          attempt(async () => {
            await deleteQuestion({ data: { id: question.id } });
            await router.invalidate();
          })
        }
      >
        <Trash2 />
      </Button>
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit question</DialogTitle>
          </DialogHeader>
          <QuestionForm
            idPrefix={`q-${question.id}`}
            initial={{
              text: question.text,
              answer: question.answer,
              points: question.points as PointValue,
            }}
            submitLabel="Save"
            footer={
              <DialogClose render={<Button variant="outline" type="button" />}>
                Cancel
              </DialogClose>
            }
            onSubmit={(value) =>
              attempt(async () => {
                await updateQuestion({ data: { id: question.id, ...value } });
                setEditing(false);
                await router.invalidate();
              })
            }
          />
        </DialogContent>
      </Dialog>
    </li>
  );
}
