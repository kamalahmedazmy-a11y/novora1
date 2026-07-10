import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Calendar, Users, FileText, BarChart2, BookOpen, CheckCircle, XCircle,
  Send, Mail, Paperclip, Download, Sparkles, LayoutDashboard
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLocale } from '../../context/LocaleContext';
import {
  DashboardShell, PageTitle, StatGrid, StatCard, Card, DataTable, Badge, PersonCell,
} from '../../components/core';
import AttendanceForm from '../../components/teacher/AttendanceForm';
import ExamBuilder from '../../components/teacher/ExamBuilder';
import ScheduleView from '../../components/teacher/ScheduleView';
import TeacherKidsPanel from '../../components/teacher/TeacherKidsPanel';

// Authenticated download: the /api/files/:id/download route is behind JWT `protect`,
// so a plain <a href> won't send the token. Fetch with the Authorization header,
// then trigger a download from a blob object URL.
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

// Upload a file, returning its attachment _id (or null on failure).
async function uploadFile(file, token, context) {
  const fd = new FormData();
  fd.append('file', file);
  if (context) fd.append('context', context);
  const res = await fetch('/api/files/upload', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: fd,
  });
  if (!res.ok) return null;
  const d = await res.json();
  return d._id;
}

const TeacherDashboard = () => {
  const { user, logout } = useAuth();
  const { t } = useLocale();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('schedule');
  const [schedule, setSchedule] = useState([]);
  const [classrooms, setClassrooms] = useState([]);
  const [loading, setLoading] = useState(true);

  const token = user?.token;
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

  useEffect(() => {
    if (!user || user.role !== 'teacher') {
      navigate('/auth');
      return;
    }
    fetchDashboardData();
  }, [user]);

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      // Fetch schedule
      const schedRes = await fetch('/api/teacher/schedule', { headers });
      const schedData = await schedRes.json();
      setSchedule(Array.isArray(schedData) ? schedData : []);

      // Extract unique classrooms from schedule
      const uniqueClassrooms = [];
      const seenIds = new Set();
      (Array.isArray(schedData) ? schedData : []).forEach(s => {
        const id = s.classroomId?._id || s.classroomId;
        if (id && !seenIds.has(id)) {
          seenIds.add(id);
          uniqueClassrooms.push({
            _id: id,
            name: s.classroomId?.name || 'Unnamed Classroom'
          });
        }
      });
      setClassrooms(uniqueClassrooms);
    } catch (err) {
      console.error('Failed to fetch teacher data:', err);
    }
    setLoading(false);
  };

  const handleLogout = () => {
    logout();
    navigate('/auth');
  };

  const nav = [
    { id: 'schedule', label: t('teacher.tabs.schedule'), icon: <Calendar size={18} /> },
    { id: 'attendance', label: t('teacher.tabs.attendance'), icon: <Users size={18} /> },
    { id: 'exams', label: t('teacher.tabs.exams'), icon: <FileText size={18} /> },
    { id: 'results', label: t('teacher.tabs.results'), icon: <BarChart2 size={18} /> },
    { id: 'homework', label: t('teacher.tabs.homework'), icon: <BookOpen size={18} /> },
    { id: 'messages', label: t('teacher.tabs.messages'), icon: <Mail size={18} /> },
    { id: 'kids', label: t('kids.teacher.tabLabel'), icon: <Sparkles size={18} /> },
  ];

  // Distinct subjects taught (derived from the already-fetched schedule).
  const subjectCount = new Set(
    schedule.map(s => String(s.subjectId?._id || s.subjectId)).filter(Boolean)
  ).size;

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', background: 'var(--nv-frame)' }}>
        <div className="nv-spinner" />
        <p style={{ color: 'var(--nv-text-soft)', marginTop: 14, fontWeight: 600 }}>{t('teacher.loading')}</p>
      </div>
    );
  }

  return (
    <DashboardShell
      nav={nav}
      active={activeTab}
      onNavigate={setActiveTab}
      roleLabel={t('teacher.role')}
      userName={user?.name}
      onLogout={handleLogout}
    >
      {activeTab === 'schedule' && (
        <>
          <PageTitle title={`${user?.name?.split(' ')[0] || ''} 👋`} sub={t('teacher.tabs.schedule')} />
          <StatGrid>
            <StatCard
              icon={<Users size={17} strokeWidth={2} color="var(--nv-primary)" />}
              value={classrooms.length}
              label={t('school.nav.classes')}
            />
            <StatCard
              icon={<Calendar size={17} strokeWidth={2} color="var(--nv-primary)" />}
              value={schedule.length}
              label={t('teacher.tabs.schedule')}
            />
            <StatCard
              icon={<BookOpen size={17} strokeWidth={2} color="var(--nv-primary)" />}
              value={subjectCount}
              label={t('nav.subjects')}
            />
            <StatCard
              variant="gradient"
              icon={<LayoutDashboard size={17} strokeWidth={2} color="#fff" />}
              value={new Date().toLocaleDateString(undefined, { weekday: 'long' })}
              label={new Date().toLocaleDateString()}
            />
          </StatGrid>
          <ScheduleView schedule={schedule} />
        </>
      )}
      {activeTab === 'attendance' && (
        <AttendanceForm classrooms={classrooms} token={token} />
      )}
      {activeTab === 'exams' && (
        <ExamBuilder classrooms={classrooms} schedule={schedule} token={token} onCreated={fetchDashboardData} />
      )}
      {activeTab === 'results' && (
        <ExamResults classrooms={classrooms} token={token} t={t} />
      )}
      {activeTab === 'homework' && (
        <HomeworkPanel schedule={schedule} token={token} t={t} />
      )}
      {activeTab === 'messages' && (
        <MessagesPanel token={token} t={t} />
      )}
      {activeTab === 'kids' && (
        <TeacherKidsPanel classrooms={classrooms} schedule={schedule} token={token} t={t} />
      )}
    </DashboardShell>
  );
};

