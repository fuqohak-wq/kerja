import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', 'api/**/*', 'scripts/**/*', 'server.js', 'server/**/*']
  },
  firebaseRulesPlugin.configs['flat/recommended']
];
