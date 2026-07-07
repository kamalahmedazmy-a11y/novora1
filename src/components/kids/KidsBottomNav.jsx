import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useLocale } from '../../context/LocaleContext';
import { Star } from './KidsBits';

// Bottom tab bar so every Kids feature is one obvious tap away (styled like
// the subject switcher row at the bottom of reference screen_1c: gold active
// tab with 3D shadow, outlined purple inactive tabs).
const TABS = [
    {
        path: '/kids',
        key: 'kids.navHome',
        icon: (color) => (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <path d="M4 11.5 12 4l8 7.5" stroke={color} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M6.5 10.5V20h11v-9.5" stroke={color} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
        ),
    },
    {
        path: '/kids/leaderboard',
        key: 'kids.navStars',
        icon: () => <Star size={22} />,
    },
    {
        path: '/kids/avatar',
        key: 'kids.navMe',
        icon: (color) => (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="8.5" r="4" stroke={color} strokeWidth="2.6" />
                <path d="M4.5 20c1.6-3.2 4.3-4.8 7.5-4.8s5.9 1.6 7.5 4.8" stroke={color} strokeWidth="2.6" strokeLinecap="round" />
            </svg>
        ),
    },
];

const KidsBottomNav = () => {
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const { t } = useLocale();

    return (
        <div style={{ flex: 'none', display: 'flex', gap: 10, position: 'relative', marginTop: 'auto' }}>
            {TABS.map(tab => {
                const active = pathname === tab.path;
                return (
                    <button
                        key={tab.path}
                        onClick={() => navigate(tab.path)}
                        style={active ? {
                            flex: 1, height: 62, borderRadius: 20, border: 'none', background: 'var(--nk-gold)',
                            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2,
                            boxShadow: '0 5px 0 var(--nk-gold-shadow)', cursor: 'pointer',
                        } : {
                            flex: 1, height: 62, borderRadius: 20, border: '3px solid rgba(127,119,221,.5)', background: 'var(--nk-surface)',
                            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2,
                            cursor: 'pointer',
                        }}
                    >
                        {tab.icon(active ? '#1a0933' : '#EEEDFE')}
                        <span style={{ fontSize: 10.5, fontWeight: 800, color: active ? 'var(--nk-bg)' : 'var(--nk-accent)' }}>
                            {t(tab.key)}
                        </span>
                    </button>
                );
            })}
        </div>
    );
};

export default KidsBottomNav;
