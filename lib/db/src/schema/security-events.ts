import {pgTable,uuid,text,integer,boolean,timestamp,index} from 'drizzle-orm/pg-core';
import {usersTable} from './foundation';
export const accountSecurityEventsTable=pgTable('account_security_events',{
 id:uuid('id').defaultRandom().primaryKey(),userId:uuid('user_id').notNull().references(()=>usersTable.id,{onDelete:'restrict'}),
 action:text('action').notNull(),result:text('result').notNull(),affectedCount:integer('affected_count').notNull().default(0),
 preserveCurrent:boolean('preserve_current').notNull(),createdAt:timestamp('created_at',{withTimezone:true}).defaultNow().notNull(),
},t=>[index('account_security_events_user_date_idx').on(t.userId,t.createdAt,t.id)]);
