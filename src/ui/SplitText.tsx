import type { CSSProperties } from 'react';

interface SplitTextProps {
  text: string;
  className?: string;
  style?: CSSProperties;
  baseDelayMs?: number;
  staggerMs?: number;
  as?: 'h1' | 'h2' | 'h3' | 'div' | 'span';
}

/**
 * Splits headings character-by-character with overflow-hidden masks.
 * Each glyph glides up from +40% Y with 18ms stagger over 700ms (Section 2.6).
 */
export function SplitText({
  text,
  className = '',
  style,
  baseDelayMs = 0,
  staggerMs = 18,
  as: Tag = 'div',
}: SplitTextProps) {
  const chars = Array.from(text);

  return (
    <Tag className={`split-text ${className}`} style={style} aria-label={text}>
      {chars.map((char, index) => (
        <span key={`${index}-${char}`} className="split-char-mask" aria-hidden="true">
          <span
            className="split-char"
            style={{
              animationDelay: `${baseDelayMs + index * staggerMs}ms`,
            }}
          >
            {char === ' ' ? '\u00A0' : char}
          </span>
        </span>
      ))}
    </Tag>
  );
}
