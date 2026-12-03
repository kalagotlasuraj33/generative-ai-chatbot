const STORAGE_KEY = 'nexora-ai-chat-v1';
const SETTINGS_KEY = 'nexora-ai-preferences-v1';
const PROFILE_KEY = 'nexora-ai-local-profile-v1';
const PROVIDER_KEY = 'nexora-ai-provider-local-v1';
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
let providerConfig = loadProviderConfig();

function loadChats() {
  try { const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); return Array.isArray(data) ? data.filter(c => c && typeof c.id === 'string' && Array.isArray(c.messages)) : []; }
  catch { return []; }
}
function loadProfile() {
  try { const value = JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null'); return value && typeof value.name === 'string' ? value : null; }
  catch { return null; }
}
function loadProviderConfig() {
  try {
    const value = JSON.parse(localStorage.getItem(PROVIDER_KEY) || 'null');
    return value && value.provider && value.api_key ? value : null;
  } catch { return null; }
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
  let html = escapeHTML(value).replace(/\x60\x60\x60([\w+-]*)\n?([\s\S]*?)\x60\x60\x60/g, (_,lang,code) => { const token = '@@CODE'+blocks.length+'@@'; blocks.push('<pre><code>'+code.trim()+'</code></pre>'); return token; });
  html = html.replace(/\x60([^\x60]+)\x60/g,'<code>$1</code>').replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/\*(.+?)\*/g,'<em>$1</em>').split(/\n{2,}/).map(p => '<p>'+p.replace(/\n/g,'<br>')+'</p>').join('');
  return html.replace(/@@CODE(\d+)@@/g,(_,i) => blocks[Number(i)] || '');
}
function appendMessage(role,content) {
  const row=document.createElement('article'); row.className='message '+role;
  const avatar=document.createElement('div'); avatar.className='message-avatar'; avatar.textContent=role==='assistant'?'n':(profile?.name?.charAt(0).toUpperCase()||'Y');
  const body=document.createElement('div'); body.className='message-body';
  const meta=document.createElement('div'); meta.className='message-meta'; meta.textContent=role==='assistant'?'Nexora':'You';
  const bubble=document.createElement('div'); bubble.className='message-bubble'; bubble.innerHTML=formatMessage(content);
  bubble.querySelectorAll('pre').forEach(pre=>{const code=pre.querySelector('code');const copy=document.createElement('button');copy.type='button';copy.className='code-copy-button';copy.textContent='Copy code';copy.addEventListener('click',()=>copyText(code?.textContent||'',copy));pre.append(copy);});
  body.append(meta,bubble);
  if(role==='assistant'){const actions=document.createElement('div');actions.className='message-actions';const copy=document.createElement('button');copy.type='button';copy.className='message-action';copy.textContent='Copy response';copy.addEventListener('click',()=>copyText(content,copy));actions.append(copy);body.append(actions);}
  row.append(avatar,body); ui.messages.append(row); ui.scroll.scrollTop=ui.scroll.scrollHeight;
}
async function copyText(value, button) {
  try {
    await navigator.clipboard.writeText(value);
    const original=button.textContent; button.textContent='Copied'; button.classList.add('copied');
    setTimeout(()=>{button.textContent=original;button.classList.remove('copied');},1400);
  } catch { showToast('Clipboard access is unavailable in this browser.'); }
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
    const item=document.createElement('div'); item.className='conversation-item'+(chat.id===activeChatId?' active':'');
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
  $('#greetingTitle').textContent = name ? greeting+', '+name+'.' : greeting+'.';
  $('#greetingDescription').textContent = 'What would you like to work on today?';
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
  const chat=chats.find(c=>c.id===id); if(!chat||!window.confirm('Delete "'+chat.title+'"? This cannot be undone.'))return;
  chats=chats.filter(c=>c.id!==id); if(activeChatId===id)activeChatId=chats[0]?.id??null;
  saveChats();if(!activeChatId)newChat();else render();
}
function startWorkspace(nextProfile) {
  profile = nextProfile;
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  $('#entryScreen').hidden = true; $('#appShell').hidden = false;
  const displayName = profile.name;
  $('#profileName').textContent = displayName;
  $('#profileAvatar').textContent = displayName.charAt(0).toUpperCase();
  $('#profileStatus').textContent = 'Personal workspace';
  $('#modelIndicator').textContent = providerConfig.model;
  updateGreeting();
  if(!activeChatId) newChat(); else render();
}
function openEntryScreen(){ $('#appShell').hidden=true; $('#entryScreen').hidden=false; }
function closeSidebar(){ui.sidebar.classList.remove('open');ui.backdrop.classList.remove('visible');}
function openSettings(){ui.settings.hidden=false;applyPreferences();loadProviderSettings();$('#closeSettings').focus();}
function closeSettings(){ui.settings.hidden=true;}
function setSending(value){sending=value;ui.send.disabled=value;ui.input.disabled=value;}
function resizeInput(){ui.input.style.height='auto';ui.input.style.height=Math.min(ui.input.scrollHeight,170)+'px';}
async function sendMessage(raw) {
  if(!providerConfig){showToast('Add your API key to continue.');openEntryScreen();return;}
  const content=raw.trim();if(!content||sending)return;if(!activeChatId)newChat();
  const chat=activeChat();chat.messages.push({role:'user',content});
  if(chat.messages.length===1)chat.title=content.length>36?content.slice(0,36)+'…':content;
  chat.updatedAt=Date.now();saveChats();ui.welcome.hidden=true;ui.title.textContent=chat.title;renderSidebar();
  appendMessage('user',content);ui.input.value='';resizeInput();setSending(true);showTyping();
  try {
    const response=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({provider:providerConfig.provider,model:providerConfig.model,api_key:providerConfig.api_key,base_url:providerConfig.base_url||null,messages:chat.messages.slice(-20)})});
    const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.detail||'Request failed ('+response.status+').');
    if(typeof data.reply!=='string'||!data.reply.trim())throw new Error('The AI returned an empty response.');
    chat.messages.push({role:'assistant',content:data.reply});chat.updatedAt=Date.now();saveChats();
    $('#typingMessage')?.remove();appendMessage('assistant',data.reply);renderSidebar();
  } catch(error) {
    $('#typingMessage')?.remove();const message=error instanceof TypeError?'Unable to connect. Check that the server is running.':error.message;
    appendMessage('assistant','**I could not complete that request.**\n\n'+message);showToast(message);
  } finally {setSending(false);ui.input.focus();}
}
function defaultModel(provider) {
  return ({gemini:'gemini-2.5-flash',openai:'gpt-4.1-mini',anthropic:'claude-sonnet-4-20250514',openai_compatible:''})[provider] || '';
}
function toggleCustomFields(provider, entry) {
  if(entry) $('#entryCustomFields').hidden=provider!=='openai_compatible';
  else $('#baseUrlField').hidden=provider!=='openai_compatible';
}
function loadProviderSettings(){
  if(!providerConfig)return;
  $('#providerSelect').value=providerConfig.provider;
  $('#providerModel').value=providerConfig.model;
  $('#providerBaseUrl').value=providerConfig.base_url||'';
  $('#providerApiKey').value='';
  $('#providerApiKey').placeholder='Saved in this browser · leave blank to keep';
  toggleCustomFields(providerConfig.provider,false);
  $('#providerStatus').textContent=providerConfig.provider+' is connected. The API key is saved in this browser.';
}
ui.form.addEventListener('submit',e=>{e.preventDefault();sendMessage(ui.input.value);});
ui.input.addEventListener('input',resizeInput);
ui.input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();ui.form.requestSubmit();}});
$('#newChatButton').addEventListener('click',newChat);
$('#openSidebar').addEventListener('click',()=>{ui.sidebar.classList.add('open');ui.backdrop.classList.add('visible');});
$('#closeSidebar').addEventListener('click',closeSidebar);ui.backdrop.addEventListener('click',closeSidebar);
$('#settingsButton').addEventListener('click',openSettings);$('#topSettingsButton').addEventListener('click',openSettings);$('#profileMenu').addEventListener('click',openSettings);
$('#closeSettings').addEventListener('click',closeSettings);$('#doneSettings').addEventListener('click',closeSettings);
ui.settings.addEventListener('click',e=>{if(e.target===ui.settings)closeSettings();});
document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();newChat();}if(e.key==='Escape'){closeSidebar();closeSettings();}});
$('#themeSelect').addEventListener('change',e=>{preferences.theme=e.target.value;savePreferences();});
document.querySelectorAll('.accent-choice').forEach(button=>button.addEventListener('click',()=>{preferences.accent=button.dataset.accent;savePreferences();}));
document.querySelectorAll('[data-prompt]').forEach(button=>button.addEventListener('click',()=>sendMessage(button.dataset.prompt)));
document.querySelectorAll('[data-static-tab]').forEach(button=>button.addEventListener('click',()=>showToast('More personalization options are coming soon.')));
$('#homeButton').addEventListener('click',()=>{if(activeChat()?.messages.length){activeChatId=null;render();}closeSidebar();});
$('#entryProvider').addEventListener('change',()=>toggleCustomFields($('#entryProvider').value,true));
$('#entryForm').addEventListener('submit',event=>{
  event.preventDefault();
  const name=$('#entryName').value.trim();
  const provider=$('#entryProvider').value;
  const apiKey=$('#entryApiKey').value.trim();
  const custom=provider==='openai_compatible';
  const model=custom?$('#entryModel').value.trim():defaultModel(provider);
  const baseUrl=custom?$('#entryBaseUrl').value.trim():null;
  if(!name||!apiKey){$('#entryMessage').textContent='Enter your name and API key to continue.';return;}
  if(custom&&(!model||!baseUrl||!baseUrl.startsWith('https://'))){$('#entryMessage').textContent='For a custom provider, enter a model and an HTTPS API base URL.';return;}
  providerConfig={provider,model,api_key:apiKey,base_url:baseUrl};
  profile={name};
  localStorage.setItem(PROVIDER_KEY,JSON.stringify(providerConfig));
  startWorkspace(profile);
});
$('#providerSelect').addEventListener('change',()=>{
  const provider=$('#providerSelect').value;
  $('#providerModel').value=defaultModel(provider);
  toggleCustomFields(provider,false);
});
$('#saveProvider').addEventListener('click',()=>{
  const provider=$('#providerSelect').value;
  const model=$('#providerModel').value.trim();
  const baseUrl=$('#providerBaseUrl').value.trim()||null;
  const enteredKey=$('#providerApiKey').value.trim();
  const apiKey=enteredKey||(providerConfig&&providerConfig.provider===provider?providerConfig.api_key:'');
  if(!apiKey){$('#providerStatus').textContent='Enter an API key for this provider.';return;}
  if(!model){$('#providerStatus').textContent='Enter a model name.';return;}
  if(provider==='openai_compatible'&&(!baseUrl||!baseUrl.startsWith('https://'))){$('#providerStatus').textContent='Custom providers require an HTTPS base URL.';return;}
  providerConfig={provider,model,api_key:apiKey,base_url:provider==='openai_compatible'?baseUrl:null};
  localStorage.setItem(PROVIDER_KEY,JSON.stringify(providerConfig));
  $('#providerApiKey').value='';$('#providerApiKey').placeholder='Saved in this browser · leave blank to keep';
  $('#providerStatus').textContent='Provider settings saved on this browser.';
  $('#modelIndicator').textContent=model;showToast('AI provider saved.');
});
$('#removeProvider').addEventListener('click',()=>{
  if(!window.confirm('Remove the saved API key from this browser?'))return;
  localStorage.removeItem(PROVIDER_KEY);providerConfig=null;$('#providerApiKey').value='';
  $('#providerStatus').textContent='API key removed. Enter a new key on the welcome screen.';
  closeSettings();openEntryScreen();$('#entryName').value=profile?.name||'';
});
applyPreferences();
toggleCustomFields($('#entryProvider').value,true);
if(profile&&providerConfig){startWorkspace(profile);}
else {
  $('#entryName').value=profile?.name||'';
  openEntryScreen();
}
