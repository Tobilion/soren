import React from 'react';
import { Terminal } from 'lucide-react';
import type { WindowProps } from '@/contract';
import type { ConsoleProject } from '@/contract/consoleEngine';
import { useServiceStatusStore } from '@/core/services/serviceStatusStore';
import { getServices } from '@/services';
import type { ConsoleHistoryEntry } from '@/services/console/console.types';
import { useThemeStore } from '@/shell/theme/themeStore';
import { effectiveAnimationLevel } from '@/ui/motion';
import { Badge, Button, Dialog, EmptyState, ErrorState, Skeleton } from '@/ui/primitives';
import { ChatComposer } from './ChatComposer';
import { ChatSidebar } from './ChatSidebar';
import { ChatThread } from './ChatThread';
import { ConsoleHeader } from './ConsoleHeader';
import {
  createTextMessage,
  findConversationWithMessage,
  updateChatMessage,
  type ConsoleChoiceOption,
  type ConsoleChoicesMessage,
} from './logic/chat';
import { matchNetworkSkill } from './logic/networkSkills';
import { useConsoleConversations } from './useConsoleConversations';
import { useConsoleHandoff } from './useConsoleHandoff';
import { useConsoleNetworkSkills } from './useConsoleNetworkSkills';
import { useConsoleRuns } from './useConsoleRuns';

