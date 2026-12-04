import React from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  CheckCircle2,
  CircleSlash,
  FolderOpen,
  MessageSquare,
} from 'lucide-react';
import type { AnimationLevel } from '@/contract';
import type { ConsoleCommandPlan } from '@/core/commandMatcher';
import { cn } from '@/lib/utils';
import { Badge, Button } from '@/ui/primitives';
import { getMotionTransition } from '@/ui/motion';
import { describeExitCode } from './logic/exitCodes';
import {
  formatDuration,
  type ConsoleChatMessage,
  type ConsoleChoiceOption,
  type ConsoleChoicesMessage,
} from './logic/chat';
import { NetworkCard } from './NetworkCard';
import { OutputPanel } from './OutputPanel';
import { RiskPlanCard } from './RiskPlanCard';

export interface ChatThreadProps {
  messages: readonly ConsoleChatMessage[];
  animation: AnimationLevel;
  busyPlanId: string | null;
  onRunPlan: (messageId: string, plan: ConsoleCommandPlan) => void;
  onCancelPlan: (messageId: string) => void;
  onStop: () => void;
  onClearOutput: (messageId: string) => void;
  onChoice: (message: ConsoleChoicesMessage, option: ConsoleChoiceOption) => void;
  onRunSubfolder: (
    subfolder: string,
    plan?: ConsoleCommandPlan,
    planMessageId?: string,
  ) => void;
  speedTestBusy: boolean;
  onRunSpeedTest: (messageId: string) => void;
}

function MessageShell({
  children,
  align,
}: {
  children: React.ReactNode;
  align: 'left' | 'right';
}): React.ReactElement {
  return (
    <div className={cn('flex', align === 'right' ? 'justify-end' : 'justify-start')}>
      <div className={cn('min-w-0', align === 'right' ? 'max-w-[85%]' : 'w-full max-w-[92%]')}>
        {children}
      </div>
    </div>
  );
}

function ResultCard({ message }: { message: Extract<ConsoleChatMessage, { kind: 'result' }> }) {
  const exit = describeExitCode(message.exitCode);
  const stopped = message.stopped || message.exitCode === 130;
  const Icon = stopped ? CircleSlash : exit.tone === 'ok' ? CheckCircle2 : AlertTriangle;
  return (
    <div
      data-testid="console-result-card"
      className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] p-3 space-y-1.5"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Icon
          className={cn(
            'w-4 h-4 shrink-0',
            stopped
              ? 'text-[var(--text-muted)]'
              : exit.tone === 'ok'
                ? 'text-[var(--ok)]'
                : 'text-[var(--danger)]',
          )}
          aria-hidden="true"
        />
        <span className="text-xs font-medium text-[var(--text)]">
          {stopped ? 'Stopped by you' : exit.label}
        </span>
        <Badge tone={exit.tone}>Exit {exit.signed}</Badge>
        <span className="text-[10px] text-[var(--text-muted)]">
          {formatDuration(message.durationMs)} · {message.lineCount} output lines
        </span>
      </div>
      <code className="block text-[11px] text-[var(--text-muted)] break-all">
        {message.command}
      </code>
      {!stopped && <p className="text-xs text-[var(--text-muted)]">{exit.detail}</p>}
    </div>
  );
}

