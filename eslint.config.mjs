import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';

const moduleIds = ['notes', 'reminders', 'network', 'console', 'flashcards', 'toolbox', 'focus', 'settings', 'secrets', 'ports', 'logs', 'launcher'];

const moduleBoundaryConfigs = moduleIds.map((mod) => ({
  files: [`src/modules/${mod}/**/*.ts`, `src/modules/${mod}/**/*.tsx`],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: moduleIds
          .filter((other) => other !== mod)
          .map((other) => ({
            group: [`@/modules/${other}`, `@/modules/${other}/*`, `../${other}`, `../${other}/*`],
            message: `Modules must never import each other (${mod} -> ${other}).`,
          })),
      },
    ],
  },
}));

export default [
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      'src/vendor/**',
      '.playwright-cli/**',
      'public/**',
      'scripts/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.ts', '**/*.tsx'],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      globals: {
        window: 'readonly',
        document: 'readonly',
        console: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        setInterval: 'readonly',
        clearInterval: 'readonly',
        URL: 'readonly',
        URLSearchParams: 'readonly',
        Blob: 'readonly',
        HTMLElement: 'readonly',
        HTMLInputElement: 'readonly',
        HTMLButtonElement: 'readonly',
        PointerEvent: 'readonly',
        KeyboardEvent: 'readonly',
        React: 'readonly',
        __dirname: 'readonly',
        process: 'readonly',
      },
    },
    plugins: {
      'react-hooks': reactHooks,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  ...moduleBoundaryConfigs,
  {
    files: ['src/tools/**/*.ts', 'src/tools/**/*.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/modules/*', '**/modules/*'],
              message: 'Tools must never import from src/modules/*.',
            },
            {
              group: ['@/shell/chrome', '@/shell/chrome/*', '**/shell/chrome/*'],
              message: 'Tools must never import from src/shell/chrome/*.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/ui/**/*.ts', 'src/ui/**/*.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/modules/*', '@/tools/*', '@/shell/*'],
              message: 'UI primitives must remain decoupled from shell, modules, and tools.',
            },
          ],
        },
      ],
    },
  },
];
