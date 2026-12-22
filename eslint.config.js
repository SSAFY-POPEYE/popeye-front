import js from '@eslint/js'
import pluginVue from 'eslint-plugin-vue'
import globals from 'globals'

export default [
  { ignores: ['dist/', 'public/mockServiceWorker.js'] },
  js.configs.recommended,
  ...pluginVue.configs['flat/recommended'],
  {
    files: ['**/*.{js,vue}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.browser },
    },
    rules: {
      // 타입 검사를 대신한다 (CLAUDE.md "JavaScript로 안전하게 쓰기").
      'vue/no-undef-components': ['error', { ignorePatterns: ['RouterLink', 'RouterView'] }],
      'vue/no-undef-properties': 'error',
      // AI가 쓴 글은 텍스트로만 넣는다 (규칙 13).
      'vue/no-v-html': 'error',
    },
  },
  {
    // shadcn-vue CLI가 만든 코드 (실험, docs/plans/2026-12-22-shadcn-trial.md).
    // Button, Card 같은 한 단어 이름과 기본값 없는 props가 shadcn의 모양이라 그대로 둔다.
    files: ['src/shared/shadcn/**/*.vue'],
    rules: {
      'vue/multi-word-component-names': 'off',
      'vue/require-default-prop': 'off',
    },
  },
  {
    files: ['*.config.js'],
    languageOptions: { globals: { ...globals.node } },
  },
]
