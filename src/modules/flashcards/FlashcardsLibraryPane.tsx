import React from 'react';
import { Database, Download, FolderPlus, PauseCircle, PlayCircle, Plus, Trash2, Upload } from 'lucide-react';
import { nowMs } from '@/core/clock';
import { cn } from '@/lib/utils';
import type { FlashcardItem, FlashcardNode } from '@/services/flashcards/flashcards.types';
import { Badge, Button, EmptyState, Input, pushToast, Toggle } from '@/ui/primitives';
import { exportFlashcardsAnkiTsv, exportFlashcardsCsv } from './logic/csv';
import { isCardLeech } from '@/engines/studyflash/sm2';
import {
  COLLECTION_KIND_LABEL,
  computeCourseMasteryBars,
  getBreadcrumbPath,
  getChildNodes,
  getDescendantTopicIds,
} from './logic/tree';
import { useFlashcardsStore } from './flashcardsStore';
import { CardEditorModal, CsvImportModal, TreeNodeActionModal } from './FlashcardsModals';
import { StudyFlashImportModal } from './StudyFlashImportModal';

const ROW_HEIGHT = 56;
const VISIBLE_BUFFER = 22;

function triggerDownload(filename: string, content: string, mime: string): void {
  try {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  } catch {
    void navigator.clipboard?.writeText(content);
  }
}

