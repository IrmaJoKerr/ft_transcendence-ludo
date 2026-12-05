import type { TFunction } from 'i18next';
import { CaptureBurst } from '../../components/CaptureBurst';
import type { ChatNameCardTarget } from '../../components/ChatNameCard';
import { ChatNameCard } from '../../components/ChatNameCard';
import { ControlsSettingsModal } from '../../components/ControlsSettingsModal';
import { CyberModal } from '../../components/CyberModal';
import { GameRulesModal } from '../../components/GameRulesModal';
import { ResultsModal } from '../../components/ResultsModal';
import type { ChatCardStatus } from '../../components/chatCardTypes';
import type { GameViewState } from '../../game/reducer';
import { ClashOverlay } from '../../game/ClashOverlay';
import { CAPTURE_FX_CARD_OPACITY } from '../../game/timing';
import type { FriendRequestRow, FriendRow } from '../../friendshipFeed';
import type { ActiveMatch, LastResult } from '../../store';

type GameModalsProps = {
  t: TFunction;
  activeMatch: NonNullable<ActiveMatch>;
  navigate: (path: string) => void;
  isAbortModalOpen: boolean;
  setIsAbortModalOpen: (open: boolean) => void;
  endGame: () => void;
  setLastResult: (result: LastResult) => void;
  setShowResultsModal: (open: boolean) => void;
  setActiveMatch: (match: ActiveMatch) => void;
  nameTarget: ChatNameCardTarget | null;
  setNameTarget: (target: ChatNameCardTarget | null) => void;
  friends: FriendRow[];
  requests: { sent: FriendRequestRow[]; received: FriendRequestRow[] };
  friendsLoading: boolean;
  refreshFriends: () => void;
  setChatStatus: (status: ChatCardStatus | null) => void;
  isControlsModalOpen: boolean;
  setIsControlsModalOpen: (open: boolean) => void;
  soundMuted: boolean;
  toggleSound: () => void;
  isSystemModalOpen: boolean;
  setIsSystemModalOpen: (open: boolean) => void;
  view: GameViewState;
  clashInput: (key: string, count?: number) => void;
  clearClash: () => void;
  cardCaptureFx: { color: string; x: number; y: number } | null;
  showResultsModal: boolean;
  lastResult: LastResult;
  isGuest: boolean;
  playAgainError: string | null;
  playAgain: () => Promise<void>;
};

export function GameModals(props: GameModalsProps) {
  const {
    t,
    activeMatch,
    navigate,
    isAbortModalOpen,
    setIsAbortModalOpen,
    endGame,
    setLastResult,
    setShowResultsModal,
    setActiveMatch,
    nameTarget,
    setNameTarget,
    friends,
    requests,
    friendsLoading,
    refreshFriends,
    setChatStatus,
    isControlsModalOpen,
    setIsControlsModalOpen,
    soundMuted,
    toggleSound,
    isSystemModalOpen,
    setIsSystemModalOpen,
    view,
    clashInput,
    clearClash,
    cardCaptureFx,
    showResultsModal,
    lastResult,
    isGuest,
    playAgainError,
    playAgain,
  } = props;

  return (
    <>
      {/* Cyberpunk Glitch Confirmation Modal */}
      <CyberModal
        isOpen={isAbortModalOpen}
        title={t('gameExtra.protocolTerminationTitle')}
        versionTag={
          activeMatch.gameId
            ? t('gameExtra.abortVersionTag', { code: activeMatch.gameId.slice(0, 8) })
            : 'v001.e1349837856'
        }
        message={
          activeMatch.mode === 'pve' || activeMatch.mode === 'hotseat'
            ? t('gameExtra.abortConfirmPve')
            : t('gameExtra.abortConfirmPvp')
        }
        subMessage={t('gameExtra.abortSubMessage')}
        onCancel={() => setIsAbortModalOpen(false)}
        onProceed={() => {
          setIsAbortModalOpen(false);
          endGame();
          // Hotseat: the End Game path ends the room (single-instance rooms are torn down by the post-game
          // flow, so nothing is left to resume), and the menu is where the player came from. No result card
          // to read and nobody else to inform.
          if (activeMatch.mode === 'hotseat') {
            setLastResult(null);
            setShowResultsModal(false);
            setActiveMatch(null);
            navigate('/gamelobby');
          }
        }}
        cancelLabel={t('gameExtra.cancelBtn')}
        proceedLabel={t('gameExtra.confirmAbortBtn')}
        cancelShortcut="ESC"
        proceedShortcut="↵"
        isDanger
      />

      {/* The name card (19.7). Pressing a pilot's name in the transcript opens the
          same card the lobby opens, so a player met across the board can be added,
          accepted or blocked without leaving the game. It passes no `challenge`: in a
          room, inviting is the occupancy panel's job, and it says so by not offering
          the button. */}
      {nameTarget && (
        <ChatNameCard
          target={nameTarget}
          friends={friends}
          requests={requests}
          loading={friendsLoading}
          onClose={() => setNameTarget(null)}
          onStatus={setChatStatus}
          onBlocked={refreshFriends}
        />
      )}

      {/* Keys and audio, the popover the old column box became. It holds no rule
          switch: those stay in the waiting-room window, which is where the host
          gate already lives, so this panel is safe for every seat. */}
      <ControlsSettingsModal
        isOpen={isControlsModalOpen}
        onClose={() => setIsControlsModalOpen(false)}
        muted={soundMuted}
        onToggleSound={toggleSound}
      />

      {/* The rules, ten pages of them. The component is shared with the lobby
          header (34, item 2), so both screens read the same ten pages. */}
      <GameRulesModal isOpen={isSystemModalOpen} onClose={() => setIsSystemModalOpen(false)} />

      {/* QTE Clash overlay: one component serves keyboard and touch. In hotseat a
          single device owns both seats, so both sides' keys are live at once. The
          card's acts answer to the room's one rule, so the overlay is told the flag
          rather than reading it: off means a text-only card (25.7). */}
      {view.clash && (
        <ClashOverlay
          clash={view.clash}
          result={view.clashResult}
          myColor={view.myColor}
          players={view.players}
          onKeyPress={clashInput}
          onComplete={clearClash}
          allowBothSides={activeMatch.mode === 'hotseat'}
          animations={view.captureFx}
        />
      )}

      {/* The clash card's dim copy of the capture burst: the same ring and sparks at the
          cell the capture landed on, held for exactly as long as the card. It is pinned
          above the overlay (zIndex 1000) because the card covers the middle of the board,
          so a copy behind it would be invisible on half the loop. The board's own burst
          fires once the card is gone (see the `view.clash` effect). */}
      {view.clash && cardCaptureFx && (
        <div
          style={{
            position: 'fixed',
            left: cardCaptureFx.x,
            top: cardCaptureFx.y,
            width: 0,
            height: 0,
            zIndex: 1000,
            pointerEvents: 'none',
          }}
        >
          <CaptureBurst color={cardCaptureFx.color} opacity={CAPTURE_FX_CARD_OPACITY} />
        </div>
      )}

      {/* Game Results Modal Popup */}
      {showResultsModal && lastResult && (
        <ResultsModal
          result={lastResult}
          returnLabel={isGuest ? t('guest.backToLogin') : undefined}
          errorText={isGuest ? playAgainError : undefined}
          onPlayAgain={isGuest ? () => void playAgain() : undefined}
          onReturnToLobby={() => {
            setLastResult(null);
            setShowResultsModal(false);
            setActiveMatch(null);
            navigate(isGuest ? '/login' : '/gamelobby');
          }}
          onClose={() => setShowResultsModal(false)}
        />
      )}
    </>
  );
}
