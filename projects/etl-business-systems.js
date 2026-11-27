'use strict';
const fields=['Supplier','Item Code','Unit Cost','Currency'];
const example=[
 'Supplier,Item Code,Unit Cost,Currency',
 'North Pine Supply, bx-104 ,$8.5,usd',
 'North Pine Supply, bx-210 ,12.75,USD',
 '"Trailhead, Inc.", PN-700,3.2,USD',
 'North Pine Supply, bx-330 ,5.00,USD',
 'North Pine Supply, BX-330 ,6.00,USD',
 'Trailhead Supply,PN-701,TBD,USD'
].join('\n');
function parse(input){
  const rows=[];let row=[],value='',quoted=false,closed=false;
  const push=()=>{row.push(value.trim());value='';closed=false;};
  function finish(){push();rows.push(row);row=[];}
  const src=input.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimEnd();
  for(let i=0;i<src.length;i++){
    const ch=src[i];
    if(quoted){
      if(ch==='"'&&src[i+1]==='"'){value+='"';i++;}
      else if(ch==='"'){quoted=false;closed=true;}
      else value+=ch;
    }else if(ch===',') push();
    else if(ch==='\n') finish();
    else if(closed){if(ch!==' '&&ch!=='\t')throw Error('Unexpected text after a quoted field.');}
    else if(ch==='"'){if(value.trim())throw Error('Unexpected quote inside a field.');value='';quoted=true;}
    else value+=ch;
  }
  if(quoted)throw Error('Close the quoted field, then run the check again.');
  finish();return rows;
}
function transform(input){
  if(input.length>20000)throw Error('Keep the example under 20,000 characters.');
  const [header,...raw]=parse(input);
  if(header.length!==fields.length||!fields.every((f,i)=>header[i]?.toLowerCase()===f.toLowerCase()))throw Error('Use the four sample headers in this order: Supplier, Item Code, Unit Cost, Currency.');
  const data=raw.map((cells,i)=>({cells,row:i+1})).filter(({cells})=>cells.some(Boolean));
  const seen=new Map();
  const clean=data.map(({cells,row})=>{
    const [supplier='',code='',rawCost='',currency='']=cells, sku=code.toUpperCase();
    const cost=rawCost.replace(/^\$\s*/,'');
    const unitCost=/^\d{1,7}(?:\.\d{1,2})?$/.test(cost)&&Number(cost)>0?Number(cost).toFixed(2):'';
    const key=supplier.replace(/\s+/g,' ').toLowerCase()+'\u001f'+sku;
    if(supplier&&sku)seen.set(key,(seen.get(key)||0)+1);
    const issues=[];
    if(cells.length!==4)issues.push('Expected four fields.');
    if(!/^[\p{L}\p{N}][\p{L}\p{N} .,&'()-]{0,79}$/u.test(supplier))issues.push('Check the supplier name.');
    if(!/^[A-Z0-9][A-Z0-9._-]{0,39}$/.test(sku))issues.push('Check the item code.');
    if(!unitCost)issues.push('Enter a positive numeric unit cost, with up to two decimal places.');
    if(currency.toUpperCase()!=='USD')issues.push('This demo only accepts USD.');
    return {row,supplier,sku,key,rawCode:code,rawCost,rawCurrency:currency,unitCost,currency:currency.toUpperCase(),issues};
  });
  for(const r of clean)if(seen.get(r.key)>1)r.issues.push('Duplicate supplier and item code. Review both rows.');
  return {all:clean,accepted:clean.filter(r=>!r.issues.length)};
}
function csv(accepted){
  const quote=value=>'"'+String(value).replace(/"/g,'""')+'"';
  return ['supplier,sku,unit_cost,currency',...accepted.map(r=>[r.supplier,r.sku,r.unitCost,r.currency].map(quote).join(','))].join('\r\n')+'\r\n';
}
function snapshot({all,accepted}){
  const held=all.filter(r=>r.issues.length);
  const first=accepted.find(r=>r.rawCode!==r.sku||r.rawCost!==r.unitCost||r.rawCurrency!==r.currency)||accepted[0];
  const source=first||all[0];
  const exception=held.find(r=>r.issues.some(s=>s.includes('Duplicate')))||held[0];
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
  const clip=(value,n)=>{const chars=Array.from(String(value??''));return chars.length>n?chars.slice(0,n-1).join('')+'…':chars.join('');};
  const rect=(x,y,w,h,f,stroke='none',r=14)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+f+'" stroke="'+stroke+'"/>';
  const text=(x,y,v,size,fill='#f4f7fa',weight=400)=>'<text x="'+x+'" y="'+y+'" fill="'+fill+'" font-size="'+size+'" font-weight="'+weight+'">'+esc(v)+'</text>';
  const cols=[{x:42,step:'01   EXTRACT',title:'Supplier file',color:'#91baff',rows:source?[['SUPPLIER',clip(source.supplier,24)],['ITEM CODE',clip(source.rawCode,21)],['UNIT COST',clip(source.rawCost,15)+' '+clip(source.rawCurrency,5)]]:[['SOURCE','No valid row to compare']]},
  {x:407,step:'02   TRANSFORM',title:'Cleaned record',color:'#62e4ca',rows:first?[['SUPPLIER',clip(first.supplier,24)],['STANDARD ITEM CODE',clip(first.sku,21)],['STANDARD UNIT COST',first.unitCost+' '+first.currency]]:[['RESULT','Nothing ready for review']]},
  {x:772,step:'03   REVIEW',title:'Exception queue',color:'#ffc374',rows:exception?[['DATA ROW',String(exception.row)],['ITEM CODE',clip(exception.sku||'Not provided',21)],['WHY IT WAS HELD',exception.issues.some(s=>s.includes('Duplicate'))?'Duplicate supplier + item':exception.issues.some(s=>s.includes('unit cost'))?'Unit cost needs review':'Check the detailed results']]:[['RESULT','No rows held']]}];
  let out='<svg xmlns="http://www.w3.org/2000/svg" width="1160" height="574" viewBox="0 0 1160 574" role="img" aria-label="Extract, transform and review supplier data"><g font-family="DejaVu Sans, Arial, sans-serif">';
  out+=rect(0,0,1160,574,'#0c141c','none',24);
  out+=text(42,43,'ETL AUTOMATION / FICTIONAL DATA',13,'#91baff',700);
  out+=text(42,91,'Supplier price import',39,'#f4f7fa',700);
  out+=text(42,124,'See what changed, what needs review, and what can go into the CSV.',16,'#b4c3d2');
  [{n:all.length,t:'Source rows',c:'#91baff'},{n:accepted.length,t:'Ready for review',c:'#62e4ca'},{n:held.length,t:'Held out of export',c:'#ffc374'}].forEach((s,i)=>{const x=42+365*i;out+=rect(x,149,346,70,'#152432','#294050');out+=text(x+18,195,s.n,31,s.c,700)+text(x+116,191,s.t,17,'#e4edf4',700);});
  for(const {x,step,title,color,rows} of cols){
    out+=rect(x,247,346,268,'#111e29','#294050');
    out+=text(x+18,277,step,13,color,700)+text(x+18,313,title,23,'#f4f7fa',700);
    rows.forEach(([label,value],i)=>{const y=340+i*54;out+='<path d="M'+(x+18)+' '+y+'h310" stroke="#294050"/>'+text(x+18,y+20,label,11,'#a4b5c6',700)+text(x+18,y+44,value,17,'#f4f7fa',700);});
  }
  out+=text(42,550,'Review CSV only. No data is sent to NetSuite or another accounting system.',14,'#b4c3d2');
  return out+'</g></svg>';
}
if(typeof module!=='undefined')module.exports={parse,transform,csv,example,snapshot};
if(typeof document!=='undefined'){
  const get=id=>document.getElementById(id);
  let output='', artwork='';
  function clear(){
    output='';artwork='';get('etl-result').replaceChildren();get('etl-download').disabled=true;get('etl-download-visual').disabled=true;get('etl-visual').hidden=true;get('etl-visual').removeAttribute('src');
  }
  function run(){
    clear();
    try{
      const {all,accepted}=transform(get('etl-input').value);
      const holds=all.length-accepted.length;
      get('etl-status').textContent=all.length?accepted.length+' ready for review · '+holds+' held': 'No data rows. Add a row below the header.';
      for(const r of all){
        const tr=document.createElement('tr');
        const vals=[r.row,r.supplier||'Missing',r.sku||'Missing',r.unitCost||'—',r.issues.join(' ')||'Ready for review'];
        vals.forEach(v=>{const td=document.createElement('td');td.textContent=v;tr.append(td);});
        get('etl-result').append(tr);
      }
      if(accepted.length){output=csv(accepted);get('etl-download').disabled=false;}
      if(all.length){artwork=snapshot({all,accepted});const im=get('etl-visual');im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(artwork);im.alt=all.length+' supplier rows: '+accepted.length+' ready for review, '+holds+' held. The detailed comparison is in the table below.';im.hidden=false;get('etl-download-visual').disabled=false;}
    }catch(e){get('etl-status').textContent=e.message;}
  }
  get('etl-check').addEventListener('click',run);
  get('etl-input').addEventListener('input',()=>{clear();get('etl-status').textContent='Input changed. Run the check to refresh the preview.';});
  get('etl-reset').addEventListener('click',()=>{get('etl-input').value=example;run();});
  function download(content,type,filename){
    if(!content)return;
    const url=URL.createObjectURL(new Blob([content],{type}));
    const a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  get('etl-download').addEventListener('click',()=>download(output,'text/csv;charset=utf-8','supplier-import-review-demo.csv'));
  get('etl-download-visual').addEventListener('click',()=>download(artwork,'image/svg+xml','supplier-import-workflow.svg'));
  get('etl-input').value=example;
  run();
}
