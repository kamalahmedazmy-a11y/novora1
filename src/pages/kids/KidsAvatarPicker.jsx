import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useLocale } from '../../context/LocaleContext';
import KidsHeader from '../../components/kids/KidsHeader';
import KidsBottomNav from '../../components/kids/KidsBottomNav';
import { KidsLogo, Sparkle, KidsAvatar, StarField } from '../../components/kids/KidsBits';
import { KIDS_AVATARS } from '../../constants/kids';

// Character picker. On FIRST login (?first=1) it takes over before anything
// else — no header, mascot-style welcome — and once a character is chosen it
// never comes back (flag in localStorage + avatarId on the student profile).
// It stays reachable later from the header avatar button for re-picking.
const KidsAvatarPicker = () => {
    const { user, updateUser } = useAuth();
    const { t, lang, dir } = useLocale();
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const isFirstLogin = params.get('first') === '1';
    const [selected, setSelected] = useState(user?.avatarId || 'default');
    const [saving, setSaving] = useState(false);

    const pick = async (avatarId) => {
        if (saving) return;
        setSelected(avatarId);
        setSaving(true);
        try {
            const res = await fetch('/api/kids/avatar', {
                method: 'POST',
                headers: { Authorization: `Bearer ${user.token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ avatarId }),
            });
            if (res.ok) {
                updateUser({ avatarId });
                localStorage.setItem(`nk_avatar_done_${user._id}`, '1');
                setTimeout(() => navigate('/kids', { replace: true }), 650);
            }
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="nk-scope" dir={dir}>
            <div className="nk-page nk-checker">
                <StarField count={24} seed={41} />

                {isFirstLogin ? (
                    <div className="nk-topbar"><KidsLogo /></div>
                ) : (
                    <KidsHeader />
                )}

                <div style={{ textAlign: 'center', position: 'relative', marginTop: 8 }}>
                    <KidsAvatar avatarId="default" size={96} bob style={{ margin: '0 auto' }} />
                    <h1 className="nk-h1" style={{ fontSize: 32, marginTop: 10 }}>{t('kids.avatarPickTitle')}</h1>
                    <p className="nk-sub nk-sub--gold" style={{ fontSize: 16 }}>{t('kids.avatarPickSub')}</p>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: 14, marginTop: 12, position: 'relative' }}>
                    {KIDS_AVATARS.map((a, i) => (
                        <div key={a.id} className="nk-enter-pop" style={{ animationDelay: `${120 + i * 70}ms`, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                            <button
                                className={`nk-avatar-option ${selected === a.id ? 'selected' : ''}`}
                                style={{ width: '100%', background: a.img ? 'var(--nk-surface)' : a.bg }}
                                onClick={() => pick(a.id)}
                            >
                                {a.img
                                    ? <img src={a.img} alt={a.label?.[lang] || a.id} style={{ width: '72%' }} />
                                    : <span style={{ fontSize: 40 }}>{a.face}</span>}
                            </button>
                            <span className="nk-node-label" style={{ background: selected === a.id ? 'var(--nk-gold)' : 'rgba(58,29,110,.85)', color: selected === a.id ? 'var(--nk-bg)' : 'var(--nk-lavender)' }}>
                                {a.label?.[lang] || a.id}
                            </span>
                        </div>
                    ))}
                </div>

                {saving && (
                    <p style={{ textAlign: 'center', fontWeight: 800, color: 'var(--nk-gold)', position: 'relative' }}>
                        {t('kids.avatarSaved')}
                    </p>
                )}

                {!isFirstLogin && <KidsBottomNav />}
            </div>
        </div>
    );
};

export default KidsAvatarPicker;