function ErrorCard({
  message,
  onRunSubfolder,
}: {
  message: Extract<ConsoleChatMessage, { kind: 'error' }>;
  onRunSubfolder: ChatThreadProps['onRunSubfolder'];
}): React.ReactElement {
  const exit = message.exitCode !== undefined && message.exitCode !== null
    ? describeExitCode(message.exitCode)
    : null;
  return (
    <div
      data-testid="console-error-card"
      role="alert"
      className="rounded-[var(--radius-md)] border border-[var(--danger)] bg-[var(--danger-soft)] p-3 space-y-2"
    >
      <div className="flex items-start gap-2">
        <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-[var(--danger)]" aria-hidden="true" />
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-medium text-[var(--text)]">{message.message}</p>
          {exit && <p className="text-xs text-[var(--text-muted)]">{exit.detail}</p>}
          {message.detail && message.detail !== message.message && (
            <p className="text-[11px] text-[var(--text-muted)] break-words">{message.detail}</p>
          )}
          {message.plan && (
            <p className="text-[11px] text-[var(--text-muted)] flex items-center gap-1 break-all">
              <FolderOpen className="w-3 h-3 shrink-0" aria-hidden="true" />
              {message.plan.cwd}
            </p>
          )}
        </div>
      </div>
      {message.subfolders && message.subfolders.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-[var(--text-muted)]">Run from:</span>
          {message.subfolders.map((subfolder) => (
            <Button
              key={subfolder}
              size="sm"
              variant="secondary"
              data-testid={`console-preflight-subfolder-${subfolder}`}
              onClick={() => onRunSubfolder(subfolder, message.plan, message.planMessageId)}
            >
              {subfolder}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}

function ChoicesCard({
  message,
  onChoice,
}: {
  message: ConsoleChoicesMessage;
  onChoice: (message: ConsoleChoicesMessage, option: ConsoleChoiceOption) => void;
}): React.ReactElement {
  return (
    <div
      data-testid="console-choices-card"
      className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] p-3 space-y-2"
    >
      <div className="flex items-start gap-2">
        <MessageSquare className="w-4 h-4 mt-0.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
        <p className="text-xs text-[var(--text)]">{message.text}</p>
      </div>
      {message.options.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pl-6">
          {message.options.map((option) => (
            <Button
              key={option.id}
              size="sm"
              variant="secondary"
              data-testid={`console-choice-${option.id}`}
              onClick={() => onChoice(message, option)}
            >
              {option.label}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}

export function ChatThread({
  messages,
  animation,
  busyPlanId,
  onRunPlan,
  onCancelPlan,
  onStop,
  onClearOutput,
  onChoice,
  onRunSubfolder,
  speedTestBusy,
  onRunSpeedTest,
}: ChatThreadProps): React.ReactElement {
  return (
    <div className="space-y-3" data-testid="console-chat-thread">
      {messages.map((message) => {
        const entered =
          animation === 'off'
            ? false
            : { opacity: 0, y: 6, transition: getMotionTransition(animation, 'fast') };
        return (
          <motion.div
            key={message.id}
            initial={entered}
            animate={{ opacity: 1, y: 0 }}
            transition={getMotionTransition(animation, 'fast')}
            data-message-kind={message.kind}
          >
            {message.kind === 'text' && message.role === 'user' && (
              <MessageShell align="right">
                <div
                  data-testid="console-message-user"
                  className="rounded-[var(--radius-md)] rounded-br-[var(--radius-sm)] bg-[var(--accent)] px-3 py-2 text-sm text-[var(--accent-contrast)] whitespace-pre-wrap break-words"
                >
                  {message.text}
                </div>
              </MessageShell>
            )}

            {message.kind === 'text' && message.role === 'assistant' && (
              <MessageShell align="left">
                <div
                  data-testid="console-message-assistant"
                  className={cn(
                    'rounded-[var(--radius-md)] rounded-bl-[var(--radius-sm)] border px-3 py-2 text-sm whitespace-pre-wrap break-words',
                    message.tone === 'danger'
                      ? 'border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--text)]'
                      : message.tone === 'warn'
                        ? 'border-[var(--warn)] bg-[var(--warn-soft)] text-[var(--text)]'
                        : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)]',
                  )}
                >
                  {message.text}
                </div>
              </MessageShell>
            )}

            {message.kind === 'plan' &&
              (message.status === 'dismissed' ? (
                <MessageShell align="left">
                  <p className="text-xs text-[var(--text-muted)]">
                    Plan dismissed: <code>{message.plan.resolvedCommand}</code>
                  </p>
                </MessageShell>
              ) : (
                <RiskPlanCard
                  plan={message.plan}
                  running={message.status === 'running' || busyPlanId === message.id}
                  onRun={(plan) => onRunPlan(message.id, plan)}
                  onCancel={() => onCancelPlan(message.id)}
                />
              ))}

            {message.kind === 'output' && (
              <OutputPanel
                lines={message.lines}
                running={message.running}
                exitCode={message.exitCode}
                commandLabel={message.command}
                onStop={onStop}
                onClear={() => onClearOutput(message.id)}
              />
            )}

            {message.kind === 'result' && <ResultCard message={message} />}

            {message.kind === 'error' && (
              <ErrorCard message={message} onRunSubfolder={onRunSubfolder} />
            )}

            {message.kind === 'choices' && <ChoicesCard message={message} onChoice={onChoice} />}

            {message.kind === 'network' && (
              <NetworkCard
                message={message}
                busy={speedTestBusy}
                onRunSpeedTest={() => onRunSpeedTest(message.id)}
              />
            )}
          </motion.div>
        );
      })}
    </div>
  );
}
