import React from 'react';
import { kidsAvatarById } from '../../constants/kids';

/* Small shared pieces of the Kids design language, kept together so every
   screen renders the EXACT same lockup/star/avatar markup as the reference
   package (screen_1a/1c/1d). */

// novora + KIDS pill (header lockup from every reference screen)
export const KidsLogo = () => (
    <div className="nk-logo">
        <span className="nk-logo__word">novora</span>
        <span className="nk-logo__kids">KIDS</span>
    </div>
);

// The exact 5-point star path used across the whole design
export const Star = ({ size = 16, fill = '#FAC775', stroke, strokeWidth }) => (
    <svg width={size} height={size} viewBox="0 0 24 24">
        <path
            d="M12 2.5l2.9 6 6.6.7-4.9 4.5 1.3 6.5L12 17l-5.9 3.2 1.3-6.5L2.5 9.2l6.6-.7z"
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
        />
    </svg>
);

// 4-point sparkle (decorative, pairs with nkSparkle)
export const Sparkle = ({ size = 14, style }) => (
    <div style={style}>
        <svg width={size} height={size} viewBox="0 0 24 24">
            <path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z" fill="#FAC775" />
        </svg>
    </div>
);

// Check mark used inside completed trail nodes
export const NodeCheck = ({ size = 30 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <path d="M5 12.5l4.5 4.5L19 7.5" stroke="#1a0933" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
);

// Play triangle inside the current node
export const NodePlay = ({ size = 34 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <path d="M8 5.5l11 6.5-11 6.5z" fill="#EEEDFE" />
    </svg>
);

// Padlock inside locked nodes
export const NodeLock = ({ size = 24 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <rect x="5" y="10.5" width="14" height="9.5" rx="3" fill="#7F77DD" />
        <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" stroke="#7F77DD" strokeWidth="2.6" />
    </svg>
);

// The student's chosen character as a round bubble. The default is the real
// mascot image; the animal friends are brand-colored circles with a face.
export const KidsAvatar = ({ avatarId, size = 46, bob = false, style }) => {
    const a = kidsAvatarById(avatarId);
    const anim = bob ? { animation: 'nkBob 1.6s ease-in-out infinite' } : {};

    if (a.img) {
        return (
            <img
                src={a.img}
                alt=""
                style={{ width: size, filter: 'drop-shadow(0 6px 8px rgba(0,0,0,.45))', ...anim, ...style }}
            />
        );
    }
    return (
        <div
            className="nk-avatar-bubble"
            style={{
                width: size,
                height: size,
                background: a.bg,
                border: '3px solid #FAC775',
                boxShadow: '0 6px 8px rgba(0,0,0,.45)',
                fontSize: size * 0.55,
                ...anim,
                ...style,
            }}
        >
            {a.face}
        </div>
    );
};
