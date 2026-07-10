import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useLocale } from '../../context/LocaleContext';
import { KidsLogo, Star, Sparkle, KidsAvatar, Butterfly, SunRays, Flower } from '../../components/kids/KidsBits';
import activityRegistry from '../../components/kids/activities';

// The exact winding progress path from screen_1a (phone, 350×88).
const PROGRESS_PATH = 'M14 68 C 66 18, 118 86, 175 48 C 224 16, 258 80, 336 32';
const PATH_W = 350;
const PATH_H = 88;

// Confetti pieces of screen_1b (the first 7 are literal from the reference;
// the rest densify the shower at staggered heights for a fuller celebration).
const CONFETTI = [
    { left: 30, top: 90, w: 10, h: 10, bg: '#FAC775', r: 3, dur: '2.6s', delay: '0s' },
    { left: 80, top: 70, w: 8, h: 14, bg: '#7F77DD', r: 3, dur: '3.1s', delay: '.4s' },
    { left: 140, top: 60, w: 9, h: 9, bg: '#3a1d6e', r: '50%', dur: '2.8s', delay: '.9s' },
    { left: 200, top: 80, w: 10, h: 10, bg: '#FAC775', r: 3, dur: '2.4s', delay: '.2s' },
    { left: 255, top: 65, w: 8, h: 14, bg: '#7F77DD', r: 3, dur: '3.3s', delay: '1.2s' },
    { left: 310, top: 85, w: 9, h: 9, bg: '#FAC775', r: '50%', dur: '2.9s', delay: '.6s' },
    { left: 350, top: 75, w: 8, h: 12, bg: '#3a1d6e', r: 3, dur: '3s', delay: '1.6s' },
    { left: 55, top: 240, w: 7, h: 12, bg: '#E3A44C', r: 3, dur: '2.7s', delay: '.8s' },
    { left: 110, top: 300, w: 8, h: 8, bg: '#7F77DD', r: '50%', dur: '3.2s', delay: '1.4s' },
    { left: 175, top: 260, w: 9, h: 13, bg: '#FAC775', r: 3, dur: '2.5s', delay: '.3s' },
    { left: 235, top: 320, w: 7, h: 7, bg: '#3a1d6e', r: '50%', dur: '3.4s', delay: '1.9s' },
    { left: 295, top: 280, w: 8, h: 13, bg: '#E3A44C', r: 3, dur: '2.8s', delay: '.5s' },
    { left: 340, top: 250, w: 7, h: 10, bg: '#7F77DD', r: 3, dur: '3.1s', delay: '1.1s' },
];

// Winding step-progress path with stars at each step and the student's
// avatar walking along it (screen_1a's top strip).
const ProgressTrail = ({ totalSteps, stepsDone, avatarId, mirrored }) => {
    const pathRef = useRef(null);
    const [geo, setGeo] = useState({ stars: [], marker: null });

    useEffect(() => {
        const path = pathRef.current;
        if (!path) return;
        const L = path.getTotalLength();
        const n = Math.max(totalSteps, 1);
        const at = (f) => {
            const p = path.getPointAtLength(f * L);
            return { x: mirrored ? PATH_W - p.x : p.x, y: p.y };
        };
        const stars = Array.from({ length: n }, (_, i) => ({
            ...at(n === 1 ? 0.5 : (i + 1) / n),
            done: i < stepsDone,
        }));
        setGeo({ stars, marker: at(Math.min(stepsDone / n, 1) * 0.96 + 0.02) });
    }, [totalSteps, stepsDone, mirrored]);

    return (
        <div style={{ position: 'relative', height: PATH_H, flex: 'none' }}>
            <svg
                width="100%"
                height={PATH_H}
                viewBox={`0 0 ${PATH_W} ${PATH_H}`}
                style={{ position: 'absolute', inset: 0, overflow: 'visible', transform: mirrored ? 'scaleX(-1)' : 'none' }}
                preserveAspectRatio="xMidYMid meet"
            >
                <path d={PROGRESS_PATH} stroke="#3a1d6e" strokeWidth="9" fill="none" strokeLinecap="round" />
                <path ref={pathRef} d={PROGRESS_PATH} stroke="#7F77DD" strokeWidth="3" fill="none" strokeLinecap="round" strokeDasharray="1 11" />
            </svg>
            {geo.stars.map((s, i) => (
                <div key={i} style={{ position: 'absolute', left: `${(s.x / PATH_W) * 100}%`, top: s.y, transform: 'translate(-50%,-50%)' }}>
                    {s.done
                        ? <Star size={22} stroke="#E3A44C" strokeWidth={1.5} />
                        : <Star size={18} fill="#1a0933" stroke="#7F77DD" strokeWidth={1.5} />}
                </div>
            ))}
            {geo.marker && (
                <div style={{ position: 'absolute', left: `${(geo.marker.x / PATH_W) * 100}%`, top: geo.marker.y, transform: 'translate(-50%,-92%)' }}>
                    <KidsAvatar avatarId={avatarId} size={46} bob />
                </div>
            )}
        </div>
    );
};

