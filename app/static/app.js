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
let supabaseClient = null;
let authSession = null;
let authMode = 'signin';
let supabaseConfig = null;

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
function openSettings(){ui.settings.hidden=false;applyPreferences();loadProviderSettings();$('#closeSettings').focus();}
function closeSettings(){ui.settings.hidden=true;}
function setSending(value){sending=value;ui.send.disabled=value;ui.input.disabled=value;}
function resizeInput(){ui.input.style.height='auto';ui.input.style.height=`${Math.min(ui.input.scrollHeight,170)}px`;}
async function sendMessage(raw) {
  if(!authSession){showToast('Sign in to connect your AI provider and start chatting.');openEntryScreen();return;}
  const content=raw.trim();if(!content||sending)return;if(!activeChatId)newChat();
  const chat=activeChat();chat.messages.push({role:'user',content});
  if(chat.messages.length===1)chat.title=content.length>36?content.slice(0,36)+'…':content;
  chat.updatedAt=Date.now();saveChats();ui.welcome.hidden=true;ui.title.textContent=chat.title;renderSidebar();
  appendMessage('user',content);ui.input.value='';resizeInput();setSending(true);showTyping();
  try {
    const response=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+authSession.access_token},body:JSON.stringify({messages:chat.messages.slice(-20)})});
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
function openEntryScreen(){ $('#appShell').hidden=true; $('#entryScreen').hidden=false; }
function setAuthMode(mode){
  authMode=mode;
  $('#authSubmit').innerHTML=mode==='signup'?'Create account <span>→</span>':'Sign in to Nexora <span>→</span>';
  $('#authModeButton').textContent=mode==='signup'?'Already have an account? Sign in':'New to Nexora? Create an account';
  $('#entryName').required=mode==='signup';
  $('#entryName').parentElement.querySelector('label[for="entryName"]').hidden=mode!=='signup';
  $('#entryName').hidden=mode!=='signup';
  $('#entryPassword').autocomplete=mode==='signup'?'new-password':'current-password';
  $('#authMessage').textContent='';
  $('#resendVerification').hidden=true;
}
$('#authModeButton').addEventListener('click',()=>setAuthMode(authMode==='signin'?'signup':'signin'));
$('#resendVerification').addEventListener('click',async()=>{
  const email=$('#entryEmail').value.trim();
  if(!email){$('#authMessage').textContent='Enter your email address first.';return;}
  const button=$('#resendVerification');button.disabled=true;$('#authMessage').textContent='Sending a new verification email…';
  try{
    const {error}=await supabaseClient.auth.resend({type:'signup',email,options:{emailRedirectTo:window.location.origin}});
    if(error)throw error;
    $('#authMessage').textContent='A new verification email has been sent. Check your Gmail inbox and spam folder.';
  }catch(error){$('#authMessage').textContent=error.message||'Could not resend the email. Please try again.';}
  finally{button.disabled=false;}
});
async function initializeAuth(){
  try{
    const response=await fetch('/api/config'); supabaseConfig=await response.json();
    if(!supabaseConfig.supabase_configured || !window.supabase?.createClient) return;
    supabaseClient=window.supabase.createClient(supabaseConfig.supabase_url,supabaseConfig.supabase_publishable_key);
    const result=await supabaseClient.auth.getSession(); authSession=result.data.session;
    if(authSession){
      const user=authSession.user;
      startWorkspace({name:user.user_metadata?.name || user.email?.split('@')[0] || 'Nexora member',email:user.email});
      $('#profileStatus').textContent='Signed in';
    }
  }catch(error){console.error('Nexora authentication initialization failed',error);}
}
$('#entryForm').addEventListener('submit', async event => {
  event.preventDefault();
  if(!supabaseClient){$('#authMessage').textContent='Account service is not configured yet. Please try again later.';return;}
  const name=$('#entryName').value.trim(),email=$('#entryEmail').value.trim(),password=$('#entryPassword').value;
  $('#authSubmit').disabled=true;$('#authMessage').textContent=authMode==='signup'?'Creating your account…':'Signing in…';
  try{
    if(authMode==='signup'){
      const result=await supabaseClient.auth.signUp({email,password,options:{data:{name},emailRedirectTo:window.location.origin}});
      if(result.error)throw result.error;
      if(!result.data.session){setAuthMode('signin');$('#entryEmail').value=email;$('#authMessage').textContent='Verification email sent to '+email+'. Open Gmail and click “Verify your email” before signing in.';$('#resendVerification').hidden=false;return;}
      authSession=result.data.session;startWorkspace({name,email});
    }else{
      const result=await supabaseClient.auth.signInWithPassword({email,password});
      if(result.error)throw result.error;
      authSession=result.data.session;startWorkspace({name:result.data.user.user_metadata?.name || email.split('@')[0],email});
    }
    $('#profileStatus').textContent='Signed in';$('#entryPassword').value='';
  }catch(error){const message=error.message||'Could not sign in. Please try again.';$('#authMessage').textContent=/email not confirmed/i.test(message)?'Please verify your email first. Check your Gmail inbox or resend the verification email below.':message;$('#resendVerification').hidden=!/email not confirmed/i.test(message);}
  finally{$('#authSubmit').disabled=false;}
});
async function loadProviderSettings(){
  const status=$('#providerStatus');if(!authSession){status.textContent='Sign in to configure your provider.';return;}
  try{
    const r=await fetch('/api/provider',{headers:{Authorization:'Bearer '+authSession.access_token}});
    const data=await r.json();if(!r.ok)throw new Error(data.detail||'Could not load provider settings.');
    if(data.configured){$('#providerSelect').value=data.provider;$('#providerModel').value=data.model;$('#providerApiKey').value='';$('#providerApiKey').placeholder='Saved securely · enter a new key to replace';status.textContent=data.provider+' is connected · '+data.model+'. Your API key is encrypted on the server.';}
    else status.textContent='No provider connected yet. Add your own API key to start chatting.';
    $('#baseUrlField').hidden=$('#providerSelect').value!=='openai_compatible';
  }catch(error){status.textContent=error.message;}
}
$('#providerSelect').addEventListener('change',()=>{$('#baseUrlField').hidden=$('#providerSelect').value!=='openai_compatible';const defaults={gemini:'gemini-2.5-flash',openai:'gpt-4.1-mini',anthropic:'claude-3-5-sonnet-latest',openai_compatible:''};$('#providerModel').value=defaults[$('#providerSelect').value]||'';});
$('#saveProvider').addEventListener('click',async()=>{
  if(!authSession){$('#providerStatus').textContent='Sign in first.';return;}
  const payload={provider:$('#providerSelect').value,model:$('#providerModel').value.trim(),api_key:$('#providerApiKey').value.trim(),base_url:$('#providerBaseUrl').value.trim()||null};
  if(!payload.api_key){$('#providerStatus').textContent='Enter your API key. Existing saved keys are never shown.';return;}
  const button=$('#saveProvider');button.disabled=true;$('#providerStatus').textContent='Saving encrypted credentials…';
  try{const r=await fetch('/api/provider',{method:'PUT',headers:{'Content-Type':'application/json',Authorization:'Bearer '+authSession.access_token},body:JSON.stringify(payload)});const data=await r.json();if(!r.ok)throw new Error(data.detail||'Could not save provider.');
    $('#providerApiKey').value='';$('#providerApiKey').placeholder='Saved securely · enter a new key to replace';$('#providerStatus').textContent=data.provider+' connected. Your key is encrypted and stored securely.';showToast('AI provider saved.');
  }catch(error){$('#providerStatus').textContent=error.message;}finally{button.disabled=false;}
});
$('#removeProvider').addEventListener('click',async()=>{
  if(!authSession)return; if(!confirm('Remove your saved AI provider and encrypted API key?'))return;
  try{const r=await fetch('/api/provider',{method:'DELETE',headers:{Authorization:'Bearer '+authSession.access_token}});const data=await r.json();if(!r.ok)throw new Error(data.detail||'Could not remove provider.');$('#providerApiKey').value='';$('#providerStatus').textContent='Saved provider removed.';}
  catch(error){$('#providerStatus').textContent=error.message;}
});
$('#exploreButton').addEventListener('click', () => startWorkspace(null));
$('#profileMenu').addEventListener('click', async () => {
  if(!window.confirm('Sign out of Nexora? Your conversations on this device will remain.')) return;
  if(supabaseClient) await supabaseClient.auth.signOut();
  authSession=null;profile=null;localStorage.removeItem(PROFILE_KEY);openEntryScreen();$('#entryForm').reset();setAuthMode('signin');
});
$('#exploreButton').addEventListener('click', () => startWorkspace(null));
$('#profileMenu').addEventListener('click', () => {
  if(!window.confirm('Sign out of this local profile? Your saved chats on this device will remain.')) return;
  localStorage.removeItem(PROFILE_KEY); profile = null;
  $('#appShell').hidden = true; $('#entryScreen').hidden = false;
  $('#entryForm').reset();
});
if(profile) startWorkspace(profile);
setAuthMode('signin');
initializeAuth();