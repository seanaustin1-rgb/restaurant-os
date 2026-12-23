const barRoot = "/admin/spirit-vault";
export const BAR_QUEUE_PATH = barRoot + "/queue";

export function barOnlyDestination(path: string, barOnly: boolean, method: string) {
  if (!barOnly || /^\/(sign-in|sign-out|vault|v)(\/|$)/.test(path)) return "allow";
  if ([BAR_QUEUE_PATH, BAR_QUEUE_PATH + "/status", BAR_QUEUE_PATH + "/print", barRoot + "/today"].includes(path))
    return "allow";
  if (path === "/access/accept" && ["GET", "HEAD", "POST"].includes(method)) return "allow";
  return /^\/(api|trpc)(\/|$)/.test(path) || !["GET", "HEAD"].includes(method) ? "forbid" : "redirect";
}
