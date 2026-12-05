import type { PlayerColor } from '../../game/types';
import { isOccupiedSeat, type ResultPlayer, type Seat } from '../../store';

export const SEAT_HUES: Record<PlayerColor, string> = {
  red: '#ff007f',
  green: '#00ff88',
  yellow: '#ffe600',
  blue: '#00f0ff',
};

// Last-resort roster for a result card, built from the seats this screen created, used when the
// engine's own player list never arrived.
export function seatsAsResultPlayers(seats: Seat[], you: string): ResultPlayer[] {
  return seats.filter(isOccupiedSeat).map((seat) => ({
    color: seat.color,
    username: seat.type === 'you' ? you : seat.name,
    isBot: seat.type === 'bot',
    piecesInGoal: 0,
  }));
}
