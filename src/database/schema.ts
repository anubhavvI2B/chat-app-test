import {appSchema, tableSchema} from '@nozbe/watermelondb';

export default appSchema({
  version: 3, // Incremented for compound index optimization
  tables: [
    tableSchema({
      name: 'messages',
      columns: [
        {name: 'content', type: 'string'},
        {name: 'sender_id', type: 'string'},
        {name: 'conversation_id', type: 'string', isIndexed: true},
        {name: 'is_sent', type: 'boolean'},
        // Index on created_at is critical for sorting/pagination performance
        {name: 'created_at', type: 'number', isIndexed: true},
        {name: 'updated_at', type: 'number'},
      ],
    }),
    tableSchema({
      name: 'conversations',
      columns: [
        {name: 'title', type: 'string'},
        {name: 'last_message', type: 'string', isOptional: true},
        {name: 'participant_ids', type: 'string'},
        {name: 'created_at', type: 'number'},
        {name: 'updated_at', type: 'number'},
      ],
    }),
  ],
});
