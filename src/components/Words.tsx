import { Fragment, type CSSProperties } from 'react';

/**
 * Heading text. With `reveal`, it rises into view word by word (see `[data-reveal='words']` in
 * motion.css); that is kept for the homepage headline only, so the motion stays one deliberate moment.
 * Elsewhere it is plain text. `start` offsets the delay so several lines can follow on from each other.
 * Without JavaScript, or with reduced motion, the words are simply shown.
 */
export function Words({ text, start = 0, reveal = false }: { text: string; start?: number; reveal?: boolean }) {
  if (!reveal) return <>{text}</>;
  const words = text.split(/\s+/).filter(Boolean);
  return (
    <span className="words" data-reveal="words">
      {words.map((w, i) => (
        <Fragment key={i}>
          {i > 0 && ' '}
          <span className="w"><span style={{ '--w': start + i } as CSSProperties}>{w}</span></span>
        </Fragment>
      ))}
    </span>
  );
}
