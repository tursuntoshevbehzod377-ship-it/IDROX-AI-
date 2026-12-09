
<!DOCTYPE html>
<html lang="uz">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="theme-color" content="#ffffff">
<title>IDROX AI — Aqlli yordamchi</title>

<style>
:root{
  --pink:#e94b9b;
  --purple:#a855c9;
  --text:#292331;
  --muted:#8b8492;
  --line:#f0e8ef;
  --soft:#fff5fa;
  --white:#fff;
  --shadow:0 8px 35px rgba(115,50,90,.09);
}
*{box-sizing:border-box}
body{
  margin:0;
  font-family:Arial,Helvetica,sans-serif;
  color:var(--text);
  background:
    radial-gradient(circle at 10% 10%,rgba(233,75,155,.07),transparent 30%),
    radial-gradient(circle at 90% 80%,rgba(168,85,201,.07),transparent 30%),
    url('/background.png') center/cover fixed,
    #fff;
  min-height:100vh;
}
button,input,textarea{font:inherit}
button{cursor:pointer}
.app{height:100dvh;display:flex;overflow:hidden}

/* SIDEBAR */
.sidebar{
  width:275px;flex-shrink:0;background:rgba(255,255,255,.96);
  border-right:1px solid var(--line);display:flex;flex-direction:column;
  padding:17px;transition:.25s;z-index:20;
}
.sidebar-top{display:flex;align-items:center;justify-content:space-between;margin-bottom:25px}
.brand{display:flex;align-items:center;gap:10px;min-width:0}
.brand img{width:43px;height:43px;object-fit:contain;border-radius:50%}
.brand-name{
  font-size:21px;font-weight:900;letter-spacing:.4px;
  background:linear-gradient(100deg,var(--pink),var(--purple));
  -webkit-background-clip:text;background-clip:text;color:transparent;
}
.icon-btn{
  border:0;background:transparent;color:#62596a;
  width:40px;height:40px;border-radius:13px;font-size:20px;
}
.icon-btn:hover{background:var(--soft)}
.side-btn{
  border:0;background:transparent;padding:13px 14px;border-radius:13px;
  text-align:left;color:#514957;display:flex;align-items:center;gap:12px;
  width:100%;font-size:14px;margin:3px 0;
}
.side-btn:hover,.side-btn.active{background:#fff0f7;color:var(--pink)}
.side-btn .ico{font-size:19px;width:23px;text-align:center}
.side-label{font-size:11px;color:#a39aa6;margin:22px 10px 8px;text-transform:uppercase;letter-spacing:1px}
.history-list{overflow-y:auto;flex:1}
.history-item{
  padding:11px 12px;border-radius:11px;font-size:13px;color:#716978;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer;
}
.history-item:hover{background:#fff3f8}
.sidebar-bottom{border-top:1px solid var(--line);padding-top:12px}

/* MAIN */
.main{flex:1;min-width:0;display:flex;flex-direction:column;position:relative}
.header{
  height:68px;flex-shrink:0;display:flex;align-items:center;
  justify-content:space-between;padding:0 23px;
  background:rgba(255,255,255,.82);backdrop-filter:blur(12px);
  border-bottom:1px solid rgba(240,232,239,.8);
}
.header-left{display:flex;align-items:center;gap:10px}
.header-title{font-size:15px;font-weight:700}
.header-actions{display:flex;gap:7px;align-items:center}
.mobile-brand{display:none}
.chat-scroll{flex:1;overflow-y:auto;padding:28px 18px 18px}
.chat-inner{max-width:850px;margin:auto;width:100%}

/* WELCOME */
.welcome{text-align:center;padding:8vh 12px 25px}
.welcome-logo{
  width:86px;height:86px;object-fit:contain;border-radius:50%;
  filter:drop-shadow(0 7px 16px rgba(233,75,155,.18));
}
.welcome h1{
  font-size:34px;margin:17px 0 8px;font-weight:900;
  background:linear-gradient(100deg,var(--pink),var(--purple));
  -webkit-background-clip:text;background-clip:text;color:transparent;
}
.welcome p{color:var(--muted);font-size:15px;line-height:1.6}
.suggestions{
  display:grid;grid-template-columns:repeat(2,minmax(0,1fr));
  gap:11px;max-width:650px;margin:28px auto 0;
}
.suggestion{
  background:rgba(255,255,255,.88);border:1px solid var(--line);
  border-radius:16px;padding:16px;text-align:left;color:#514957;
  box-shadow:0 3px 15px rgba(100,50,80,.035);font-size:13px;
}
.suggestion:hover{border-color:#f2b4d2;background:#fff8fb}
.suggestion b{display:block;margin-bottom:6px;color:#3c3340;font-size:14px}
.suggestion span{color:var(--muted);line-height:1.5}

/* MODE */
.mode-row{display:flex;justify-content:center;gap:8px;margin:4px 0 22px}
.mode-btn{
  border:1px solid var(--line);background:#fff;border-radius:22px;
  padding:9px 17px;color:#786e7b;font-size:13px;
}
.mode-btn.active{
  color:var(--pink);border-color:#f1b5d2;background:#fff4f9;font-weight:700;
}

/* STUDENT */
.student-panel{
  display:none;background:#fff;border:1px solid var(--line);
  border-radius:18px;padding:17px;margin:0 auto 22px;max-width:700px;
}
.student-panel.show{display:block}
.student-panel h3{margin:0 0 12px;font-size:15px}
.student-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.student-btn{
  border:1px solid var(--line);background:#fff8fb;border-radius:12px;
  padding:12px 7px;color:#6d5264;font-size:12px;
}
.student-btn:hover{border-color:var(--pink);color:var(--pink)}

/* MESSAGES */
.message{display:flex;gap:11px;margin:22px 0;align-items:flex-start}
.message.user{flex-direction:row-reverse}
.avatar{
  width:34px;height:34px;flex-shrink:0;border-radius:50%;
  display:flex;align-items:center;justify-content:center;
  background:#fff0f7;color:var(--pink);font-size:15px;font-weight:bold;
  overflow:hidden;
}
.avatar img{width:100%;height:100%;object-fit:cover}
.message-body{max-width:min(78%,680px);min-width:0}
.bubble{
  padding:13px 16px;border-radius:17px;background:#fff;
  border:1px solid var(--line);font-size:14px;line-height:1.7;
  overflow-wrap:anywhere;box-shadow:0 3px 12px rgba(80,40,70,.025);
}
.user .bubble{
  background:linear-gradient(120deg,#fff0f7,#fff6fb);
  border-color:#f8d7e7;border-top-right-radius:5px;
}
.assistant .bubble{border-top-left-radius:5px}
.bubble p{margin:0 0 10px}
.bubble p:last-child{margin-bottom:0}
.bubble pre{
  background:#292331;color:#fff;padding:13px;border-radius:10px;
  overflow:auto;white-space:pre-wrap;font-size:12px;
}
.bubble code{background:#f6edf2;padding:2px 5px;border-radius:5px}
.message-media{max-width:100%;margin-top:10px;border-radius:14px;display:block}
.message-media img{max-width:100%;max-height:430px;border-radius:14px;display:block}
.message-media video{max-width:100%;max-height:430px;border-radius:14px}
.message-actions{display:flex;gap:5px;margin:7px 2px;flex-wrap:wrap}
.message-actions button{
  border:0;background:transparent;color:#a39aa6;padding:5px 8px;
  font-size:12px;border-radius:7px;
}
.message-actions button:hover{background:#fff0f7;color:var(--pink)}
.typing{color:#9a8c99;font-size:13px;padding:12px}

/* COMPOSER */
.composer-area{
  flex-shrink:0;padding:12px 18px 17px;
  background:linear-gradient(transparent,rgba(255,255,255,.96) 20%);
}
.composer-wrap{max-width:850px;margin:auto}
.attachments-preview{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px}
.attachment-chip{
  background:#fff0f7;border:1px solid #f4d2e2;border-radius:10px;
  padding:7px 10px;font-size:12px;color:#86516d;
}
.attachment-chip button{border:0;background:none;color:#b44b7d;margin-left:7px}
.composer{
  background:#fff;border:1px solid #eadfe7;border-radius:23px;
  box-shadow:var(--shadow);padding:10px 12px 9px;
}
.composer:focus-within{border-color:#e9a5c7;box-shadow:0 5px 28px rgba(233,75,155,.10)}
#messageInput{
  border:0;outline:0;resize:none;width:100%;min-height:44px;
  max-height:150px;padding:9px 8px;color:var(--text);
  font-size:15px;background:transparent;line-height:1.5;
}
#messageInput::placeholder{color:#aaa0ab}
.composer-tools{display:flex;align-items:center;justify-content:space-between}
.tools-left,.tools-right{display:flex;align-items:center;gap:5px}
.tool-btn{
  border:0;background:transparent;color:#827786;border-radius:12px;
  min-width:37px;height:37px;font-size:19px;
}
.tool-btn:hover{background:#fff0f7;color:var(--pink)}
.send-btn{
  width:40px;height:40px;border:0;border-radius:14px;
  background:linear-gradient(130deg,var(--pink),var(--purple));
  color:#fff;font-size:19px;box-shadow:0 4px 12px rgba(233,75,155,.2);
}
.send-btn:disabled{opacity:.45;cursor:not-allowed}
.disclaimer{text-align:center;font-size:10px;color:#aaa0ab;margin-top:9px}

/* PLUS MENU */
.plus-wrap{position:relative}
.plus-menu{
  display:none;position:absolute;bottom:48px;left:0;width:215px;
  background:#fff;border:1px solid var(--line);border-radius:15px;
  box-shadow:0 10px 35px rgba(50,30,50,.14);padding:7px;z-index:30;
}
.plus-menu.show{display:block}
.plus-menu button{
  display:flex;align-items:center;gap:10px;width:100%;padding:11px;
  border:0;background:#fff;border-radius:9px;text-align:left;
  color:#5c5260;font-size:13px;
}
.plus-menu button:hover{background:#fff1f7;color:var(--pink)}

/* MOBILE */
.overlay{
  display:none;position:fixed;inset:0;background:rgba(30,20,30,.25);z-index:15;
}
@media(max-width:760px){
  .sidebar{position:fixed;top:0;bottom:0;left:-290px;width:275px;z-index:25}
  .sidebar.open{left:0}
  .overlay.show{display:block}
  .header{padding:0 12px;height:60px}
  .mobile-brand{display:flex;align-items:center;gap:8px}
  .mobile-brand img{width:34px;height:34px;object-fit:contain}
  .mobile-brand strong{
    font-size:18px;background:linear-gradient(100deg,var(--pink),var(--purple));
    -webkit-background-clip:text;background-clip:text;color:transparent;
  }
  .header-title{display:none}
  .chat-scroll{padding:18px 12px}
  .welcome{padding:6vh 5px 20px}
  .welcome h1{font-size:27px}
  .welcome-logo{width:72px;height:72px}
  .suggestions{gap:8px}
  .suggestion{padding:12px;font-size:12px}
  .suggestion b{font-size:13px}
  .message-body{max-width:86%}
  .composer-area{padding:8px 10px 12px}
  .student-grid{grid-template-columns:repeat(2,1fr)}
}
@media(max-width:380px){
  .suggestions{grid-template-columns:1fr}
  .message-body{max-width:88%}
}
</style>
</head>

<body>
<div class="app">

  <aside class="sidebar" id="sidebar">
    <div class="sidebar-top">
      <div class="brand">
        <img src="/logo.png" alt="IDROX AI">
        <span class="brand-name">IDROX AI</span>
      </div>
      <button class="icon-btn" id="closeSidebar" aria-label="Yopish">×</button>
    </div>

    <button class="side-btn active" id="newChatBtn">
      <span class="ico">＋</span> Yangi suhbat
    </button>
    <button class="side-btn" id="studentToggle">
      <span class="ico">🎓</span> Talabalar
    </button>
    <button class="side-btn" data-action="search">
      <span class="ico">⌕</span> Internet qidiruvi
    </button>
    <button class="side-btn" id="uploadSideBtn">
      <span class="ico">📎</span> Fayl biriktirish
    </button>

    <div class="side-label">Suhbatlar tarixi</div>
    <div class="history-list" id="historyList"></div>

    <div class="sidebar-bottom">
      <button class="side-btn" data-action="settings">
        <span class="ico">⚙</span> Sozlamalar
      </button>
    </div>
  </aside>

  <div class="overlay" id="overlay"></div>

  <main class="main">
    <header class="header">
      <div class="header-left">
        <button class="icon-btn" id="menuBtn" aria-label="Menyu">☰</button>
        <div class="mobile-brand">
          <img src="/logo.png" alt="">
          <strong>IDROX AI</strong>
        </div>
        <div class="header-title">Aqlli yordamchingiz</div>
      </div>
      <div class="header-actions">
        <button class="icon-btn" id="headerNewChat" title="Yangi suhbat">＋</button>
      </div>
    </header>

    <section class="chat-scroll" id="chatScroll">
      <div class="chat-inner">
        <div id="welcome" class="welcome">
          <img class="welcome-logo" src="/logo.png" alt="IDROX AI">
          <h1>Salom! Men IDROX AI</h1>
          <p>Sizga bilim olish, ijod qilish va kundalik vazifalarda<br>yordam berishga tayyorman.</p>

          <div class="suggestions">
            <button class="suggestion" data-prompt="Sun’iy intellektni menga noldan boshlab sodda qilib o‘rgat.">
              <b>🧠 AI o‘rganish</b>
              <span>Sun’iy intellektni noldan o‘rganish</span>
            </button>
            <button class="suggestion" data-prompt="Menga biror qiziqarli hikoya yozib ber.">
              <b>✍️ Ijod qilish</b>
              <span>Hikoya, she’r va qo‘shiqlar yozish</span>
            </button>
            <button class="suggestion" data-prompt="Menga internet orqali bepul pul ishlash yo‘llarini tushuntir.">
              <b>💡 G‘oyalar</b>
              <span>Yangi g‘oyalar va amaliy rejalar</span>
            </button>
            <button class="suggestion" data-prompt="HTML va CSS yordamida oddiy veb-sayt yaratishni o‘rgat.">
              <b>💻 Dasturlash</b>
              <span>Kod yozish va loyihalar yaratish</span>
            </button>
          </div>
        </div>

        <div class="mode-row" id="modeRow">
          <button class="mode-btn active" data-mode="chat">💬 Chat</button>
          <button class="mode-btn" data-mode="task">⚡ Vazifa</button>
        </div>

        <div class="student-panel" id="studentPanel">
          <h3>🎓 Talabalar uchun yordamchi</h3>
          <div class="student-grid">
            <button class="student-btn" data-student="insho">✍️ Insho</button>
            <button class="student-btn" data-student="referat">📚 Referat</button>
            <button class="student-btn" data-student="mustaqil">📝 Mustaqil ish</button>
            <button class="student-btn" data-student="yozma">📄 Yozma ish</button>
            <button class="student-btn" data-student="konspekt">📖 Konspekt</button>
            <button class="student-btn" data-student="tushuntir">💡 Mavzuni tushuntir</button>
          </div>
        </div>

        <div id="messages"></div>
      </div>
    </section>

    <footer class="composer-area">
      <div class="composer-wrap">
        <div class="attachments-preview" id="attachmentsPreview"></div>

        <div class="composer">
          <textarea id="messageInput" rows="1" placeholder="IDROX AI bilan suhbatni boshlang..."></textarea>

          <div class="composer-tools">
            <div class="tools-left">
              <div class="plus-wrap">
                <button class="tool-btn" id="plusBtn" title="Qo‘shimcha">＋</button>
                <div class="plus-menu" id="plusMenu">
                  <button data-pick="file">📎 Fayl yuklash</button>
                  <button data-pick="camera">📷 Kamera</button>
                  <button data-prompt="Shu mavzuda menga rasm yarat: ">🎨 Rasm yaratish</button>
                  <button data-prompt="Shu g‘oya asosida video yarat: ">🎬 Video yaratish</button>
                  <button data-prompt="Shu mavzuga mos musiqa va qo‘shiq yaratish uchun yordam ber: ">🎵 Musiqa</button>
                  <button data-prompt="Quyidagi vazifa uchun kod yoz: ">💻 Kod yozish</button>
                </div>
              </div>
              <button class="tool-btn" id="micBtn" title="Ovoz orqali yozish">🎙</button>
              <button class="tool-btn" id="fileBtn" title="Fayl biriktirish">📎</button>
            </div>
            <div class="tools-right">
              <button class="send-btn" id="sendBtn" title="Yuborish">➤</button>
            </div>
          </div>
        </div>
        <div class="disclaimer">IDROX AI xato qilishi mumkin. Muhim ma’lumotlarni tekshirib oling.</div>
      </div>
    </footer>
  </main>
</div>

<input type="file" id="fileInput" hidden multiple accept="image/*,.pdf,.txt,.doc,.docx">
<input type="file" id="cameraInput" hidden accept="image/*" capture="environment">

<script>
'use strict';

/* ELEMENTLAR */
const $ = id => document.getElementById(id);

const sidebar = $('sidebar');
const overlay = $('overlay');
const messagesEl = $('messages');
const welcome = $('welcome');
const input = $('messageInput');
const sendBtn = $('sendBtn');
const fileInput = $('fileInput');
const cameraInput = $('cameraInput');
const attachmentsPreview = $('attachmentsPreview');
const plusMenu = $('plusMenu');
const studentPanel = $('studentPanel');

const STORAGE_KEY = 'idrox_conversations_v3';
const MAX_FILES = 3;
const MAX_FILE_SIZE = 8 * 1024 * 1024;

let conversations = [];
let currentId = null;
let currentMode = 'chat';
let selectedFiles = [];
let sending = false;
let recognition = null;

/* TARIX */
function loadHistory(){
  try{
    const saved = localStorage.getItem(STORAGE_KEY);
    conversations = saved ? JSON.parse(saved) : [];
    if(!Array.isArray(conversations)) conversations = [];
  }catch(error){
    conversations = [];
  }

  if(conversations.length){
    const latest = conversations[0];
    if(latest && Array.isArray(latest.messages)){
      currentId = latest.id;
      renderConversation(latest);
    }else{
      createConversation();
    }
  }else{
    createConversation();
  }
  renderHistory();
}

function saveHistory(){
  try{
    localStorage.setItem(STORAGE_KEY,JSON.stringify(conversations));
  }catch(error){
    console.warn('Suhbat tarixini saqlab bo‘lmadi:',error);
  }
}

function createConversation(){
  const conversation = {
    id: Date.now().toString(),
    title: 'Yangi suhbat',
    messages: [],
    updatedAt: Date.now()
  };
  conversations.unshift(conversation);
  currentId = conversation.id;
  messagesEl.innerHTML = '';
  welcome.style.display = '';
  studentPanel.classList.remove('show');
  clearAttachments();
  saveHistory();
  renderHistory();
  closeSidebar();
  return conversation;
}

function getCurrent(){
  return conversations.find(c => c.id === currentId);
}

function renderConversation(conversation){
  messagesEl.innerHTML = '';
  welcome.style.display = conversation.messages.length ? 'none' : '';
  conversation.messages.forEach(message => addMessage(message,false));
  scrollToBottom();
}

function renderHistory(){
  const list = $('historyList');
  list.innerHTML = '';

  conversations.slice(0,60).forEach(conversation => {
    const item = document.createElement('div');
    item.className = 'history-item';
    item.textContent = conversation.title || 'Yangi suhbat';
    item.title = item.textContent;
    item.onclick = () => {
      currentId = conversation.id;
      renderConversation(conversation);
      renderHistory();
      closeSidebar();
    };
    if(conversation.id === currentId){
      item.style.background = '#fff0f7';
      item.style.color = '#e94b9b';
    }
    list.appendChild(item);
  });
}

/* XAVFSIZ MATN VA XABAR */
function escapeHTML(value){
  return String(value ?? '').replace(/[&<>"']/g,char=>({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  })[char]);
}

function formatText(value){
  let text = escapeHTML(value);
  text = text.replace(/```([\s\S]*?)```/g,(match,code)=>
    '<pre><code>'+code.trim()+'</code></pre>');
  text = text.replace(/`([^`]+)`/g,'<code>$1</code>');
  text = text.replace(/\*\*(.*?)\*\*/g,'<strong>$1</strong>');
  text = text.replace(/\n/g,'<br>');
  return text;
}

function addMessage(message,save=true){
  welcome.style.display = 'none';

  const isUser = message.role === 'user';
  const wrap = document.createElement('div');
  wrap.className = 'message '+(isUser?'user':'assistant');

  const avatar = document.createElement('div');
  avatar.className = 'avatar';

  if(isUser){
    avatar.textContent = 'S';
  }else{
    const logo = document.createElement('img');
    logo.src = '/logo.png';
    logo.alt = 'AI';
    avatar.appendChild(logo);
  }

  const body = document.createElement('div');
  body.className = 'message-body';

  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  bubble.innerHTML = formatText(message.text || '');
  body.appendChild(bubble);

  if(message.media && message.media.url){
    const mediaWrap = document.createElement('div');
    mediaWrap.className = 'message-media';

    if(message.media.type === 'video'){
      const video = document.createElement('video');
      video.src = message.media.url;
      video.controls = true;
      video.playsInline = true;
      mediaWrap.appendChild(video);
    }else{
      const image = document.createElement('img');
      image.src = message.media.url;
      image.alt = 'IDROX AI yaratgan rasm';
      image.loading =
'image.loading = 'lazy';
mediaWrap.appendChild(image);
}
body.appendChild(mediaWrap);
}

if(!isUser){
  const actions = document.createElement('div');
  actions.className = 'message-actions';

  const copy = document.createElement('button');
  copy.textContent = '📋 Nusxalash';
  copy.onclick = () => copyText(message.text || '');

  const speak = document.createElement('button');
  speak.textContent = '🔊 O‘qish';
  speak.onclick = () => speakText(message.text || '');

  const like = document.createElement('button');
  like.textContent = '👍';
  like.onclick = () => {like.textContent='👍 Rahmat';};

  const dislike = document.createElement('button');
  dislike.textContent = '👎';
  dislike.onclick = () => {dislike.textContent='👎 Qabul qilindi';};

  actions.append(copy,speak,like,dislike);
  body.appendChild(actions);
}

wrap.append(avatar,body);
messagesEl.appendChild(wrap);

if(save){
  const conversation = getCurrent();
  if(conversation){
    conversation.messages.push(message);
    conversation.updatedAt = Date.now();

    if(conversation.title === 'Yangi suhbat' && isUser){
      conversation.title = (message.text || 'Yangi suhbat').slice(0,38);
    }
    saveHistory();
    renderHistory();
  }
}
scrollToBottom();
}

function copyText(text){
  if(navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(text).then(()=>alert('Nusxalandi'));
  }else{
    const area = document.createElement('textarea');
    area.value = text;
    document.body.appendChild(area);
    area.select();
    document.execCommand('copy');
    area.remove();
    alert('Nusxalandi');
  }
}

function speakText(text){
  if(!('speechSynthesis' in window)){
    alert('Ovozli o‘qish bu brauzerda ishlamaydi.');
    return;
  }
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'uz-UZ';
  speechSynthesis.speak(utterance);
}

function scrollToBottom(){
  const scroller = $('chatScroll');
  requestAnimationFrame(()=>scroller.scrollTop=scroller.scrollHeight);
}

function clearAttachments(){
  selectedFiles = [];
  renderAttachments();
}

function renderAttachments(){
  attachmentsPreview.innerHTML = '';
  selectedFiles.forEach((file,index)=>{
    const chip = document.createElement('div');
    chip.className = 'attachment-chip';
    chip.textContent = file.name+' ';
    const remove = document.createElement('button');
    remove.textContent = '×';
    remove.onclick = () => {
      selectedFiles.splice(index,1);
      renderAttachments();
    };
    chip.appendChild(remove);
    attachmentsPreview.appendChild(chip);
  });
}

function addFiles(fileList){
  for(const file of Array.from(fileList || [])){
    if(selectedFiles.length >= MAX_FILES){
      alert('Ko‘pi bilan '+MAX_FILES+' ta fayl biriktiring.');
      break;
    }
    if(file.size > MAX_FILE_SIZE){
      alert(file.name+' juda katta. 8 MB dan kichik fayl tanlang.');
      continue;
    }
    selectedFiles.push(file);
  }
  renderAttachments();
}

function fileToBase64(file){
  return new Promise((resolve,reject)=>{
    const reader = new FileReader();
    reader.onload = ()=>resolve({
      name:file.name,
      type:file.type,
      data:reader.result
    });
    reader.onerror = ()=>reject(new Error('Faylni o‘qib bo‘lmadi.'));
    reader.readAsDataURL(file);
  });
}

function showTyping(){
  const row = document.createElement('div');
  row.className = 'typing';
  row.id = 'typingIndicator';
  row.textContent = 'IDROX AI javob tayyorlamoqda...';
  messagesEl.appendChild(row);
  scrollToBottom();
}

function hideTyping(){
  const el = $('typingIndicator');
  if(el) el.remove();
}

async function send(){
  if(sending) return;

  const text = input.value.trim();
  if(!text && !selectedFiles.length) return;

  if(!currentId) createConversation();

  sending = true;
  sendBtn.disabled = true;

  const conversation = getCurrent();
  addMessage({
    role:'user',
    text:text || 'Biriktirilgan faylni ko‘rib chiq.'
  },true);

  const files = [...selectedFiles];
  clearAttachments();
  input.value = '';
  resizeInput();
  showTyping();

  try{
    const attachments = await Promise.all(files.map(fileToBase64));

    const history = conversation.messages.slice(-16).map(item=>({
      role:item.role,
      text:item.text || ''
    }));

    const response = await fetch('/api/chat',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({
        messages:history,
        attachments:attachments,
        action:'auto',
        mode:currentMode
      })
    });

    const data = await response.json();

    if(!response.ok || data.ok === false){
      throw new Error(data.error || data.message || 'Server xatosi: '+response.status);
    }

    const answer =
      data.reply ||
      data.text ||
      data.answer ||
      data.content ||
      data.message ||
      (data.choices && data.choices[0]?.message?.content) ||
      '';

    let media = null;
    if(data.imageUrl){
      media = {type:'image',url:data.imageUrl};
    }else if(data.videoUrl){
      media = {type:'video',url:data.videoUrl};
    }

    if(!answer && !media){
      throw new Error('AI bo‘sh javob qaytardi.');
    }

    addMessage({
      role:'assistant',
      text:answer || 'Mana, natija:',
      media:media
    },true);

  }catch(error){
    console.error(error);
    addMessage({
      role:'assistant',
      text:'Javob olishda xatolik yuz berdi.\n\n'+error.message
    },true);
  }finally{
    hideTyping();
    sending = false;
    sendBtn.disabled = false;
    input.focus();
  }
}

function resizeInput(){
  input.style.height = 'auto';
  input.style.height = Math.min(input.scrollHeight,150)+'px';
}

input.addEventListener('input',resizeInput);
input.addEventListener('keydown',event=>{
  if(event.key === 'Enter' && !event.shiftKey){
    event.preventDefault();
    send();
  }
});
sendBtn.addEventListener('click',send);

function openSidebar(){
  sidebar.classList.add('open');
  overlay.classList.add('show');
}
function closeSidebar(){
  sidebar.classList.remove('open');
  overlay.classList.remove('show');
}

$('menuBtn').onclick = openSidebar;
$('closeSidebar').onclick = closeSidebar;
overlay.onclick = closeSidebar;

$('newChatBtn').onclick = createConversation;
$('headerNewChat').onclick = createConversation;

$('plusBtn').onclick = event=>{
  event.stopPropagation();
  plusMenu.classList.toggle('show');
};

document.addEventListener('click',event=>{
  if(!event.target.closest('.plus-wrap')){
    plusMenu.classList.remove('show');
  }
});

$('fileBtn').onclick = ()=>fileInput.click();
$('uploadSideBtn').onclick = ()=>{
  closeSidebar();
  fileInput.click();
};

fileInput.onchange = event=>{
  addFiles(event.target.files);
  fileInput.value = '';
};
cameraInput.onchange = event=>{
  addFiles(event.target.files);
  cameraInput.value = '';
};

plusMenu.addEventListener('click',event=>{
  const button = event.target.closest('button');
  if(!button) return;

  plusMenu.classList.remove('show');

  if(button.dataset.pick === 'file'){
    fileInput.click();
  }else if(button.dataset.pick === 'camera'){
    cameraInput.click();
  }else if(button.dataset.prompt){
    input.value = button.dataset.prompt;
    input.focus();
    resizeInput();
  }
});

document.querySelectorAll('.mode-btn').forEach(button=>{
  button.onclick = ()=>{
    currentMode = button.dataset.mode;
    document.querySelectorAll('.mode-btn').forEach(btn=>
      btn.classList.toggle('active',btn===button)
    );
  };
});

$('studentToggle').onclick = ()=>{
  studentPanel.classList.toggle('show');
  closeSidebar();
  $('chatScroll').scrollTo({top:0,behavior:'smooth'});
};

const studentPrompts = {
  insho:'Menga quyidagi mavzuda reja va xulosa bilan insho yozib ber: ',
  referat:'Menga quyidagi mavzuda kirish, asosiy qism va xulosa bilan referat tayyorlab ber: ',
  mustaqil:'Quyidagi mavzu bo‘yicha mustaqil ish tayyorlab ber: ',
  yozma:'Quyidagi mavzu bo‘yicha yozma ish tayyorlab ber: ',
  konspekt:'Quyidagi mavzuni sodda va tartibli konspekt qilib ber: ',
  tushuntir:'Quyidagi mavzuni birinchi kurs talabasi tushunadigan sodda tilda tushuntir: '
};

document.querySelectorAll('[data-student]').forEach(button=>{
  button.onclick = ()=>{
    input.value = studentPrompts[button.dataset.student] || '';
    input.focus();
    resizeInput();
    studentPanel.classList.remove('show');
  };
});

document.querySelectorAll('[data-prompt]').forEach(button=>{
  button.addEventListener('click',()=>{
    input.value = button.dataset.prompt;
    input.focus();
    resizeInput();
  });
});

document.querySelectorAll('[data-action="search"]').forEach(button=>{
  button.onclick = ()=>{
    input.value = 'Internetdan qidirib, manbalari bilan tushuntir: ';
    input.focus();
    resizeInput();
    closeSidebar();
  };
});

document.querySelectorAll('[data-action="settings"]').forEach(button=>{
  button.onclick = ()=>{
    alert('Sozlamalar keyingi bosqichda ulanadi.');
    closeSidebar();
  };
});

$('micBtn').onclick = ()=>{
  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;

  if(!SpeechRecognition){
    alert('Ovozli kiritish brauzeringizda mavjud emas.');
    return;
  }

  if(recognition){
    recognition.stop();
    recognition = null;
    $('micBtn').style.color = '';
    return;
  }

  recognition = new SpeechRecognition();
  recognition.lang = 'uz-UZ';
  recognition.interimResults = true;
  recognition.continuous = false;

  $('micBtn').style.color = '#e94b9b';

  recognition.onresult = event=>{
    let transcript = '';
    for(let i=event.resultIndex;i<event.results.length;i++){
      transcript += event.results[i][0].transcript;
    }
    input.value = transcript;
    resizeInput();
  };

  recognition.onerror = ()=>{
    alert('Mikrofon ishlamadi. Brauzer ruxsatlarini tekshiring.');
  };

  recognition.onend = ()=>{
    recognition = null;
    $('micBtn').style.color = '';
  };

  try{
    recognition.start();
  }catch(error){
    recognition = null;
    $('micBtn').style.color = '';
  }
};

loadHistory();
</script>
</body>
</html>
      
