import { TeamAccessDenied } from "./access";
/** Only messages we wrote ourselves reach the screen. Database, parsing and runtime errors all use
 *  their own error names, so they are logged and replaced with something a manager can act on. */
export function trainingErrorMessage(error: unknown): string {
  if (error instanceof TeamAccessDenied) return "You don't have access to do that. Ask a manager.";
  if (error instanceof Error && error.name === "Error") return error.message;
  console.error("Team training action failed", error);
  return "Something went wrong on our side. Try again in a minute.";
}
