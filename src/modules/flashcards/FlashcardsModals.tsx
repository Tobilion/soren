import React from 'react';
import type { CollectionKind, FlashcardItem, FlashcardNode } from '@/services/flashcards/flashcards.types';
import { Button, Dialog, Input } from '@/ui/primitives';
import { parseFlashcardsImport, type CsvImportReport } from './logic/csv';
import { canMoveNode, COLLECTION_KIND_LABEL, getBreadcrumbPath } from './logic/tree';
import { useFlashcardsStore } from './flashcardsStore';

export function CardEditorModal({
  open,
  editingCard,
  defaultTopicId,
  onClose,
}: {
  open: boolean;
  editingCard: FlashcardItem | null;
  defaultTopicId: string;
  onClose: () => void;
}): React.ReactElement {
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()} title={editingCard ? 'Edit Card' : 'New Flashcard'}>
      {open && (
        <CardEditorFormBody
          key={`${editingCard?.id ?? 'new'}:${defaultTopicId}`}
          editingCard={editingCard}
          defaultTopicId={defaultTopicId}
          onClose={onClose}
        />
      )}
    </Dialog>
  );
}

function CardEditorFormBody({
  editingCard,
  defaultTopicId,
  onClose,
}: {
  editingCard: FlashcardItem | null;
  defaultTopicId: string;
  onClose: () => void;
}): React.ReactElement {
  const nodes = useFlashcardsStore((s) => s.nodes);
  const createCard = useFlashcardsStore((s) => s.createCard);
  const updateCard = useFlashcardsStore((s) => s.updateCard);

  const topics = React.useMemo(() => nodes.filter((n) => n.kind === 'topic'), [nodes]);
  const [topicId, setTopicId] = React.useState(
    editingCard?.topicId ?? defaultTopicId ?? topics[0]?.id ?? '',
  );
  const [front, setFront] = React.useState(editingCard?.front ?? '');
  const [back, setBack] = React.useState(editingCard?.back ?? '');
  const [tagsRaw, setTagsRaw] = React.useState((editingCard?.tags ?? []).join(', '));
  const [frontImage, setFrontImage] = React.useState(editingCard?.frontImageDataUrl ?? '');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const tags = tagsRaw
      .split(/[, ]+/)
      .map((t) => t.trim().replace(/^#/, ''))
      .filter(Boolean);
    if (!front.trim() || !back.trim() || !topicId) return;
    if (editingCard) {
      updateCard(editingCard.id, {
        topicId,
        front: front.trim(),
        back: back.trim(),
        tags,
        frontImageDataUrl: frontImage.trim() || undefined,
      });
    } else {
      createCard({
        topicId,
        front: front.trim(),
        back: back.trim(),
        tags,
        frontImageDataUrl: frontImage.trim() || undefined,
      });
    }
    onClose();
  };

  return (
    <form onSubmit={handleSave} className="space-y-3">
      <div className="space-y-1">
        <label className="text-xs font-medium text-[var(--text-muted)] block">Topic</label>
        <select
          value={topicId}
          onChange={(e) => setTopicId(e.target.value)}
          className="w-full h-9 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-sm text-[var(--text)]"
        >
          {topics.map((t) => (
            <option key={t.id} value={t.id}>
              {getBreadcrumbPath(nodes, t.id).map((p) => p.name).join(' / ')}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1">
        <label className="text-xs font-medium text-[var(--text-muted)] block">Front (Markdown)</label>
        <textarea
          rows={3}
          required
          value={front}
          onChange={(e) => setFront(e.target.value)}
          placeholder="Question or prompt..."
          className="w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-2.5 text-sm text-[var(--text)]"
        />
      </div>

      <div className="space-y-1">
        <label className="text-xs font-medium text-[var(--text-muted)] block">Back (Markdown)</label>
        <textarea
          rows={3}
          required
          value={back}
          onChange={(e) => setBack(e.target.value)}
          placeholder="Answer or explanation..."
          className="w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-2.5 text-sm text-[var(--text)]"
        />
      </div>

      <div className="space-y-1">
        <label className="text-xs font-medium text-[var(--text-muted)] block">Tags (comma separated)</label>
        <Input value={tagsRaw} onChange={(e) => setTagsRaw(e.target.value)} placeholder="graphs, exam1" />
      </div>

      <div className="space-y-1">
        <label className="text-xs font-medium text-[var(--text-muted)] block">Optional image data URL</label>
        <Input value={frontImage} onChange={(e) => setFrontImage(e.target.value)} placeholder="data:image/png;base64,..." />
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary">{editingCard ? 'Save Changes' : 'Create Card'}</Button>
      </div>
    </form>
  );
}

function formatLabel(format: CsvImportReport['format']): string {
  if (format === 'studyflash-csv') return 'StudyFlash CSV';
  if (format === 'anki-tsv') return 'Anki TSV';
  return 'CSV';
}

export function CsvImportModal({
  open,
  defaultTopicId,
  onClose,
}: {
  open: boolean;
  defaultTopicId: string;
  onClose: () => void;
}): React.ReactElement {
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()} title="Import CSV / Anki TSV">
      {open && <CsvImportBody key={defaultTopicId || 'csv'} defaultTopicId={defaultTopicId} onClose={onClose} />}
    </Dialog>
  );
}

function CsvImportBody({
  defaultTopicId,
  onClose,
}: {
  defaultTopicId: string;
  onClose: () => void;
}): React.ReactElement {
  const nodes = useFlashcardsStore((s) => s.nodes);
  const bulkImportCards = useFlashcardsStore((s) => s.bulkImportCards);
  const topics = React.useMemo(() => nodes.filter((n) => n.kind === 'topic'), [nodes]);

  const [topicId, setTopicId] = React.useState(defaultTopicId || topics[0]?.id || '');
  const [rawText, setRawText] = React.useState('');
  const [report, setReport] = React.useState<CsvImportReport | null>(null);

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <label className="text-xs font-medium text-[var(--text-muted)] block">Target Topic</label>
        <select
          value={topicId}
          onChange={(e) => setTopicId(e.target.value)}
          className="w-full h-9 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-sm text-[var(--text)]"
        >
          {topics.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>
      </div>
      <div className="space-y-1">
        <label className="text-xs font-medium text-[var(--text-muted)] block">
          Paste CSV (front,back,tags), StudyFlash CSV, or Anki TSV
        </label>
        <textarea
          rows={5}
          value={rawText}
          onChange={(e) => {
            setRawText(e.target.value);
            setReport(parseFlashcardsImport(e.target.value));
          }}
          placeholder={'front,back,tags\n"What is O(1)?","Constant time","bigo"'}
          className="w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-2 text-xs font-mono-code text-[var(--text)]"
        />
      </div>
      {report && (
        <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] p-2.5 text-xs space-y-1">
          <div className="text-[var(--ok)] font-medium">
            {report.validRows.length} valid rows ready ({formatLabel(report.format)})
          </div>
          {report.badRows.length > 0 && (
            <div className="text-[var(--danger)] space-y-0.5 max-h-24 overflow-y-auto">
              {report.badRows.map((b) => (
                <div key={b.rowNumber}>Row {b.rowNumber}: {b.reason}</div>
              ))}
            </div>
          )}
        </div>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
        <Button
          type="button"
          variant="primary"
          disabled={!topicId || !report || report.validRows.length === 0}
          onClick={() => {
            if (!report) return;
            bulkImportCards(topicId, report.validRows);
            onClose();
          }}
        >
          Import Valid Rows
        </Button>
      </div>
    </div>
  );
}

export function TreeNodeActionModal({
  mode,
  node,
  parentNodeId,
  onClose,
}: {
  mode: 'create' | 'rename' | 'move' | 'delete' | null;
  node: FlashcardNode | null;
  parentNodeId: string | null;
  onClose: () => void;
}): React.ReactElement {
  return (
    <Dialog
      open={mode !== null}
      onOpenChange={(v) => !v && onClose()}
      title={
        mode === 'create'
          ? 'New Deck / Collection'
          : mode === 'rename'
            ? 'Rename Item'
            : mode === 'move'
              ? 'Move Collection'
              : 'Confirm Delete'
      }
    >
      {mode && (
        <TreeNodeActionBody
          key={`${mode}:${node?.id ?? 'new'}:${parentNodeId ?? ''}`}
          mode={mode}
          node={node}
          parentNodeId={parentNodeId}
          onClose={onClose}
        />
      )}
    </Dialog>
  );
}

function TreeNodeActionBody({
  mode,
  node,
  parentNodeId,
  onClose,
}: {
  mode: 'create' | 'rename' | 'move' | 'delete';
  node: FlashcardNode | null;
  parentNodeId: string | null;
  onClose: () => void;
}): React.ReactElement {
  const nodes = useFlashcardsStore((s) => s.nodes);
  const createNode = useFlashcardsStore((s) => s.createNode);
  const renameNode = useFlashcardsStore((s) => s.renameNode);
  const moveNode = useFlashcardsStore((s) => s.moveNode);
  const getDeletePlan = useFlashcardsStore((s) => s.getDeletePlan);
  const deleteNode = useFlashcardsStore((s) => s.deleteNode);

  const [name, setName] = React.useState(mode === 'rename' && node ? node.name : '');
  const [kind, setKind] = React.useState<CollectionKind>('topic');
  const [moveTargetId, setMoveTargetId] = React.useState<string>(node?.parentId ?? '');

  const deletePlan = mode === 'delete' && node ? getDeletePlan(node.id) : null;
  const moveOptions = React.useMemo(() => {
    if (mode !== 'move' || !node) return [];
    return nodes.filter((candidate) => canMoveNode(nodes, node.id, candidate.id));
  }, [mode, node, nodes]);

  if (mode === 'delete' && node && deletePlan) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-[var(--text)]">
          Delete <strong>{node.name}</strong> and its{' '}
          <strong className="tabular-nums">{deletePlan.removedNodeIds.size}</strong> collection(s), removing{' '}
          <strong className="tabular-nums">{deletePlan.removedCardCount}</strong> card(s)?
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="danger" onClick={() => { deleteNode(node.id); onClose(); }}>
            Delete Permanently
          </Button>
        </div>
      </div>
    );
  }

  if (mode === 'move' && node) {
    return (
      <div className="space-y-3">
        <select
          value={moveTargetId}
          onChange={(e) => setMoveTargetId(e.target.value)}
          className="w-full h-9 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-sm text-[var(--text)]"
        >
          <option value="">Top level (no parent)</option>
          {moveOptions.map((opt) => (
            <option key={opt.id} value={opt.id}>
              [{COLLECTION_KIND_LABEL[opt.kind]}] {opt.name}
            </option>
          ))}
        </select>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={() => { moveNode(node.id, moveTargetId || null); onClose(); }}>
            Move
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        if (mode === 'create') createNode(kind, name, parentNodeId);
        if (mode === 'rename' && node) renameNode(node.id, name);
        onClose();
      }}
      className="space-y-3"
    >
      {mode === 'create' && (
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value as CollectionKind)}
          className="w-full h-9 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-sm text-[var(--text)]"
        >
          <option value="year">Year</option>
          <option value="semester">Semester</option>
          <option value="course">Course</option>
          <option value="topic">Topic (holds cards)</option>
        </select>
      )}
      <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Name..." />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary">{mode === 'create' ? 'Create' : 'Save'}</Button>
      </div>
    </form>
  );
}
