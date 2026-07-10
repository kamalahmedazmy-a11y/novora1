import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import * as XLSX from 'xlsx';
import { useAuth } from '../../context/AuthContext';
import { useLocale } from '../../context/LocaleContext';
import { useSchool } from '../../context/SchoolContext';
import LanguageToggle from '../../components/common/LanguageToggle';
import {
    School, Upload, Users, GraduationCap, CheckCircle2, ArrowRight, ArrowLeft, UserPlus, Loader2,
} from 'lucide-react';

// Phase 4.3 — School onboarding wizard. Lets a school_admin configure a new
// school fast: profile + active academic year, bulk-import students, add/import
// teachers, then land in the dashboard.
const STEPS = ['profile', 'students', 'teachers', 'done'];

// Normalize spreadsheet header keys to the exact keys the import API expects.
const parseSheet = (arrayBuffer) => {
    const wb = XLSX.read(arrayBuffer, { type: 'array' });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
    const keyMap = {
        name: 'name', email: 'email',
        classname: 'className', class: 'className',
        childemail: 'childEmail', child: 'childEmail',
    };
    return rows.map((r) => {
        const o = {};
        for (const [k, v] of Object.entries(r)) {
            const key = keyMap[String(k).trim().toLowerCase().replace(/\s+/g, '')] || String(k).trim();
            o[key] = typeof v === 'string' ? v.trim() : v;
        }
        return o;
    });
};

