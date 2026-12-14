(function(){
document.getElementById("online-chat-box")?.remove();
// Создаем полупрозрачный блок чата в левом нижнем углу над панелью кнопок
const chatWrap = document.createElement("div");
chatWrap.id = "online-chat-box";
chatWrap.style.cssText = "position:fixed;left:8px;bottom:68px;width:240px;max-width:72%;z-index:45;display:flex;flex-direction:column;gap:4px;pointer-events:auto;";

const chatLog = document.createElement("div");
chatLog.id = "chat-messages";
chatLog.style.cssText = "max-height:92px;overflow-y:auto;background:rgba(14,18,24,0.68);border:1px solid rgba(212,175,55,0.35);border-radius:8px;padding:6px 8px;font-size:11px;color:#f0e6d2;display:flex;flex-direction:column;gap:3px;backdrop-filter:blur(2px);";

const chatForm = document.createElement("div");
chatForm.id = "chat-input-row";
chatForm.style.cssText = "display:none;gap:4px;";
chatForm.innerHTML = '<input id="chat-text-input" type="text" maxlength="100" placeholder="Сообщение..." style="flex:1;min-width:0;padding:6px 8px;border-radius:6px;border:1px solid #d4af37;background:rgba(16,20,26,0.92);color:#fff;font-size:12px;outline:none;"><button id="chat-send-btn" style="padding:6px 10px;border-radius:6px;border:1px solid #d4af37;background:#27ae60;color:#fff;font-weight:bold;font-size:12px;">➤</button>';

chatWrap.appendChild(chatLog);
chatWrap.appendChild(chatForm);
document.body.appendChild(chatWrap);

let isChatInputOpen = false;

function addChatLine(author, text, color) {
  const line = document.createElement("div");
  line.style.cssText = "line-height:1.25;word-break:break-word;text-shadow:1px 1px 1px #000;";
  if (author) {
    line.innerHTML = '<b style="color:' + color + ';">' + author + ':</b> ' + text.replace(/</g, "&lt;");
  } else {
    line.innerHTML = '<i style="color:' + color + ';">' + text.replace(/</g, "&lt;") + '</i>';
  }
  chatLog.appendChild(line);
  while (chatLog.children.length > 25) {
    chatLog.removeChild(chatLog.firstChild);
  }
  chatLog.scrollTop = chatLog.scrollHeight;
}

window.addChatLine = addChatLine;
addChatLine("", "Добро пожаловать в онлайн-чат!", "#9aa5b1");

function sendChatMessage() {
  const inp = document.getElementById("chat-text-input");
  const txt = inp.value.trim();
  if (!txt) return;
  if (socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ type: "chat", text: txt }));
  } else {
    addChatLine(myNickName || "Я", txt, "#ffe58f");
  }
  inp.value = "";
  inp.focus();
}

const sBtn = document.getElementById("chat-send-btn");
sBtn.ontouchstart = function(e) { e.preventDefault(); sendChatMessage(); };
sBtn.onclick = sendChatMessage;
document.getElementById("chat-text-input").addEventListener("keydown", function(e) {
  if (e.key === "Enter") sendChatMessage();
});

// Добавляем кнопку "💬" в нижнюю панель навигации
const bBar = document.getElementById("bottom-bar");
document.getElementById("btn-chat-nav")?.remove();
  if (bBar) {
  const cBtn = document.createElement("button");
  cBtn.id = "btn-chat-nav";
  cBtn.innerHTML = "💬";
  cBtn.onclick = function() {
    isChatInputOpen = !isChatInputOpen;
    chatForm.style.display = isChatInputOpen ? "flex" : "none";
    isUiOpen = isChatInputOpen;
    if (isChatInputOpen) {
      document.getElementById("chat-text-input").focus();
    }
  };
  bBar.insertBefore(cBtn, bBar.lastElementChild);
}


  if (!window._chatMsgListenerBound) {
    window._chatMsgListenerBound = true;
    setInterval(function() {
      if (typeof socket !== "undefined" && socket && !socket._chatEvtAttached) {
        socket._chatEvtAttached = true;
        socket.addEventListener("message", function(ev) {
          try {
            const data = JSON.parse(ev.data);
            if (data.type === "chat" && typeof window.addChatLine === "function") {
              const isMe = (typeof myPlayerId !== "undefined" && data.id === myPlayerId);
              window.addChatLine(data.name, data.text, isMe ? "#ffe58f" : "#54a0ff");
            } else if (data.type === "join" && data.player && typeof myPlayerId !== "undefined" && data.player.id !== myPlayerId) {
              window.addChatLine("", data.player.name + " вошёл в зал", "#2ecc71");
            } else if (data.type === "leave") {
              window.addChatLine("", "Игрок покинул зал", "#9aa5b1");
            }
          } catch (e) {}
        });
      }
    }, 250);
  }
})();