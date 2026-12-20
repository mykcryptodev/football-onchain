type GameStatus = {
  period?: number;
  type?: { name?: string; state?: string; completed?: boolean };
};

export function squaresStatus(status?: GameStatus) {
  const type = status?.type;
  if (type?.name === "STATUS_POSTPONED") return "Postponed";
  if (type?.name === "STATUS_CANCELED") return "Canceled";
  if (type?.name === "STATUS_DELAYED") return "Delayed";
  if (type?.completed) return "Final";
  if (type?.name === "STATUS_HALFTIME") return "Halftime";
  if (type?.state === "in") {
    const period = status?.period;
    if (!period) return "Live";
    return period > 4 ? "Live · OT" : `Live · Q${period}`;
  }
  return type?.state === "pre" ? "Upcoming" : undefined;
}