/* ========================
   Exam Results Sub-Component
   ======================== */
const ExamResults = ({ classrooms, token, t }) => {
  const [exams, setExams] = useState([]);
  const [selectedExam, setSelectedExam] = useState(null);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);

  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

  useEffect(() => {
    fetchExams();
  }, []);

  const fetchExams = async () => {
    setLoading(true);
    try {
      // Fetch exams from each classroom
      const allExams = [];
      for (const cls of classrooms) {
        try {
          const res = await fetch(`/api/teacher/exams?classroomId=${cls._id}`, { headers });
          if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data)) {
              allExams.push(...data.map(e => ({ ...e, classroomName: cls.name })));
            }
          }
        } catch (e) {
          // Try a broader endpoint
        }
      }
      setExams(allExams);
    } catch (err) {
      console.error('Failed to fetch exams:', err);
    }
    setLoading(false);
  };

  const fetchResults = async (examId) => {
    try {
      const res = await fetch(`/api/teacher/exams/${examId}/results`, { headers });
      const data = await res.json();
      setResults(Array.isArray(data) ? data : []);
      setSelectedExam(examId);
    } catch (err) {
      console.error('Failed to fetch results:', err);
    }
  };

  const avgScore = results.length > 0
    ? Math.round(results.reduce((sum, r) => sum + r.score, 0) / results.length)
    : 0;
  const passRate = results.length > 0
    ? Math.round((results.filter(r => r.passed).length / results.length) * 100)
    : 0;

  return (
    <>
      <PageTitle title={t('teacher.results.title')} />

      {exams.length === 0 && !loading ? (
        <Card>
          <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: 'var(--nv-text-faint)' }}>
            <FileText size={44} style={{ opacity: .4 }} />
            <p style={{ fontWeight: 600 }}>{t('teacher.results.empty')}</p>
          </div>
        </Card>
      ) : (
        <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          {/* Exam List */}
          <div style={{ flex: '0 0 260px', display: 'flex', flexDirection: 'column', gap: 8, minWidth: 220 }}>
            {exams.map(exam => (
              <button
                key={exam._id}
                onClick={() => fetchResults(exam._id)}
                className="nv-listrow"
                style={{
                  cursor: 'pointer', fontFamily: 'inherit', textAlign: 'start', minHeight: 44,
                  ...(selectedExam === exam._id ? { borderColor: 'var(--nv-light)', background: 'var(--nv-surface-3)' } : {}),
                }}
              >
                <FileText size={17} color="var(--nv-primary)" />
                <div style={{ minWidth: 0 }}>
                  <strong style={{ display: 'block', fontSize: 13, color: 'var(--nv-text)' }}>{exam.title}</strong>
                  <small style={{ color: 'var(--nv-text-faint)', fontWeight: 600 }}>{exam.classroomName}</small>
                </div>
              </button>
            ))}
          </div>

          {/* Results */}
          {selectedExam && (
            <div style={{ flex: 1, minWidth: 280, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <StatGrid>
                <StatCard icon={<Users size={17} color="var(--nv-primary)" />} value={results.length} label={t('teacher.results.submissions')} />
                <StatCard icon={<BarChart2 size={17} color="var(--nv-primary)" />} value={avgScore} suffix="%" label={t('teacher.results.avgScore')} />
                <StatCard icon={<CheckCircle size={17} color="var(--nv-primary)" />} value={passRate} suffix="%" label={t('teacher.results.passRate')} />
              </StatGrid>

              <Card>
                <DataTable
                  empty={t('teacher.results.noSubmissions')}
                  rows={results}
                  columns={[
                    { key: 'student', header: t('teacher.results.student'), render: r => <PersonCell name={r.userId?.name || 'N/A'} /> },
                    { key: 'score', header: t('teacher.results.score'), render: r => <Badge tone={r.score >= 70 ? 'success' : 'danger'}>{r.score}%</Badge> },
                    {
                      key: 'status', header: t('teacher.results.status'), render: r => (
                        <Badge tone={r.passed ? 'success' : 'danger'}>
                          {r.passed ? <CheckCircle size={12} /> : <XCircle size={12} />}
                          {r.passed ? t('teacher.results.passed') : t('teacher.results.failed')}
                        </Badge>
                      )
                    },
                    { key: 'date', header: t('teacher.results.date'), render: r => new Date(r.takenAt).toLocaleDateString() },
                  ]}
                />
              </Card>
            </div>
          )}
        </div>
      )}
    </>
  );
};

