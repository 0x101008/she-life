import js from '@eslint/js';

const browserGlobals = {
  window: 'readonly', document: 'readonly', navigator: 'readonly', location: 'readonly',
  localStorage: 'readonly', sessionStorage: 'readonly', fetch: 'readonly', caches: 'readonly',
  self: 'readonly', indexedDB: 'readonly', requestAnimationFrame: 'readonly',
  cancelAnimationFrame: 'readonly', setTimeout: 'readonly', clearTimeout: 'readonly',
  setInterval: 'readonly', clearInterval: 'readonly', console: 'readonly', URL: 'readonly',
  URLSearchParams: 'readonly', Blob: 'readonly', FileReader: 'readonly', Image: 'readonly',
  AbortController: 'readonly', TextDecoder: 'readonly', TextEncoder: 'readonly',
  crypto: 'readonly', performance: 'readonly', getComputedStyle: 'readonly',
  Audio: 'readonly', AudioContext: 'readonly', CustomEvent: 'readonly', Event: 'readonly',
  HTMLElement: 'readonly', Node: 'readonly', Element: 'readonly', MutationObserver: 'readonly',
  IntersectionObserver: 'readonly', ResizeObserver: 'readonly', matchMedia: 'readonly',
  structuredClone: 'readonly', queueMicrotask: 'readonly', alert: 'readonly', confirm: 'readonly',
  HTMLInputElement: 'readonly', SVGElement: 'readonly', DOMParser: 'readonly', btoa: 'readonly',
  atob: 'readonly', history: 'readonly', screen: 'readonly', devicePixelRatio: 'readonly',
  innerWidth: 'readonly', innerHeight: 'readonly', scrollY: 'readonly', Notification: 'readonly',
  BroadcastChannel: 'readonly', Response: 'readonly', Request: 'readonly', CompressionStream: 'readonly',
  DecompressionStream: 'readonly', ReadableStream: 'readonly', WritableStream: 'readonly',
  AbortSignal: 'readonly', WebSocket: 'readonly', Worker: 'readonly', SharedWorker: 'readonly',
  TransformStream: 'readonly', CSS: 'readonly', ImageData: 'readonly', Path2D: 'readonly',
};

const nodeGlobals = {
  process: 'readonly', console: 'readonly', Buffer: 'readonly', URL: 'readonly',
  URLSearchParams: 'readonly', setTimeout: 'readonly', clearTimeout: 'readonly',
  setInterval: 'readonly', clearInterval: 'readonly', fetch: 'readonly',
  TextDecoder: 'readonly', TextEncoder: 'readonly', crypto: 'readonly',
  __dirname: 'readonly', __filename: 'readonly', structuredClone: 'readonly',
  AbortController: 'readonly', AbortSignal: 'readonly', Response: 'readonly', Request: 'readonly',
  Headers: 'readonly', CompressionStream: 'readonly', BroadcastChannel: 'readonly',
};

const common = {
  ...js.configs.recommended.rules,
  'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none' }],
  'no-empty': ['warn', { allowEmptyCatch: true }],
  eqeqeq: ['warn', 'smart'],
  'no-var': 'warn',
  'prefer-const': 'warn',
};

export default [
  { ignores: ['node_modules/**', 'dist/**'] },
  {
    files: ['public/**/*.js', 'public/**/*.mjs'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: browserGlobals },
    rules: common,
  },
  {
    // service worker：没有 import，但有 self/importScripts
    files: ['public/sw.js'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'script',
      globals: { ...browserGlobals, importScripts: 'readonly', skipWaiting: 'readonly', clients: 'readonly' },
    },
    rules: common,
  },
  {
    // 浏览器里跑的共享模块
    files: ['shared/**/*.mjs'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: browserGlobals },
    rules: common,
  },
  {
    files: ['*.mjs', 'scripts/**/*.mjs'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: nodeGlobals },
    rules: common,
  },
];
