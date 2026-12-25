import React, { useRef } from 'react';
import { normalizeCode } from '../lib/roomStore';

export function RoomCodeBoxes({ value = '', onChange, length = 4, autoFocus = false }) {
  const inputsRef = useRef([]);
  const clean = normalizeCode(value).slice(0, length);
  const chars = Array.from({ length }, (_, i) => clean[i] || '');

  const extractCode = (raw) => {
    const str = String(raw || '').trim();
    const match = str.match(/[?&]room=([a-zA-Z0-9]{4,6})/i);
    if (match) return normalizeCode(match[1]).slice(0, length);
    return normalizeCode(str).slice(0, length);
  };

  const focusBox = (index) => {
    const clamped = Math.max(0, Math.min(length - 1, index));
    inputsRef.current[clamped]?.focus();
    inputsRef.current[clamped]?.select();
  };

  const handleChange = (index, rawVal) => {
    const typed = extractCode(rawVal);
    if (!typed) {
      const next = [...chars];
      next[index] = '';
      onChange(next.join(''));
      return;
    }

    // If user typed or autofilled multiple chars at once
    if (typed.length > 1) {
      const next = [...chars];
      for (let offset = 0; offset < typed.length && index + offset < length; offset += 1) {
        next[index + offset] = typed[offset];
      }
      const joined = next.join('').slice(0, length);
      onChange(joined);
      focusBox(Math.min(index + typed.length, length - 1));
      return;
    }

    const next = [...chars];
    next[index] = typed[0];
    onChange(next.join(''));
    if (index < length - 1) {
      focusBox(index + 1);
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace') {
      if (chars[index]) {
        const next = [...chars];
        next[index] = '';
        onChange(next.join(''));
      } else if (index > 0) {
        const next = [...chars];
        next[index - 1] = '';
        onChange(next.join(''));
        focusBox(index - 1);
      }
      e.preventDefault();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      focusBox(index - 1);
    } else if (e.key === 'ArrowRight' && index < length - 1) {
      e.preventDefault();
      focusBox(index + 1);
    }
  };

  const handlePaste = (e) => {
    const pasted = extractCode(e.clipboardData?.getData('text') || '');
    if (!pasted) return;
    e.preventDefault();
    onChange(pasted);
    focusBox(Math.min(pasted.length, length - 1));
  };

  return (
    <div className="code-boxes-row" onPaste={handlePaste} role="group" aria-label="4-letter table code">
      {chars.map((ch, idx) => (
        <input
          key={idx}
          ref={(el) => {
            inputsRef.current[idx] = el;
          }}
          type="text"
          inputMode="text"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          maxLength={length}
          autoFocus={autoFocus && idx === 0}
          aria-label={`Room code character ${idx + 1}`}
          placeholder="·"
          value={ch}
          className={`code-box-slot ${ch ? 'is-filled' : ''}`}
          onChange={(e) => handleChange(idx, e.target.value)}
          onKeyDown={(e) => handleKeyDown(idx, e)}
          onFocus={(e) => e.target.select()}
        />
      ))}
    </div>
  );
}
