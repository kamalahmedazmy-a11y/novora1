import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useLocale } from '../../context/LocaleContext';
import KidsHeader from '../../components/kids/KidsHeader';
import KidsBottomNav from '../../components/kids/KidsBottomNav';
import { KidsAvatar, Star, Sparkle, NodeCheck, NodePlay } from '../../components/kids/KidsBits';
import chestClosed from '../../assets/kids/chest_closed.png';
import chestOpen from '../../assets/kids/chest_open.png';

const WEEKLY_METER_SLOTS = 7;

// Subject islands (reference: screen_1d). One island card per Kids subject,
// each with its own node row (done → current → chest) and a weekly star meter
// on top. Tapping an island (or its current node) opens that subject's own
// quest trail.
const KidsHome = () => {
    const { user } = useAuth();
    const { t, dir, isAr } = useLocale();
    const navigate = useNavigate();
    const [subjects, setSubjects] = useState([]);
    const [stars, setStars] = useState({ total: 0, weekly: 0 });
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!user?.token) return;

        // First login → pick a character before anything else.
        if (user.role === 'student' && (!user.avatarId || user.avatarId === 'default') && !localStorage.getItem(`nk_avatar_done_${user._id}`)) {
            navigate('/kids/avatar?first=1', { replace: true });
            return;
        }

        const headers = { Authorization: `Bearer ${user.token}` };
        Promise.all([
            fetch('/api/kids/subjects', { headers }).then(r => (r.ok ? r.json() : [])),
            fetch('/api/kids/stars/me', { headers }).then(r => (r.ok ? r.json() : null)),
        ]).then(([subjectData, starData]) => {
            setSubjects(Array.isArray(subjectData) ? subjectData : []);
            if (starData) setStars(starData);
        }).finally(() => setLoading(false));
    }, [user]);

    return (
        <div className="nk-scope" dir={dir}>
            <div className="nk-page nk-checker">
                {/* sparkles scattered like 1d's backdrop */}
                <Sparkle size={10} style={{ position: 'absolute', insetInlineStart: 40, top: 200, animation: 'nkSparkle 3s ease-in-out infinite' }} />
                <Sparkle size={12} style={{ position: 'absolute', insetInlineEnd: 36, top: 320, animation: 'nkSparkle 2.4s ease-in-out .8s infinite' }} />
                <Sparkle size={10} style={{ position: 'absolute', insetInlineStart: 60, top: 480, animation: 'nkSparkle 3.5s ease-in-out 1.4s infinite' }} />

                <KidsHeader />

                <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div>
                        <h1 className="nk-h1" style={{ fontSize: 32 }}>{t('kids.hi')}, {user?.name?.split(' ')[0]}!</h1>
                        <p className="nk-sub nk-sub--gold">{t('kids.subjectsTitle')}</p>
                    </div>
                    <KidsAvatar avatarId={user?.avatarId} size={54} bob />
                </div>

                {/* weekly star meter (1d) */}
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--nk-surface)', borderRadius: 20, padding: '14px 16px' }}>
                    {Array.from({ length: WEEKLY_METER_SLOTS }).map((_, i) => (
                        i < Math.min(stars.weekly, WEEKLY_METER_SLOTS)
                            ? <Star key={i} size={27} />
                            : <Star key={i} size={27} fill="#1a0933" stroke="#7F77DD" strokeWidth={1.6} />
                    ))}
                </div>

                {loading ? (
                    <p style={{ textAlign: 'center', fontWeight: 800 }}>{t('common.loading')}</p>
                ) : subjects.length === 0 ? (
                    <p style={{ textAlign: 'center', color: 'var(--nk-accent)', fontWeight: 800 }}>{t('kids.subjectsEmpty')}</p>
                ) : (
                    subjects.map((s) => {
                        const done = s.completedChapters;
                        const total = s.totalChapters;
                        const allDone = total > 0 && done >= total;
                        const nodes = Array.from({ length: Math.max(total, 1) });

                        return (
                            <div
                                key={s._id}
                                className={`nk-island ${allDone ? 'nk-island--done' : ''}`}
                                style={{ cursor: 'pointer' }}
                                onClick={() => navigate(`/kids/subject/${s._id}`)}
                            >
                                {allDone && (
                                    <div style={{ position: 'absolute', insetInlineEnd: 18, top: -12, fontWeight: 800, fontSize: 13, color: 'var(--nk-bg)', background: 'var(--nk-gold)', borderRadius: 10, padding: '3px 12px' }}>
                                        {t('kids.allDone')}
                                    </div>
                                )}
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                                    <span style={{ fontWeight: 800, fontSize: 21, color: 'var(--nk-lavender)' }}>{s.title}</span>
                                    <span style={{ fontWeight: 800, fontSize: 13, color: 'var(--nk-gold)' }}>
                                        {done} / {total} · ⭐ {s.starsEarned}
                                    </span>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    {nodes.map((_, i) => {
                                        const isDone = i < done;
                                        const isCurrent = i === done && !allDone;
                                        return (
                                            <React.Fragment key={i}>
                                                {isDone ? (
                                                    <div style={{ width: 50, height: 50, borderRadius: '50%', background: 'var(--nk-gold)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 5px 0 var(--nk-gold-shadow)', flex: 'none' }}>
                                                        <NodeCheck size={25} />
                                                    </div>
                                                ) : isCurrent ? (
                                                    <div className="nk-node-current" style={{ width: 60, height: 60, flex: 'none' }}>
                                                        <NodePlay size={28} />
                                                    </div>
                                                ) : (
                                                    <div style={{ width: 50, height: 50, borderRadius: '50%', background: 'var(--nk-bg)', border: '3px dashed var(--nk-surface)', flex: 'none' }} />
                                                )}
                                                <div style={{ flex: 1, height: 6, borderRadius: 3, background: isDone ? 'var(--nk-gold)' : 'repeating-linear-gradient(90deg,#7F77DD 0 6px,transparent 6px 13px)' }} />
                                            </React.Fragment>
                                        );
                                    })}
                                    <img
                                        src={allDone ? chestOpen : chestClosed}
                                        alt=""
                                        style={{ width: 56, animation: 'nkGlow 2.2s ease-in-out infinite', flex: 'none' }}
                                    />
                                </div>
                                <p style={{ margin: '12px 0 0', fontWeight: 800, fontSize: 13, color: allDone ? 'var(--nk-gold)' : 'var(--nk-accent)' }}>
                                    {allDone
                                        ? t('kids.chestOpened')
                                        : `${total - done} ${t('kids.questsToChest')}`}
                                </p>
                            </div>
                        );
                    })
                )}

                <KidsBottomNav />
            </div>
        </div>
    );
};

export default KidsHome;
