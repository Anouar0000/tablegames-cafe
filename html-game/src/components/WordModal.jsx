import React from 'react';

export function WordChip({ word, def, example, level, onInspect, className = '' }) {
  return (
    <button
      type="button"
      className={`word-chip ${className}`}
      onClick={() => onInspect({ word, def, example, level })}
      title={`Tap to see meaning of "${word}"`}
    >
      <span>{word}</span>
      <span className="word-chip-dot" aria-hidden="true">?</span>
    </button>
  );
}

export function WordModal({ entry, onClose }) {
  if (!entry) return null;

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal-card word-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            {entry.level && <span className="pill pill-soft">{entry.level}</span>}
            <h3 className="display-title word-modal-title">{entry.word}</h3>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <p className="word-def">{entry.def}</p>
        {entry.example && (
          <blockquote className="word-example">“{entry.example}”</blockquote>
        )}
        <div className="modal-footer">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
