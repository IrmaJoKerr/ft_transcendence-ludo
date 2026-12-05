import type { ComponentType } from 'react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { retroAudio } from '../../utils/audio';
import { CyberModal } from '../CyberModal';
import { RulesBlockadePage, RulesHomePage, RulesStarPage } from './RulesBoardPages';
import { RulesCapturePage, RulesObjectivePage, RulesSixPage } from './RulesIntroPages';
import {
  RulesClashPage,
  RulesFreeExitPage,
  RulesNoSafePage,
  RulesWallBreakerPage,
} from './RulesModePages';

interface GameRulesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface RulesPageDefinition {
  id: string;
  tabKey: string;
  Component: ComponentType;
}

// The deck's single ordering source. Reordering this list reorders the tab strip and
// NEXT PAGE; each page keeps its copy and diagram attached to its semantic ID.
const RULES_PAGES = [
  { id: 'objective', tabKey: 'gameExtra.rulesTabObjective', Component: RulesObjectivePage },
  { id: 'home', tabKey: 'gameExtra.rulesTabHome', Component: RulesHomePage },
  { id: 'six', tabKey: 'gameExtra.rulesTabSix', Component: RulesSixPage },
  { id: 'star', tabKey: 'gameExtra.rulesTabStar', Component: RulesStarPage },
  { id: 'capture', tabKey: 'gameExtra.rulesTabCapture', Component: RulesCapturePage },
  { id: 'blockade', tabKey: 'gameExtra.rulesTabBlockade', Component: RulesBlockadePage },
  { id: 'clash', tabKey: 'gameExtra.rulesTabClash', Component: RulesClashPage },
  { id: 'wallBreaker', tabKey: 'gameExtra.rulesTabWallBreaker', Component: RulesWallBreakerPage },
  { id: 'freeExit', tabKey: 'gameExtra.rulesTabFreeExit', Component: RulesFreeExitPage },
  { id: 'noSafeZones', tabKey: 'gameExtra.rulesTabNoSafeZones', Component: RulesNoSafePage },
] as const satisfies readonly RulesPageDefinition[];

type RulesPageId = (typeof RULES_PAGES)[number]['id'];

const FIRST_RULES_PAGE_ID: RulesPageId = RULES_PAGES[0].id;
const LAST_RULES_PAGE = RULES_PAGES.length - 1;

// The arena's rules: ten pages, one modal, two mount points.
export function GameRulesModal({ isOpen, onClose }: GameRulesModalProps) {
  const { t } = useTranslation();
  const [activePageId, setActivePageId] = useState<RulesPageId>(FIRST_RULES_PAGE_ID);

  const activePageIndex = RULES_PAGES.findIndex(({ id }) => id === activePageId);
  const activePage = RULES_PAGES[activePageIndex] ?? RULES_PAGES[0];
  const Page = activePage.Component;
  const isLastPage = activePageIndex === LAST_RULES_PAGE;

  // A fresh open starts at the objective, whoever pressed the button.
  const closeModal = () => {
    setActivePageId(FIRST_RULES_PAGE_ID);
    onClose();
  };

  return (
    // The deck is read, not glanced at: no random full-panel glitch over the pages.
    <CyberModal
      isOpen={isOpen}
      title={t('gameExtra.rulesModalTitle')}
      versionTag={t('gameExtra.rulesVersionTag')}
      cancelLabel={t('common.close')}
      proceedLabel={isLastPage ? t('gameExtra.backToFirstPageBtn') : t('gameExtra.nextPageBtn')}
      cancelShortcut="ESC"
      proceedShortcut={isLastPage ? '↩' : '→'}
      closeOnProceed={false}
      glitch={false}
      panelStyle={{ width: 'min(1200px, calc(100vw - 3rem))' }}
      onCancel={closeModal}
      onProceed={() => {
        retroAudio.playUiBeep(700, 0.05);
        const nextPage = RULES_PAGES[activePageIndex + 1] ?? RULES_PAGES[0];
        setActivePageId(nextPage.id);
      }}
      message={
        <div
          // A new key per page remounts this column, which is what returns the scroll
          // to the top on every page turn; nothing else here depends on identity.
          key={activePage.id}
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
            width: '100%',
            minWidth: 0,
            maxWidth: 1140,
            // From page 7 the deck outgrows a 900 px window. Capping the page column here, not in
            // `CyberModal`, keeps the NEXT PAGE footer visible; `stable` reserves the scrollbar
            // gutter so a short page keeps its line breaks.
            maxHeight: 'calc(100vh - 300px)',
            overflowY: 'auto',
            scrollbarGutter: 'stable',
          }}
        >
          {/* The pill is the label plus a 6px border of air on every side (20.5), so it sizes
              to its label and the strip wraps instead of sharing a narrower `flex: 1`. */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'center',
              gap: 6,
              borderBottom: '1px solid rgb(var(--accent-cyan-rgb) / 0.25)',
              paddingBottom: 10,
            }}
          >
            {RULES_PAGES.map(({ id, tabKey }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  retroAudio.playUiBeep(520, 0.04);
                  setActivePageId(id);
                }}
                style={{
                  flex: '0 0 auto',
                  padding: 6,
                  fontSize: '0.68rem',
                  fontFamily: 'var(--font-mono)',
                  fontWeight: 'bold',
                  background:
                    id === activePageId
                      ? 'rgb(var(--accent-cyan-rgb) / 0.22)'
                      : 'rgb(var(--ink-rgb) / 0.04)',
                  border:
                    id === activePageId
                      ? '1.5px solid var(--accent-cyan)'
                      : '1px solid rgb(var(--ink-rgb) / 0.1)',
                  color: id === activePageId ? 'var(--text-main)' : 'var(--text-muted)',
                  boxShadow:
                    id === activePageId ? '0 0 10px rgb(var(--accent-cyan-rgb) / 0.35)' : 'none',
                  borderRadius: 4,
                  cursor: 'pointer',
                  textAlign: 'center',
                  whiteSpace: 'nowrap',
                }}
              >
                {t(tabKey)}
              </button>
            ))}
          </div>

          <Page />
        </div>
      }
    />
  );
}
