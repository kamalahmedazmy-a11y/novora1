import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLocale } from '../../context/LocaleContext';
import KidsHeader from '../../components/kids/KidsHeader';
import KidsBottomNav from '../../components/kids/KidsBottomNav';
import { Star, Sparkle, KidsAvatar, StarField } from '../../components/kids/KidsBits';

const KidsLeaderboard = () => {
    const { user } = useAuth();
    const { t, dir } = useLocale();
    const [rankings, setRankings] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!user?.token) return;
        const headers = { Authorization: `Bearer ${user.token}` };
        fetch('/api/student/classroom', { headers })
            .then(r => (r.ok ? r.json() : null))
            .then(classroom => {
                if (!classroom?._id) return null;
                return fetch(`/api/kids/leaderboard?classroomId=${classroom._id}`, { headers }).then(r => (r.ok ? r.json() : null));
            })
            .then(data => setRankings(data?.rankings || []))
            .finally(() => setLoading(false));
    }, [user]);

    return (
        <div className="nk-scope" dir={dir}>
            <div className="nk-page nk-checker">
                <StarField count={22} seed={29} />

                <KidsHeader />

                <h1 className="nk-h1" style={{ fontSize: 32, position: 'relative', marginTop: 10 }}>🏆 {t('kids.leaderboardTitle')}</h1>

                {loading ? (
                    <p style={{ textAlign: 'center', fontWeight: 800 }}>{t('common.loading')}</p>
                ) : rankings.length === 0 ? (
                    <p style={{ textAlign: 'center', color: 'var(--nk-accent)', fontWeight: 800 }}>{t('kids.leaderboardEmpty')}</p>
                ) : (
                    <div style={{ position: 'relative' }}>
                        {rankings.map((r, i) => {
                            const medal = i === 1 ? { background: '#c9cedb', color: '#2a3140', boxShadow: '0 4px 0 #8E97A3' }
                                : i === 2 ? { background: '#e0a468', color: '#4a2f10', boxShadow: '0 4px 0 #B97A3A' }
                                : undefined;
                            return (
                            <div key={r.userId} className={`nk-row nk-enter ${r.isTop ? 'top' : ''} ${r.isCurrentUser ? 'me' : ''}`} style={{ animationDelay: `${i * 80}ms` }}>
                                <span className="nk-row__rank" style={medal}>{i + 1}</span>
                                <KidsAvatar avatarId={r.avatarId} size={38} bob={r.isTop} />
                                <span style={{ flex: 1, fontWeight: 800, fontSize: 17, color: 'var(--nk-lavender)' }}>
                                    {r.name} {r.isCurrentUser ? t('kids.you') : ''}
                                </span>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                                    <Star size={20} />
                                    <span style={{ fontWeight: 800, fontSize: 17, color: 'var(--nk-gold)' }}>{r.stars}</span>
                                </div>
                            </div>
                            );
                        })}
                    </div>
                )}

                <KidsBottomNav />
            </div>
        </div>
    );
};

export default KidsLeaderboard;
