import {sql} from 'drizzle-orm';
import {businessPartiesTable} from '@workspace/db';
export const partyListCity=sql<string | null>`coalesce((select nullif(trim(pa.city),'') from party_addresses pa where pa.organization_id=${businessPartiesTable.organizationId} and pa.party_id=${businessPartiesTable.id} and nullif(trim(pa.city),'') is not null order by pa.is_default_billing desc,pa.updated_at desc,pa.id limit 1),nullif(trim(${businessPartiesTable.city}),''))`;
