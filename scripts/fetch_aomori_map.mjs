/* 以 OpenStreetMap API 更新一次性向量圖資快照。 */
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';

const directory=resolve(process.argv[2] || 'map-sources');
const selection=new Set(process.argv.slice(3));
const overpass='https://maps.mail.ru/osm/tools/overpass/api/interpreter';
const region='40.57,140.45,41.02,141.02';
const inner='40.65,140.54,40.93,140.95';
const selectors = [
  ['overview', `(way[highway~"^(motorway|trunk|primary|secondary)$"](${region});way[railway~"^(rail|tram)$"](${region});way[waterway~"^(river|canal)$"](${region});way[natural=coastline](40.76,140.48,41.10,141.12);)`],
  ['surface', `(way[natural=water](${region});rel[type=multipolygon][natural=water](${region});way[leisure~"^(park|garden|nature_reserve|golf_course)$"](${region});rel[type=multipolygon][leisure~"^(park|garden|nature_reserve)$"](${region});way[landuse=forest](${region});way[natural=wood](${region});)`],
  ['local-roads', `(way[highway~"^(tertiary|pedestrian|cycleway)$"](${region});way[highway=unclassified](${inner});)`]
];

// 中央商業區建物較密集，外區則以代表景點和區域中心作細部快照。
const areas={
 'aomori-station':[140.724,40.816,140.744,40.838],
 'aomori-east':[140.743,40.811,140.767,40.839],
 'waterfront-west':[140.706,40.817,140.727,40.845],
 'shin-aomori':[140.677,40.814,140.709,40.844],
 'sannai':[140.679,40.797,140.719,40.819],
 'tsutsui':[140.741,40.794,140.769,40.816],
 'namioka':[140.557,40.694,140.624,40.728],
 'asamushi':[140.850,40.878,140.900,40.915],
 'komakino':[140.701,40.714,140.765,40.759],
 'hakkoda':[140.789,40.653,140.878,40.703],
 'jogakura':[140.796,40.631,140.867,40.659]
};

async function save(file,url,valid,cap=24_000_000) {
  const target=join(directory,file);
  const exists=await readFile(target).catch(error=>{if(error.code!=='ENOENT')throw error;return null;});
  if(exists&&valid(exists)){ console.log('沿用快照 '+file); return; }
  const response=await fetch(url,{
    signal:AbortSignal.timeout(42000),redirect:'error',
    headers:{'User-Agent':'AomoriCityExplorer/1.0 (one-time static tourism map snapshot)'}
  });
  if(!response.ok) throw Object.assign(Error(file+'：HTTP '+response.status),{status:response.status});
  const reader=response.body.getReader();
  const chunks=[];
  let total=0;
  for(;;) {
    const {done,value}=await reader.read();
    if(done) break;
    total+=value.byteLength;
    if(total>cap) { await reader.cancel(); throw Error(file+'：圖資超過上限'); }
    chunks.push(value);
  }
  const bytes=Buffer.concat(chunks);
  if(!valid(bytes)) throw Error(file+'：資料格式不符或查詢超時');
  await writeFile(target,bytes);
  console.log(file+' '+total.toLocaleString()+' B');
}
const json=bytes=>{ try {const data=JSON.parse(bytes);return !data.remark&&Array.isArray(data.elements)&&data.elements.length>0;} catch {return false;} };
const xml=bytes=>bytes.toString('utf8',0,70).startsWith('<?xml')&&bytes.toString('utf8',Math.max(0,bytes.length-120)).includes('</osm>');
const selected=name=>!selection.size||selection.has(name);
await mkdir(directory,{recursive:true});

// 廣域查詢逐一執行，區域圖資另走 OSM 地圖介面，減少公共服務壓力。
const overviewTask=(async()=> {
  for(const [id,query] of selectors) {
    if(!selected(id))continue;
    try { await save(id+'.json',overpass+'?data='+encodeURIComponent('[out:json][timeout:31];'+query+';out geom;'),json); }
    catch(error) {console.error(error.message);process.exitCode=1;}
  }
})();
const pending=Object.entries(areas).filter(([id])=>selected(id)||selection.has('xml'));
async function saveArea(id,box,depth=0) {
  const [w,s,e,n]=box;
  try { await save(id+'.osm','https://www.openstreetmap.org/api/0.6/map?bbox='+box.join(','),xml); }
  catch(error) {
    // OSM API 不傳回超過 5 萬節點的街區，這時把同一方框拆成四塊。
    if(error.status!==400||depth>=2) throw error;
    const x=Number(((w+e)/2).toFixed(6)),y=Number(((s+n)/2).toFixed(6));
    const quadrants=[[w,s,x,y],[x,s,e,y],[w,y,x,n],[x,y,e,n]];
    for(const [index,quadrant] of quadrants.entries()) await saveArea(id+'-'+index,quadrant,depth+1);
  }
}
const areaTasks=Array.from({length:Math.min(pending.length,3)},async()=>{
  while(pending.length) {
    const [id,box]=pending.shift();
    try { await saveArea(id,box); }
    catch(error) {console.error(error.message);process.exitCode=1;}
  }
});
await Promise.all([overviewTask,...areaTasks]);

