import React, { useState } from 'react';
import { Calendar, Clock, BookOpen } from 'lucide-react';
import { Card, Badge } from '../core';

const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const ScheduleView = ({ schedule }) => {
  const [selectedDay, setSelectedDay] = useState(new Date().getDay());

  // Group schedule by day
  const scheduleByDay = {};
  dayNames.forEach((_, idx) => { scheduleByDay[idx] = []; });
  schedule.forEach(s => {
    const day = s.dayOfWeek !== undefined ? s.dayOfWeek : 0;
    if (!scheduleByDay[day]) scheduleByDay[day] = [];
    scheduleByDay[day].push(s);
  });

  // Days that have classes
  const activeDays = Object.keys(scheduleByDay).filter(d => scheduleByDay[d].length > 0).map(Number);
  const todaySchedule = scheduleByDay[selectedDay] || [];

  return (
    <Card
      title={
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <Calendar size={18} color="var(--nv-primary)" /> {dayNames[selectedDay]}
        </span>
      }
      action={<Badge tone="purple">{todaySchedule.length}</Badge>}
    >
      {/* Day Selector */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 16, overflowX: 'auto', paddingBottom: 4 }}>
        {dayNames.map((name, idx) => (
          <button
            key={idx}
            onClick={() => setSelectedDay(idx)}
            className={`nv-nav-item ${selectedDay === idx ? 'active' : ''}`}
            style={{
              width: 'auto', minWidth: 62, justifyContent: 'center', flex: 'none',
              opacity: activeDays.includes(idx) || selectedDay === idx ? 1 : 0.45,
            }}
          >
            {name.slice(0, 3)}
          </button>
        ))}
      </div>

      {/* Schedule Items */}
      {todaySchedule.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: 'var(--nv-text-faint)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
          <Calendar size={38} style={{ opacity: .4 }} />
          <p style={{ margin: 0, fontWeight: 600 }}>No classes on {dayNames[selectedDay]}</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {todaySchedule.map((item, idx) => (
            <div key={item._id || idx} className="nv-listrow" style={{ gap: 14 }}>
              <div style={{
                display: 'flex', alignItems: 'center', gap: 6, flex: 'none',
                background: 'var(--nv-grad-brand)', color: '#fff', fontWeight: 700, fontSize: 12,
                padding: '9px 12px', borderRadius: 10, whiteSpace: 'nowrap',
              }}>
                <Clock size={13} />
                {item.startTime || '--:--'} – {item.endTime || '--:--'}
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 700, color: 'var(--nv-text)' }}>
                  <BookOpen size={15} color="var(--nv-primary)" />
                  {item.subjectId?.title || 'Unknown Subject'}
                </div>
                <div style={{ fontSize: 12, color: 'var(--nv-text-faint)', fontWeight: 600, marginTop: 2 }}>
                  {item.classroomId?.name || 'Unknown Classroom'}{item.room ? ` · ${item.room}` : ''}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
};

export default ScheduleView;
