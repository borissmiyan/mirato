import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        globals: true,
        environment: 'node',
        include: ['scripts/__tests__/**/*.test.mjs'],
        exclude: [
            'node_modules',
            'dist',
            'dist-electron',
            // Uses node:test runner, not vitest
            'scripts/__tests__/ekklesienterMigration.test.mjs',
            // Require ai-yak-harness root fixtures (setup.mjs, templates/rule-packs, supabase/tests)
            'scripts/__tests__/installer-doctor.test.mjs',
            'scripts/__tests__/profile-driven-rules.test.mjs',
            'scripts/__tests__/verify-sql-smoke.test.mjs',
        ],
    },
});
