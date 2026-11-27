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
    return {row,supplier,sku,key,unitCost,currency:currency.toUpperCase(),issues};
  });
  for(const r of clean)if(seen.get(r.key)>1)r.issues.push('Duplicate supplier and item code. Review both rows.');
  return {all:clean,accepted:clean.filter(r=>!r.issues.length)};
}
function csv(accepted){
  const quote=value=>'"'+String(value).replace(/"/g,'""')+'"';
  return ['supplier,sku,unit_cost,currency',...accepted.map(r=>[r.supplier,r.sku,r.unitCost,r.currency].map(quote).join(','))].join('\r\n')+'\r\n';
}
if(typeof module!=='undefined')module.exports={parse,transform,csv,example};
if(typeof document!=='undefined'){
  const get=id=>document.getElementById(id);
  let output='';
  function clear(){
    output='';get('etl-result').replaceChildren();get('etl-download').disabled=true;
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
    }catch(e){get('etl-status').textContent=e.message;}
  }
  get('etl-check').addEventListener('click',run);
  get('etl-input').addEventListener('input',()=>{clear();get('etl-status').textContent='Input changed. Run the check to refresh the preview.';});
  get('etl-reset').addEventListener('click',()=>{get('etl-input').value=example;run();});
  get('etl-download').addEventListener('click',()=>{
    if(!output)return;
    const url=URL.createObjectURL(new Blob([output],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download='supplier-import-review-demo.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  get('etl-input').value=example;
  run();
}
