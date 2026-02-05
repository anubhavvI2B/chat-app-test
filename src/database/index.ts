import {Database} from '@nozbe/watermelondb';
import SQLiteAdapter from '@nozbe/watermelondb/adapters/sqlite';

import schema from './schema';
import models from './models';

const adapter = new SQLiteAdapter({
  schema,
  // Optional: Enable JSI for better performance (recommended)
  jsi: true,
  // Optional: Called when migration is needed
  onSetUpError: error => {
    console.error('Database setup error:', error);
  },
});

const database = new Database({
  adapter,
  modelClasses: models,
});

export default database;
export {database};
