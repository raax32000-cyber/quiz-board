import { toast } from "sonner";

/** The message a failed server call carries, for a toast or an alert. */
export function messageOf(error: unknown): string {
  if (error instanceof Error && error.message) {
    // Validation failures arrive as zod's JSON list of issues.
    try {
      const issues = JSON.parse(error.message) as { message?: string }[];
      if (Array.isArray(issues) && issues[0]?.message) return issues[0].message;
    } catch {
      // Not JSON: the message itself.
    }
    return error.message;
  }
  return "Something went wrong. Try again.";
}

/** Runs a change and shows a toast if it fails. Returns whether it worked. */
export async function attempt(work: () => Promise<unknown>): Promise<boolean> {
  try {
    await work();
    return true;
  } catch (error) {
    toast.error(messageOf(error));
    return false;
  }
}
