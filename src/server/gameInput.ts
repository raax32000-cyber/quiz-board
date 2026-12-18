import { z } from "zod";
import { COLUMNS, LIFELINES, TEAMS, TIMER } from "@/server/board";

export const createGameInput = z
  .object({
    name: z.string().trim().min(1, "Give the game a name").max(80),
    teams: z
      .array(z.string().trim().min(1, "Every team needs a name").max(40))
      .min(TEAMS.min)
      .max(TEAMS.max),
    categoryIds: z
      .array(z.string().uuid())
      .length(COLUMNS, `Pick exactly ${COLUMNS} categories`)
      .refine(
        (ids) => new Set(ids).size === ids.length,
        "Pick each category once",
      ),
    lifelines: z.array(z.enum(LIFELINES)).max(LIFELINES.length),
    timerSeconds: z.number().int().min(TIMER.min).max(TIMER.max),
  })
  .strict();
