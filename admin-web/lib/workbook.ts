// Small dependency-free XLSX reader/writer. Plain text cells, no executable formulas.
const enc=new TextEncoder(),dec=new TextDecoder();
const xml=(s:unknown)=>String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const uint=(n:number)=>new Uint8Array(n);
function crc32(a:Uint8Array){let c=-1;for(const b of a){c^=b;for(let k=0;k<8;k++)c=c&1?(c>>>1)^0xedb88320:c>>>1;}return (c^-1)>>>0;}
function zip(files:Record<string,string>){
 const parts:Uint8Array[]=[],central:Uint8Array[]=[];let offset=0,centralSize=0;
 for(const [name,value] of Object.entries(files)){
  const n=enc.encode(name),v=enc.encode(value),crc=crc32(v),head=uint(30+n.length),h=new DataView(head.buffer);
  h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,2048,true);h.setUint32(14,crc,true);h.setUint32(18,v.length,true);h.setUint32(22,v.length,true);h.setUint16(26,n.length,true);head.set(n,30);
  const c=uint(46+n.length),d=new DataView(c.buffer);d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,2048,true);d.setUint32(16,crc,true);d.setUint32(20,v.length,true);d.setUint32(24,v.length,true);d.setUint16(28,n.length,true);d.setUint32(42,offset,true);c.set(n,46);
  parts.push(head,v);central.push(c);offset+=head.length+v.length;centralSize+=c.length;
 }
 const end=uint(22),e=new DataView(end.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(8,central.length,true);e.setUint16(10,central.length,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
 return new Blob([...parts,...central,end],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
function col(n:number){let s='';for(n++;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s;}
export function workbook(rows:unknown[][],opts:{rtl?:boolean}={}){
 const cell=(v:unknown,ref:string)=>typeof v==='number'&&Number.isFinite(v)?'<c r="'+ref+'"><v>'+v+'</v></c>':'<c r="'+ref+'" t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>';
 const content=rows.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((v,j)=>cell(v,col(j)+(i+1))).join('')+'</row>').join('');
 const rtl=opts.rtl??(typeof document!=='undefined'&&document.documentElement.dir==='rtl');
 const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 return zip({'[Content_Types].xml':'<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>','_rels/.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>','xl/workbook.xml':'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets><sheet name="CYRENE" sheetId="1" r:id="rId1"/></sheets></workbook>','xl/_rels/workbook.xml.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/worksheet" Target="worksheets/sheet1.xml"/></Relationships>','xl/worksheets/sheet1.xml':'<worksheet xmlns="'+ns+'"><sheetViews><sheetView workbookViewId="0"'+(rtl?' rightToLeft="1"':'')+'><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetData>'+content+'</sheetData></worksheet>'});
}
export function download(blob:Blob,name:string){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
const parseXml=(s:string)=>{const d=new DOMParser().parseFromString(s,'application/xml');if(d.querySelector('parsererror'))throw Error('Invalid Excel XML');return d;};
function csv(s:string){const out:string[][]=[];let r:string[]=[],v='',quoted=false;for(let i=0;i<s.length;i++){const c=s[i];if(c==='"'){if(quoted&&s[i+1]==='"'){v+='"';i++;}else quoted=!quoted;}else if(!quoted&&(c===','||c==='\n')){r.push(v.replace(/\r$/,''));v='';if(c==='\n'){out.push(r);r=[];}}else v+=c;}if(quoted)throw Error('Invalid CSV quotes');if(v||r.length)out.push([...r,v.replace(/\r$/,'')]);return out;}
export async function readWorkbook(file:File):Promise<string[][]>{
 if(file.size>5*1024*1024)throw Error('Maximum file size: 5 MB');
 if(file.name.toLowerCase().endsWith('.csv'))return csv((await file.text()).replace(/^\ufeff/,''));
 if(!file.name.toLowerCase().endsWith('.xlsx'))throw Error('Select .xlsx or .csv');
 const bytes=new Uint8Array(await file.arrayBuffer()),d=new DataView(bytes.buffer);
 let e=bytes.length-22;for(;e>=Math.max(0,bytes.length-65557);e--)if(d.getUint32(e,true)===0x06054b50)break;
 if(e<0||d.getUint32(e,true)!==0x06054b50)throw Error('Invalid Excel ZIP');
 const count=d.getUint16(e+10,true),start=d.getUint32(e+16,true);if(count>1000)throw Error('Too many workbook files');
 const files=new Map<string,{offset:number;size:number;uncompressed:number;method:number}>();let p=start;
 for(let i=0;i<count;i++){
  if(d.getUint32(p,true)!==0x02014b50)throw Error('Invalid ZIP index');
  const n=d.getUint16(p+28,true),extra=d.getUint16(p+30,true),comment=d.getUint16(p+32,true);
  files.set(dec.decode(bytes.slice(p+46,p+46+n)),{offset:d.getUint32(p+42,true),size:d.getUint32(p+20,true),uncompressed:d.getUint32(p+24,true),method:d.getUint16(p+10,true)});p+=46+n+extra+comment;
 }
 const get=async(name:string)=>{
  const f=files.get(name);if(!f)return '';if(f.uncompressed>12*1024*1024)throw Error('Workbook sheet is too large');
  if(d.getUint32(f.offset,true)!==0x04034b50)throw Error('Invalid ZIP entry');
  const begin=f.offset+30+d.getUint16(f.offset+26,true)+d.getUint16(f.offset+28,true);
  const data=bytes.slice(begin,begin+f.size);if(f.method===0)return dec.decode(data);
  if(f.method!==8)throw Error('Unsupported workbook compression');
  const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw' as CompressionFormat)).getReader();
  const chunks:Uint8Array[]=[];let size=0;
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>12*1024*1024){await reader.cancel();throw Error('Workbook sheet is too large');}chunks.push(value);}
  return new Blob(chunks).text();
 };
 const shared=await get('xl/sharedStrings.xml');const strings=shared?Array.from(parseXml(shared).getElementsByTagName('si')).map(si=>Array.from(si.getElementsByTagName('t')).map(t=>t.textContent??'').join('')):[];
 const wb=parseXml(await get('xl/workbook.xml')),rels=parseXml(await get('xl/_rels/workbook.xml.rels'));
 const first=wb.getElementsByTagName('sheet')[0];if(!first)throw Error('No worksheet');
 const target=Array.from(rels.getElementsByTagName('Relationship')).find(r=>r.getAttribute('Id')===first.getAttribute('r:id'))?.getAttribute('Target')??'worksheets/sheet1.xml';
 const sheet=parseXml(await get(target.startsWith('/')?target.slice(1):'xl/'+target));
 return Array.from(sheet.getElementsByTagName('row')).map(row=>{
  const values:string[]=[];for(const c of Array.from(row.getElementsByTagName('c'))){if(c.getElementsByTagName('f').length)throw Error('Import values only, not formulas');const ref=(c.getAttribute('r')??'A1').replace(/[^A-Z]/g,'');let idx=0;for(const ch of ref)idx=idx*26+ch.charCodeAt(0)-64;if(idx>200)throw Error('Too many columns');const type=c.getAttribute('t'),v=c.getElementsByTagName('v')[0]?.textContent??'';values[idx-1]=type==='s'?strings[Number(v)]??'':type==='inlineStr'?Array.from(c.getElementsByTagName('t')).map(t=>t.textContent??'').join(''):v;}
  return Array.from({length:values.length},(_,i)=>values[i]??'');
 });
}
export type PrintOptions = { subtitle?: string; summary?: [string, string][]; generatedLabel?: string; countLabel?: string };
/** Opens a branded, print-ready report; the browser's "Save as PDF" produces the PDF. Text only, never HTML from data. */
export function printTable(title:string,headers:string[],rows:unknown[][],opts:PrintOptions={}){
 const win=window.open('','_blank','width=1100,height=800');if(!win)throw Error('Allow pop-ups for this site to create the PDF report');
 win.opener=null;const doc=win.document;doc.title='CYRENE — '+title;
 const rtl=(document.documentElement.dir||'rtl')==='rtl';
 const style=doc.createElement('style');
 style.textContent='@page{size:A4 landscape;margin:12mm}*{box-sizing:border-box}body{margin:0;font-family:"IBM Plex Sans Arabic",Tahoma,Arial,sans-serif;color:#141e2e;font-size:11px}header{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #b8935a;padding-bottom:10px;margin-bottom:14px}.brand{font-size:11px;letter-spacing:.08em;color:#7a5a2a;font-weight:700}h1{margin:4px 0 0;font-size:20px;color:#0e1b2e}.sub{color:#606a7a;margin-top:2px}.meta{text-align:end;color:#606a7a;line-height:1.6}.summary{display:flex;flex-wrap:wrap;gap:0;border:1px solid #e6e0d5;border-radius:6px;margin-bottom:14px}.summary div{padding:8px 14px;border-inline-start:1px solid #e6e0d5}.summary div:first-child{border:0}.summary b{display:block;font-size:15px;color:#0e1b2e}table{width:100%;border-collapse:collapse}th{background:#0e1b2e;color:#fff;font-weight:600;text-align:start;padding:6px 7px;font-size:10px}td{padding:6px 7px;border-bottom:1px solid #e6e0d5;vertical-align:top;white-space:pre-wrap;overflow-wrap:anywhere}tr:nth-child(even) td{background:#faf8f4}tr{break-inside:avoid}footer{margin-top:12px;color:#8a8f99;font-size:9.5px;display:flex;justify-content:space-between}';
 doc.head.append(style);doc.body.dir=rtl?'rtl':'ltr';
 const el=(tag:string,text?:string,cls?:string)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
 const header=el('header'),left=el('div');left.append(el('div','CYRENE RESIDENCE','brand'),el('h1',title));if(opts.subtitle)left.append(el('div',opts.subtitle,'sub'));
 const meta=el('div',undefined,'meta');meta.append(el('div',(opts.generatedLabel??'Generated')+': '+new Date().toLocaleString(rtl?'ar-EG-u-nu-latn':'en-GB',{timeZone:'Africa/Cairo'})),el('div',(opts.countLabel??'Records')+': '+rows.length));
 header.append(left,meta);doc.body.append(header);
 if(opts.summary?.length){const box=el('div',undefined,'summary');for(const [k,v] of opts.summary){const d=el('div');d.append(el('span',k),el('b',v));box.append(d);}doc.body.append(box);}
 const table=doc.createElement('table'),thead=table.createTHead(),hr=thead.insertRow();headers.forEach(v=>{const th=doc.createElement('th');th.textContent=v;hr.append(th);});const body=table.createTBody();rows.forEach(r=>{const tr=body.insertRow();r.forEach(v=>tr.insertCell().textContent=String(v??''));});doc.body.append(table);
 const foot=el('footer');foot.append(el('span','CYRENE Residence — Ras Gamila'),el('span',title));doc.body.append(foot);
 win.focus();setTimeout(()=>win.print(),300);
}
