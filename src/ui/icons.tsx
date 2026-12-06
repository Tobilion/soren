import type React from 'react';
import {
  Activity,
  Bell,
  Binary,
  Braces,
  Calculator,
  CheckSquare,
  Clock,
  FileText,
  Focus,
  Folder,
  FolderGit2,
  Home,
  Info,
  Layers,
  Palette,
  PlugZap,
  Plus,
  Regex,
  Ruler,
  ScrollText,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Terminal,
  Timer,
  Trash2,
  Wrench,
} from 'lucide-react';
import type { IconId } from '@/contract';

const ICON_MAP: Record<
  IconId,
  React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>
> = {
  home: Home,
  notes: FileText,
  reminders: CheckSquare,
  network: Activity,
  console: Terminal,
  flashcards: Layers,
  toolbox: Wrench,
  focus: Focus,
  settings: Settings,
  logs: ScrollText,
  launcher: FolderGit2,
  ports: PlugZap,
  secrets: ShieldAlert,
  calculator: Calculator,
  ruler: Ruler,
  braces: Braces,
  binary: Binary,
  regex: Regex,
  palette: Palette,
  timer: Timer,
  clock: Clock,
  bell: Bell,
  capture: Plus,
  search: Search,
  folder: Folder,
  terminal: Terminal,
  sparkles: Sparkles,
  trash: Trash2,
  info: Info,
};

export function AppIcon({
  id,
  className = 'w-5 h-5',
}: {
  id: IconId;
  className?: string;
}): React.ReactElement {
  const Component = ICON_MAP[id] ?? FileText;
  return <Component className={className} aria-hidden={true} />;
}
