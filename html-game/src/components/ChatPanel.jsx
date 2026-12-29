import React, { useEffect, useRef, useState } from 'react';
import { playChatPing } from '../lib/soundFx';
import { PlayerLogoIcon } from './PlayerAvatar';

export function ChatPanel({
  messages,
  myUid,
  players = {},
  onSend,
  onTypingChange,
  onClose,
  compact = false,
}) {
  const [draft, setDraft] = useState('');
  const listRef = useRef(null);

  const lastMsg = messages[messages.length - 1] || null;
  const lastMsgId = lastMsg?.id || '';
  const prevMsgIdRef = useRef(lastMsgId);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
    if (lastMsgId && prevMsgIdRef.current && lastMsgId !== prevMsgIdRef.current) {
      if (lastMsg && !lastMsg.system && lastMsg.uid !== myUid) {
        playChatPing();
      }
    }
    prevMsgIdRef.current = lastMsgId;
  }, [messages.length, lastMsgId, lastMsg, myUid]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    onSend(text);
    setDraft('');
    onTypingChange?.(false);
  };

  return (
    <aside className={`card chat-panel ${compact ? 'chat-compact' : ''}`}>
      <div className="chat-header">
        <div className="chat-header-left">
          <span className="chat-title">Room Chat</span>
          <span className="muted-tiny">{messages.length} notes</span>
        </div>
        {onClose && (
          <button
            type="button"
            className="chat-hide-btn"
            onClick={onClose}
            title="Hide Room Chat"
            aria-label="Hide Room Chat"
          >
            ✕
          </button>
        )}
      </div>
      <div className="chat-messages" ref={listRef}>
        {messages.map((msg) => {
          if (msg.system) {
            return (
              <div key={msg.id} className="chat-system">
                {msg.text}
              </div>
            );
          }
          const mine = msg.uid === myUid;
          const senderAvatar = players?.[msg.uid]?.avatar || '';
          return (
            <div key={msg.id} className={`chat-bubble-row ${mine ? 'mine' : 'theirs'}`}>
              <span className="chat-sender">
                {senderAvatar && <PlayerLogoIcon logoId={senderAvatar} size={13} />}
                <span>{mine ? 'You' : msg.name}</span>
              </span>
              <div className="chat-bubble">{msg.text}</div>
            </div>
          );
        })}
      </div>
      <form className="chat-form" onSubmit={handleSubmit}>
        <input
          type="text"
          className="input"
          placeholder="Say something in English..."
          value={draft}
          maxLength={240}
          onChange={(e) => {
            setDraft(e.target.value);
            if (e.target.value.trim().length > 0) onTypingChange?.(true);
          }}
        />
        <button type="submit" className="btn btn-secondary btn-sm">
          Send
        </button>
      </form>
    </aside>
  );
}
