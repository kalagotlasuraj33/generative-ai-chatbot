const STORAGE_KEY = 'nexora-ai-chat-v1';
const SETTINGS_KEY = 'nexora-ai-preferences-v1';
const PROFILE_KEY = 'nexora-ai-local-profile-v1';
const $ = (selector) => document.querySelector(selector);
const ui = {
  sidebar: $('#sidebar'), backdrop: $('#sidebarBackdrop'), list: $('#conversationList'),
  title: $('#currentChatTitle'), welcome: $('#welcomeScreen'), messages: $('#messages'),
  scroll: $('#chatScrollArea'), form: $('#chatForm'), input: $('#messageInput'),
  send: $('#sendButton'), toast: $('#toast'), settings: $('#settingsBackdrop')
};
let chats = loadChats();
let activeChatId = chats[0]?.id ?? null;
let sending = false;
let toastTimer;
let preferences = loadPreferences();
let profile = loadProfile();

function loadChats() {
  try { const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); return Array.isArray(data) ? data.filter(c => c && typeof c.id === 'string' && Array.isArray(c.messages)) : []; }
  catch { return []; }
}
function loadProfile() {
  try { const value = JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null'); return value && typeof value.name === 'string' ? value : null; }
  catch { return null; }
}
function loadPreferences() {
  try { const value = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'); return {theme: value.theme === 'dark' ? 'dark' : 'light', accent: ['walnut','olive','ink'].includes(value.accent) ? value.accent : 'walnut'}; }
  catch { return {theme:'light',accent:'walnut'}; }
}
function savePreferences() {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(preferences));
  applyPreferences();
}
function applyPreferences() {
  document.documentElement.dataset.theme = preferences.theme;
  document.documentElement.dataset.accent = preferences.accent;
  $('#themeSelect').value = preferences.theme;
  document.querySelectorAll('.accent-choice').forEach(button => button.classList.toggle('selected', button.dataset.accent === preferences.accent));
}
function saveChats() {
  chats.sort((a,b) => b.updatedAt - a.updatedAt); chats = chats.slice(0,40);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(chats));
}
function activeChat() { return chats.find(c => c.id === activeChatId) || null; }
function showToast(message) {
  ui.toast.textContent = message; ui.toast.classList.add('visible');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => ui.toast.classList.remove('visible'), 2600);
}
function escapeHTML(value) {
  return value.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function formatMessage(value) {
  const blocks = [];
  let html = escapeHTML(value).replace(/```([\w+-]*)\n?([\s\S]*?)```/g, (_,lang,code) => { const token = `@@CODE${blocks.length}@@`; blocks.push(`<pre><code>${code.trim()}</code></pre>`); return token; });
  html = html.replace(/`([^`]+)`/g,'<code>$1</code>').replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/\*(.+?)\*/g,'<em>$1</em>').split(/\n{2,}/).map(p => `<p>${p.replace(/\n/g,'<br>')}</p>`).join('');
  return html.replace(/@@CODE(\d+)@@/g,(_,i) => blocks[Number(i)] || '');
}
function appendMessage(role,content) {
  const row=document.createElement('article'); row.className=`message ${role}`;
  const avatar=document.createElement('div'); avatar.className='message-avatar'; avatar.textContent=role==='assistant'?'n':'S';
  const body=document.createElement('div'); body.className='message-body';
  const meta=document.createElement('div'); meta.className='message-meta'; meta.textContent=role==='assistant'?'Nexora':'You';
  const bubble=document.createElement('div'); bubble.className='message-bubble'; bubble.innerHTML=formatMessage(content);
  body.append(meta,bubble); row.append(avatar,body); ui.messages.append(row); ui.scroll.scrollTop=ui.scroll.scrollHeight;
}
function showTyping() {
  const row=document.createElement('article'); row.className='message assistant'; row.id='typingMessage';
  const avatar=document.createElement('div'); avatar.className='message-avatar'; avatar.textContent='n';
  const body=document.createElement('div'); body.className='message-body';
  const meta=document.createElement('div'); meta.className='message-meta'; meta.textContent='Nexora is thinking';
  const dots=document.createElement('div'); dots.className='typing-indicator'; dots.innerHTML='<span></span><span></span><span></span>';
  body.append(meta,dots); row.append(avatar,body); ui.messages.append(row); ui.scroll.scrollTop=ui.scroll.scrollHeight;
}
function renderSidebar() {
  ui.list.replaceChildren();
  for(const chat of chats) {
    const item=document.createElement('div'); item.className=`conversation-item${chat.id===activeChatId?' active':''}`;
    const icon=document.createElement('span'); icon.className='conversation-icon'; icon.textContent='◷';
    const title=document.createElement('span'); title.className='conversation-title'; title.textContent=chat.title;
    const actions=document.createElement('span'); actions.className='conversation-actions';
    const rename=document.createElement('button'); rename.type='button'; rename.title='Rename chat'; rename.textContent='✎';
    rename.addEventListener('click',e=>{e.stopPropagation();renameChat(chat);});
    const remove=document.createElement('button'); remove.type='button'; remove.title='Delete chat'; remove.textContent='×';
    remove.addEventListener('click',e=>{e.stopPropagation();deleteChat(chat.id);});
    actions.append(rename,remove); item.append(icon,title,actions);
    item.addEventListener('click',()=>{activeChatId=chat.id;render();closeSidebar();}); ui.list.append(item);
  }
}
function updateGreeting() {
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const name = profile?.name?.trim();
  $('#greetingTitle').textContent = name ? `${greeting}, ${name}.` : `${greeting}.`;
  $('#greetingDescription').textContent = name ? 'What would you like to work on today?' : 'Welcome to Nexora. What would you like to explore today?';
}
function render() {
  const chat=activeChat(); ui.title.textContent=chat?.title||'New conversation';
  ui.welcome.hidden=Boolean(chat?.messages.length); ui.messages.replaceChildren();
  if(chat) chat.messages.forEach(m=>appendMessage(m.role,m.content)); renderSidebar(); updateGreeting();
}
function newChat() {
  const chat={id:crypto.randomUUID(),title:'New conversation',updatedAt:Date.now(),messages:[]};
  chats.unshift(chat);activeChatId=chat.id;saveChats();render();closeSidebar();ui.input.focus();
}
function renameChat(chat) {
  const value=window.prompt('Enter a name for this conversation:',chat.title); if(value===null)return;
  const name=value.trim().slice(0,70); if(!name)return showToast('Chat name cannot be empty.');
  chat.title=name;saveChats();render();
}
function deleteChat(id) {
  const chat=chats.find(c=>c.id===id); if(!chat||!window.confirm(`Delete "${chat.title}"? This cannot be undone.`))return;
  chats=chats.filter(c=>c.id!==id); if(activeChatId===id)activeChatId=chats[0]?.id??null;
  saveChats();if(!activeChatId)newChat();else render();
}
function startWorkspace(nextProfile) {
  profile = nextProfile;
  if(profile) localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  $('#entryScreen').hidden = true; $('#appShell').hidden = false;
  const displayName = profile?.name || 'Guest';
  $('#profileName').textContent = displayName;
  $('#profileAvatar').textContent = displayName.charAt(0).toUpperCase();
  $('#profileStatus').textContent = profile ? 'Personal workspace' : 'Exploring as guest';
  updateGreeting();
  if(!activeChatId) newChat(); else render();
}
function closeSidebar(){ui.sidebar.classList.remove('open');ui.backdrop.classList.remove('visible');}
function openSettings(){ui.settings.hidden=false;applyPreferences();$('#closeSettings').focus();}
function closeSettings(){ui.settings.hidden=true;}
function setSending(value){sending=value;ui.send.disabled=value;ui.input.disabled=value;}
function resizeInput(){ui.input.style.height='auto';ui.input.style.height=`${Math.min(ui.input.scrollHeight,170)}px`;}
async function sendMessage(raw) {
  const content=raw.trim();if(!content||sending)return;if(!activeChatId)newChat();
  const chat=activeChat();chat.messages.push({role:'user',content});
  if(chat.messages.length===1)chat.title=content.length>36?content.slice(0,36)+'…':content;
  chat.updatedAt=Date.now();saveChats();ui.welcome.hidden=true;ui.title.textContent=chat.title;renderSidebar();
  appendMessage('user',content);ui.input.value='';resizeInput();setSending(true);showTyping();
  try {
    const response=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messages:chat.messages.slice(-20)})});
    const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.detail||`Request failed (${response.status}).`);
    if(typeof data.reply!=='string'||!data.reply.trim())throw new Error('The AI returned an empty response.');
    chat.messages.push({role:'assistant',content:data.reply});chat.updatedAt=Date.now();saveChats();
    $('#typingMessage')?.remove();appendMessage('assistant',data.reply);renderSidebar();
  } catch(error) {
    $('#typingMessage')?.remove();const message=error instanceof TypeError?'Unable to connect. Check that the server is running.':error.message;
    appendMessage('assistant',`**I couldn't complete that request.**\n\n${message}`);showToast(message);
  } finally {setSending(false);ui.input.focus();}
}
ui.form.addEventListener('submit',e=>{e.preventDefault();sendMessage(ui.input.value);});
ui.input.addEventListener('input',resizeInput);
ui.input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();ui.form.requestSubmit();}});
$('#newChatButton').addEventListener('click',newChat);
$('#openSidebar').addEventListener('click',()=>{ui.sidebar.classList.add('open');ui.backdrop.classList.add('visible');});
$('#closeSidebar').addEventListener('click',closeSidebar);ui.backdrop.addEventListener('click',closeSidebar);
$('#settingsButton').addEventListener('click',openSettings);$('#topSettingsButton').addEventListener('click',openSettings);
$('#closeSettings').addEventListener('click',closeSettings);$('#doneSettings').addEventListener('click',closeSettings);
ui.settings.addEventListener('click',e=>{if(e.target===ui.settings)closeSettings();});
document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();newChat();}if(e.key==='Escape'){closeSidebar();closeSettings();}});
$('#themeSelect').addEventListener('change',e=>{preferences.theme=e.target.value;savePreferences();});
document.querySelectorAll('.accent-choice').forEach(button=>button.addEventListener('click',()=>{preferences.accent=button.dataset.accent;savePreferences();}));
document.querySelectorAll('[data-prompt]').forEach(button=>button.addEventListener('click',()=>sendMessage(button.dataset.prompt)));
document.querySelectorAll('[data-static-tab]').forEach(button=>button.addEventListener('click',()=>showToast('More personalization options are coming soon.')));
$('#homeButton').addEventListener('click',()=>{if(activeChat()?.messages.length){activeChatId=null;render();}closeSidebar();});
applyPreferences();
$('#entryForm').addEventListener('submit', event => {
  event.preventDefault();
  const name = $('#entryName').value.trim();
  const email = $('#entryEmail').value.trim();
  if(!name || !email) return;
  startWorkspace({name, email});
});
$('#exploreButton').addEventListener('click', () => startWorkspace(null));
$('#profileMenu').addEventListener('click', () => {
  if(!window.confirm('Sign out of this local profile? Your saved chats on this device will remain.')) return;
  localStorage.removeItem(PROFILE_KEY); profile = null;
  $('#appShell').hidden = true; $('#entryScreen').hidden = false;
  $('#entryForm').reset();
});
if(profile) startWorkspace(profile);