const STORAGE_KEY = 'nexora-ai-chat-v1';
const MAX_STORED_CHATS = 40;
const $ = (selector) => document.querySelector(selector);
const elements = {
  sidebar: $('#sidebar'), backdrop: $('#sidebarBackdrop'), openSidebar: $('#openSidebar'), closeSidebar: $('#closeSidebar'),
  newChat: $('#newChatButton'), list: $('#conversationList'), title: $('#currentChatTitle'), welcome: $('#welcomeScreen'),
  messages: $('#messages'), scroll: $('#chatScrollArea'), form: $('#chatForm'), input: $('#messageInput'),
  send: $('#sendButton'), toast: $('#toast')
};
let chats = loadChats();
let activeChatId = chats[0]?.id ?? null;
let isSending = false;
let toastTimer;

function loadChats() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((chat) => chat && typeof chat.id === 'string' && Array.isArray(chat.messages)) : [];
  } catch { return []; }
}
function saveChats() {
  chats.sort((a, b) => b.updatedAt - a.updatedAt);
  chats = chats.slice(0, MAX_STORED_CHATS);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(chats));
}
function makeChat() {
  const chat = { id: crypto.randomUUID(), title: 'New conversation', updatedAt: Date.now(), messages: [] };
  chats.unshift(chat); activeChatId = chat.id; saveChats(); render(); closeMobileSidebar(); elements.input.focus();
}
function activeChat() { return chats.find((chat) => chat.id === activeChatId) || null; }
function showToast(message) {
  elements.toast.textContent = message; elements.toast.classList.add('visible');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => elements.toast.classList.remove('visible'), 2600);
}
function escapeHTML(value) {
  return value.replace(/[&<>"']/g, (char) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}
function formatMessage(value) {
  const safe = escapeHTML(value);
  const blocks = [];
  let html = safe.replace(/```([\w+-]*)\n?([\s\S]*?)```/g, (_, language, code) => {
    const token = `@@CODEBLOCK${blocks.length}@@`;
    blocks.push(`<pre><code>${code.trim()}</code></pre>`); return token;
  });
  html = html.replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .split(/\n{2,}/).map((paragraph) => `<p>${paragraph.replace(/\n/g, '<br>')}</p>`).join('');
  return html.replace(/@@CODEBLOCK(\d+)@@/g, (_, index) => blocks[Number(index)] || '');
}
function renderMessages(chat) {
  elements.messages.replaceChildren();
  if (!chat) return;
  for (const message of chat.messages) appendMessage(message.role, message.content, false);
  elements.scroll.scrollTop = elements.scroll.scrollHeight;
}
function appendMessage(role, content, shouldScroll = true) {
  const row = document.createElement('article'); row.className = `message ${role}`;
  const avatar = document.createElement('div'); avatar.className = 'message-avatar'; avatar.textContent = role === 'assistant' ? 'N' : 'S';
  const body = document.createElement('div'); body.className = 'message-body';
  const meta = document.createElement('div'); meta.className = 'message-meta'; meta.textContent = role === 'assistant' ? 'Nexora AI' : 'You';
  const bubble = document.createElement('div'); bubble.className = 'message-bubble'; bubble.innerHTML = formatMessage(content);
  body.append(meta, bubble); row.append(avatar, body); elements.messages.append(row);
  if (shouldScroll) elements.scroll.scrollTop = elements.scroll.scrollHeight;
  return row;
}
function showTyping() {
  const row = document.createElement('article'); row.className = 'message assistant'; row.id = 'typingMessage';
  const avatar = document.createElement('div'); avatar.className = 'message-avatar'; avatar.textContent = 'N';
  const body = document.createElement('div'); body.className = 'message-body';
  const meta = document.createElement('div'); meta.className = 'message-meta'; meta.textContent = 'Nexora is thinking';
  const dots = document.createElement('div'); dots.className = 'typing-indicator'; dots.innerHTML = '<span></span><span></span><span></span>';
  body.append(meta, dots); row.append(avatar, body); elements.messages.append(row); elements.scroll.scrollTop = elements.scroll.scrollHeight;
}
function renderSidebar() {
  elements.list.replaceChildren();
  for (const chat of chats) {
    const item = document.createElement('div'); item.className = `conversation-item${chat.id === activeChatId ? ' active' : ''}`;
    const icon = document.createElement('span'); icon.className = 'conversation-icon'; icon.textContent = '◷';
    const title = document.createElement('span'); title.className = 'conversation-title'; title.textContent = chat.title;
    const actions = document.createElement('span'); actions.className = 'conversation-actions';
    const rename = document.createElement('button'); rename.type = 'button'; rename.title = 'Rename chat'; rename.textContent = '✎';
    rename.addEventListener('click', (event) => { event.stopPropagation(); renameChat(chat); });
    const remove = document.createElement('button'); remove.type = 'button'; remove.title = 'Delete chat'; remove.textContent = '×';
    remove.addEventListener('click', (event) => { event.stopPropagation(); deleteChat(chat.id); });
    actions.append(rename, remove); item.append(icon, title, actions);
    item.addEventListener('click', () => { activeChatId = chat.id; render(); closeMobileSidebar(); });
    elements.list.append(item);
  }
}
function render() {
  const chat = activeChat();
  elements.title.textContent = chat?.title || 'New conversation';
  elements.welcome.hidden = Boolean(chat?.messages.length);
  renderSidebar(); renderMessages(chat);
}
function renameChat(chat) {
  const next = window.prompt('Enter a name for this conversation:', chat.title);
  if (next === null) return;
  const title = next.trim().slice(0, 70);
  if (!title) return showToast('Chat name cannot be empty.');
  chat.title = title; saveChats(); render();
}
function deleteChat(id) {
  const chat = chats.find((item) => item.id === id);
  if (!chat || !window.confirm(`Delete "${chat.title}"? This cannot be undone.`)) return;
  chats = chats.filter((item) => item.id !== id);
  if (activeChatId === id) activeChatId = chats[0]?.id ?? null;
  saveChats(); render(); if (!activeChatId) makeChat();
}
function closeMobileSidebar() { elements.sidebar.classList.remove('open'); elements.backdrop.classList.remove('visible'); }
function openMobileSidebar() { elements.sidebar.classList.add('open'); elements.backdrop.classList.add('visible'); }
function setSending(value) { isSending = value; elements.send.disabled = value; elements.input.disabled = value; }
function autoResize() { elements.input.style.height = 'auto'; elements.input.style.height = `${Math.min(elements.input.scrollHeight, 170)}px`; }

async function sendMessage(text) {
  const content = text.trim();
  if (!content || isSending) return;
  if (!activeChatId) makeChat();
  const chat = activeChat();
  chat.messages.push({ role: 'user', content });
  if (chat.messages.length === 1) chat.title = content.length > 34 ? `${content.slice(0, 34)}…` : content;
  chat.updatedAt = Date.now(); saveChats();
  elements.welcome.hidden = true; renderSidebar(); elements.title.textContent = chat.title;
  appendMessage('user', content); elements.input.value = ''; autoResize(); setSending(true); showTyping();
  try {
    const response = await fetch('/api/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: chat.messages.slice(-20) })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.detail || `Request failed (${response.status}).`);
    if (typeof data.reply !== 'string' || !data.reply.trim()) throw new Error('The AI returned an empty response. Please try again.');
    chat.messages.push({ role: 'assistant', content: data.reply }); chat.updatedAt = Date.now(); saveChats();
    $('#typingMessage')?.remove(); appendMessage('assistant', data.reply); renderSidebar();
  } catch (error) {
    $('#typingMessage')?.remove();
    const message = error instanceof TypeError ? 'Unable to connect to Nexora. Check that the server is running and try again.' : error.message;
    appendMessage('assistant', `**I couldn't complete that request.**\n\n${message}`);
    showToast(message);
  } finally { setSending(false); elements.input.focus(); }
}

elements.form.addEventListener('submit', (event) => { event.preventDefault(); sendMessage(elements.input.value); });
elements.input.addEventListener('input', autoResize);
elements.input.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); elements.form.requestSubmit(); }
});
elements.newChat.addEventListener('click', makeChat);
elements.openSidebar.addEventListener('click', openMobileSidebar);
elements.closeSidebar.addEventListener('click', closeMobileSidebar);
elements.backdrop.addEventListener('click', closeMobileSidebar);
document.querySelectorAll('[data-prompt]').forEach((button) => button.addEventListener('click', () => sendMessage(button.dataset.prompt)));
document.addEventListener('keydown', (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); makeChat(); }
  if (event.key === 'Escape') closeMobileSidebar();
});
if (!activeChatId && chats.length === 0) makeChat(); else render();
