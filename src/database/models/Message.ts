import {Model} from '@nozbe/watermelondb';
import {field, date, readonly, relation} from '@nozbe/watermelondb/decorators';

export default class Message extends Model {
  static table = 'messages';

  static associations = {
    conversations: {type: 'belongs_to' as const, key: 'conversation_id'},
  };

  @field('content') content!: string;
  @field('sender_id') senderId!: string;
  @field('conversation_id') conversationId!: string;
  @field('is_sent') isSent!: boolean;
  //Fields which cannot be modified
  @readonly @date('created_at') createdAt!: Date;
  @readonly @date('updated_at') updatedAt!: Date;

  @relation('conversations', 'conversation_id') conversation!: any;
}