// Full-screen step/lesson celebration — screen_1b, value for value.
const Celebration = ({ t, bonus, stepsDone, avatarId, onNext }) => (
    <div className="nk-celebrate">
        {CONFETTI.map((c, i) => (
            <div key={i} className="nk-confetti" style={{ left: c.left, top: c.top, width: c.w, height: c.h, background: c.bg, borderRadius: c.r, animationDuration: c.dur, animationDelay: c.delay }} />
        ))}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'relative' }}>
            <KidsLogo />
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#fff', borderRadius: 14, padding: '6px 12px', boxShadow: '0 4px 12px rgba(26,9,51,.12)' }}>
                <Star size={16} />
                <span style={{ fontWeight: 800, fontSize: 15, color: '#3a1d6e' }}>{stepsDone}</span>
            </div>
        </div>

        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, position: 'relative' }}>
            <div style={{ position: 'relative', width: 250, height: 250, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="250" height="250" viewBox="0 0 250 250" style={{ position: 'absolute', inset: 0, animation: 'nkRays 2.2s ease-in-out infinite' }}>
                    <g stroke="#FAC775" strokeWidth="7" strokeLinecap="round" opacity="0.85">
                        <line x1="125" y1="12" x2="125" y2="40" /><line x1="125" y1="210" x2="125" y2="238" />
                        <line x1="12" y1="125" x2="40" y2="125" /><line x1="210" y1="125" x2="238" y2="125" />
                        <line x1="45" y1="45" x2="65" y2="65" /><line x1="185" y1="185" x2="205" y2="205" />
                        <line x1="205" y1="45" x2="185" y2="65" /><line x1="65" y1="185" x2="45" y2="205" />
                    </g>
                </svg>
                <div style={{ animation: 'nkBurst .7s cubic-bezier(.2,1.4,.4,1) both' }}>
                    <svg width="150" height="150" viewBox="0 0 24 24" style={{ filter: 'drop-shadow(0 14px 24px rgba(250,199,117,.5))' }}>
                        <path d="M12 2.5l2.9 6 6.6.7-4.9 4.5 1.3 6.5L12 17l-5.9 3.2 1.3-6.5L2.5 9.2l6.6-.7z" fill="#FAC775" stroke="#E3A44C" strokeWidth=".8" />
                    </svg>
                </div>
            </div>
            <h1 className="nk-celebrate__title">{t('kids.youDidIt')}</h1>
            <div className="nk-earned-pill">
                <Star size={26} />
                <span>+{bonus} {t('kids.starEarned')}</span>
            </div>
        </div>

        <div style={{ flex: 'none', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: 14, paddingBottom: 8 }}>
            <KidsAvatar avatarId={avatarId} size={118} bob style={{ animationDuration: '1.3s' }} />
            <div className="nk-speech" style={{ marginBottom: 46 }}>
                <span>{t('kids.hooray')}</span>
            </div>
        </div>

        <button className="nk-button-primary" style={{ height: 64, fontSize: 22, boxShadow: '0 6px 0 var(--nk-gold-shadow), 0 14px 30px rgba(250,199,117,.4)' }} onClick={onNext}>
            {t('kids.nextAdventure')}
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
                <path d="M5 12h13" stroke="#1a0933" strokeWidth="3" strokeLinecap="round" />
                <path d="M12 5.5 18.5 12 12 18.5" stroke="#1a0933" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
        </button>
    </div>
);

const KidsLessonPlayer = () => {
    const { lessonId } = useParams();
    const { user } = useAuth();
    const { t, lang, dir, isAr } = useLocale();
    const navigate = useNavigate();
    const [chapter, setChapter] = useState(null);
    const [content, setContent] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [totalStars, setTotalStars] = useState(0);
    const [stepsDone, setStepsDone] = useState(0);
    const [stepBurst, setStepBurst] = useState(false);
    const [complete, setComplete] = useState(null); // { bonus, total }
    const [resetKey, setResetKey] = useState(0);

    const headers = { Authorization: `Bearer ${user?.token}`, 'Content-Type': 'application/json' };

    useEffect(() => {
        fetch(`/api/kids/stars/me`, { headers: { Authorization: `Bearer ${user?.token}` } })
            .then(r => (r.ok ? r.json() : null))
            .then(d => d && setTotalStars(d.total))
            .catch(() => {});
    }, [user, stepsDone, complete]);

    useEffect(() => {
        fetch(`/api/chapters/${lessonId}`, { headers: { Authorization: `Bearer ${user?.token}` } })
            .then(async (r) => {
                if (!r.ok) {
                    if (r.status === 403) { navigate('/kids'); return null; }
                    throw new Error('Failed to load lesson');
                }
                return r.json();
            })
            .then((data) => {
                if (!data) return;
                setChapter(data);
                try {
                    setContent(JSON.parse(data.content));
                } catch {
                    setError('Invalid lesson content');
                }
            })
            .catch((e) => setError(e.message))
            .finally(() => setLoading(false));
    }, [lessonId, user]);

    const totalSteps = useMemo(() => {
        if (!content?.config) return 1;
        return Math.max(1, Math.abs(Number(content.config.operandDelta) || 1));
    }, [content]);

    const handleStep = async (amount, count) => {
        setStepsDone(count);
        setStepBurst(true);
        setTimeout(() => setStepBurst(false), 750);
        try {
            await fetch(`/api/kids/lessons/${lessonId}/star`, {
                method: 'POST', headers, body: JSON.stringify({ amount, activityType: content?.activityType, stepIndex: count - 1 }),
            });
        } catch { /* best-effort */ }
    };

    const handleComplete = async () => {
        try {
            const res = await fetch(`/api/kids/lessons/${lessonId}/complete`, { method: 'POST', headers });
            const data = await res.json();
            setComplete(res.ok ? data : { bonus: 0 });
        } catch {
            setComplete({ bonus: 0 });
        }
    };

    const restart = () => { setStepsDone(0); setResetKey(k => k + 1); };

    const ActivityComponent = content ? activityRegistry[content.activityType] : null;
    const instruction = content?.instructions?.[lang] || content?.instructions?.en || '';

    return (
        <div className="nk-scope" dir={dir}>
            <div className="nk-page">
                {/* topbar (1a) */}
                <div className="nk-topbar">
                    <button style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }} onClick={() => navigate('/kids')}>
                        <KidsLogo />
                    </button>
                    <div className="nk-starpill" style={{ cursor: 'default' }}>
                        <Star size={16} />
                        <span>{totalStars}</span>
                    </div>
                </div>

                {/* title row */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <h1 className="nk-h1">{chapter?.title || '…'}</h1>
                </div>

                {/* winding step progress + avatar marker */}
                <ProgressTrail totalSteps={totalSteps} stepsDone={stepsDone} avatarId={user?.avatarId} mirrored={isAr} />

                {loading ? (
                    <p style={{ textAlign: 'center', fontWeight: 800 }}>{t('common.loading')}</p>
                ) : error ? (
                    <p style={{ textAlign: 'center', color: 'var(--nk-gold)', fontWeight: 800 }}>{error}</p>
                ) : (
                    <>
                        {/* farm stage (1a) */}
                        <div className="nk-stage nk-enter">
                            {/* sky: sun with slow rays + drifting clouds + far birds */}
                            <SunRays size={110} style={{ top: -2, right: 2 }} />
                            <div className="nk-sun" />
                            <div className="nk-cloud" style={{ top: 36, left: 28, width: 78, height: 24, opacity: .9, animation: 'nkDrift 11s ease-in-out infinite' }} />
                            <div className="nk-cloud" style={{ top: 70, left: 110, width: 52, height: 18, opacity: .7, animation: 'nkDrift 14s ease-in-out 2s infinite' }} />
                            <div className="nk-cloud" style={{ top: 20, left: 180, width: 44, height: 15, opacity: .55, animation: 'nkDrift 17s ease-in-out 4s infinite' }} />
                            <svg width="46" height="18" viewBox="0 0 46 18" style={{ position: 'absolute', top: 52, left: 210, opacity: .55, animation: 'nkDrift 13s ease-in-out 1s infinite' }} aria-hidden="true">
                                <path d="M2 12 Q8 4 14 12 M18 9 Q24 1 30 9 M32 14 Q38 6 44 14" stroke="#3a1d6e" strokeWidth="2.2" fill="none" strokeLinecap="round" />
                            </svg>

                            <div className="nk-hill nk-hill--near" style={{ bottom: -90, left: -70, width: 340, height: 220 }} />
                            <div className="nk-hill nk-hill--far" style={{ bottom: -110, right: -80, width: 360, height: 230 }} />

                            {/* meadow details: dot-flowers + tufts of grass on the hills */}
                            <Flower style={{ left: 30, bottom: 84 }} />
                            <Flower style={{ left: 140, bottom: 52 }} />
                            <Flower style={{ right: 60, bottom: 66 }} />
                            <Flower style={{ right: 150, bottom: 34 }} />
                            <svg width="22" height="12" viewBox="0 0 22 12" style={{ position: 'absolute', left: 88, bottom: 60 }} aria-hidden="true">
                                <path d="M3 12 Q4 4 6 2 M9 12 Q10 3 11 1 M15 12 Q16 5 19 3" stroke="oklch(0.62 0.11 142)" strokeWidth="2.2" fill="none" strokeLinecap="round" />
                            </svg>
                            <svg width="22" height="12" viewBox="0 0 22 12" style={{ position: 'absolute', right: 110, bottom: 46 }} aria-hidden="true">
                                <path d="M3 12 Q4 4 6 2 M9 12 Q10 3 11 1 M15 12 Q16 5 19 3" stroke="oklch(0.62 0.11 142)" strokeWidth="2.2" fill="none" strokeLinecap="round" />
                            </svg>

                            {/* white picket fence along the near hill */}
                            <div style={{ position: 'absolute', left: 14, bottom: 92, display: 'flex', gap: 10, alignItems: 'flex-end', opacity: .9 }} aria-hidden="true">
                                {[0, 1, 2, 3].map(i => (
                                    <div key={i} style={{ width: 7, height: 26 - (i % 2) * 3, background: '#fff', borderRadius: '4px 4px 2px 2px', boxShadow: '0 3px 5px rgba(26,9,51,.12)' }} />
                                ))}
                                <div style={{ position: 'absolute', left: -2, top: 7, width: 62, height: 5, background: '#fff', borderRadius: 3 }} />
                            </div>

                            {/* butterfly fluttering in the open sky */}
                            <Butterfly style={{ left: 148, top: 128 }} />

                            {/* barn */}
                            <div style={{ position: 'absolute', left: 26, bottom: 118, width: 96, height: 76, background: '#7F77DD', borderRadius: 10, boxShadow: '0 10px 18px rgba(26,9,51,.18)' }}>
                                <div style={{ position: 'absolute', left: -8, top: -36, width: 112, height: 40, background: '#FAC775', clipPath: 'polygon(50% 0,100% 100%,0 100%)', borderRadius: 6 }} />
                                <div style={{ position: 'absolute', left: 35, bottom: 0, width: 26, height: 38, background: '#3a1d6e', borderRadius: '10px 10px 0 0' }} />
                                <div style={{ position: 'absolute', right: 12, top: 12, width: 18, height: 18, borderRadius: '50%', background: '#EEEDFE' }} />
                            </div>

                            {/* gold sparkles (1a's exact spots) */}
                            <Sparkle size={16} style={{ position: 'absolute', left: 26, top: 110, animation: 'nkSparkle 2.4s ease-in-out infinite' }} />
                            <Sparkle size={12} style={{ position: 'absolute', right: 44, top: 150, animation: 'nkSparkle 3s ease-in-out .7s infinite' }} />
                            <Sparkle size={13} style={{ position: 'absolute', left: 150, top: 60, animation: 'nkSparkle 2.7s ease-in-out 1.3s infinite' }} />
                            <Sparkle size={14} style={{ position: 'absolute', left: 60, bottom: 96, animation: 'nkSparkle 3.4s ease-in-out .4s infinite' }} />

                            {/* the interactive activity (tree/apples/basket or basket/meadow) */}
                            {ActivityComponent && !complete && (
                                <ActivityComponent key={resetKey} config={content.config} onStep={handleStep} onComplete={handleComplete} />
                            )}

                            {/* brief star burst on every correct drop */}
                            {stepBurst && (
                                <div className="nk-step-burst">
                                    <div>
                                        <svg width="90" height="90" viewBox="0 0 24 24" style={{ filter: 'drop-shadow(0 10px 18px rgba(250,199,117,.6))' }}>
                                            <path d="M12 2.5l2.9 6 6.6.7-4.9 4.5 1.3 6.5L12 17l-5.9 3.2 1.3-6.5L2.5 9.2l6.6-.7z" fill="#FAC775" stroke="#E3A44C" strokeWidth=".8" />
                                        </svg>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* instruction bar (1a) */}
                        <div className="nk-instruction nk-enter" style={{ animationDelay: '140ms' }}>
                            <div className="nk-round-gold" style={{ width: 52, height: 52, flex: 'none' }}>
                                <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
                                    <path d="M4 9.5h3.5L13 4.8v14.4L7.5 14.5H4z" fill="#1a0933" />
                                    <path d="M16 8.8c1.3.9 2 1.9 2 3.2s-.7 2.3-2 3.2" stroke="#1a0933" strokeWidth="2.2" strokeLinecap="round" />
                                    <path d="M18.4 6.2c2 1.5 3.1 3.4 3.1 5.8s-1.1 4.3-3.1 5.8" stroke="#1a0933" strokeWidth="2.2" strokeLinecap="round" />
                                </svg>
                            </div>
                            <p>{instruction}</p>
                        </div>

                        {/* bottom bar: Repeat / Next (1a) */}
                        <div className="nk-enter" style={{ animationDelay: '220ms', flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '2px 12px 0' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}>
                                <button className="nk-round-outline" style={{ width: 68, height: 68 }} onClick={restart}>
                                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
                                        <path d="M19.5 12a7.5 7.5 0 1 1-2.4-5.5" stroke="#EEEDFE" strokeWidth="2.6" strokeLinecap="round" />
                                        <path d="M17.8 2.6v4.3h-4.3" stroke="#EEEDFE" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                                    </svg>
                                </button>
                                <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--nk-accent)' }}>{t('kids.repeat')}</span>
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}>
                                <button
                                    className="nk-round-gold nk-round-gold--hero"
                                    style={{ width: 84, height: 84, opacity: stepsDone >= totalSteps ? 1 : .45 }}
                                    disabled={stepsDone < totalSteps}
                                    onClick={() => navigate(`/kids/subject/${chapter.subjectId}`)}
                                >
                                    <svg width="36" height="36" viewBox="0 0 24 24" fill="none" style={{ transform: isAr ? 'scaleX(-1)' : 'none' }}>
                                        <path d="M5 12h13" stroke="#1a0933" strokeWidth="3" strokeLinecap="round" />
                                        <path d="M12 5.5 18.5 12 12 18.5" stroke="#1a0933" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                                    </svg>
                                </button>
                                <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--nk-gold)' }}>{t('kids.next')}</span>
                            </div>
                        </div>
                    </>
                )}
            </div>

            {/* full-screen celebration (1b) */}
            {complete && (
                <Celebration
                    t={t}
                    bonus={complete.bonus ?? 0}
                    stepsDone={stepsDone}
                    avatarId={user?.avatarId}
                    onNext={() => navigate(`/kids/subject/${chapter.subjectId}`)}
                />
            )}
        </div>
    );
};

export default KidsLessonPlayer;
