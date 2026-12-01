export async function readAllRows(tableId,read){
 if(!/^[a-zA-Z0-9_-]+$/.test(tableId))throw new Error('Invalid table ID');
 const rows=[],seen=new Set();let cursor;
 do{const page=await read('/data-tables/'+tableId+'/rows?'+(cursor?'cursor='+encodeURIComponent(cursor):'limit=250'));if(!Array.isArray(page.data))throw new Error('Invalid table page');rows.push(...page.data);cursor=page.nextCursor;if(cursor){if(seen.has(cursor)||seen.size>=1000)throw new Error('Invalid table pagination');seen.add(cursor);}}while(cursor);
 return rows;
}
