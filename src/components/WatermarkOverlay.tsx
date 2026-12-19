import React from 'react';
import { maskAccountRef } from '../lib/securityLogic.ts';

interface WatermarkOverlayProps {
  displayName: string;
  uid: string;
  email: string;
  sessionShortId: string;
}

/**
 * Subtle, non-obstructive dynamic watermark for paid Question Bank exam & review screens.
 * Deterrent & attribution layer (does not claim to prevent OS screenshots or external cameras).
 */
export const WatermarkOverlay: React.FC<WatermarkOverlayProps> = ({
  displayName,
  uid,
  email,
  sessionShortId,
}) => {
  const ref = maskAccountRef(uid, email);
  const stamp = new Date().toISOString().slice(0, 10);
  const label = `${displayName} · ${ref} · ${sessionShortId} · ${stamp}`;

  const encoded = encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="380" height="190" viewBox="0 0 380 190">
      <text x="20" y="105" transform="rotate(-22 190 95)" fill="#475569" fill-opacity="0.09" font-family="IBM Plex Mono, monospace" font-size="11">${label.replace(/[<>&"']/g, '')}</text>
    </svg>`,
  );

  return (
    <div
      aria-hidden="true"
      className="watermark-overlay absolute inset-0 z-10 pointer-events-none rounded-xl"
      style={{
        backgroundImage: `url("data:image/svg+xml;utf8,${encoded}")`,
      }}
    />
  );
};
