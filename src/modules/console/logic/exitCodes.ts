// Phase 8h — signed exit codes with plain-language explanations.
// Windows can surface negative Node/libuv codes (for example -4058 ENOENT);
// the badge must keep the sign and explain what it means.

export type ExitTone = 'ok' | 'warn' | 'danger';

export interface ExitCodeDescription {
  code: number | null;
  /** The code exactly as reported, including a leading minus when present. */
  signed: string | null;
  label: string;
  detail: string;
  tone: ExitTone;
}

const KNOWN: Record<number, Omit<ExitCodeDescription, 'code' | 'signed'>> = {
  0: {
    label: 'Success',
    detail: 'The command finished successfully.',
    tone: 'ok',
  },
  1: {
    label: 'Failed',
    detail: 'The command reported a general failure. Check the output above.',
    tone: 'danger',
  },
  2: {
    label: 'Configuration error',
    detail: 'The command rejected its arguments or configuration.',
    tone: 'danger',
  },
  126: {
    label: 'Cannot execute',
    detail: 'The command exists but is not executable.',
    tone: 'danger',
  },
  127: {
    label: 'Command not found',
    detail: 'The command was not found. Check the program name and PATH.',
    tone: 'danger',
  },
  130: {
    label: 'Stopped',
    detail: 'Stopped by Ctrl+C (SIGINT).',
    tone: 'warn',
  },
  143: {
    label: 'Stopped',
    detail: 'Stopped by a terminate signal (SIGTERM).',
    tone: 'warn',
  },
  [-4058]: {
    label: 'File or folder not found (ENOENT)',
    detail: 'A file or folder the command needed does not exist. Check the path and package.json.',
    tone: 'danger',
  },
  [-4092]: {
    label: 'Permission denied (EACCES)',
    detail: 'Windows denied access to a file or folder.',
    tone: 'danger',
  },
  [-4048]: {
    label: 'Operation not permitted (EPERM)',
    detail: 'The command is not allowed to perform that operation.',
    tone: 'danger',
  },
};

export function describeExitCode(code: number | null | undefined): ExitCodeDescription {
  if (code === null || code === undefined) {
    return {
      code: null,
      signed: null,
      label: 'No exit code',
      detail: 'The command did not report an exit code. Check the error above.',
      tone: 'danger',
    };
  }

  const known = KNOWN[code];
  if (known) return { code, signed: String(code), ...known };

  if (code < 0) {
    return {
      code,
      signed: String(code),
      label: 'System error',
      detail: `Node/libuv reported ${code}. Check the output above.`,
      tone: 'danger',
    };
  }

  return {
    code,
    signed: String(code),
    label: 'Failed',
    detail: `The command exited with code ${code}. Check the output above.`,
    tone: 'danger',
  };
}
