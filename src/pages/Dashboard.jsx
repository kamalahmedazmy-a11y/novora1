import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
    BookOpen, Lock, CheckCircle, PlayCircle, Zap, Activity, BarChart2, X,
    Calendar, Clock, FileText, Download, LayoutDashboard, Trophy
} from 'lucide-react';
import ProgressDashboard from '../components/dashboard/ProgressDashboard';
import { useAuth } from '../context/AuthContext';
import { useProgress } from '../context/ProgressContext';
import { useSchool } from '../context/SchoolContext';
import { useLocale } from '../context/LocaleContext';
import {
    DashboardShell, PageTitle, StatGrid, StatCard, Card, Badge, ProgressBar,
} from '../components/core';
import { isKidsGrade } from '../constants/kids';

// Authenticated download: /api/files/:id/download is behind JWT, so a plain
// <a href> won't send the token. Fetch with the header, then trigger a blob download.
async function downloadAttachment(id, name, token) {
    try {
        const res = await fetch(`/api/files/${id}/download`, { headers: { Authorization: `Bearer ${token}` } });
        if (!res.ok) return;
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = name || 'file';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    } catch { /* ignore */ }
}

const Dashboard = () => {
    const { user, logout } = useAuth();
    const { school } = useSchool();
    const { t } = useLocale();
    const {
        chapters,
        completedChapters,
        examScores,
        isChapterLocked,
        getProgressPercentage,
        selectedSubjectId,
        setSelectedSubjectId,
        loading: progressLoading
    } = useProgress();

    const [activeTab, setActiveTab] = useState('overview');
    const [classroom, setClassroom] = useState(null);
    const [schedule, setSchedule] = useState([]);
    const [subjects, setSubjects] = useState([]);
    const [homework, setHomework] = useState([]);
    const [studentExams, setStudentExams] = useState([]);
    const [taking, setTaking] = useState(null);   // exam being taken
    const [answers, setAnswers] = useState({});
    const navigate = useNavigate();

    const token = user?.token;
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

    useEffect(() => {
        if (!token) return;
        fetch('/api/homework', { headers })
            .then(r => r.ok ? r.json() : [])
            .then(setHomework)
            .catch(() => {});
        loadExams();
    }, [token]);

    const loadExams = () => {
        fetch('/api/student/exams', { headers })
            .then(r => r.ok ? r.json() : [])
            .then(d => setStudentExams(Array.isArray(d) ? d : []))
            .catch(() => {});
    };

    const submitExam = async () => {
        const res = await fetch(`/api/student/exams/${taking._id}/submit`, {
            method: 'POST', headers, body: JSON.stringify({ answers }),
        });
        const d = await res.json();
        if (res.ok) {
            alert(`✅ ${t('student.examScore')} ${d.score}% — ${d.passed ? t('student.examPassed') : t('student.examFailed')}`);
            setTaking(null); setAnswers({}); loadExams();
        } else alert(d.message || t('student.submitFailed'));
    };

    useEffect(() => {
        if (!user) {
            navigate('/auth');
            return;
        }

        // Redirect non-students to their respective dashboards
        if (user.role === 'super_admin') {
            navigate('/admin');
            return;
        } else if (user.role === 'school_admin') {
            navigate('/school');
            return;
        } else if (user.role === 'teacher') {
            navigate('/teacher');
            return;
        } else if (user.role === 'parent') {
            navigate('/parent');
            return;
        } else if (user.role === 'bus_supervisor') {
            navigate('/bus');
            return;
        }

        fetchStudentContext();
    }, [user, navigate]);

    const fetchStudentContext = async () => {
        try {
            // Fetch student classroom info
            const classRes = await fetch('/api/student/classroom', { headers });
            if (classRes.ok) {
                const classData = await classRes.json();
                setClassroom(classData);
                if (isKidsGrade(classData?.gradeLevel)) {
                    navigate('/kids');
                    return;
                }
            }

            // Fetch weekly schedule
            const schedRes = await fetch('/api/student/schedule', { headers });
            if (schedRes.ok) {
                const schedData = await schedRes.json();
                setSchedule(Array.isArray(schedData) ? schedData : []);

                // Extract unique subjects from schedule
                const uniqueSubjects = [];
                const seenSubjectIds = new Set();
                (Array.isArray(schedData) ? schedData : []).forEach(s => {
                    const subject = s.subjectId;
                    if (subject && subject._id && !seenSubjectIds.has(subject._id)) {
                        seenSubjectIds.add(subject._id);
                        uniqueSubjects.push(subject);
                    }
                });
                setSubjects(uniqueSubjects);

                // Set default subject if none selected yet
                if (uniqueSubjects.length > 0 && !selectedSubjectId) {
                    setSelectedSubjectId(uniqueSubjects[0]._id);
                }
            }
        } catch (err) {
            console.error('Failed to fetch student context details', err);
        }
    };

    const handleLogout = () => {
        logout();
        navigate('/auth');
    };

    if (!user) return null;

    // Progress details for the selected subject
    const completedCount = chapters.filter(c => completedChapters.includes(c.id)).length;
    const totalChaptersCount = chapters.length;
    const progressPercent = getProgressPercentage();
    const pendingExams = studentExams.filter(ex => !(ex.attempts && ex.attempts.length)).length;

    // Map day numbers to localized short day names
    const dayNames = [
        t('student.days.sun'), t('student.days.mon'), t('student.days.tue'),
        t('student.days.wed'), t('student.days.thu'), t('student.days.fri'), t('student.days.sat')
    ];

    const nav = [
        { id: 'overview', label: t('nav.dashboard'), icon: <LayoutDashboard size={18} /> },
        { id: 'subjects', label: t('nav.subjects'), icon: <BookOpen size={18} /> },
        { id: 'schedule', label: t('nav.schedule'), icon: <Calendar size={18} /> },
        { id: 'exams', label: t('student.exams'), icon: <FileText size={18} /> },
        { id: 'homework', label: t('student.homework'), icon: <Activity size={18} /> },
        { id: 'stats', label: t('student.myStats'), icon: <BarChart2 size={18} /> },
    ];

    /* ---------- section renderers (all existing data, new chrome) ---------- */

    const SubjectTabs = () => subjects.length > 0 && (
        <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
            {subjects.map((sub) => (
                <button
                    key={sub._id}
                    onClick={() => setSelectedSubjectId(sub._id)}
                    className={`nv-nav-item ${selectedSubjectId === sub._id ? 'active' : ''}`}
                    style={{ width: 'auto', flex: 'none' }}
                >
                    <BookOpen size={16} />
                    <span>{sub.title}</span>
                </button>
            ))}
        </div>
    );

    const chaptersGrid = (
        <>
            <SubjectTabs />
            {progressLoading ? (
                <p style={{ color: 'var(--nv-text-soft)', fontWeight: 600 }}>{t('student.loadingModules')}</p>
            ) : chapters.length === 0 ? (
                <Card><p style={{ color: 'var(--nv-text-faint)', textAlign: 'center', fontWeight: 600, margin: '1.5rem 0' }}>{t('student.noChapters')}</p></Card>
            ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: 14 }}>
                    {chapters.map((chapter, index) => {
                        const locked = isChapterLocked(chapter.id);
                        const completed = completedChapters.includes(chapter.id);

                        return (
                            <Card key={chapter._id} style={locked ? { opacity: .65, borderStyle: 'dashed' } : undefined}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                                    <Badge tone="neutral">{t('student.order')} {chapter.order || index + 1}</Badge>
                                    {completed ? <CheckCircle size={18} color="#16a34a" /> : locked ? <Lock size={18} color="var(--nv-text-faint)" /> : <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--nv-light)' }} />}
                                </div>
                                <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--nv-text)', marginBottom: 6 }}>{chapter.title}</div>
                                <p style={{ fontSize: 12.5, color: 'var(--nv-text-soft)', fontWeight: 500, lineHeight: 1.5, margin: '0 0 14px', minHeight: 38 }}>{chapter.description}</p>
                                {!locked ? (
                                    <Link to={`/chapter/${chapter._id}`} className={`nv-btn ${completed ? 'nv-btn--soft' : 'nv-btn--primary'}`} style={{ width: '100%', textDecoration: 'none' }}>
                                        {completed ? <><BookOpen size={15} /> {t('student.review')}</> : <><PlayCircle size={15} /> {t('student.start')}</>}
                                    </Link>
                                ) : (
                                    <button disabled className="nv-btn nv-btn--ghost" style={{ width: '100%', cursor: 'not-allowed' }}>
                                        <Lock size={14} /> {t('student.locked')}
                                    </button>
                                )}
                            </Card>
                        );
                    })}
                </div>
            )}
        </>
    );

    const scheduleCard = (
        <Card title={t('student.weeklyTimetable')} action={<Badge tone="purple">{schedule.length}</Badge>}>
            {schedule.length === 0 ? (
                <p style={{ color: 'var(--nv-text-faint)', fontSize: 13.5, fontWeight: 600, textAlign: 'center', margin: '1.25rem 0' }}>
                    {t('student.noLectures')}
                </p>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {schedule.map((s, idx) => (
                        <div key={idx} className="nv-listrow" style={{ gap: 12 }}>
                            <Badge tone="purple" style={{ minWidth: 44, justifyContent: 'center' }}>{dayNames[s.dayOfWeek]}</Badge>
                            <div style={{ flex: 1, minWidth: 0 }}>
                                <strong style={{ fontSize: 13.5, color: 'var(--nv-text)', display: 'block' }}>
                                    {s.subjectId?.title || t('student.lecture')}
                                </strong>
                                <span style={{ fontSize: 11.5, color: 'var(--nv-text-faint)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                    <Clock size={11} /> {s.startTime} – {s.endTime} · {t('student.teacherLabel')} {s.teacherId?.name || t('student.staff')}
                                </span>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </Card>
    );

    const homeworkCard = (
        <Card title={`${t('student.homework')} (${homework.length})`}>
            {homework.length === 0 ? (
                <p style={{ color: 'var(--nv-text-faint)', fontSize: 13.5, fontWeight: 600 }}>{t('student.noHomework')}</p>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {homework.map(h => (
                        <div key={h._id} className="nv-listrow" style={{ justifyContent: 'space-between' }}>
                            <div style={{ minWidth: 0 }}>
                                <strong style={{ fontSize: 13.5, color: 'var(--nv-text)' }}>{h.title}</strong>
                                <div style={{ fontSize: 12, color: 'var(--nv-text-faint)', fontWeight: 600 }}>
                                    {h.subjectId?.title || ''}{h.teacherId?.name ? ' · ' + h.teacherId.name : ''}{h.description ? ' · ' + h.description : ''}
                                </div>
                                {h.attachmentId && (
                                    <button type="button" onClick={() => downloadAttachment(h.attachmentId._id, h.attachmentId.originalName, token)} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 4, background: 'none', border: 'none', color: 'var(--nv-primary)', cursor: 'pointer', fontSize: 12, fontWeight: 700, fontFamily: 'inherit', padding: 0 }}>
                                        <Download size={13} /> {h.attachmentId.originalName || t('common.download')}
                                    </button>
                                )}
                            </div>
                            <Badge tone="cream">{h.dueDate ? new Date(h.dueDate).toLocaleDateString() : '—'}</Badge>
                        </div>
                    ))}
                </div>
            )}
        </Card>
    );

    const examsCard = (
        <Card title={`${t('student.exams')} (${studentExams.length})`}>
            {studentExams.length === 0 ? (
                <p style={{ color: 'var(--nv-text-faint)', fontSize: 13.5, fontWeight: 600 }}>{t('student.noExams')}</p>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {studentExams.map(ex => {
                        const lastScore = ex.attempts && ex.attempts.length ? ex.attempts[0].score : null;
                        return (
                            <div key={ex._id} className="nv-listrow" style={{ justifyContent: 'space-between' }}>
                                <div style={{ minWidth: 0 }}>
                                    <strong style={{ fontSize: 13.5, color: 'var(--nv-text)' }}>{ex.title}</strong>
                                    <div style={{ fontSize: 12, color: 'var(--nv-text-faint)', fontWeight: 600 }}>
                                        {ex.subjectId?.title || ''}{ex.teacherId?.name ? ' · ' + ex.teacherId.name : ''} · {ex.questions?.length || 0} {t('student.questionsShort')}
                                    </div>
                                </div>
                                {lastScore !== null ? (
                                    <Badge tone={lastScore >= (ex.passingScore || 50) ? 'success' : 'danger'}>{lastScore}%</Badge>
                                ) : (ex.questions && ex.questions.length > 0) ? (
                                    <button onClick={() => { setTaking(ex); setAnswers({}); }} className="nv-btn nv-btn--primary" style={{ padding: '8px 16px' }}>{t('student.take')}</button>
                                ) : (
                                    <Badge tone="neutral">{t('student.noQuestions')}</Badge>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </Card>
    );

    return (
        <DashboardShell
            nav={nav}
            active={activeTab}
            onNavigate={setActiveTab}
            roleLabel={t('roles.student')}
            userName={user.name}
            onLogout={handleLogout}
            sidebarFoot={classroom && (
                <>
                    <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--nv-primary)', marginBottom: 4 }}>{classroom.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--nv-text-soft)', lineHeight: 1.45 }}>
                        {t('student.homeroomTeacher')} {classroom.homeroomTeacherId?.name || '—'}
                    </div>
                    {school && <div style={{ fontSize: 11, color: 'var(--nv-text-faint)', marginTop: 6, fontWeight: 600 }}>{school.name}</div>}
                </>
            )}
        >
            {activeTab === 'overview' && (
                <>
                    <PageTitle
                        title={<>{t('student.readyToLearn')} <span style={{ color: 'var(--nv-primary)' }}>{user.name.split(' ')[0]}</span></>}
                        sub={classroom ? `${t('student.classroom')} ${classroom.name}` : t('student.welcome')}
                        action={
                            <div style={{ minWidth: 220, flex: '0 1 300px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                                    <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--nv-primary)' }}>{t('student.subjectProgression')}</span>
                                    <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--nv-text-faint)' }}>{progressPercent}%</span>
                                </div>
                                <ProgressBar value={progressPercent} height={9} />
                            </div>
                        }
                    />

                    <StatGrid>
                        <StatCard
                            variant="gradient"
                            icon={<Zap size={16} color="#FFFDD0" />}
                            value={progressPercent}
                            suffix="%"
                            label={t('student.subjectProgression')}
                        />
                        <StatCard
                            icon={<BookOpen size={16} color="var(--nv-primary)" />}
                            value={completedCount}
                            suffix={`/${totalChaptersCount}`}
                            label={t('student.modulesCompleted')}
                        />
                        <StatCard
                            icon={<FileText size={16} color="var(--nv-primary)" />}
                            value={pendingExams}
                            label={t('student.exams')}
                        />
                        <StatCard
                            icon={<Activity size={16} color="var(--nv-primary)" />}
                            value={homework.length}
                            label={t('student.homework')}
                        />
                    </StatGrid>

                    <div className="nv-grid-split">
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 18, minWidth: 0 }}>
                            {homeworkCard}
                            {examsCard}
                        </div>
                        {scheduleCard}
                    </div>
                </>
            )}

            {activeTab === 'subjects' && (
                <>
                    <PageTitle title={t('student.courseModules')} sub={`${completedCount} / ${totalChaptersCount} ${t('student.modulesCompleted')}`} />
                    {chaptersGrid}
                </>
            )}

            {activeTab === 'schedule' && (
                <>
                    <PageTitle title={t('student.weeklyTimetable')} />
                    {scheduleCard}
                </>
            )}

            {activeTab === 'exams' && (
                <>
                    <PageTitle title={t('student.exams')} />
                    {examsCard}
                </>
            )}

            {activeTab === 'homework' && (
                <>
                    <PageTitle title={t('student.homework')} />
                    {homeworkCard}
                </>
            )}

            {activeTab === 'stats' && (
                <>
                    <PageTitle title={t('student.myStats')} />
                    <ProgressDashboard progress={{ completedChapters, examScores }} chapters={chapters} />
                </>
            )}

            {/* Exam-taking modal (same flow, restyled) */}
            {taking && (
                <div onClick={() => setTaking(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(42,31,56,0.5)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 3000, padding: '1rem' }}>
                    <div onClick={e => e.stopPropagation()} className="nv-card nv-card--soft" style={{ background: '#fff', width: '100%', maxWidth: 520, maxHeight: '85vh', overflowY: 'auto', padding: 22 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: 'var(--nv-text)' }}>{taking.title}</h3>
                            <button onClick={() => setTaking(null)} className="nv-iconbtn" style={{ width: 36, height: 36 }}><X size={18} /></button>
                        </div>
                        {(taking.questions || []).map((q, i) => (
                            <div key={q._id} style={{ marginBottom: '1rem' }}>
                                <strong style={{ fontSize: 14, color: 'var(--nv-text)' }}>{i + 1}. {q.text}</strong>
                                <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                                    {q.options.map((opt, idx) => (
                                        <label key={idx} style={{
                                            display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', minHeight: 44,
                                            background: answers[q._id] === idx ? 'var(--nv-surface-3)' : 'var(--nv-surface-2)',
                                            border: `1px solid ${answers[q._id] === idx ? 'var(--nv-light)' : 'var(--nv-border-3)'}`,
                                            borderRadius: 11, cursor: 'pointer', fontSize: 13.5, fontWeight: 600, color: 'var(--nv-text-2)',
                                        }}>
                                            <input type="radio" name={q._id} checked={answers[q._id] === idx} onChange={() => setAnswers(a => ({ ...a, [q._id]: idx }))} />
                                            {opt}
                                        </label>
                                    ))}
                                </div>
                            </div>
                        ))}
                        <button onClick={submitExam} className="nv-btn nv-btn--primary" style={{ width: '100%', marginTop: 8 }}>{t('student.submitExam')}</button>
                    </div>
                </div>
            )}
        </DashboardShell>
    );
};

export default Dashboard;
