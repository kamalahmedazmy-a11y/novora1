import React, { useMemo } from 'react';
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

// Ambient night-sky starfield for the dark screens: tiny twinkling dots +
// a few gold sparkles, deterministic per `seed` so layouts don't reshuffle
// on re-render.
export const StarField = ({ count = 18, seed = 1 }) => {
    const stars = useMemo(() => {
        let s = seed;
        const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
        return Array.from({ length: count }, (_, i) => ({
            left: `${4 + rnd() * 92}%`,
            top: `${3 + rnd() * 92}%`,
            size: 2 + Math.round(rnd() * 3),
            delay: `${(rnd() * 4).toFixed(2)}s`,
            dur: `${(2.2 + rnd() * 2.6).toFixed(2)}s`,
            gold: i % 5 === 0,
        }));
    }, [count, seed]);

    return (
        <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }} aria-hidden="true">
            {stars.map((st, i) => st.gold ? (
                <Sparkle
                    key={i}
                    size={8 + st.size * 2}
                    style={{ position: 'absolute', left: st.left, top: st.top, animation: `nkSparkle ${st.dur} ease-in-out ${st.delay} infinite` }}
                />
            ) : (
                <span
                    key={i}
                    className="nk-twinkle"
                    style={{ left: st.left, top: st.top, width: st.size, height: st.size, animationDelay: st.delay, animationDuration: st.dur }}
                />
            ))}
        </div>
    );
};

// Little butterfly fluttering over the farm stage (brand colors).
export const Butterfly = ({ style }) => (
    <div style={{ position: 'absolute', animation: 'nkFloat 4.5s ease-in-out infinite', pointerEvents: 'none', ...style }} aria-hidden="true">
        <svg width="26" height="22" viewBox="0 0 26 22">
            <ellipse cx="8" cy="9" rx="7" ry="8" fill="#7F77DD" opacity=".85" transform="rotate(-18 8 9)" />
            <ellipse cx="18" cy="9" rx="7" ry="8" fill="#FAC775" opacity=".9" transform="rotate(18 18 9)" />
            <rect x="12" y="3" width="2.4" height="15" rx="1.2" fill="#3a1d6e" />
        </svg>
    </div>
);

// Soft rotating rays behind the sun (very slow, subtle).
export const SunRays = ({ size = 110, style }) => (
    <div style={{ position: 'absolute', width: size, height: size, animation: 'nkRaySpin 26s linear infinite', pointerEvents: 'none', opacity: .5, ...style }} aria-hidden="true">
        <svg width={size} height={size} viewBox="0 0 110 110">
            <g stroke="#FAC775" strokeWidth="4" strokeLinecap="round" opacity=".8">
                <line x1="55" y1="2" x2="55" y2="16" /><line x1="55" y1="94" x2="55" y2="108" />
                <line x1="2" y1="55" x2="16" y2="55" /><line x1="94" y1="55" x2="108" y2="55" />
                <line x1="18" y1="18" x2="28" y2="28" /><line x1="82" y1="82" x2="92" y2="92" />
                <line x1="92" y1="18" x2="82" y2="28" /><line x1="28" y1="82" x2="18" y2="92" />
            </g>
        </svg>
    </div>
);

// Tiny dot-flower for the hills (gold heart + white petals).
export const Flower = ({ style }) => (
    <div style={{ position: 'absolute', pointerEvents: 'none', ...style }} aria-hidden="true">
        <svg width="16" height="16" viewBox="0 0 16 16">
            <circle cx="8" cy="3.5" r="2.6" fill="#fff" opacity=".95" />
            <circle cx="12.5" cy="8" r="2.6" fill="#fff" opacity=".95" />
            <circle cx="8" cy="12.5" r="2.6" fill="#fff" opacity=".95" />
            <circle cx="3.5" cy="8" r="2.6" fill="#fff" opacity=".95" />
            <circle cx="8" cy="8" r="2.4" fill="#FAC775" />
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
