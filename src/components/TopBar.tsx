import type {AppSection} from '@/src/types/immich';

interface TopBarProps {
  isConnected: boolean;
  activeSection: AppSection;
  showPreConnectPrivacy?: boolean;
  onSelectSection: (section: AppSection) => void;
  onOpenPrivacy: () => void;
  onPrimaryAction: () => void;
  onScrollTo: (anchorId: string) => void;
}

const CONNECTED_NAV_ITEMS: {id: AppSection; label: string}[] = [
  {id: 'deck', label: 'Story Deck'},
  {id: 'curate', label: 'Top Photos'},
  {id: 'insights', label: 'Insights'},
  {id: 'studio', label: 'Card Studio'},
  {id: 'privacy', label: 'Privacy'},
];

export function TopBar({
  isConnected,
  activeSection,
  showPreConnectPrivacy = false,
  onSelectSection,
  onOpenPrivacy,
  onPrimaryAction,
  onScrollTo,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-[var(--fb-border)] bg-[var(--fb-bg)]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1320px] items-center justify-between gap-8 px-6 py-4">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => (isConnected ? onSelectSection('deck') : onScrollTo('top'))}
          className="font-display text-xl font-bold tracking-tight text-[var(--fb-text)] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--fb-accent)]"
        >
          Frameback
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        {isConnected ? (
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {CONNECTED_NAV_ITEMS.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectSection(item.id)}
                  className={`relative py-1 whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
                    isActive
                      ? 'text-[var(--fb-text)] font-semibold'
                      : 'text-[var(--fb-muted)] hover:text-[var(--fb-text)]'
                  }`}
                >
                  {item.label}
                  {isActive ? (
                    <span className="absolute inset-x-0 -bottom-[17px] h-[2px] bg-[var(--fb-accent)]" />
                  ) : null}
                </button>
              );
            })}
          </nav>
        ) : (
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[var(--fb-muted)]">
            <button
              type="button"
              onClick={() => onScrollTo('connect-form')}
              className="hover:text-[var(--fb-text)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Connect
            </button>
            <button
              type="button"
              onClick={() => onScrollTo('pillars')}
              className="hover:text-[var(--fb-text)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Datapoints
            </button>
            <button
              type="button"
              onClick={() => onScrollTo('themes-preview')}
              className="hover:text-[var(--fb-text)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Color Themes
            </button>
            <button
              type="button"
              onClick={onOpenPrivacy}
              className={`relative py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showPreConnectPrivacy
                  ? 'text-[var(--fb-text)] font-semibold'
                  : 'hover:text-[var(--fb-text)]'
              }`}
            >
              Privacy
              {showPreConnectPrivacy ? (
                <span className="absolute inset-x-0 -bottom-[17px] h-[2px] bg-[var(--fb-accent)]" />
              ) : null}
            </button>
          </nav>
        )}

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onPrimaryAction}
            className="rounded-lg bg-[var(--fb-accent)] px-4 py-2 text-xs font-semibold text-[var(--fb-accent-fg)] transition-transform duration-150 hover:opacity-92 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isConnected ? 'Export Card' : 'Connect Server'}
          </button>
        </div>
      </div>

      {/* Mobile secondary nav row only when connected */}
      {isConnected ? (
        <div className="flex md:hidden items-center justify-around border-t border-[var(--fb-border)] px-3 py-2 text-xs font-medium">
          {CONNECTED_NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              className={`px-2 py-1 rounded-md whitespace-nowrap shrink-0 ${
                activeSection === item.id
                  ? 'text-[var(--fb-accent)] font-semibold'
                  : 'text-[var(--fb-muted)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </header>
  );
}
