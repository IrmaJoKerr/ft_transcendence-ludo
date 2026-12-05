import { LOG_CAP, type LogEntry, type PlayerColor } from '../../game/types';
import type { LastResult } from '../../store';

// One seat of a row's snapshot, as the backend keeps it
// (backend/src/match/match.postgame.service.ts): the row renders with no join.
export type SnapshotSeat = {
  username: string;
  displayName: string;
  color: string; // uppercase, matching PlayerColor
  rank: number | null;
  isBot: boolean;
  abandoned?: boolean;
  piecesInGoal?: number;
};

// The answer to GET /api/game/:id/result, for the caller's own seat. `pending` means
// the room is still live for the others, `unknown` means there is nothing to wait for.
export type SeatResultAnswer = {
  state: 'unknown' | 'pending' | 'finished';
  row: {
    gameId: string;
    gameType: 'PVP' | 'PVE';
    gameModes: { playerCount?: number } | null;
    status: 'COMPLETED' | 'ABANDONED';
    rank: number;
    participants: SnapshotSeat[];
  } | null;
};

// The result card, rebuilt from the row the backend keeps. This is the only path that reaches a
// seat that was away when its room ended: the frame that ends a match is addressed to the sockets
// still inside the room, so a dropped client's answer has to come from the database.
export function rowAsLastResult(
  row: NonNullable<SeatResultAnswer['row']>,
): NonNullable<LastResult> {
  const seats = Array.isArray(row.participants) ? row.participants : [];
  const champion = seats.find((seat) => seat.rank === 1 && !seat.abandoned);
  return {
    winner: champion ? (champion.color.toLowerCase() as PlayerColor) : null,
    resultDetail: row.status === 'ABANDONED' ? 'abandoned' : 'four_pieces',
    mode: row.gameType === 'PVE' ? 'pve' : 'pvp',
    playerCount: row.gameModes?.playerCount ?? seats.length,
    players: seats.map((seat) => ({
      color: seat.color.toLowerCase() as PlayerColor,
      username: seat.isBot ? seat.displayName || seat.username : seat.username,
      isBot: seat.isBot,
      // Only when the row knew it: a seat recorded at its own departure has none, and
      // its card prints the name alone rather than "0/4".
      ...(typeof seat.piecesInGoal === 'number' ? { piecesInGoal: seat.piecesInGoal } : {}),
      abandoned: seat.abandoned === true,
    })),
    abandoned: row.status === 'ABANDONED',
  };
}

// The recon panel's one write: a frame's entries arrive oldest-first and the panel
// shows newest-first, capped at LOG_CAP (the engine's own bound). Kept pure and
// module-level so a socket handler never closes over a stale render.
export function withLog(prev: LogEntry[], entries?: LogEntry[]): LogEntry[] {
  if (!entries?.length) return prev;
  return [...[...entries].reverse(), ...prev].slice(0, LOG_CAP);
}
