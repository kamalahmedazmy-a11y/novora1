import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useLocale } from '../../context/LocaleContext';
import { KidsLogo, Star, KidsAvatar } from './KidsBits';

// Shared top bar for every Kids screen — matches the reference header rows:
// novora+KIDS lockup on the start side, star pill + avatar on the end side.
// (Language + logout are functional extras, styled to the same identity.)
const KidsHeader = ({ refreshKey = 0 }) => {
    const { user, logout } = useAuth();
    const { t, lang, setLang } = useLocale();
    const navigate = useNavigate();
    const [stars, setStars] = useState({ total: 0, weekly: 0 });

    useEffect(() => {
        if (!user?.token) return;
        fetch('/api/kids/stars/me', { headers: { Authorization: `Bearer ${user.token}` } })
            .then(r => (r.ok ? r.json() : null))
            .then(d => d && setStars(d))
            .catch(() => {});
    }, [user, refreshKey]);

    const ghostBtn = {
        border: '3px solid rgba(127,119,221,.55)', borderRadius: 14, background: 'var(--nk-surface)',
        color: 'var(--nk-lavender)', fontWeight: 800, fontSize: 12, padding: '5px 10px', cursor: 'pointer',
    };

    return (
        <div className="nk-topbar">
            <button style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }} onClick={() => navigate('/kids')}>
                <KidsLogo />
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button className="nk-starpill" onClick={() => navigate('/kids/leaderboard')} title={t('kids.leaderboardNav')}>
                    <Star size={16} />
                    <span>{stars.total}</span>
                </button>
                <button style={ghostBtn} onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>
                    {lang === 'ar' ? 'EN' : 'ع'}
                </button>
                <button
                    style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
                    onClick={() => navigate('/kids/avatar')}
                    title={t('kids.changeAvatar')}
                >
                    <KidsAvatar avatarId={user?.avatarId} size={40} bob />
                </button>
                <button style={ghostBtn} onClick={() => { logout(); navigate('/auth'); }} title={t('kids.logout')}>
                    ✕
                </button>
            </div>
        </div>
    );
};

export default KidsHeader;
