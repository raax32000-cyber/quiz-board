import { and, asc, eq, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { categories, hiddenCategories, questions, users } from "@/db/schema";
import type { Actor } from "@/server/users";

export const POINTS = [200, 400, 600] as const;
export type Points = (typeof POINTS)[number];
/** Questions a category needs at each value before it can go on a board. */
export const PER_VALUE = 2;

const id = z.string().uuid();
const pointsSchema = z.union([z.literal(200), z.literal(400), z.literal(600)]);

export const categoryFields = z
  .object({
    name: z.string().trim().min(1, "Give the category a name").max(80),
    description: z.string().trim().max(200),
    groupLabel: z.string().trim().max(60),
  })
  .strict();
export const updateCategoryInput = categoryFields.extend({ id }).strict();
export const categoryIdInput = z.object({ id }).strict();
export const shareInput = z.object({ id, shared: z.boolean() }).strict();
export const hideInput = z.object({ id, hidden: z.boolean() }).strict();
export const questionFields = z
  .object({
    text: z.string().trim().min(1, "Write the question").max(500),
    answer: z.string().trim().min(1, "Write the answer").max(300),
    points: pointsSchema,
  })
  .strict();
export const addQuestionInput = questionFields
  .extend({ categoryId: id })
  .strict();
export const updateQuestionInput = questionFields.extend({ id }).strict();
export const questionIdInput = z.object({ id }).strict();

export class NotFoundError extends Error {
  constructor(message = "Not found") {
    super(message);
  }
}

export interface CategorySummary {
  id: string;
  name: string;
  description: string;
  groupLabel: string;
  shared: boolean;
  own: boolean;
  canEdit: boolean;
  hidden: boolean;
  ownerEmail: string | null;
  counts: Record<Points, number>;
  playable: boolean;
}

function isPlayable(counts: Record<Points, number>): boolean {
  return POINTS.every((p) => counts[p] >= PER_VALUE);
}

/** May this person change the category: its owner, or an admin when it is shared. */
function canEdit(actor: Actor, row: { ownerId: string; shared: boolean }) {
  return row.ownerId === actor.id || (actor.admin && row.shared);
}

/** The person's own categories, then those shared by others. */
export async function listCategories(actor: Actor): Promise<CategorySummary[]> {
  const rows = await db
    .select({
      id: categories.id,
      ownerId: categories.ownerId,
      name: categories.name,
      description: categories.description,
      groupLabel: categories.groupLabel,
      shared: categories.shared,
      ownerEmail: users.email,
      hidden: sql<
        number | null
      >`(select 1 from ${hiddenCategories} h where h.category_id = ${categories.id} and h.user_id = ${actor.id})`,
    })
    .from(categories)
    .leftJoin(users, eq(users.id, categories.ownerId))
    .where(or(eq(categories.ownerId, actor.id), eq(categories.shared, true)))
    .orderBy(asc(categories.groupLabel), asc(categories.name));
  const counts = rows.length
    ? await db
        .select({
          categoryId: questions.categoryId,
          points: questions.points,
          n: sql<number>`count(*)`,
        })
        .from(questions)
        .where(
          inArray(
            questions.categoryId,
            rows.map((r) => r.id),
          ),
        )
        .groupBy(questions.categoryId, questions.points)
    : [];
  return rows
    .map((row) => {
      const c: Record<Points, number> = { 200: 0, 400: 0, 600: 0 };
      for (const count of counts) {
        if (count.categoryId === row.id && count.points in c)
          c[count.points as Points] = Number(count.n);
      }
      const own = row.ownerId === actor.id;
      return {
        id: row.id,
        name: row.name,
        description: row.description,
        groupLabel: row.groupLabel,
        shared: row.shared,
        own,
        canEdit: canEdit(actor, row),
        hidden: !own && Boolean(row.hidden),
        ownerEmail: own ? null : (row.ownerEmail ?? null),
        counts: c,
        playable: isPlayable(c),
      };
    })
    .sort((a, b) => Number(b.own) - Number(a.own));
}

/** The categories a person may put on a new board. */
export async function pickableCategories(actor: Actor) {
  return (await listCategories(actor)).filter((c) => c.playable && !c.hidden);
}

async function editableRow(actor: Actor, categoryId: string) {
  const [row] = await db
    .select()
    .from(categories)
    .where(eq(categories.id, categoryId));
  if (!row || !canEdit(actor, row))
    throw new NotFoundError("Category not found");
  return row;
}

export interface QuestionRow {
  id: string;
  text: string;
  answer: string;
  points: number;
}

/** One category with its questions, for someone who may edit it. */
export async function getCategory(actor: Actor, categoryId: string) {
  let row;
  try {
    row = await editableRow(actor, categoryId);
  } catch (error) {
    if (error instanceof NotFoundError) return null;
    throw error;
  }
  const list: QuestionRow[] = await db
    .select({
      id: questions.id,
      text: questions.text,
      answer: questions.answer,
      points: questions.points,
    })
    .from(questions)
    .where(eq(questions.categoryId, row.id))
    .orderBy(
      asc(questions.points),
      asc(questions.createdAt),
      asc(questions.id),
    );
  const counts: Record<Points, number> = { 200: 0, 400: 0, 600: 0 };
  for (const q of list) if (q.points in counts) counts[q.points as Points] += 1;
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    groupLabel: row.groupLabel,
    shared: row.shared,
    own: row.ownerId === actor.id,
    counts,
    playable: isPlayable(counts),
    questions: list,
  };
}

