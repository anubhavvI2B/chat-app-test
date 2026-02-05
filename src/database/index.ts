import {Database} from '@nozbe/watermelondb';
import SQLiteAdapter from '@nozbe/watermelondb/adapters/sqlite';

import schema from './schema';
import migrations from './migrations';
import models from './models';

const adapter = new SQLiteAdapter({
  schema,
  migrations,
  // Enable JSI for better performance (recommended)
  jsi: true,
  // Called when migration is needed
  onSetUpError: error => {
    console.error('Database setup error:', error);
  },
});

const database = new Database({
  adapter,
  modelClasses: models,
});

// Create compound index for optimized message queries after database setup
// This runs once and dramatically improves query performance for chat screens
database.adapter.unsafeExecute({
  sqls: [
    [
      `CREATE INDEX IF NOT EXISTS messages_conversation_created_idx 
       ON messages (conversation_id, created_at DESC)`,
      [],
    ],
  ],
});

export default database;
export {database};
