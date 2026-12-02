import { useCallback, useState } from 'react';
import type { RefObject } from 'react';
import type { GameViewState } from '../../game/reducer';
import type { ChatCardLine, ChatCardStatus } from '../../components/chatCardTypes';
import type { ChatNameCardTarget } from '../../components/ChatNameCard';
import { useChatFeed } from '../../hooks/useChatFeed';
import { useFriendships } from '../../hooks/useFriendships';
import type { connectSocket } from '../../socket';
import { SEAT_HUES } from './gamePageHelpers';

const CHAT_ACK_TIMEOUT_MS = 4000;

type GameSocket = ReturnType<typeof connectSocket> | null;

export function useGameChat({
  view,
  socketRef,
}: {
  view: GameViewState;
  socketRef: RefObject<GameSocket>;
}) {
  const {
    lines: chatLines,
    replace: replaceChatLines,
    append: appendChatLine,
  } = useChatFeed<ChatCardLine>();
  const [chatConnected, setChatConnected] = useState(false);
  const [chatStatus, setChatStatus] = useState<ChatCardStatus | null>(null);
  const [nameTarget, setNameTarget] = useState<ChatNameCardTarget | null>(null);
  const { friends, requests, loading: friendsLoading, refresh: refreshFriends } = useFriendships();

  // A comms sender takes the seat colour the roster, token and board already use.
  const chatNameColor = (line: ChatCardLine) => {
    const seat = view.players.find((p) => p.userId === line.senderId);
    return seat ? SEAT_HUES[seat.color] : undefined;
  };

  // One line out to the room's channel (M3). The ack is the engine's own: `ok`, or a
  // code the card localizes. A socket that never answers (a dead connection) is
  // reported as unavailable rather than leaving the composer waiting forever.
  const sendChatLine = useCallback(
    (text: string, ack: (reply: { ok: true } | { ok: false; error: string }) => void) => {
      const socket = socketRef.current;
      if (!socket?.connected) {
        ack({ ok: false, error: 'CHAT_UNAVAILABLE' });
        return;
      }
      let answered = false;
      const guard = setTimeout(() => {
        if (answered) return;
        answered = true;
        ack({ ok: false, error: 'CHAT_UNAVAILABLE' });
      }, CHAT_ACK_TIMEOUT_MS);
      socket.emit('chat:send', text, (reply?: { ok: true } | { ok: false; error: string }) => {
        if (answered) return;
        answered = true;
        clearTimeout(guard);
        ack(reply ?? { ok: false, error: 'CHAT_UNAVAILABLE' });
      });
    },
    [socketRef],
  );

  return {
    chatLines,
    replaceChatLines,
    appendChatLine,
    chatConnected,
    setChatConnected,
    chatStatus,
    setChatStatus,
    chatNameColor,
    nameTarget,
    setNameTarget,
    friends,
    requests,
    friendsLoading,
    refreshFriends,
    sendChatLine,
  };
}
