import { useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

export interface CollapsibleCardProps {
  title: string;
  subtitle?: string;
  badge?: ReactNode;
  headerActions?: ReactNode;
  defaultOpen?: boolean;
  tone?: 'default' | 'accent' | 'tinted';
  children: ReactNode;
}

/**
 * Compact RTL collapsible studio card with independent header actions.
 * Clicking anywhere on the header bar folds/unfolds the body smoothly while
 * preserving interactive controls (color swatches, checkboxes, upload buttons).
 */
export function CollapsibleCard({
  title,
  subtitle,
  badge,
  headerActions,
  defaultOpen = true,
  tone = 'default',
  children,
}: CollapsibleCardProps) {
  const [open, setOpen] = useState(defaultOpen);

  const shellClass =
    tone === 'accent'
      ? 'border-[#7D3F4B]/22 bg-white'
      : tone === 'tinted'
        ? 'border-[#7D3F4B]/20 bg-[#FAF7F2]'
        : 'border-[#1C1917]/12 bg-white';

  return (
    <div className={`rounded-xl border ${shellClass} overflow-hidden`}>
      <div
        role="button"
        tabIndex={0}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setOpen((prev) => !prev);
          }
        }}
        className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-right select-none cursor-pointer transition-colors hover:bg-[#F7F4EF]/70"
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 text-[#57534E] transition-transform duration-150 ${
              open ? 'rotate-0' : 'rotate-90'
            }`}
          />
          <div className="min-w-0">
            <h3 className="truncate text-xs font-bold text-[#1C1917]">{title}</h3>
            {subtitle && (
              <span className="block truncate text-[10px] text-[#78716C]">{subtitle}</span>
            )}
          </div>
          {badge}
        </div>

        {headerActions && (
          <div
            className="flex shrink-0 items-center gap-1.5"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            {headerActions}
          </div>
        )}
      </div>

      {open && (
        <div className="space-y-2.5 border-t border-[#1C1917]/8 px-3 py-2.5">
          {children}
        </div>
      )}
    </div>
  );
}
