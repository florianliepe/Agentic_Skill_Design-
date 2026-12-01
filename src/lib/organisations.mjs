export function organisationRegistry(raw,defaultUrl){
 const values=raw?JSON.parse(raw):[{id:'dekra',label:'DEKRA',personalApiUrl:defaultUrl}];
 if(!Array.isArray(values)||!values.length||values.length>50||new Set(values.map(x=>x.id)).size!==values.length)throw new Error('Invalid organisation registry');
 for(const x of values)if(!/^[a-z][a-z0-9-]{1,39}$/.test(x.id)||typeof x.label!=='string'||x.label.length>120||!/^https:\/\/[^\s]+$/.test(x.personalApiUrl))throw new Error('Invalid organisation endpoint');
 return values.map(x=>({id:x.id,label:x.label,personalApiUrl:x.personalApiUrl}));
}
