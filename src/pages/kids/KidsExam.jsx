import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useLocale } from '../../context/LocaleContext';
import KidsHeader from '../../components/kids/KidsHeader';
import { Star, Sparkle, KidsAvatar } from '../../components/kids/KidsBits';

// Confetti layout from screen_1b, reused for the exam pass celebration.
const CONFETTI = [
    { left: 30, top: 90, w: 10, h: 10, bg: '#FAC775', r: 3, dur: '2.6s', delay: '0s' },
    { left: 80, top: 70, w: 8, h: 14, bg: '#7F77DD', r: 3, dur: '3.1s', delay: '.4s' },
    { left: 140, top: 60, w: 9, h: 9, bg: '#3a1d6e', r: '50%', dur: '2.8s', delay: '.9s' },
    { left: 200, top: 80, w: 10, h: 10, bg: '#FAC775', r: 3, dur: '2.4s', delay: '.2s' },
    { left: 255, top: 65, w: 8, h: 14, bg: '#7F77DD', r: 3, dur: '3.3s', delay: '1.2s' },
    { left: 310, top: 85, w: 9, h: 9, bg: '#FAC775', r: '50%', dur: '2.9s', delay: '.6s' },
];

// Kid-skinned wrapper around the same /api/student/exams(+submit) flow the
// grown-up Dashboard uses inline — the exam engine itself is untouched.
const KidsExam = () => {
    const { examId } = useParams();
    const { user } = useAuth();
    const { t, dir } = useLocale();
    const navigate = useNavigate();
    const [exam, setExam] = useState(null);
    const [answers, setAnswers] = useState({});
    const [result, setResult] = useState(null);
    const [loading, setLoading] = useState(true);

    const headers = { Authorization: `Bearer ${user?.token}`, 'Content-Type': 'application/json' };

    useEffect(() => {
        fetch('/api/student/exams', { headers: { Authorization: `Bearer ${user?.token}` } })
            .then(r => (r.ok ? r.json() : []))
            .then(list => setExam((Array.isArray(list) ? list : []).find(e => e._id === examId) || null))
            .finally(() => setLoading(false));
    }, [examId, user]);

    const submit = async () => {
        const res = await fetch(`/api/student/exams/${examId}/submit`, {
            method: 'POST', headers, body: JSON.stringify({ answers }),
        });
        const data = await res.json();
        if (res.ok) setResult(data);
    };

    const backToTrail = () => navigate(`/kids/subject/${exam.subjectId?._id || exam.subjectId}`);

    return (
        <div className="nk-scope" dir={dir}>
            <div className="nk-page nk-checker">
                <Sparkle size={10} style={{ position: 'absolute', insetInlineStart: 40, top: 220, animation: 'nkSparkle 3s ease-in-out infinite' }} />
                <Sparkle size={12} style={{ position: 'absolute', insetInlineEnd: 36, top: 380, animation: 'nkSparkle 2.4s ease-in-out .8s infinite' }} />

                <KidsHeader />

                <h1 className="nk-h1" style={{ fontSize: 30, position: 'relative', marginTop: 10 }}>🎓 {t('kids.examTitle')}</h1>

                {loading ? (
                    <p style={{ textAlign: 'center', fontWeight: 800 }}>{t('common.loading')}</p>
                ) : !exam ? (
                    <p style={{ textAlign: 'center', color: 'var(--nk-accent)', fontWeight: 800 }}>{t('kids.examEmpty')}</p>
                ) : result ? (
                    <div className="nk-card" style={{ position: 'relative', padding: 24, textAlign: 'center', overflow: 'hidden' }}>
                        {result.passed && CONFETTI.map((c, i) => (
                            <div key={i} className="nk-confetti" style={{ left: c.left, top: c.top, width: c.w, height: c.h, background: c.bg, borderRadius: c.r, animationDuration: c.dur, animationDelay: c.delay }} />
                        ))}
                        <div style={{ animation: 'nkBurst .7s cubic-bezier(.2,1.4,.4,1) both', display: 'inline-block' }}>
                            <svg width="110" height="110" viewBox="0 0 24 24" style={{ filter: 'drop-shadow(0 14px 24px rgba(250,199,117,.5))' }}>
                                <path d="M12 2.5l2.9 6 6.6.7-4.9 4.5 1.3 6.5L12 17l-5.9 3.2 1.3-6.5L2.5 9.2l6.6-.7z" fill={result.passed ? '#FAC775' : '#3a1d6e'} stroke="#E3A44C" strokeWidth=".8" />
                            </svg>
                        </div>
                        <h2 style={{ fontWeight: 800, fontSize: 34, margin: '6px 0', color: 'var(--nk-lavender)' }}>
                            {result.score}%
                        </h2>
                        <p style={{ fontWeight: 800, fontSize: 20, color: result.passed ? 'var(--nk-gold)' : 'var(--nk-accent)', margin: '0 0 16px' }}>
                            {result.passed ? `🎉 ${t('kids.examPassed')}` : `💪 ${t('kids.examFailed')}`}
                        </p>
                        <div style={{ display: 'flex', justifyContent: 'center', gap: 12, alignItems: 'flex-end' }}>
                            <KidsAvatar avatarId={user?.avatarId} size={84} bob />
                            <button className="nk-button-primary" onClick={backToTrail}>{t('kids.backToSubject')}</button>
                        </div>
                    </div>
                ) : (
                    <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 16 }}>
                        {(exam.questions || []).map((q, i) => (
                            <div key={q._id} className="nk-card" style={{ padding: 18 }}>
                                <p style={{ margin: '0 0 10px', fontWeight: 800, fontSize: 18, color: 'var(--nk-lavender)' }}>
                                    {i + 1}. {q.text}
                                </p>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                    {(q.options || []).map((opt, idx) => (
                                        <label key={idx} className={`nk-option ${answers[q._id] === idx ? 'selected' : ''}`}>
                                            <input type="radio" name={q._id} checked={answers[q._id] === idx} onChange={() => setAnswers(a => ({ ...a, [q._id]: idx }))} />
                                            {opt}
                                        </label>
                                    ))}
                                </div>
                            </div>
                        ))}
                        <button
                            className="nk-button-primary"
                            style={{ height: 60, fontSize: 20 }}
                            onClick={submit}
                            disabled={!exam.questions || Object.keys(answers).length !== exam.questions.length}
                        >
                            <Star size={22} fill="#1a0933" /> {t('kids.examSubmit')}
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
};

export default KidsExam;
