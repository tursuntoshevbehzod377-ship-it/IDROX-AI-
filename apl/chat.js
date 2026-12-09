module.exports = async (req,res) => {
  res.setHeader("Access-Control-Allow-Origin","*");
  res.setHeader("Access-Control-Allow-Methods","POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers","Content-Type");
  if(req.method==="OPTIONS") return res.status(200).end();
  if(req.method!=="POST") return res.status(405).json({ok:false,error:"POST kerak"});
  try {
    const body=typeof req.body==="string"?JSON.parse(req.body):(req.body||{});
    const msgs=Array.isArray(body.messages)?body.messages.slice(-16):[];
    const last=[...msgs].reverse().find(m=>m.role==="user");
    const prompt=String(last?.text||"").slice(0,12000);
    const system="Siz IDROX AI yordamchisisiz. Foydalanuvchi qaysi tilda yozsa, shu tilda javob bering. O‘zbek tilida sodda va aniq tushuntiring. Noto‘g‘ri taxminlarni muloyimlik bilan tuzating. Talabalar uchun tushunarli va tartibli yordam bering.";
    if(/(rasm|surat).{0,35}(yarat|chiz)|^(yarat|chiz).{0,25}(rasm|surat)/i.test(prompt)){
      const imageUrl="https://image.pollinations.ai/prompt/"+encodeURIComponent(prompt)+"?model=flux&nologo=true";
      return res.status(200).json({ok:true,type:"image",imageUrl,reply:"Rasm yaratish so‘rovi yuborildi."});
    }
    if(/(video|rolik).{0,35}(yarat|tayyorla)/i.test(prompt)){
      if(!process.env.VIDEO_API_URL||!process.env.VIDEO_API_KEY) return res.status(503).json({ok:false,error:"Video provayderi ulanmagan. VIDEO_API_URL va VIDEO_API_KEY kerak."});
      const vr=await fetch(process.env.VIDEO_API_URL,{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+process.env.VIDEO_API_KEY},body:JSON.stringify({prompt,duration:5,aspect_ratio:"16:9"})});
      const vd=await vr.json();const videoUrl=vd.video_url||vd.url||vd.output?.url;
      if(!vr.ok||!videoUrl) throw Error(vd.error||"Video URL olinmadi");
      return res.status(200).json({ok:true,type:"video",videoUrl,reply:"Video tayyor."});
    }
    const key=process.env.GEMINI_API_KEY;
    if(key){
      const contents=msgs.filter(m=>m.text).map(m=>({role:m.role==="assistant"?"model":"user",parts:[{text:String(m.text).slice(0,12000)}]}));
      if(!contents.length) contents.push({role:"user",parts:[{text:prompt||"Biriktirilgan fayl haqida yordam ber."}]});
      const model=process.env.GEMINI_MODEL||"gemini-2.5-flash";
      const r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({systemInstruction:{parts:[{text:system+" Rejim: "+(body.mode||"chat")}]},contents,generationConfig:{temperature:.7,maxOutputTokens:2048}})});
      const d=await r.json();const answer=d.candidates?.[0]?.content?.parts?.map(p=>p.text||"").join("");
      if(r.ok&&answer) return res.status(200).json({ok:true,reply:answer,text:answer});
      if(!process.env.OPENROUTER_API_KEY) throw Error(d.error?.message||"Gemini API xatosi");
    }
    if(process.env.OPENROUTER_API_KEY){
      const messages=[{role:"system",content:system+" Rejim: "+(body.mode||"chat")},...msgs.filter(m=>m.text).map(m=>({role:m.role==="assistant"?"assistant":"user",content:String(m.text).slice(0,12000)}))];
      if(messages.length===1) messages.push({role:"user",content:prompt});
      const r=await fetch("https://openrouter.ai/api/v1/chat/completions",{method:"POST",headers:{"Authorization":"Bearer "+process.env.OPENROUTER_API_KEY,"Content-Type":"application/json","X-Title":"IDROX AI"},body:JSON.stringify({model:process.env.OPENROUTER_MODEL||"openrouter/auto",messages})});
      const d=await r.json();const answer=d.choices?.[0]?.message?.content;
      if(r.ok&&answer) return res.status(200).json({ok:true,reply:answer,text:answer});
      throw Error(d.error?.message||"OpenRouter API xatosi");
    }
    return res.status(503).json({ok:false,error:"Vercel Environment Variables ichiga GEMINI_API_KEY yoki OPENROUTER_API_KEY kiriting."});
  } catch(e){console.error(e);return res.status(500).json({ok:false,error:e.message||"Server xatosi"});}
};