export function ConsoleWindow(_props: WindowProps): React.ReactElement {
  const [input, setInput] = React.useState('');
  const [history, setHistory] = React.useState<ConsoleHistoryEntry[]>([]);
  const [historyState, setHistoryState] = React.useState<'loading' | 'ready' | 'error'>('loading');
  const [historyError, setHistoryError] = React.useState<string | null>(null);
  const [historyTick, setHistoryTick] = React.useState(0);

  const [projects, setProjects] = React.useState<readonly ConsoleProject[]>([]);
  const [projectsState, setProjectsState] = React.useState<'loading' | 'ready' | 'error'>('loading');
  const [projectError, setProjectError] = React.useState<string | null>(null);
  const [addingProject, setAddingProject] = React.useState(false);

  const threadEndRef = React.useRef<HTMLDivElement | null>(null);

  const animationSetting = useThemeStore((s) => s.settings.animation);
  const animation = effectiveAnimationLevel(animationSetting);

  const consoleStatus = useServiceStatusStore((s) =>
    s.statuses.find((entry) => entry.id === 'console'),
  );
  const retryConsole = useServiceStatusStore((s) => s.retry);
  const engineBooting =
    consoleStatus?.state === 'starting' || consoleStatus?.state === 'degraded';
  const engineFailed = consoleStatus?.state === 'failed';

  const conversations = useConsoleConversations();
  const runs = useConsoleRuns({
    conversationsRef: conversations.conversationsRef,
    appendMessage: conversations.appendMessage,
    mutateConversation: conversations.mutateConversation,
    onRunFinished: () => setHistoryTick((tick) => tick + 1),
  });
  const networkSkills = useConsoleNetworkSkills({
    appendMessage: conversations.appendMessage,
    mutateConversation: conversations.mutateConversation,
  });
  const {
    runSkill: runNetworkSkill,
    runSpeedTest,
    runningSpeedTest,
    consentOpen,
    approveConsent,
    useFallback,
    cancelConsent,
  } = networkSkills;
  useConsoleHandoff({
    chatState: conversations.chatState,
    addConversation: conversations.addConversation,
  });

  const activeConversation =
    conversations.conversations.find(
      (conversation) => conversation.id === conversations.activeId,
    ) ?? null;

  React.useEffect(() => {
    void useServiceStatusStore.getState().hydrate();
  }, []);

  React.useEffect(() => {
    let active = true;
    void getServices()
      .console.refreshProjects()
      .then((res) => {
        if (!active) return;
        if (res.ok) {
          setProjects(res.value);
          setProjectsState('ready');
          setProjectError(null);
        } else {
          setProjectsState('error');
          setProjectError(res.error.message);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    let active = true;
    void getServices()
      .console.getHistory()
      .then((res) => {
        if (!active) return;
        if (!res.ok) {
          setHistoryError(res.error.message);
          setHistoryState('error');
          return;
        }
        setHistory(res.value);
        setHistoryError(null);
        setHistoryState('ready');
      });
    return () => {
      active = false;
    };
  }, [historyTick]);

  React.useEffect(() => {
    threadEndRef.current?.scrollIntoView({ block: 'end' });
  }, [activeConversation?.messages.length, activeConversation?.messages]);

  const sendText = React.useCallback(
    (text: string, conversationOverride?: string) => {
      const trimmed = text.trim();
      if (!trimmed || runs.interpreting || runs.runningPlanId) return;
      let conversationId = conversationOverride ?? conversations.activeId;
      if (
        !conversationId ||
        !conversations.conversationsRef.current.some((item) => item.id === conversationId)
      ) {
        conversationId = conversations.newConversation();
      }
      if (!conversationOverride) setInput('');
      const skill = matchNetworkSkill(trimmed);
      if (skill) {
        conversations.appendMessage(conversationId, createTextMessage('user', trimmed));
        void runNetworkSkill(conversationId, skill);
        return;
      }
      void runs.send(conversationId, trimmed);
    },
    [conversations, runNetworkSkill, runs],
  );

  const handleRunSpeedTest = React.useCallback(
    (messageId: string) => {
      if (!activeConversation) return;
      void runSpeedTest(activeConversation.id, messageId);
    },
    [activeConversation, runSpeedTest],
  );

  const handleChoice = React.useCallback(
    (message: ConsoleChoicesMessage, option: ConsoleChoiceOption) => {
      const conversation = findConversationWithMessage(
        conversations.conversationsRef.current,
        message.id,
      );
      if (!conversation) return;
      conversations.mutateConversation(conversation.id, (current) =>
        updateChatMessage(current, message.id, (entry) =>
          entry.kind === 'choices'
            ? { ...entry, options: [], text: `${entry.text} → ${option.label}` }
            : entry,
        ),
      );
      if (option.kind === 'suggestion') {
        sendText(option.label, conversation.id);
        return;
      }
      sendText(`${message.rawInput ?? ''} in ${option.id}`, conversation.id);
    },
    [conversations, sendText],
  );

  const { runSubfolder } = runs;
  const handleRunSubfolder = React.useCallback(
    (subfolder: string, plan?: Parameters<typeof runSubfolder>[2], planMessageId?: string) => {
      if (!plan) return;
      const conversation = planMessageId
        ? findConversationWithMessage(conversations.conversations, planMessageId)
        : activeConversation;
      if (!conversation) return;
      runSubfolder(conversation.id, planMessageId, plan, subfolder);
    },
    [activeConversation, conversations.conversations, runSubfolder],
  );

  const handleAddProject = async () => {
    setAddingProject(true);
    const res = await getServices().console.registerPickedProject();
    setAddingProject(false);
    if (!res.ok) {
      setProjectError(res.error.message);
      return;
    }
    if (res.value) {
      setProjects([...getServices().console.getProjects()]);
      setProjectsState('ready');
      setProjectError(null);
    }
  };

  const handleTogglePin = async (id: string) => {
    const res = await getServices().console.togglePinHistory(id);
    if (res.ok) setHistory(res.value);
  };

  const handleClearHistory = async () => {
    await getServices().console.clearHistory();
    setHistory([]);
  };

  const suggestions = [
    ...(projects[0]
      ? [
          `start the dev server for ${projects[0].id}`,
          `run tests in ${projects[0].id}`,
          'git status',
        ]
      : []),
    'am I online',
    'run a speed test',
  ];

  return (
    <div
      data-testid="console-window"
      data-motion={animation}
      className="h-full flex bg-[var(--surface)] text-[var(--text)] font-ui min-h-0"
    >
      <ChatSidebar
        conversations={conversations.conversations}
        activeId={conversations.activeId}
        loading={conversations.chatState === 'loading'}
        history={history}
        historyLoading={historyState === 'loading'}
        onNew={() => {
          conversations.newConversation();
          setInput('');
        }}
        onSelect={conversations.setActiveId}
        onRename={conversations.renameConversation}
        onDelete={conversations.deleteConversation}
        onRerunHistory={(command) => sendText(command)}
        onTogglePinHistory={(id) => void handleTogglePin(id)}
        onClearHistory={() => void handleClearHistory()}
      />

      <div className="flex-1 min-w-0 flex flex-col min-h-0">
        <ConsoleHeader
          projects={projects}
          projectsState={projectsState}
          projectError={projectError}
          addingProject={addingProject}
          engineBooting={engineBooting}
          engineFailed={engineFailed}
          engineDetail={consoleStatus?.detail ?? null}
          onAddProject={() => void handleAddProject()}
          onRetryEngine={() => retryConsole('console')}
        />

        <div
          data-testid="console-chat-scroll"
          className="flex-1 min-h-0 overflow-y-auto px-4 py-3"
        >
          {conversations.chatState === 'loading' ? (
            <div className="space-y-2.5">
              <Skeleton className="h-16" />
              <Skeleton className="h-24" />
            </div>
          ) : conversations.chatState === 'error' ? (
            <ErrorState
              title="Console storage error"
              message="Could not load saved conversations."
              details={conversations.chatError ?? undefined}
              onRetry={conversations.reload}
            />
          ) : activeConversation && activeConversation.messages.length > 0 ? (
            <>
              <ChatThread
                messages={activeConversation.messages}
                animation={animation}
                busyPlanId={runs.runningPlanId}
                onRunPlan={(messageId, plan) =>
                  void runs.runPlan(activeConversation.id, messageId, plan)
                }
                onCancelPlan={runs.cancelPlan}
                onStop={runs.stop}
                onClearOutput={runs.clearOutput}
                onChoice={handleChoice}
                onRunSubfolder={handleRunSubfolder}
                speedTestBusy={runningSpeedTest}
                onRunSpeedTest={handleRunSpeedTest}
              />
              <div ref={threadEndRef} aria-hidden="true" />
            </>
          ) : (
            <div className="h-full flex flex-col items-center justify-center gap-3">
              <EmptyState
                title="Ask Console to run something"
                description="Describe a task in plain language or type a shell command. You will always see a plan before anything runs."
                illustration={<Terminal className="w-8 h-8 text-[var(--text-muted)]" />}
              />
              {suggestions.length > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {suggestions.map((suggestion) => (
                    <Button
                      key={suggestion}
                      size="sm"
                      variant="secondary"
                      onClick={() => sendText(suggestion)}
                    >
                      {suggestion}
                    </Button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 px-4 py-1.5 text-[10px] text-[var(--text-muted)]">
          <span>
            {runs.interpreting
              ? 'Matching your request…'
              : runs.runningPlanId
                ? 'A command is running. Stop it before starting another.'
                : historyState === 'error'
                  ? `History unavailable: ${historyError ?? 'unknown error'}`
                  : 'Deterministic matcher · no command runs without Run'}
          </span>
          {activeConversation && activeConversation.messages.length > 0 && (
            <Badge tone="neutral">{activeConversation.messages.length} messages</Badge>
          )}
        </div>

        <ChatComposer
          value={input}
          onChange={setInput}
          onSend={() => sendText(input)}
          disabled={conversations.chatState !== 'ready'}
          busy={runs.interpreting || runs.runningPlanId !== null}
          placeholder={
            engineBooting
              ? 'Type now — your message is kept while Console starts'
              : projects[0]
                ? `Ask Console to run something for ${projects[0].id}…`
                : 'Ask about your connection or add a project…'
          }
        />
      </div>

      <Dialog
        open={consentOpen}
        onOpenChange={(open) => {
          if (!open) cancelConsent();
        }}
        title="Run a real speed test?"
        description="Soren can use your installed Ookla Speedtest CLI. It transfers data to a test server; on a metered connection this may incur charges. Consent is stored on this device and is required before the CLI runs with license/GDPR acceptance flags. Without consent, the NetPulse fallback measures latency only."
      >
        <div className="flex flex-wrap justify-end gap-2 mt-2">
          <Button
            size="sm"
            variant="secondary"
            data-testid="console-speedtest-fallback-btn"
            onClick={useFallback}
          >
            Use fallback (latency only)
          </Button>
          <Button
            size="sm"
            variant="primary"
            data-testid="console-speedtest-consent-btn"
            onClick={() => void approveConsent()}
          >
            Allow Ookla CLI once, remember choice
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
