const encoder=new TextEncoder();
const logoPath='/codra-logo.png';
const pageWidth=1120,pageHeight=792;

// Each page uses a browser-rendered image so Arabic shaping stays intact offline.
export function imagePdf(images){
  const chunks=[],offsets=[0];
  let length=0;
  function append(value){const data=typeof value==='string'?encoder.encode(value):value;chunks.push(data);length+=data.length;}
  function object(number,...body){offsets[number]=length;append(`${number} 0 obj\n`);for(const value of body)append(value);append('\nendobj\n');}
  append('%PDF-1.4\n');
  object(1,'<< /Type /Catalog /Pages 2 0 R >>');
  const children=images.map((_,index)=>`${3+index*3} 0 R`).join(' ');
  object(2,`<< /Type /Pages /Count ${images.length} /Kids [${children}] >>`);
  images.forEach(({width,height,jpeg},index)=>{
    const page=3+index*3,image=page+1,content=page+2;
    const drawing='q\n842 0 0 595 0 0 cm\n/Img Do\nQ\n';
    object(page,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /XObject << /Img ${image} 0 R >> >> /Contents ${content} 0 R >>`);
    object(image,`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,jpeg,'\nendstream');
    object(content,`<< /Length ${drawing.length} >>\nstream\n${drawing}endstream`);
  });
  const xref=length;
  append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for(const offset of offsets.slice(1))append(`${String(offset).padStart(10,'0')} 00000 n \n`);
  append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks,{type:'application/pdf'});
}
function canvasPage(){
  const canvas=document.createElement('canvas');
  canvas.width=pageWidth*2;canvas.height=pageHeight*2;
  const ctx=canvas.getContext('2d');
  ctx.scale(2,2);ctx.fillStyle='#fff';ctx.fillRect(0,0,pageWidth,pageHeight);
  ctx.textBaseline='middle';
  function text(value,x,y,{size=18,bold=false,color='#12314a',align='right',direction='rtl',maxWidth=pageWidth}={}){
    ctx.font=`${bold?'bold ':''}${size}px Tahoma, Arial, sans-serif`;
    ctx.fillStyle=color;ctx.textAlign=align;ctx.direction=direction;
    ctx.fillText(String(value??''),x,y,maxWidth);
  }
  function jpeg(){return {width:canvas.width,height:canvas.height,jpeg:Uint8Array.from(atob(canvas.toDataURL('image/jpeg',.91).split(',')[1]),char=>char.charCodeAt(0))};}
  return {ctx,text,jpeg};
}
export async function certificatePdf({name,lesson,code,date}){
  const page=canvasPage(),{ctx,text}=page,center=pageWidth/2;
  const frame=ctx.createLinearGradient(36,36,pageWidth-36,pageHeight-36);
  frame.addColorStop(0,'#1266aa');frame.addColorStop(.55,'#1c8b5c');frame.addColorStop(1,'#dca839');
  ctx.strokeStyle=frame;ctx.lineWidth=9;ctx.strokeRect(37,37,1046,718);
  ctx.lineWidth=1;ctx.strokeRect(53,53,1014,686);
  const logo=new Image();logo.src=logoPath;
  try{await logo.decode();ctx.drawImage(logo,525,140,650,650,center-111,69,222,222);}catch{text('كودرا',center,177,{size:60,bold:true,color:'#1266aa',align:'center'});}
  const centered=(value,y,size,style={})=>text(value,center,y,{size,align:'center',...style});
  centered('شهادة اجتياز',333,55,{bold:true,color:'#115d90'});
  centered('نفخر بإنجاز الطالبة',397,24);
  centered(name,453,46,{bold:true,color:'#156948',maxWidth:950});
  centered(`لاجتيازها غرفة هروب درس ${lesson}`,511,25,{maxWidth:930});
  centered('أبدعتِ في التفكير واكتشاف الحلول. واصلي رحلتكِ البرمجية بثقة!',559,22);
  ctx.fillStyle='#fff0bd';ctx.fillRect(center-178,598,356,55);
  centered(code,626,24,{bold:true,direction:'ltr',color:'#68460c',maxWidth:328});
  text(`تاريخ الإنجاز: ${date}`,1018,697,{size:21});
  text('المعلمة / عروب المالكي',102,697,{size:21,align:'left'});
  return imagePdf([page.jpeg()]);
}
export function reportPdf(headers,rows){
  const widths=[180,64,169,121,61,66,90,68,93,128];
  const images=[],perPage=19,count=Math.max(1,Math.ceil(rows.length/perPage));
  for(let index=0;index<count;index++){
    const page=canvasPage(),{ctx,text}=page;
    ctx.fillStyle='#e5f4fa';ctx.fillRect(29,27,1062,60);
    text('كودرا | تقرير سجلات الدروس',1065,57,{size:29,bold:true,color:'#124c70'});
    text(`${index+1} / ${count}`,53,57,{size:16,align:'left',direction:'ltr'});
    const data=rows.slice(index*perPage,(index+1)*perPage);
    [headers,...data].forEach((row,line)=>{
      const y=107+line*32;
      let right=1080;
      row.forEach((value,column)=>{
        const width=widths[column]??90;
        ctx.fillStyle=line===0?'#e6f4ee':line%2===0?'#f1f7fb':'#fff';ctx.fillRect(right-width,y,width,32);
        text(value,right-6,y+16,{size:13,bold:line===0,maxWidth:width-12,direction:line>0&&column===9?'ltr':'rtl'});
        right-=width;
      });
    });
    if(!data.length)text('لا توجد سجلات مطابقة.',1080,160);
    text('المعلمة / عروب المالكي',1080,765,{size:14});
    images.push(page.jpeg());
  }
  return imagePdf(images);
}