export function FlashcardsLibraryPane(): React.ReactElement {
  const nodes = useFlashcardsStore((s) => s.nodes);
  const cards = useFlashcardsStore((s) => s.cards);
  const settings = useFlashcardsStore((s) => s.settings);
  const selectedNodeId = useFlashcardsStore((s) => s.selectedNodeId);
  const searchQuery = useFlashcardsStore((s) => s.searchQuery);
  const leechesFilter = useFlashcardsStore((s) => s.leechesFilter);

  const selectNode = useFlashcardsStore((s) => s.selectNode);
  const setSearchQuery = useFlashcardsStore((s) => s.setSearchQuery);
  const setLeechesFilter = useFlashcardsStore((s) => s.setLeechesFilter);
  const startSession = useFlashcardsStore((s) => s.startSession);
  const toggleSuspend = useFlashcardsStore((s) => s.toggleSuspend);
  const deleteCard = useFlashcardsStore((s) => s.deleteCard);
  const updateSettings = useFlashcardsStore((s) => s.updateSettings);

  const [scrollTop, setScrollTop] = React.useState(0);
  const [cardModal, setCardModal] = React.useState<{ open: boolean; editing: FlashcardItem | null }>({ open: false, editing: null });
  const [importOpen, setImportOpen] = React.useState(false);
  const [studyFlashOpen, setStudyFlashOpen] = React.useState(false);
  const [treeModal, setTreeModal] = React.useState<{ mode: 'create' | 'rename' | 'move' | 'delete' | null; node: FlashcardNode | null }>({ mode: null, node: null });

  const breadcrumbs = React.useMemo(() => getBreadcrumbPath(nodes, selectedNodeId), [nodes, selectedNodeId]);
  const childNodes = React.useMemo(() => getChildNodes(nodes, selectedNodeId), [nodes, selectedNodeId]);
  const masteryBars = React.useMemo(() => computeCourseMasteryBars(nodes, cards), [nodes, cards]);

  const filteredCards = React.useMemo(() => {
    const scopeTopics = selectedNodeId ? getDescendantTopicIds(nodes, selectedNodeId) : null;
    const q = searchQuery.trim().toLowerCase();
    return cards.filter((c) => {
      if (scopeTopics && !scopeTopics.has(c.topicId)) return false;
      if (leechesFilter && !isCardLeech(c, settings.leechThreshold)) return false;
      if (q) {
        const hay = `${c.front} ${c.back} ${c.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [nodes, cards, selectedNodeId, leechesFilter, searchQuery, settings.leechThreshold]);

  const firstIdx = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - 2);
  const visibleSlice = filteredCards.slice(firstIdx, firstIdx + VISIBLE_BUFFER);
  const totalHeight = filteredCards.length * ROW_HEIGHT;
  const fallbackTopicId =
    (selectedNodeId && nodes.find((n) => n.id === selectedNodeId && n.kind === 'topic')?.id) ??
    nodes.find((n) => n.kind === 'topic')?.id ??
    '';

  const currentNow = nowMs();

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 p-4 overflow-hidden">
      {/* Hierarchy Breadcrumb + Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 flex-wrap text-xs">
          <button
            type="button"
            onClick={() => selectNode(null)}
            className={cn('px-2 py-1 rounded-[var(--radius-sm)] cursor-pointer', selectedNodeId === null ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-medium' : 'text-[var(--text-muted)] hover:bg-[var(--surface-2)]')}
          >
            All Decks
          </button>
          {breadcrumbs.map((b) => (
            <React.Fragment key={b.id}>
              <span className="text-[var(--text-muted)]">/</span>
              <button
                type="button"
                onClick={() => selectNode(b.id)}
                className={cn('px-2 py-1 rounded-[var(--radius-sm)] cursor-pointer', b.id === selectedNodeId ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-medium' : 'text-[var(--text-muted)] hover:bg-[var(--surface-2)]')}
              >
                {b.name}
              </button>
            </React.Fragment>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button size="sm" variant="primary" onClick={() => startSession({ scopeNodeId: selectedNodeId, cramMode: false })}>
            <PlayCircle className="w-3.5 h-3.5 mr-1" /> Study Scope
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setTreeModal({ mode: 'create', node: null })}>
            <FolderPlus className="w-3.5 h-3.5 mr-1" /> Collection
          </Button>
          <Button size="sm" variant="secondary" disabled={!fallbackTopicId} onClick={() => setCardModal({ open: true, editing: null })}>
            <Plus className="w-3.5 h-3.5 mr-1" /> Card
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setImportOpen(true)}>
            <Upload className="w-3.5 h-3.5 mr-1" /> CSV
          </Button>
          <Button
            size="sm"
            variant="ghost"
            data-testid="studyflash-import-open"
            onClick={() => setStudyFlashOpen(true)}
          >
            <Database className="w-3.5 h-3.5 mr-1" /> StudyFlash
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              triggerDownload('soren-flashcards.csv', exportFlashcardsCsv(filteredCards), 'text/csv');
              pushToast({ title: 'Exported CSV', description: `${filteredCards.length} cards`, tone: 'ok' });
            }}
          >
            <Download className="w-3.5 h-3.5 mr-1" /> CSV
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              triggerDownload('soren-flashcards-anki.txt', exportFlashcardsAnkiTsv(filteredCards), 'text/tab-separated-values');
              pushToast({ title: 'Exported Anki TSV', description: `${filteredCards.length} cards`, tone: 'ok' });
            }}
          >
            Anki TSV
          </Button>
        </div>
      </div>

      {/* Sub-collections & Course Mastery */}
      {childNodes.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {childNodes.map((child) => (
            <div key={child.id} className="flex items-center gap-1 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs">
              <button type="button" onClick={() => selectNode(child.id)} className="font-medium text-[var(--heading)] hover:text-[var(--accent)] cursor-pointer">
                <span className="text-[var(--text-muted)] mr-1">[{COLLECTION_KIND_LABEL[child.kind]}]</span>
                {child.name}
              </button>
              <button type="button" onClick={() => setTreeModal({ mode: 'rename', node: child })} className="text-[var(--text-muted)] hover:text-[var(--text)] px-1 cursor-pointer" aria-label={`Rename ${child.name}`}>Edit</button>
              <button type="button" onClick={() => setTreeModal({ mode: 'move', node: child })} className="text-[var(--text-muted)] hover:text-[var(--text)] px-1 cursor-pointer" aria-label={`Move ${child.name}`}>Move</button>
              <button type="button" onClick={() => setTreeModal({ mode: 'delete', node: child })} className="text-[var(--danger)] px-1 cursor-pointer" aria-label={`Delete ${child.name}`}>×</button>
            </div>
          ))}
        </div>
      )}

      {selectedNodeId === null && masteryBars.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {masteryBars.map((bar) => (
            <button
              key={bar.nodeId}
              type="button"
              onClick={() => selectNode(bar.nodeId)}
              className="text-left rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] p-2.5 hover:border-[var(--accent)] transition-colors cursor-pointer space-y-1"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--heading)] truncate">{bar.name}</span>
                <span className="tabular-nums text-[var(--text-muted)]">
                  {bar.masteredCards}/{bar.totalCards} mastered ({bar.percent}%)
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-[var(--surface)] overflow-hidden">
                <div className="h-full bg-[var(--ok)]" style={{ width: `${bar.percent}%` }} />
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Search, Leeches filter & Deck settings */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-[160px]">
          <Input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Filter cards or #tags..." aria-label="Search flashcards" />
        </div>
        <Toggle label="Leeches only" checked={leechesFilter} onCheckedChange={setLeechesFilter} />
        <label className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
          Leech threshold
          <input
            type="number"
            min={2}
            max={20}
            value={settings.leechThreshold}
            onChange={(e) => void updateSettings({ leechThreshold: Math.min(20, Math.max(2, Number(e.target.value) || 5)) })}
            className="w-12 h-7 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-1.5 text-center tabular-nums text-[var(--text)]"
          />
        </label>
        <Toggle label="Fuzz" checked={settings.fuzzEnabled} onCheckedChange={(v) => void updateSettings({ fuzzEnabled: v })} />
      </div>

      {/* Virtualized Card List */}
      {filteredCards.length === 0 ? (
        <EmptyState
          title="No cards match this filter"
          description="Create a card or clear the search/leech filter."
          actionLabel={fallbackTopicId ? 'Create Card' : undefined}
          onAction={fallbackTopicId ? () => setCardModal({ open: true, editing: null }) : undefined}
        />
      ) : (
        <div
          data-testid="fc-virtual-list"
          onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
          className="flex-1 min-h-0 overflow-y-auto rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] relative"
        >
          <div style={{ height: `${totalHeight}px`, position: 'relative' }}>
            {visibleSlice.map((card, i) => {
              const rowIdx = firstIdx + i;
              const isLeech = isCardLeech(card, settings.leechThreshold);
              return (
                <div
                  key={card.id}
                  data-fc-row={card.id}
                  style={{ position: 'absolute', top: `${rowIdx * ROW_HEIGHT}px`, left: 0, right: 0, height: `${ROW_HEIGHT}px` }}
                  className="px-3 flex items-center justify-between gap-2 border-b border-[var(--border)] hover:bg-[var(--surface-2)]"
                >
                  <button
                    type="button"
                    onClick={() => setCardModal({ open: true, editing: card })}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <div className="text-sm font-medium text-[var(--heading)] truncate">{card.front}</div>
                    <div className="text-xs text-[var(--text-muted)] truncate">
                      {card.back} · EF {card.easeFactor.toFixed(2)} · {card.dueAt <= currentNow ? 'Due' : `${Math.round(card.intervalDays)}d`}
                    </div>
                  </button>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isLeech && <Badge tone="danger">Leech</Badge>}
                    {card.suspended && <Badge tone="warn">Suspended</Badge>}
                    <Button size="sm" variant="ghost" onClick={() => toggleSuspend(card.id)} aria-label={card.suspended ? 'Unsuspend card' : 'Suspend card'}>
                      <PauseCircle className="w-3.5 h-3.5" />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => deleteCard(card.id)} aria-label="Delete card">
                      <Trash2 className="w-3.5 h-3.5 text-[var(--danger)]" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <CardEditorModal open={cardModal.open} editingCard={cardModal.editing} defaultTopicId={fallbackTopicId} onClose={() => setCardModal({ open: false, editing: null })} />
      <CsvImportModal open={importOpen} defaultTopicId={fallbackTopicId} onClose={() => setImportOpen(false)} />
      <StudyFlashImportModal open={studyFlashOpen} onClose={() => setStudyFlashOpen(false)} />
      <TreeNodeActionModal
        mode={treeModal.mode}
        node={treeModal.node}
        parentNodeId={selectedNodeId}
        onClose={() => setTreeModal({ mode: null, node: null })}
      />
    </div>
  );
}
