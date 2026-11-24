import React from 'react';
import { Copy, ExternalLink, X } from 'lucide-react';
import type { AnswerCard, CommandPlan } from '@/contract';
import { Badge, Button, pushToast } from '@/ui/primitives';
import { RiskConfirmCard } from './RiskConfirmCard';

export interface StackedAnswer {
  card: AnswerCard;
  pendingPlan?: CommandPlan;
}

export interface AnswerCardListProps {
  answers: StackedAnswer[];
  onDismiss: (cardId: string) => void;
  onPickQuery: (query: string) => void;
}

export function AnswerCardList({
  answers,
  onDismiss,
  onPickQuery,
}: AnswerCardListProps): React.ReactElement | null {
  if (answers.length === 0) return null;

  const copyTextToClipboard = (text: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text).then(() => {
        pushToast({ title: 'Copied to clipboard', tone: 'ok', source: 'home' });
      });
    }
  };

  return (
    <div
      aria-live="polite"
      data-testid="ask-answer-list"
      className="w-full max-w-[540px] mx-auto space-y-2.5 max-h-[34vh] overflow-y-auto pr-1"
    >
      {answers.slice(0, 3).map(({ card, pendingPlan }) => {
        if (card.kind === 'risk-confirm') {
          return (
            <RiskConfirmCard
              key={card.id}
              commandText={card.commandText}
              project={card.project}
              risk={card.risk}
              reason={card.reason}
              plan={pendingPlan}
              onDismiss={() => onDismiss(card.id)}
            />
          );
        }

        const copyValue =
          card.copyText ??
          (card.kind === 'text'
            ? `${card.title}\n${card.body}`
            : card.kind === 'action'
              ? `${card.title}\n${card.description}`
              : card.title);

        return (
          <div
            key={card.id}
            data-testid="ask-answer-card"
            className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]/95 p-3.5 shadow-[var(--shadow-md)] space-y-2 text-left"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-semibold text-[var(--heading)] break-words">
                  {card.title}
                </h3>
                {card.kind === 'text' && card.badge && <Badge tone="neutral">{card.badge}</Badge>}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => copyTextToClipboard(copyValue)}
                  aria-label="Copy answer"
                  className="inline-flex items-center justify-center w-8 h-8 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)] cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onDismiss(card.id)}
                  aria-label="Dismiss answer"
                  className="inline-flex items-center justify-center w-8 h-8 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {card.kind === 'text' && (
              <p className="text-xs text-[var(--text)] leading-relaxed whitespace-pre-wrap break-words">
                {card.body}
              </p>
            )}

            {card.kind === 'action' && (
              <div className="space-y-2">
                <p className="text-xs text-[var(--text-muted)] break-words">{card.description}</p>
                <Button size="sm" variant="primary" onClick={() => void card.onAction()}>
                  <ExternalLink className="w-3.5 h-3.5" />
                  {card.actionLabel}
                </Button>
              </div>
            )}

            {card.kind === 'list' && (
              <div className="space-y-1">
                {card.subtitle && (
                  <p className="text-xs text-[var(--text-muted)]">{card.subtitle}</p>
                )}
                <ul className="divide-y divide-[var(--border)] rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-2)]/50">
                  {card.items.map((item) => (
                    <li
                      key={item.id}
                      className="px-2.5 py-1.5 flex items-center justify-between gap-2"
                    >
                      {item.onSelect ? (
                        <button
                          type="button"
                          onClick={() => void item.onSelect?.()}
                          className="text-xs font-medium text-[var(--text)] hover:text-[var(--accent)] text-left truncate cursor-pointer flex-1"
                        >
                          {item.label}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onPickQuery(item.meta ?? item.label)}
                          className="text-xs font-medium text-[var(--text)] hover:text-[var(--accent)] text-left truncate cursor-pointer flex-1"
                        >
                          {item.label}
                        </button>
                      )}
                      {item.meta && (
                        <span className="text-xs text-[var(--text-muted)] truncate max-w-[45%]">
                          {item.meta}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {card.kind === 'table' && (
              <div className="overflow-x-auto rounded-[var(--radius-sm)] border border-[var(--border)]">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-[var(--surface-2)]/70 border-b border-[var(--border)]">
                      {card.columns.map((col, idx) => (
                        <th
                          key={idx}
                          className="text-left px-2.5 py-1.5 font-medium text-[var(--text-muted)]"
                        >
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {card.rows.map((row, rIdx) => (
                      <tr key={rIdx}>
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} className="px-2.5 py-1.5 text-[var(--text)]">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {card.actions && card.actions.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {card.actions.map((act) => (
                  <Button
                    key={act.id}
                    size="sm"
                    variant={act.kind === 'primary' ? 'primary' : 'secondary'}
                    onClick={() => void act.run()}
                  >
                    {act.label}
                  </Button>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