export async function createCategory(
  actor: Actor,
  input: z.infer<typeof categoryFields>,
) {
  const [row] = await db
    .insert(categories)
    .values({ id: crypto.randomUUID(), ownerId: actor.id, ...input })
    .returning({ id: categories.id });
  return row!;
}

export async function updateCategory(
  actor: Actor,
  { id: categoryId, ...fields }: z.infer<typeof updateCategoryInput>,
) {
  const row = await editableRow(actor, categoryId);
  await db
    .update(categories)
    .set({ ...fields, updatedAt: Date.now() })
    .where(eq(categories.id, row.id));
  return { id: row.id };
}

export async function deleteCategory(actor: Actor, categoryId: string) {
  const row = await editableRow(actor, categoryId);
  // Boards keep their own copies of the questions.
  await db.batch([
    db.delete(questions).where(eq(questions.categoryId, row.id)),
    db.delete(hiddenCategories).where(eq(hiddenCategories.categoryId, row.id)),
    db.delete(categories).where(eq(categories.id, row.id)),
  ]);
  return { id: row.id };
}

export async function setShared(
  actor: Actor,
  { id: categoryId, shared }: z.infer<typeof shareInput>,
) {
  if (!actor.admin) throw new Error("Only an admin can share categories");
  const [row] = await db
    .select({
      id: categories.id,
      ownerId: categories.ownerId,
      shared: categories.shared,
    })
    .from(categories)
    .where(eq(categories.id, categoryId));
  if (!row || !canEdit(actor, row))
    throw new NotFoundError("Category not found");
  await db
    .update(categories)
    .set({ shared, updatedAt: Date.now() })
    .where(eq(categories.id, row.id));
  return { id: row.id, shared };
}

export async function setHidden(
  actor: Actor,
  { id: categoryId, hidden }: z.infer<typeof hideInput>,
) {
  const [row] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(and(eq(categories.id, categoryId), eq(categories.shared, true)));
  if (!row) throw new NotFoundError("Category not found");
  if (hidden) {
    await db
      .insert(hiddenCategories)
      .values({ userId: actor.id, categoryId: row.id })
      .onConflictDoNothing();
  } else {
    await db
      .delete(hiddenCategories)
      .where(
        and(
          eq(hiddenCategories.userId, actor.id),
          eq(hiddenCategories.categoryId, row.id),
        ),
      );
  }
  return { id: row.id, hidden };
}

export async function addQuestion(
  actor: Actor,
  { categoryId, ...fields }: z.infer<typeof addQuestionInput>,
) {
  const row = await editableRow(actor, categoryId);
  const [question] = await db
    .insert(questions)
    .values({ id: crypto.randomUUID(), categoryId: row.id, ...fields })
    .returning({ id: questions.id });
  return question!;
}

async function editableQuestion(actor: Actor, questionId: string) {
  const [question] = await db
    .select({ id: questions.id, categoryId: questions.categoryId })
    .from(questions)
    .where(eq(questions.id, questionId));
  if (!question) throw new NotFoundError("Question not found");
  await editableRow(actor, question.categoryId);
  return question;
}

export async function updateQuestion(
  actor: Actor,
  { id: questionId, ...fields }: z.infer<typeof updateQuestionInput>,
) {
  const question = await editableQuestion(actor, questionId);
  await db.update(questions).set(fields).where(eq(questions.id, question.id));
  return { id: question.id };
}

export async function deleteQuestion(actor: Actor, questionId: string) {
  const question = await editableQuestion(actor, questionId);
  await db.delete(questions).where(eq(questions.id, question.id));
  return { id: question.id };
}
