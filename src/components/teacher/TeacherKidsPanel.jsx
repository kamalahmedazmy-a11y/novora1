import React, { useEffect, useMemo, useState } from 'react';
import { Star, Unlock, Sparkles } from 'lucide-react';

const inp = { width: '100%', padding: '0.6rem 0.7rem', border: '1px solid #e9e2f3', borderRadius: '9px', fontFamily: 'inherit', marginBottom: '0.6rem', background: '#faf8ff' };
const btn = { padding: '0.6rem 1rem', background: 'var(--brand-primary)', color: '#fff', border: 'none', borderRadius: '9px', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' };
const card = { padding: '1.5rem' };

// Teacher-facing controls for Novora Kids: grant ad-hoc stars and unlock the
// next lesson for a student (or the whole class). Any classroom the teacher
// is scheduled for can be picked here — same convention as ExamBuilder /
// HomeworkPanel, which don't filter classrooms by grade level either.
const TeacherKidsPanel = ({ classrooms, schedule, token, t }) => {
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

    const subjects = useMemo(() => {
        const seen = new Set(); const out = [];
        (schedule || []).forEach(s => {
            const subj = s.subjectId;
            if (subj?._id && !seen.has(subj._id)) { seen.add(subj._id); out.push(subj); }
        });
        return out;
    }, [schedule]);

    const [grantClassroom, setGrantClassroom] = useState('');
    const [grantStudent, setGrantStudent] = useState('');
    const [grantRoster, setGrantRoster] = useState([]);
    const [amount, setAmount] = useState(5);
    const [note, setNote] = useState('');
    const [grantBusy, setGrantBusy] = useState(false);
    const [grantMsg, setGrantMsg] = useState('');

    const [unlockClassroom, setUnlockClassroom] = useState('');
    const [unlockSubject, setUnlockSubject] = useState('');
    const [unlockStudent, setUnlockStudent] = useState('');
    const [unlockRoster, setUnlockRoster] = useState([]);
    const [unlockBusy, setUnlockBusy] = useState(false);
    const [unlockMsg, setUnlockMsg] = useState('');

    const loadRoster = (classroomId, setRoster) => {
        if (!classroomId) return setRoster([]);
        fetch(`/api/teacher/classrooms/${classroomId}/students`, { headers })
            .then(r => (r.ok ? r.json() : []))
            .then(d => setRoster(Array.isArray(d) ? d : []))
            .catch(() => setRoster([]));
    };

    useEffect(() => { loadRoster(grantClassroom, setGrantRoster); }, [grantClassroom]);
    useEffect(() => { loadRoster(unlockClassroom, setUnlockRoster); }, [unlockClassroom]);

    const submitGrant = async (e) => {
        e.preventDefault();
        if (!grantClassroom || !amount) return;
        setGrantBusy(true);
        setGrantMsg('');
        try {
            const res = await fetch('/api/kids/teacher/grant-stars', {
                method: 'POST', headers,
                body: JSON.stringify({ classroomId: grantClassroom, studentId: grantStudent || undefined, amount: Number(amount), note }),
            });
            const d = await res.json();
            setGrantMsg(res.ok ? `✅ ${t('kids.teacher.success')} (${d.count})` : (d.message || 'Error'));
        } finally {
            setGrantBusy(false);
        }
    };

    const submitUnlock = async (e) => {
        e.preventDefault();
        if (!unlockClassroom || !unlockSubject) return;
        setUnlockBusy(true);
        setUnlockMsg('');
        try {
            const res = await fetch('/api/kids/teacher/unlock-next', {
                method: 'POST', headers,
                body: JSON.stringify({ classroomId: unlockClassroom, subjectId: unlockSubject, studentId: unlockStudent || undefined }),
            });
            const d = await res.json();
            setUnlockMsg(res.ok ? `✅ ${t('kids.teacher.success')} (${d.count})` : (d.message || 'Error'));
        } finally {
            setUnlockBusy(false);
        }
    };

    return (
        <div>
            <h2 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <Sparkles size={24} style={{ color: 'var(--brand-primary)' }} />
                {t('kids.teacher.title')}
            </h2>

            {(!classrooms || classrooms.length === 0) ? (
                <div className="card" style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8' }}>{t('kids.teacher.noClassroom')}</div>
            ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px,1fr))', gap: '1.5rem' }}>
                    <div className="card" style={card}>
                        <h3 style={{ marginTop: 0, display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                            <Star size={20} style={{ color: 'var(--brand-primary)' }} /> {t('kids.teacher.grantStars')}
                        </h3>
                        <form onSubmit={submitGrant}>
                            <select style={inp} value={grantClassroom} onChange={e => { setGrantClassroom(e.target.value); setGrantStudent(''); }} required>
                                <option value="">{t('kids.teacher.selectClass')}</option>
                                {classrooms.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
                            </select>
                            <select style={inp} value={grantStudent} onChange={e => setGrantStudent(e.target.value)}>
                                <option value="">{t('kids.teacher.wholeClass')}</option>
                                {grantRoster.map(s => <option key={s._id} value={s._id}>{s.name}</option>)}
                            </select>
                            <input style={inp} type="number" min={1} placeholder={t('kids.teacher.amount')} value={amount} onChange={e => setAmount(e.target.value)} required />
                            <input style={inp} placeholder={t('kids.teacher.note')} value={note} onChange={e => setNote(e.target.value)} />
                            <button type="submit" style={btn} disabled={grantBusy}><Star size={16} /> {t('kids.teacher.giveBtn')}</button>
                            {grantMsg && <p style={{ marginTop: '0.6rem', fontSize: '0.85rem' }}>{grantMsg}</p>}
                        </form>
                    </div>

                    <div className="card" style={card}>
                        <h3 style={{ marginTop: 0, display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                            <Unlock size={20} style={{ color: 'var(--brand-primary)' }} /> {t('kids.teacher.unlockNext')}
                        </h3>
                        <form onSubmit={submitUnlock}>
                            <select style={inp} value={unlockClassroom} onChange={e => { setUnlockClassroom(e.target.value); setUnlockStudent(''); }} required>
                                <option value="">{t('kids.teacher.selectClass')}</option>
                                {classrooms.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
                            </select>
                            <select style={inp} value={unlockSubject} onChange={e => setUnlockSubject(e.target.value)} required>
                                <option value="">{t('kids.teacher.selectSubject')}</option>
                                {subjects.map(s => <option key={s._id} value={s._id}>{s.title}</option>)}
                            </select>
                            <select style={inp} value={unlockStudent} onChange={e => setUnlockStudent(e.target.value)}>
                                <option value="">{t('kids.teacher.wholeClass')}</option>
                                {unlockRoster.map(s => <option key={s._id} value={s._id}>{s.name}</option>)}
                            </select>
                            <button type="submit" style={btn} disabled={unlockBusy}><Unlock size={16} /> {t('kids.teacher.unlockBtn')}</button>
                            {unlockMsg && <p style={{ marginTop: '0.6rem', fontSize: '0.85rem' }}>{unlockMsg}</p>}
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default TeacherKidsPanel;
