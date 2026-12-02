import { ChatCard } from '../../components/ChatCard';
import type { ChatNameCardTarget } from '../../components/ChatNameCard';
import type { ChatCardLine, ChatCardStatus } from '../../components/chatCardTypes';
import { InviteComms } from '../../components/InviteComms';
import type { GameViewState } from '../../game/reducer';
import type { FriendRow } from '../../friendshipFeed';
import type { ActiveMatch } from '../../store';

type GameChatPanelProps = {
  chatLines: ChatCardLine[];
  sendChatLine: (
    text: string,
    ack: (reply: { ok: true } | { ok: false; error: string }) => void,
  ) => void;
  chatConnected: boolean;
  view: GameViewState;
  chatNameColor: (line: ChatCardLine) => string | undefined;
  chatStatus: ChatCardStatus | null;
  setChatStatus: (status: ChatCardStatus | null) => void;
  setNameTarget: (target: ChatNameCardTarget | null) => void;
  activeMatch: NonNullable<ActiveMatch>;
  friends: FriendRow[];
  rosterOverhang: number;
};

export function GameChatPanel({
  chatLines,
  sendChatLine,
  chatConnected,
  view,
  chatNameColor,
  chatStatus,
  setChatStatus,
  setNameTarget,
  activeMatch,
  friends,
  rosterOverhang,
}: GameChatPanelProps) {
  return (
    <>
              {/* The room's channel (M3): the compact feed in this column's slot, the
                  full card as an overlay on click. PvP only, and independent of the
                  room's status: it opens in the waiting room and never leaves when the
                  match starts. While the room is still WAITING, INVITE COMMS rides the
                  card head's switch as a panel portaled beside the card (19.8), beside
                  CLOSE: off until the switch asks for it, and gone at the start, while
                  the card stays put. */}
              {activeMatch.mode === 'pvp' && (
                // The feed's right border must match the roster's: give the slot the same
                // `rosterOverhang` as the window above. The wrapper is the column's last child, so it
                // absorbs the stretched column's slack.
                <div
                  style={{
                    width: `calc(100% + ${rosterOverhang}px)`,
                    display: 'flex',
                    flex: '1 1 auto',
                    minHeight: 0,
                  }}
                >
                  <ChatCard
                    lines={chatLines}
                    send={sendChatLine}
                    connected={chatConnected}
                    inert={Boolean(view.clash)}
                    senderColor={chatNameColor}
                    status={chatStatus}
                    onStatus={setChatStatus}
                    onOpenName={(id, name, anchor) => setNameTarget({ id, name, anchor })}
                    sidePanel={
                      view.status === 'waiting' ? (
                        <InviteComms
                          gameId={activeMatch.gameId}
                          seatUserIds={view.players
                            .map((player) => player.userId)
                            .filter((id): id is string => typeof id === 'string' && id !== '')}
                          playerCount={activeMatch.playerCount}
                          friends={friends}
                        />
                      ) : undefined
                    }
                  />
                </div>
              )}

    </>
  );
}
