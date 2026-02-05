import {Model, Query} from '@nozbe/watermelondb';
import {field, date, readonly, children} from '@nozbe/watermelondb/decorators';
import Message from './Message';

export default class Conversation extends Model {
  //This is the table name
  static table = 'conversations';

  //We are defining the associations between the tables
  static associations = {
    messages: {type: 'has_many' as const, foreignKey: 'conversation_id'},
  };

  @field('title') title!: string;
  @field('last_message') lastMessage!: string | null;
  @field('participant_ids') participantIds!: string;
  @readonly @date('created_at') createdAt!: Date;
  @readonly @date('updated_at') updatedAt!: Date;

  @children('messages') messages!: Query<Message>;
}
