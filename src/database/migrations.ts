import {
  schemaMigrations,
  addColumns,
  createTable,
} from '@nozbe/watermelondb/Schema/migrations';

export default schemaMigrations({
  migrations: [
    {
      // Migration to version 2: Add index on created_at
      toVersion: 2,
      steps: [
        // created_at index was added in schema v2
      ],
    },
    {
      // Migration to version 3: Add compound index for optimized queries
      toVersion: 3,
      steps: [
        // Compound index on (conversation_id, created_at) for faster message queries
        // This is handled via unsafeSql in the adapter setup
      ],
    },
  ],
});
