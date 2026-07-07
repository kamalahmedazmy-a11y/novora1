import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useLocale } from '../../context/LocaleContext';
import KidsHeader from '../../components/kids/KidsHeader';
import { KidsAvatar, Star, Sparkle, NodeCheck, NodePlay, NodeLock } from '../../components/kids/KidsBits';
import chestClosed from '../../assets/kids/chest_closed.png';
import chestOpen from '../../assets/kids/chest_open.png';

const VIEW_W = 350;
const VIEW_H = 560;

// Lay N stations along a winding bottom→top trail (reference: screen_1c).
// x alternates between the two sides; y climbs evenly. In RTL the whole
// trail is mirrored so the journey still starts at the reading side.
const layoutTrail = (count, mirrored) => {
    const xs = [80, 262, 108, 262, 118, 232, 90, 250];
    // Cap the climb per station so short trails (2-3 stations) stay compact
    // instead of stretching across the whole screen.
    const step = Math.min(476 / Math.max(count, 1), 150);
    const points = Array.from({ length: count }, (_, i) => {
        const y = 520 - (i * step);
        const x = xs[i % xs.length];
        return { x: mirrored ? VIEW_W - x : x, y };
    });
    const last = points[points.length - 1];
    // Chest sits diagonally above the last station, away from its label.
    const chestX = last && last.x > VIEW_W / 2 ? 120 : 240;
    const chest = { x: mirrored ? VIEW_W - chestX : chestX, y: Math.max((last?.y ?? 100) - 130, 8) };
    return { points, chest };
};

const trailPath = (points, chest) => {
    const all = [...points, { x: chest.x, y: chest.y + 40 }];
    if (all.length < 2) return '';
    let d = `M${all[0].x} ${all[0].y}`;
    for (let i = 1; i < all.length; i++) {
        const prev = all[i - 1];
        const cur = all[i];
        const bend = (i % 2 === 0 ? -70 : 70);
        d += ` C ${prev.x + bend} ${prev.y - 30}, ${cur.x - bend} ${cur.y + 30}, ${cur.x} ${cur.y}`;
    }
    return d;
};

