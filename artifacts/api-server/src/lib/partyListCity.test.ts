import {it,expect} from 'vitest';
import {sql} from 'drizzle-orm';
import {PgDialect} from 'drizzle-orm/pg-core';
import {pool} from '@workspace/db';
import {partyListCity} from './partyListCity';
it('uses default billing city, ignores foreign addresses and falls back for blank addresses',async()=>{
 const c=await pool.connect();
 try{
  await c.query('begin');
  await c.query(`create temp table business_parties(id int,organization_id int,city text);
   create temp table party_addresses(id int,organization_id int,party_id int,city text,is_default_billing boolean,updated_at timestamptz);
   insert into business_parties values(1,10,'Old city'),(2,10,'Dammam'),(3,10,'Khobar');
   insert into party_addresses values(1,10,1,'Jeddah',true,now()-interval '1 day'),(2,10,1,'Riyadh',false,now()),(3,20,2,'Foreign city',true,now()),(4,10,3,' ',true,now());`);
  const query=new PgDialect().sqlToQuery(sql`select id,${partyListCity} as city from business_parties order by id`);
  expect((await c.query(query.sql,query.params)).rows).toEqual([{id:1,city:'Jeddah'},{id:2,city:'Dammam'},{id:3,city:'Khobar'}]);
 }finally{await c.query('rollback');c.release();}
},30000);
