import {appSchema, tableSchema} from '@nozbe/watermelondb';

export default appSchema({
  version: 1,
  tables: [
    tableSchema({
      name: 'messages',
      columns: [
        {name: 'content', type: 'string'},
        {name: 'sender_id', type: 'string'},
        {name: 'conversation_id', type: 'string', isIndexed: true},
        {name: 'is_sent', type: 'boolean'},
        {name: 'created_at', type: 'number'},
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
