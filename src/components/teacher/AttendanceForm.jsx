import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Check, ClipboardList, ShieldAlert } from 'lucide-react';
import { Card, Badge, PersonCell, PageTitle } from '../core';

const STATUSES = ['present', 'absent', 'late', 'excused'];
const STATUS_TONE = { present: 'success', absent: 'danger', late: 'warn', excused: 'info' };
const STATUS_SOLID = { present: '#16a34a', absent: '#dc2626', late: '#d97706', excused: '#2563eb' };

// Reference anatomy: attendance checklist — one row per student (avatar +
// name + status pills), "mark all present", date picker, save button.
const AttendanceForm = ({ classrooms = [], token }) => {
    const { user } = useAuth();
    const authToken = token || user?.token;
    const [classroomId, setClassroomId] = useState(classrooms[0]?._id || '');
    const [students, setStudents] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [saved, setSaved] = useState(false);
    const [attendanceDate, setAttendanceDate] = useState(new Date().toISOString().split('T')[0]);
    const [statuses, setStatuses] = useState({}); // studentId -> status

    useEffect(() => {
        if (!classroomId && classrooms[0]?._id) setClassroomId(classrooms[0]._id);
    }, [classrooms]);

    useEffect(() => {
        if (classroomId) fetchStudents();
    }, [classroomId]);

    const fetchStudents = async () => {
        setLoading(true);
        setSaved(false);
        try {
            const res = await fetch(`/api/teacher/classrooms/${classroomId}/students`, {
                headers: { Authorization: `Bearer ${authToken}` }
            });
            const data = await res.json();
            if (res.ok) {
                setStudents(data);
                const initialStatuses = {};
                data.forEach(s => { initialStatuses[s._id] = 'present'; });
                setStatuses(initialStatuses);
                setError(null);
            } else {
                setError(data.message || 'Failed to load students');
            }
        } catch (err) {
            setError('Error loading students');
        } finally {
            setLoading(false);
        }
    };

    const handleStatusChange = (studentId, status) => {
        setSaved(false);
        setStatuses(prev => ({ ...prev, [studentId]: status }));
    };

    const markAllPresent = () => {
        setSaved(false);
        setStatuses(Object.fromEntries(students.map(s => [s._id, 'present'])));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const records = Object.entries(statuses).map(([studentId, status]) => ({ studentId, status }));

        try {
            const res = await fetch('/api/teacher/attendance', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
                body: JSON.stringify({ classroomId, date: attendanceDate, records })
            });

            if (res.ok) {
                setSaved(true);
            } else {
                const data = await res.json();
                alert(data.message || 'Error submitting attendance');
            }
        } catch (err) {
            alert('Failed to submit attendance');
        }
    };

    const presentCount = Object.values(statuses).filter(s => s === 'present').length;

    return (
        <>
            <PageTitle title={
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                    <ClipboardList size={22} color="var(--nv-primary)" /> Attendance
                </span>
            } />

            <Card
                title={<span><b style={{ color: 'var(--nv-primary)' }}>{presentCount}</b><span style={{ color: 'var(--nv-text-soft)', fontWeight: 600 }}> / {students.length} present</span></span>}
                action={
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <select className="nv-input" style={{ width: 'auto', padding: '8px 10px' }} value={classroomId} onChange={e => setClassroomId(e.target.value)}>
                            {classrooms.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
                        </select>
                        <input type="date" className="nv-input" style={{ width: 'auto', padding: '8px 10px' }} value={attendanceDate} onChange={(e) => setAttendanceDate(e.target.value)} />
                        <button type="button" className="nv-btn nv-btn--soft" onClick={markAllPresent}>Mark all</button>
                    </div>
                }
            >
                {loading ? (
                    <p style={{ color: 'var(--nv-text-soft)', fontWeight: 600 }}>Loading students…</p>
                ) : error ? (
                    <p style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#dc2626', fontWeight: 600 }}><ShieldAlert size={16} /> {error}</p>
                ) : students.length === 0 ? (
                    <p style={{ color: 'var(--nv-text-faint)', fontWeight: 600 }}>No active students enrolled in this class.</p>
                ) : (
                    <form onSubmit={handleSubmit}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginBottom: 16 }}>
                            {students.map((student) => (
                                <div key={student._id} className="nv-listrow" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
                                    <PersonCell name={student.name} sub={student.email} />
                                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                                        {STATUSES.map((status) => {
                                            const checked = statuses[student._id] === status;
                                            return (
                                                <label key={status} style={{ cursor: 'pointer' }}>
                                                    <input
                                                        type="radio"
                                                        name={`status-${student._id}`}
                                                        value={status}
                                                        checked={checked}
                                                        onChange={() => handleStatusChange(student._id, status)}
                                                        style={{ display: 'none' }}
                                                    />
                                                    <Badge
                                                        tone={STATUS_TONE[status]}
                                                        style={checked ? { background: STATUS_SOLID[status], color: '#fff', minHeight: 28 } : { minHeight: 28, opacity: .75 }}
                                                    >
                                                        {status}
                                                    </Badge>
                                                </label>
                                            );
                                        })}
                                    </div>
                                </div>
                            ))}
                        </div>

                        <button type="submit" className="nv-btn nv-btn--primary" style={{ width: '100%' }}>
                            <Check size={16} /> Save Attendance
                        </button>

                        {saved && (
                            <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 8, padding: '9px 12px', borderRadius: 11, background: 'var(--nv-cream)', border: '1px solid #f0ecae' }}>
                                <Check size={15} color="#8a7a16" strokeWidth={2.4} />
                                <span style={{ fontSize: 12.5, fontWeight: 600, color: '#7a6c14' }}>Attendance saved for {attendanceDate}</span>
                            </div>
                        )}
                    </form>
                )}
            </Card>
        </>
    );
};

export default AttendanceForm;