/* ========================
   Homework panel
   ======================== */
const HomeworkPanel = ({ schedule, token, t }) => {
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  const [list, setList] = React.useState([]);
  const [form, setForm] = React.useState({ classroomId: '', subjectId: '', title: '', description: '', dueDate: '' });
  const [file, setFile] = React.useState(null);
  const [busy, setBusy] = React.useState(false);

  // unique classrooms + subjects from the teacher's schedule
  const uniq = (key, nameKey) => {
    const seen = new Set(); const out = [];
    (schedule || []).forEach(s => {
      const o = s[key]; const id = o?._id || o;
      if (id && !seen.has(String(id))) { seen.add(String(id)); out.push({ _id: id, name: o?.[nameKey] || '—' }); }
    });
    return out;
  };
  const classrooms = uniq('classroomId', 'name');
  const subjects = uniq('subjectId', 'title');

  const load = React.useCallback(async () => {
    const res = await fetch('/api/homework', { headers });
    if (res.ok) setList(await res.json());
  }, [token]);
  React.useEffect(() => { load(); }, [load]);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      let attachmentId = null;
      if (file) {
        attachmentId = await uploadFile(file, token, 'homework');
      }
      const res = await fetch('/api/homework', { method: 'POST', headers, body: JSON.stringify({ ...form, attachmentId }) });
      if (res.ok) { setForm({ classroomId: '', subjectId: '', title: '', description: '', dueDate: '' }); setFile(null); load(); }
      else { const d = await res.json(); alert(d.message || t('teacher.homework.error')); }
    } finally { setBusy(false); }
  };
  const del = async (id) => { await fetch(`/api/homework/${id}`, { method: 'DELETE', headers }); load(); };

  return (
    <>
      <PageTitle title={t('teacher.tabs.homework')} />
      <div className="nv-grid-2">
        <Card title={t('teacher.homework.assign')}>
          <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <select className="nv-input" value={form.classroomId} onChange={e => setForm(p => ({ ...p, classroomId: e.target.value }))} required>
              <option value="">{t('teacher.homework.selectClass')}</option>
              {classrooms.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
            </select>
            <select className="nv-input" value={form.subjectId} onChange={e => setForm(p => ({ ...p, subjectId: e.target.value }))}>
              <option value="">{t('teacher.homework.selectSubject')}</option>
              {subjects.map(s => <option key={s._id} value={s._id}>{s.name}</option>)}
            </select>
            <input className="nv-input" placeholder={t('teacher.homework.title')} value={form.title} onChange={e => setForm(p => ({ ...p, title: e.target.value }))} required />
            <textarea className="nv-input" style={{ minHeight: 70, resize: 'vertical' }} placeholder={t('teacher.homework.description')} value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} />
            <input className="nv-input" type="date" value={form.dueDate} onChange={e => setForm(p => ({ ...p, dueDate: e.target.value }))} />
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--nv-text-muted)', cursor: 'pointer', fontWeight: 600, minHeight: 44 }}>
              <Paperclip size={16} color="var(--nv-primary)" />
              <span>{file ? file.name : t('common.attachFile')}</span>
              <input type="file" onChange={e => setFile(e.target.files?.[0] || null)} style={{ display: 'none' }} />
            </label>
            <button type="submit" className="nv-btn nv-btn--primary" disabled={busy}>
              <Send size={15} /> {t('teacher.homework.submit')}
            </button>
          </form>
        </Card>

        <Card title={t('teacher.homework.myHomework')}>
          {list.length === 0 ? (
            <p style={{ color: 'var(--nv-text-faint)', fontSize: 13.5, fontWeight: 600 }}>{t('teacher.homework.none')}</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {list.map(h => (
                <div key={h._id} className="nv-listrow" style={{ justifyContent: 'space-between' }}>
                  <div style={{ minWidth: 0 }}>
                    <strong style={{ fontSize: 13.5, color: 'var(--nv-text)' }}>{h.title}</strong>
                    <div style={{ fontSize: 12, color: 'var(--nv-text-faint)', fontWeight: 600 }}>
                      {h.classroomId?.name} · {t('teacher.homework.due')} {h.dueDate ? new Date(h.dueDate).toLocaleDateString() : '—'}
                    </div>
                    {h.attachmentId && (
                      <button type="button" onClick={() => downloadAttachment(h.attachmentId._id, h.attachmentId.originalName, token)} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 4, background: 'none', border: 'none', color: 'var(--nv-primary)', cursor: 'pointer', fontSize: 12, fontFamily: 'inherit', fontWeight: 700, padding: 0 }}>
                        <Download size={13} /> {h.attachmentId.originalName || t('common.download')}
                      </button>
                    )}
                  </div>
                  <button onClick={() => del(h._id)} className="nv-iconbtn" style={{ width: 36, height: 36, color: '#dc2626' }} title="✕">
                    <XCircle size={16} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </>
  );
};

/* ========================
   Teacher messaging — connects to admins + parents of the teacher's students
   ======================== */
const MessagesPanel = ({ token, t }) => {
  const [contacts, setContacts] = useState([]);
  const [active, setActive] = useState(null);
  const [thread, setThread] = useState([]);
  const [text, setText] = useState('');
  const [search, setSearch] = useState('');
  const [file, setFile] = useState(null);
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

  useEffect(() => {
    fetch('/api/messages/contacts', { headers }).then(r => r.ok ? r.json() : []).then(setContacts).catch(() => {});
  }, []);

  const open = async (c) => {
    setActive(c);
    const r = await fetch(`/api/messages/${c.id}`, { headers });
    if (r.ok) setThread(await r.json());
  };
  const send = async (e) => {
    e.preventDefault();
    if ((!text.trim() && !file) || !active) return;
    let attachmentId = null;
    if (file) attachmentId = await uploadFile(file, token, 'message');
    const r = await fetch('/api/messages', { method: 'POST', headers, body: JSON.stringify({ toId: active.id, body: text, attachmentId }) });
    if (r.ok) { setText(''); setFile(null); open(active); }
  };

  return (
    <>
      <PageTitle title={t('teacher.messages.title')} />
      <Card style={{ display: 'flex', gap: 16, minHeight: 380 }} bodyStyle={{ display: 'flex', gap: 16, width: '100%', flexWrap: 'wrap' }}>
        <div style={{ flex: '0 0 220px', minWidth: 180, borderInlineEnd: '1px solid var(--nv-border)', paddingInlineEnd: 12, overflowY: 'auto', maxHeight: 440 }}>
          <input type="text" className="nv-input" value={search} onChange={e => setSearch(e.target.value)} placeholder={`🔍 ${t('common.searchName')}`} style={{ marginBottom: 8, fontSize: 13 }} />
          {contacts.length === 0 && <p style={{ color: 'var(--nv-text-faint)', fontSize: 13 }}>{t('common.noContacts')}</p>}
          {contacts.filter(c => c.name.toLowerCase().includes(search.toLowerCase())).map(c => (
            <button key={c.id} onClick={() => open(c)} className="nv-listrow" style={{
              width: '100%', marginBottom: 6, cursor: 'pointer', fontFamily: 'inherit', textAlign: 'start', minHeight: 44,
              ...(active?.id === c.id ? { background: 'var(--nv-surface-3)', borderColor: 'var(--nv-light)' } : {}),
            }}>
              <div style={{ minWidth: 0 }}>
                <strong style={{ display: 'block', fontSize: 13, color: 'var(--nv-text)' }}>{c.name}</strong>
                <small style={{ color: 'var(--nv-text-faint)', fontWeight: 600 }}>{c.role}</small>
              </div>
            </button>
          ))}
        </div>
        <div style={{ flex: 1, minWidth: 240, display: 'flex', flexDirection: 'column' }}>
          {!active ? (
            <p style={{ color: 'var(--nv-text-faint)', margin: 'auto', fontWeight: 600 }}>{t('common.selectContact')}</p>
          ) : (
            <>
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6, overflowY: 'auto', maxHeight: 340, padding: '6px 0' }}>
                {thread.map(m => (
                  <div key={m._id} style={{
                    maxWidth: '75%', padding: '8px 12px', borderRadius: 12, fontSize: 13.5, fontWeight: 500,
                    alignSelf: m.mine ? 'flex-end' : 'flex-start',
                    background: m.mine ? 'var(--nv-primary)' : 'var(--nv-surface-3)', color: m.mine ? '#fff' : 'var(--nv-text)'
                  }}>
                    {m.body}
                    {m.attachmentId && (
                      <button type="button" onClick={() => downloadAttachment(m.attachmentId._id, m.attachmentId.originalName, token)} style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 4, background: 'none', border: 'none', color: m.mine ? '#fff' : 'var(--nv-primary)', textDecoration: 'underline', cursor: 'pointer', fontSize: 12, fontFamily: 'inherit', padding: 0 }}>
                        <Download size={13} /> {m.attachmentId.originalName || t('common.download')}
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <form onSubmit={send} style={{ display: 'flex', gap: 8, marginTop: 8, alignItems: 'center' }}>
                <label title={t('common.attachFile')} style={{ display: 'flex', cursor: 'pointer', color: file ? 'var(--nv-primary)' : 'var(--nv-text-faint)', padding: 10 }}>
                  <Paperclip size={18} />
                  <input type="file" onChange={e => setFile(e.target.files?.[0] || null)} style={{ display: 'none' }} />
                </label>
                <input value={text} onChange={e => setText(e.target.value)} placeholder={t('common.typeMessage')} className="nv-input" style={{ flex: 1 }} />
                <button type="submit" className="nv-btn nv-btn--primary"><Send size={16} /></button>
              </form>
              {file && <small style={{ color: 'var(--nv-text-muted)', marginTop: 4 }}>{file.name}</small>}
            </>
          )}
        </div>
      </Card>
    </>
  );
};

export default TeacherDashboard;