const OnboardingWizard = () => {
    const { user } = useAuth();
    const { t } = useLocale();
    const { school } = useSchool();
    const navigate = useNavigate();

    const [step, setStep] = useState(0);
    const [busy, setBusy] = useState(false);

    // Step 1 — profile
    const [profile, setProfile] = useState({ name: '', logoUrl: '', academicYearLabel: '' });

    // Step 2 — students
    const [studentRows, setStudentRows] = useState([]);
    const [studentResult, setStudentResult] = useState(null);

    // Step 3 — teachers (import or single add)
    const [teacherRows, setTeacherRows] = useState([]);
    const [teacherResult, setTeacherResult] = useState(null);
    const [teacherForm, setTeacherForm] = useState({ name: '', email: '' });

    const authJson = { 'Content-Type': 'application/json', Authorization: `Bearer ${user.token}` };

    // Prefill profile from the loaded school.
    useEffect(() => {
        if (school) {
            setProfile((p) => ({
                name: p.name || school.name || '',
                logoUrl: p.logoUrl || school.settings?.logoUrl || '',
                academicYearLabel: p.academicYearLabel || school.settings?.academicYearLabel || '',
            }));
        }
    }, [school]);

    const goNext = () => setStep((s) => Math.min(s + 1, STEPS.length - 1));
    const goBack = () => setStep((s) => Math.max(s - 1, 0));

    // ---- Step 1: save profile + ensure an active academic year exists ----
    const saveProfile = async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
            const res = await fetch('/api/school/settings', {
                method: 'PATCH', headers: authJson,
                body: JSON.stringify({
                    name: profile.name,
                    logoUrl: profile.logoUrl,
                    academicYearLabel: profile.academicYearLabel,
                }),
            });
            if (!res.ok) { const d = await res.json().catch(() => ({})); alert(d.message || t('onboarding.err')); return; }

            // Create the active academic year if none exists yet.
            const yrRes = await fetch('/api/school/academic-years', { headers: { Authorization: `Bearer ${user.token}` } });
            const years = yrRes.ok ? await yrRes.json() : [];
            const hasActive = Array.isArray(years) && years.some((y) => y.isActive);
            if (!hasActive) {
                const label = profile.academicYearLabel || `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`;
                const start = new Date();
                const end = new Date(start.getFullYear() + 1, start.getMonth(), start.getDate());
                await fetch('/api/school/academic-years', {
                    method: 'POST', headers: authJson,
                    body: JSON.stringify({
                        name: label,
                        startDate: start.toISOString().slice(0, 10),
                        endDate: end.toISOString().slice(0, 10),
                        isActive: true,
                    }),
                });
            }
            goNext();
        } catch {
            alert(t('onboarding.err'));
        } finally {
            setBusy(false);
        }
    };

    // ---- File handlers ----
    const onStudentFile = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setStudentResult(null);
        const reader = new FileReader();
        reader.onload = (ev) => {
            try { setStudentRows(parseSheet(ev.target.result)); }
            catch { alert(t('onboarding.readFail')); }
        };
        reader.readAsArrayBuffer(file);
    };
    const onTeacherFile = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setTeacherResult(null);
        const reader = new FileReader();
        reader.onload = (ev) => {
            try { setTeacherRows(parseSheet(ev.target.result)); }
            catch { alert(t('onboarding.readFail')); }
        };
        reader.readAsArrayBuffer(file);
    };

    // ---- Step 2: import students ----
    const importStudents = async () => {
        if (!studentRows.length) return;
        setBusy(true);
        try {
            const res = await fetch('/api/import/users', {
                method: 'POST', headers: authJson,
                body: JSON.stringify({ role: 'student', rows: studentRows }),
            });
            const d = await res.json();
            if (res.ok) { setStudentResult(d); setStudentRows([]); }
            else alert(d.message || t('onboarding.err'));
        } catch { alert(t('onboarding.err')); }
        finally { setBusy(false); }
    };

    // ---- Step 3: import teachers OR add one ----
    const importTeachers = async () => {
        if (!teacherRows.length) return;
        setBusy(true);
        try {
            const res = await fetch('/api/import/users', {
                method: 'POST', headers: authJson,
                body: JSON.stringify({ role: 'teacher', rows: teacherRows }),
            });
            const d = await res.json();
            if (res.ok) { setTeacherResult(d); setTeacherRows([]); }
            else alert(d.message || t('onboarding.err'));
        } catch { alert(t('onboarding.err')); }
        finally { setBusy(false); }
    };
    const addTeacher = async (e) => {
        e.preventDefault();
        if (!teacherForm.name || !teacherForm.email) return;
        setBusy(true);
        try {
            const res = await fetch('/api/school/users', {
                method: 'POST', headers: authJson,
                body: JSON.stringify({ ...teacherForm, role: 'teacher', password: 'Welcome123!' }),
            });
            if (res.ok) {
                setTeacherForm({ name: '', email: '' });
                setTeacherResult((r) => ({ created: (r?.created || 0) + 1, skipped: r?.skipped || 0, errors: r?.errors || [] }));
            } else { const d = await res.json().catch(() => ({})); alert(d.message || t('onboarding.err')); }
        } catch { alert(t('onboarding.err')); }
        finally { setBusy(false); }
    };

    const StepPill = ({ i, icon, label }) => (
        <div className={`ob-step ${i === step ? 'active' : ''} ${i < step ? 'done' : ''}`}>
            <div className="ob-step-dot">{i < step ? <CheckCircle2 size={16} /> : React.createElement(icon, { size: 16 })}</div>
            <span>{label}</span>
        </div>
    );

    return (
        <div className="ob-container">
            <header className="ob-header">
                <div className="ob-brand">
                    <img src="/novora-logo.png" alt="Novora" className="ob-logo" />
                    <span>{t('onboarding.title')}</span>
                </div>
                <div className="ob-header-right">
                    <LanguageToggle />
                    <button className="ob-skip" onClick={() => navigate('/school')}>{t('onboarding.skip')}</button>
                </div>
            </header>

            <div className="ob-steps">
                <StepPill i={0} icon={School} label={t('onboarding.step.profile')} />
                <StepPill i={1} icon={GraduationCap} label={t('onboarding.step.students')} />
                <StepPill i={2} icon={Users} label={t('onboarding.step.teachers')} />
                <StepPill i={3} icon={CheckCircle2} label={t('onboarding.step.done')} />
            </div>

            <main className="ob-card">
                {/* STEP 1 — PROFILE */}
                {step === 0 && (
                    <form onSubmit={saveProfile} className="ob-form">
                        <h2><School size={22} /> {t('onboarding.profile.title')}</h2>
                        <p className="ob-sub">{t('onboarding.profile.sub')}</p>
                        <label>{t('onboarding.profile.name')}</label>
                        <input type="text" required value={profile.name}
                            onChange={(e) => setProfile((p) => ({ ...p, name: e.target.value }))} />
                        <label>{t('onboarding.profile.logo')}</label>
                        <input type="url" placeholder="https://…" value={profile.logoUrl}
                            onChange={(e) => setProfile((p) => ({ ...p, logoUrl: e.target.value }))} />
                        <label>{t('onboarding.profile.year')}</label>
                        <input type="text" placeholder="2025-2026" value={profile.academicYearLabel}
                            onChange={(e) => setProfile((p) => ({ ...p, academicYearLabel: e.target.value }))} />
                        <div className="ob-actions">
                            <span />
                            <button type="submit" className="ob-btn primary" disabled={busy}>
                                {busy ? <Loader2 size={16} className="spin" /> : <ArrowRight size={16} />} {t('onboarding.next')}
                            </button>
                        </div>
                    </form>
                )}

                {/* STEP 2 — STUDENTS */}
                {step === 1 && (
                    <div className="ob-form">
                        <h2><GraduationCap size={22} /> {t('onboarding.students.title')}</h2>
                        <p className="ob-sub">{t('onboarding.students.sub')}</p>
                        <label className="ob-file">
                            <Upload size={18} /> {t('onboarding.chooseFile')}
                            <input type="file" accept=".xlsx,.xls,.csv" style={{ display: 'none' }} onChange={onStudentFile} />
                        </label>

                        {studentRows.length > 0 && (
                            <div className="ob-preview">
                                <div className="ob-preview-head">{studentRows.length} {t('onboarding.rowsDetected')}</div>
                                <table>
                                    <thead><tr><th>{t('onboarding.name')}</th><th>{t('onboarding.email')}</th><th>{t('onboarding.class')}</th></tr></thead>
                                    <tbody>
                                        {studentRows.slice(0, 5).map((r, i) => (
                                            <tr key={i}><td>{r.name}</td><td>{r.email}</td><td>{r.className || '—'}</td></tr>
                                        ))}
                                    </tbody>
                                </table>
                                <button className="ob-btn primary" onClick={importStudents} disabled={busy}>
                                    {busy ? <Loader2 size={16} className="spin" /> : <UserPlus size={16} />} {t('onboarding.import')}
                                </button>
                            </div>
                        )}

                        {studentResult && (
                            <div className="ob-result">
                                <strong>{studentResult.created}</strong> {t('onboarding.created')} · <strong>{studentResult.skipped}</strong> {t('onboarding.skipped')} · <strong>{studentResult.errors?.length || 0}</strong> {t('onboarding.issues')}
                            </div>
                        )}
                        <p className="ob-hint">{t('onboarding.students.hint')}</p>

                        <div className="ob-actions">
                            <button className="ob-btn ghost" onClick={goBack}><ArrowLeft size={16} /> {t('onboarding.back')}</button>
                            <button className="ob-btn primary" onClick={goNext}>{t('onboarding.next')} <ArrowRight size={16} /></button>
                        </div>
                    </div>
                )}

                {/* STEP 3 — TEACHERS */}
                {step === 2 && (
                    <div className="ob-form">
                        <h2><Users size={22} /> {t('onboarding.teachers.title')}</h2>
                        <p className="ob-sub">{t('onboarding.teachers.sub')}</p>

                        <form onSubmit={addTeacher} className="ob-inline">
                            <input type="text" placeholder={t('onboarding.name')} value={teacherForm.name}
                                onChange={(e) => setTeacherForm((p) => ({ ...p, name: e.target.value }))} />
                            <input type="email" placeholder={t('onboarding.email')} value={teacherForm.email}
                                onChange={(e) => setTeacherForm((p) => ({ ...p, email: e.target.value }))} />
                            <button type="submit" className="ob-btn primary" disabled={busy}><UserPlus size={16} /> {t('onboarding.add')}</button>
                        </form>

                        <div className="ob-or">{t('onboarding.or')}</div>

                        <label className="ob-file">
                            <Upload size={18} /> {t('onboarding.chooseFile')}
                            <input type="file" accept=".xlsx,.xls,.csv" style={{ display: 'none' }} onChange={onTeacherFile} />
                        </label>
                        {teacherRows.length > 0 && (
                            <div className="ob-preview">
                                <div className="ob-preview-head">{teacherRows.length} {t('onboarding.rowsDetected')}</div>
                                <button className="ob-btn primary" onClick={importTeachers} disabled={busy}>
                                    {busy ? <Loader2 size={16} className="spin" /> : <UserPlus size={16} />} {t('onboarding.import')}
                                </button>
                            </div>
                        )}
                        {teacherResult && (
                            <div className="ob-result">
                                <strong>{teacherResult.created}</strong> {t('onboarding.created')} · <strong>{teacherResult.skipped || 0}</strong> {t('onboarding.skipped')}
                            </div>
                        )}

                        <div className="ob-actions">
                            <button className="ob-btn ghost" onClick={goBack}><ArrowLeft size={16} /> {t('onboarding.back')}</button>
                            <button className="ob-btn primary" onClick={goNext}>{t('onboarding.next')} <ArrowRight size={16} /></button>
                        </div>
                    </div>
                )}

                {/* STEP 4 — DONE */}
                {step === 3 && (
                    <div className="ob-form ob-done">
                        <CheckCircle2 size={56} className="ob-done-icon" />
                        <h2>{t('onboarding.done.title')}</h2>
                        <p className="ob-sub">{t('onboarding.done.sub')}</p>
                        <button className="ob-btn primary big" onClick={() => navigate('/school')}>
                            {t('onboarding.done.cta')} <ArrowRight size={18} />
                        </button>
                    </div>
                )}
            </main>

            <style>{`
                .ob-container { min-height: 100vh; background: var(--nv-canvas, #eeecf4); color: var(--nv-text, #2a1f38); font-family: var(--nv-font, system-ui); padding-bottom: 3rem; }
                .ob-header { display: flex; justify-content: space-between; align-items: center; padding: 1rem 2rem; border-bottom: 1px solid var(--nv-border-2, #e5e7eb); background: var(--nv-surface, #fff); }
                .ob-brand { display: flex; align-items: center; gap: 0.75rem; font-weight: 800; }
                .ob-logo { height: 26px; }
                .ob-header-right { display: flex; align-items: center; gap: 1rem; }
                .ob-skip { background: transparent; border: none; color: var(--nv-muted, #64748b); cursor: pointer; font-weight: 600; }
                .ob-steps { display: flex; justify-content: center; gap: 1rem; padding: 1.75rem 1rem; flex-wrap: wrap; }
                .ob-step { display: flex; align-items: center; gap: 0.5rem; color: var(--nv-muted, #94a3b8); font-weight: 600; font-size: 0.9rem; opacity: 0.7; }
                .ob-step.active { color: var(--nv-primary, #663399); opacity: 1; }
                .ob-step.done { color: var(--nv-primary, #663399); opacity: 1; }
                .ob-step-dot { width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; background: var(--nv-chip, #f1f0f7); color: inherit; }
                .ob-step.active .ob-step-dot, .ob-step.done .ob-step-dot { background: var(--nv-primary, #663399); color: #fff; }
                .ob-card { max-width: 640px; margin: 0 auto; background: var(--nv-surface, #fff); border: 1px solid var(--nv-border-2, #e5e7eb); border-radius: 16px; padding: 2rem; box-shadow: 0 8px 30px rgba(0,0,0,0.06); }
                .ob-form { display: flex; flex-direction: column; gap: 0.65rem; }
                .ob-form h2 { display: flex; align-items: center; gap: 0.5rem; font-size: 1.3rem; margin: 0 0 0.25rem; }
                .ob-sub { color: var(--nv-muted, #64748b); margin: 0 0 0.75rem; font-size: 0.92rem; }
                .ob-form label { font-weight: 600; font-size: 0.85rem; }
                .ob-form input { padding: 0.65rem 0.8rem; border: 1px solid var(--nv-border, #d1d5db); border-radius: 9px; background: var(--nv-bg-input, #fff); color: inherit; font-size: 0.95rem; }
                .ob-file { display: inline-flex; align-items: center; gap: 0.5rem; padding: 0.9rem 1rem; border: 2px dashed var(--nv-border, #d1d5db); border-radius: 11px; cursor: pointer; font-weight: 600; color: var(--nv-primary, #663399); justify-content: center; }
                .ob-inline { display: flex; gap: 0.5rem; flex-wrap: wrap; }
                .ob-inline input { flex: 1; min-width: 140px; }
                .ob-or { text-align: center; color: var(--nv-muted, #94a3b8); font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.05em; margin: 0.5rem 0; }
                .ob-preview { margin-top: 0.75rem; border: 1px solid var(--nv-border-2, #e5e7eb); border-radius: 11px; padding: 0.85rem; }
                .ob-preview-head { font-weight: 700; margin-bottom: 0.5rem; }
                .ob-preview table { width: 100%; border-collapse: collapse; font-size: 0.85rem; margin-bottom: 0.75rem; }
                .ob-preview th, .ob-preview td { text-align: start; padding: 0.35rem 0.5rem; border-bottom: 1px solid var(--nv-border-2, #f1f0f7); }
                .ob-result { margin-top: 0.75rem; padding: 0.75rem; border-radius: 9px; background: var(--nv-chip, #f1f0f7); font-size: 0.9rem; }
                .ob-hint { font-size: 0.8rem; color: var(--nv-muted, #94a3b8); margin: 0.5rem 0 0; }
                .ob-actions { display: flex; justify-content: space-between; align-items: center; margin-top: 1.5rem; }
                .ob-btn { display: inline-flex; align-items: center; gap: 0.5rem; padding: 0.65rem 1.15rem; border-radius: 10px; font-weight: 700; cursor: pointer; border: 1px solid transparent; font-size: 0.92rem; }
                .ob-btn.primary { background: var(--nv-primary, #663399); color: #fff; }
                .ob-btn.primary:hover { background: var(--nv-primary-hover, #56297f); }
                .ob-btn.ghost { background: transparent; border-color: var(--nv-border, #d1d5db); color: var(--nv-soft, #475569); }
                .ob-btn.big { padding: 0.85rem 1.6rem; font-size: 1rem; margin: 0.5rem auto 0; }
                .ob-btn:disabled { opacity: 0.6; cursor: not-allowed; }
                .ob-done { align-items: center; text-align: center; }
                .ob-done-icon { color: var(--nv-primary, #663399); }
                .spin { animation: ob-spin 1s linear infinite; }
                @keyframes ob-spin { to { transform: rotate(360deg); } }

                @media (max-width: 600px) {
                    .ob-header { padding: 0.85rem 1rem; }
                    .ob-card { padding: 1.25rem; margin: 0 1rem; }
                    .ob-btn, .ob-form input { min-height: 44px; }
                    .ob-actions { flex-wrap: wrap; gap: 0.75rem; }
                }
            `}</style>
        </div>
    );
};

export default OnboardingWizard;
