import React, { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { isKidsGrade } from '../../constants/kids';

// Frontend half of the Kids grade gate. The backend (requireKidsEligible)
// is the real security boundary — this just keeps non-eligible users from
// landing on a broken Kids screen and bounces them back to /dashboard.
const KidsRouteGuard = ({ children }) => {
    const { user, loading: authLoading } = useAuth();
    const [status, setStatus] = useState('checking'); // checking | ok | denied

    useEffect(() => {
        if (authLoading) return;
        if (!user || user.role !== 'student') {
            setStatus('denied');
            return;
        }
        const headers = { Authorization: `Bearer ${user.token}` };
        fetch('/api/student/classroom', { headers })
            .then(r => (r.ok ? r.json() : null))
            .then(classroom => setStatus(classroom && isKidsGrade(classroom.gradeLevel) ? 'ok' : 'denied'))
            .catch(() => setStatus('denied'));
    }, [user, authLoading]);

    if (authLoading || status === 'checking') {
        return (
            <div className="nk-scope" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
                <p>Loading…</p>
            </div>
        );
    }

    if (status === 'denied') {
        return <Navigate to="/dashboard" replace />;
    }

    return children;
};

export default KidsRouteGuard;