// One subject's own quest trail. Stations = the subject's chapters (+ its
// final exam as the last station). The student's chosen avatar stands at
// the exact station of their progress, bobbing (nkBob).
const KidsSubject = () => {
    const { subjectId } = useParams();
    const { user } = useAuth();
    const { t, dir, isAr } = useLocale();
    const navigate = useNavigate();
    const [chapters, setChapters] = useState([]);
    const [exam, setExam] = useState(null);
    const [subjects, setSubjects] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!user?.token) return;
        const headers = { Authorization: `Bearer ${user.token}` };
        setLoading(true);
        Promise.all([
            fetch(`/api/chapters?subjectId=${subjectId}`, { headers }).then(r => (r.ok ? r.json() : [])),
            fetch('/api/student/exams', { headers }).then(r => (r.ok ? r.json() : [])),
            fetch('/api/kids/subjects', { headers }).then(r => (r.ok ? r.json() : [])),
        ]).then(([chapterData, exams, subjectData]) => {
            setChapters(Array.isArray(chapterData) ? chapterData : []);
            const match = (Array.isArray(exams) ? exams : []).find(e => String(e.subjectId?._id) === String(subjectId));
            setExam(match || null);
            setSubjects(Array.isArray(subjectData) ? subjectData : []);
        }).finally(() => setLoading(false));
    }, [user, subjectId]);

    const subject = subjects.find(s => String(s._id) === String(subjectId));
    const allChaptersDone = chapters.length > 0 && chapters.every(c => c.isCompleted);
    const examPassed = !!exam?.attempts?.some(a => a.passed);

    // Stations: chapters in order, then the exam (if one exists).
    const stations = useMemo(() => {
        const list = chapters.map(c => ({
            key: c._id,
            title: c.title,
            state: c.isCompleted ? 'done' : c.isUnlocked ? 'current' : 'locked',
            onOpen: () => c.isUnlocked && navigate(`/kids/lesson/${c._id}`),
        }));
        if (exam) {
            list.push({
                key: exam._id,
                title: exam.title,
                state: examPassed ? 'done' : allChaptersDone ? 'current' : 'locked',
                onOpen: () => allChaptersDone && !examPassed && navigate(`/kids/exam/${exam._id}`),
            });
        }
        // Only the FIRST non-done unlocked station pulses as "current".
        let currentSeen = false;
        return list.map(s => {
            if (s.state === 'current') {
                if (currentSeen) return { ...s, state: 'locked' };
                currentSeen = true;
            }
            return s;
        });
    }, [chapters, exam, examPassed, allChaptersDone, navigate]);

    const doneCount = stations.filter(s => s.state === 'done').length;
    const currentIndex = stations.findIndex(s => s.state === 'current');
    const remaining = stations.length - doneCount;

    const { points, chest } = useMemo(
        () => layoutTrail(Math.max(stations.length, 1), isAr),
        [stations.length, isAr]
    );

    // Avatar stands at the current station (or the last done one if finished).
    const avatarAnchor = points[currentIndex >= 0 ? currentIndex : Math.max(doneCount - 1, 0)];
    const avatarSide = avatarAnchor && (avatarAnchor.x > VIEW_W / 2 ? -86 : 86);

    return (
        <div className="nk-scope" dir={dir}>
            <div className="nk-page nk-checker">
                <Sparkle size={10} style={{ position: 'absolute', insetInlineStart: 40, top: 200, animation: 'nkSparkle 3s ease-in-out infinite' }} />
                <Sparkle size={12} style={{ position: 'absolute', insetInlineEnd: 36, top: 320, animation: 'nkSparkle 2.4s ease-in-out .8s infinite' }} />
                <Sparkle size={10} style={{ position: 'absolute', insetInlineStart: 60, top: 480, animation: 'nkSparkle 3.5s ease-in-out 1.4s infinite' }} />
                <Sparkle size={10} style={{ position: 'absolute', insetInlineEnd: 60, top: 560, animation: 'nkSparkle 2.8s ease-in-out .3s infinite' }} />

                <KidsHeader />

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'relative', marginTop: 10 }}>
                    <h1 className="nk-h1" style={{ fontSize: 32 }}>{subject?.title || t('kids.myQuests')}</h1>
                    <div className="nk-starpill" style={{ cursor: 'default' }}>
                        <Star size={15} />
                        <span>{doneCount} / {stations.length}</span>
                    </div>
                </div>

                {loading ? (
                    <p style={{ textAlign: 'center', fontWeight: 800 }}>{t('common.loading')}</p>
                ) : (
                    <div style={{ flex: 1, position: 'relative', marginTop: 6, minHeight: 560 }}>
                        <svg
                            viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
                            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible' }}
                            preserveAspectRatio="xMidYMid meet"
                        >
                            <path
                                d={trailPath(points, chest)}
                                stroke="#3a1d6e"
                                strokeWidth="8"
                                fill="none"
                                strokeLinecap="round"
                                strokeDasharray="1 16"
                            />
                        </svg>

                        {/* chest at trail end */}
                        <div style={{ position: 'absolute', left: `${(chest.x / VIEW_W) * 100}%`, top: `${(chest.y / VIEW_H) * 100}%`, transform: 'translateX(-50%)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                            <img
                                src={remaining === 0 ? chestOpen : chestClosed}
                                alt=""
                                style={{ width: 74, animation: 'nkGlow 2.2s ease-in-out infinite' }}
                            />
                            <span style={{ fontWeight: 800, fontSize: 13, color: 'var(--nk-gold)', background: 'var(--nk-surface)', borderRadius: 10, padding: '3px 10px', whiteSpace: 'nowrap' }}>
                                {remaining === 0 ? t('kids.chestOpened') : `${remaining} ${t('kids.questsToChest')}`}
                            </span>
                        </div>

                        {/* stations */}
                        {stations.map((s, i) => {
                            const p = points[i];
                            if (!p) return null;
                            return (
                                <div
                                    key={s.key}
                                    style={{
                                        position: 'absolute',
                                        left: `${(p.x / VIEW_W) * 100}%`,
                                        top: `${(p.y / VIEW_H) * 100}%`,
                                        transform: 'translate(-50%,-50%)',
                                        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5,
                                        opacity: s.state === 'locked' ? 0.45 : 1,
                                    }}
                                >
                                    {s.state === 'done' && (
                                        <button className="nk-node-done" onClick={s.onOpen}><NodeCheck /></button>
                                    )}
                                    {s.state === 'current' && (
                                        <button className="nk-node-current" style={{ border: '4px solid var(--nk-gold)', background: 'var(--nk-accent)' }} onClick={s.onOpen}>
                                            <NodePlay />
                                        </button>
                                    )}
                                    {s.state === 'locked' && (
                                        <div className="nk-node-locked"><NodeLock /></div>
                                    )}
                                    <span className={`nk-node-label ${s.state === 'current' ? 'nk-node-label--current' : ''} ${s.state === 'locked' ? 'nk-node-label--locked' : ''}`}>
                                        {s.title}
                                    </span>
                                </div>
                            );
                        })}

                        {/* the student's avatar standing at their exact progress spot */}
                        {avatarAnchor && (
                            <div style={{
                                position: 'absolute',
                                left: `calc(${(avatarAnchor.x / VIEW_W) * 100}% + ${avatarSide}px)`,
                                top: `${(avatarAnchor.y / VIEW_H) * 100}%`,
                                transform: 'translate(-50%,-70%)',
                            }}>
                                <KidsAvatar avatarId={user?.avatarId} size={52} bob />
                            </div>
                        )}
                    </div>
                )}

                {/* subject switcher (bottom of 1c) */}
                {subjects.length > 1 && (
                    <div style={{ flex: 'none', display: 'flex', gap: 10, position: 'relative' }}>
                        {subjects.map(s => {
                            const active = String(s._id) === String(subjectId);
                            return (
                                <button
                                    key={s._id}
                                    onClick={() => navigate(`/kids/subject/${s._id}`)}
                                    style={active ? {
                                        flex: 1, height: 62, borderRadius: 20, border: 'none', background: 'var(--nk-gold)',
                                        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 1,
                                        boxShadow: '0 5px 0 var(--nk-gold-shadow)', cursor: 'pointer',
                                        fontWeight: 800, fontSize: 15, color: 'var(--nk-bg)',
                                    } : {
                                        flex: 1, height: 62, borderRadius: 20, border: '3px solid rgba(127,119,221,.5)', background: 'var(--nk-surface)',
                                        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 1,
                                        cursor: 'pointer', fontWeight: 800, fontSize: 15, color: 'var(--nk-lavender)',
                                    }}
                                >
                                    {s.title}
                                </button>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
};

export default KidsSubject;
