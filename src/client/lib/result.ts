/** "Team won", or the tied teams, for a finished game. */
export function resultLine(winners: string[]): string {
  if (winners.length === 1) return `${winners[0]} won`;
  return `Tie: ${winners.join(" and ")}`;
}
