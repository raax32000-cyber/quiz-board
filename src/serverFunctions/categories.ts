import { createServerFn } from "@tanstack/react-start";
import { ensureUserMiddleware } from "@every-app/sdk/tanstack-start";
import { z } from "zod";
import * as categories from "@/server/categories";
import { actorFor } from "@/server/users";

// Every function runs behind ensureUserMiddleware: `context.user` is the
// member the Gateway signed in, and each query checks what they may touch.
export const getCategories = createServerFn()
  .middleware([ensureUserMiddleware])
  .handler(async ({ context }) => {
    const actor = await actorFor(context.user);
    return {
      admin: actor.admin,
      categories: await categories.listCategories(actor),
    };
  });

// A page address may hold anything: an id that isn't one finds nothing.
const pageId = z.object({ id: z.string().max(100) }).strict();

export const getCategory = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => pageId.parse(data))
  .handler(async ({ data, context }) => {
    const actor = await actorFor(context.user);
    const found = categories.categoryIdInput.safeParse(data).success
      ? await categories.getCategory(actor, data.id)
      : null;
    return { admin: actor.admin, category: found };
  });

export const createCategory = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => categories.categoryFields.parse(data))
  .handler(async ({ data, context }) =>
    categories.createCategory(await actorFor(context.user), data),
  );

export const updateCategory = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => categories.updateCategoryInput.parse(data))
  .handler(async ({ data, context }) =>
    categories.updateCategory(await actorFor(context.user), data),
  );

export const deleteCategory = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => categories.categoryIdInput.parse(data))
  .handler(async ({ data, context }) =>
    categories.deleteCategory(await actorFor(context.user), data.id),
  );

export const setCategoryShared = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => categories.shareInput.parse(data))
  .handler(async ({ data, context }) =>
    categories.setShared(await actorFor(context.user), data),
  );

export const setCategoryHidden = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => categories.hideInput.parse(data))
  .handler(async ({ data, context }) =>
    categories.setHidden(await actorFor(context.user), data),
  );

export const addQuestion = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => categories.addQuestionInput.parse(data))
  .handler(async ({ data, context }) =>
    categories.addQuestion(await actorFor(context.user), data),
  );

export const updateQuestion = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => categories.updateQuestionInput.parse(data))
  .handler(async ({ data, context }) =>
    categories.updateQuestion(await actorFor(context.user), data),
  );

export const deleteQuestion = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => categories.questionIdInput.parse(data))
  .handler(async ({ data, context }) =>
    categories.deleteQuestion(await actorFor(context.user), data.id),
  );
