import React from 'react';

export function WordbookModal({ words, open, onClose }) {
  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal-card wordbook-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3 className="display-title">Session Wordbook</h3>
            <p className="muted-text">
              English words you and your partner encountered in this room.
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        {words.length === 0 ? (
          <div className="empty-state">
            Play a round of <strong>Taste Scale</strong> or <strong>Secret Word</strong> to start
            collecting English words here.
          </div>
        ) : (
          <div className="wordbook-list">
            {words.map((item) => (
              <div key={item.word} className="wordbook-item">
                <div className="wordbook-item-top">
                  <strong>{item.word}</strong>
                  {item.level && <span className="pill pill-soft">{item.level}</span>}
                </div>
                <p className="wordbook-def">{item.def}</p>
                {item.example && <p className="wordbook-ex">“{item.example}”</p>}
              </div>
            ))}
          </div>
        )}

        <div className="modal-footer">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
