import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bus, MapPin, Users, CheckCircle, Clock, LogOut, User,
  AlertCircle, Navigation, Flag, Phone, Radio
} from 'lucide-react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { io } from 'socket.io-client';
import { useAuth } from '../../context/AuthContext';
import { useLocale } from '../../context/LocaleContext';
import { DashboardShell } from '../../components/core';

const BusSupervisorDashboard = () => {
  const { user, logout } = useAuth();
  const { t } = useLocale();
  const navigate = useNavigate();

  const [route, setRoute] = useState(null);
  const [bus, setBus] = useState(null);
  const [students, setStudents] = useState([]);
  const [dashboard, setDashboard] = useState(null);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const token = user?.token;
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

  const mapRef = useRef(null);
  const mapInstance = useRef(null);
  const markersLayer = useRef(null);

  // ---- Live location sharing (WebSocket)
  const [sharing, setSharing] = useState(false);
  const [lastFix, setLastFix] = useState(null);
  const [liveError, setLiveError] = useState('');
  const socketRef = useRef(null);
  const watchIdRef = useRef(null);

  useEffect(() => {
    if (!user || user.role !== 'bus_supervisor') {
      navigate('/auth');
      return;
    }
    loadAll();
  }, [user]);

  const loadAll = async () => {
    setLoading(true);
    try {
      await Promise.all([fetchRoute(), fetchStudents(), fetchDashboard()]);
    } catch (err) {
      console.error('Failed to load bus dashboard:', err);
      setError('Connection error loading the bus dashboard.');
    }
    setLoading(false);
  };

  const fetchRoute = async () => {
    try {
      const res = await fetch('/api/bus/my-route', { headers });
      if (res.ok) {
        const data = await res.json();
        setRoute(data.route || null);
        setBus(data.bus || null);
      }
    } catch (err) {
      console.error('Failed to fetch route:', err);
    }
  };

  const fetchStudents = async () => {
    try {
      const res = await fetch('/api/bus/students', { headers });
      if (res.ok) {
        const data = await res.json();
        setStudents(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Failed to fetch students:', err);
    }
  };

  const fetchDashboard = async () => {
    try {
      const res = await fetch('/api/bus/dashboard', { headers });
      if (res.ok) {
        setDashboard(await res.json());
      }
    } catch (err) {
      console.error('Failed to fetch dashboard:', err);
    }
  };

  const refresh = async () => {
    await Promise.all([fetchStudents(), fetchDashboard()]);
  };

  const onTheWay = async () => {
    try {
      const res = await fetch('/api/bus/on-the-way', { method: 'POST', headers });
      const d = await res.json();
      if (res.ok) {
        alert(`Notified ${d.notified ?? 0} parent(s)`);
        await refresh();
      } else {
        alert(d.message || 'Failed to notify parents');
      }
    } catch (err) {
      console.error(err);
      alert('Connection error');
    }
  };

  const arrived = async () => {
    try {
      const res = await fetch('/api/bus/arrived', { method: 'POST', headers });
      const d = await res.json();
      if (res.ok) {
        alert(`${d.arrived ?? 0} student(s) marked arrived`);
        await refresh();
      } else {
        alert(d.message || 'Failed to mark arrived');
      }
    } catch (err) {
      console.error(err);
      alert('Connection error');
    }
  };

  const pickup = async (studentId) => {
    try {
      const res = await fetch(`/api/bus/students/${studentId}/pickup`, { method: 'POST', headers });
      const d = await res.json();
      if (res.ok) {
        await refresh();
      } else {
        alert(d.message || 'Failed to mark pickup');
      }
    } catch (err) {
      console.error(err);
      alert('Connection error');
    }
  };

  const handleLogout = () => {
    stopSharing();
    logout();
    navigate('/auth');
  };

  // ---- Live location sharing over WebSocket
  // Connect the socket once we have a token; disconnect on unmount.
  useEffect(() => {
    if (!token) return;
    const socket = io('/', { auth: { token } });
    socketRef.current = socket;
    socket.on('bus:error', (e) => setLiveError(e?.message || 'Live tracking error'));
    return () => {
      stopSharing();
      socket.disconnect();
      socketRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const stopSharing = () => {
    if (watchIdRef.current != null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
    }
    watchIdRef.current = null;
    setSharing(false);
  };

  const startSharing = () => {
    setLiveError('');
    const routeId = route?.id;
    if (!routeId) { setLiveError(t('bus.live.noRoute')); return; }
    if (!navigator.geolocation) { setLiveError(t('bus.live.noGeo')); return; }
    if (!socketRef.current) { setLiveError(t('bus.live.notConnected')); return; }

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        setLastFix({ lat, lng, at: Date.now() });
        socketRef.current?.emit('bus:location', { routeId, lat, lng });
      },
      (err) => setLiveError(err?.message || t('bus.live.geoDenied')),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    );
    setSharing(true);
  };

  const toggleSharing = () => {
    if (sharing) stopSharing();
    else startSharing();
  };

  // ---- Init map once
  // Init the map once the container is actually in the DOM (after loading flips
  // to false). Depending on `loading` ensures this re-runs when the div mounts.
  useEffect(() => {
    if (loading || !mapRef.current || mapInstance.current) return;
    const map = L.map(mapRef.current).setView([29.97, 31.27], 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap'
    }).addTo(map);
    markersLayer.current = L.layerGroup().addTo(map);
    mapInstance.current = map;
    // size can be wrong if container animated in — recalc next tick
    setTimeout(() => { try { map.invalidateSize(); } catch (e) { /* ignore */ } }, 200);
  }, [loading]);

  // ---- Redraw markers whenever students change
  useEffect(() => {
    if (!mapInstance.current || !markersLayer.current) return;
    markersLayer.current.clearLayers();
    const pts = [];
    students.forEach(s => {
      if (s.homeLat == null || s.homeLng == null || s.willRide === false) return;
      const marker = L.circleMarker([s.homeLat, s.homeLng], {
        radius: 9, color: '#663399', fillColor: '#9370DB', fillOpacity: 0.9
      });
      marker.bindPopup(
        `<strong>${s.name || 'Student'}</strong><br/>Grade: ${s.grade ?? '—'}<br/>Stop #${s.stopOrder ?? '—'}`
      );
      marker.on('click', () => setSelected(s.studentId));
      marker.addTo(markersLayer.current);
      pts.push([s.homeLat, s.homeLng]);
    });
    if (pts.length > 0) {
      try { mapInstance.current.fitBounds(pts, { padding: [40, 40], maxZoom: 15 }); } catch (e) { /* ignore */ }
    }
  }, [students, loading]);

  if (loading) {
    return (
      <div style={styles.loadingContainer}>
        <div className="nv-spinner" />
        <p style={{ color: 'var(--nv-text-soft)', marginTop: '1rem', fontWeight: 600 }}>Loading bus dashboard...</p>
      </div>
    );
  }

  const sorted = [...students].sort((a, b) => (a.stopOrder ?? 0) - (b.stopOrder ?? 0));

  const statTiles = [
    { label: 'Registered', value: dashboard?.registered ?? 0, icon: Users },
    { label: 'Expected Today', value: dashboard?.expectedToday ?? 0, icon: Clock },
    { label: 'Picked Up', value: dashboard?.pickedUp ?? 0, icon: CheckCircle },
    { label: 'Remaining', value: dashboard?.remaining ?? 0, icon: MapPin },
    { label: 'Arrived', value: dashboard?.arrived ?? 0, icon: Flag },
  ];

  const statusStyle = (status) => {
    switch (status) {
      case 'picked_up': return { background: '#e7f6ed', color: '#16a34a' };
      case 'arrived': return { background: 'var(--nv-surface-3)', color: 'var(--nv-primary)' };
      case 'absent': return { background: '#fbe9e9', color: '#dc2626' };
      default: return { background: '#fdf0db', color: '#d97706' };
    }
  };

  const statusLabel = (status) => {
    switch (status) {
      case 'picked_up': return 'Picked up';
      case 'arrived': return 'Arrived';
      case 'absent': return 'Absent';
      default: return 'Expected';
    }
  };

  return (
    <DashboardShell
      nav={[{ id: 'route', label: route?.name || 'My Route', icon: <Bus size={18} /> }]}
      active="route"
      onNavigate={() => {}}
      roleLabel="Bus Supervisor"
      userName={user?.name}
      onLogout={handleLogout}
      sidebarFoot={bus && (
        <div style={{ fontSize: 12, color: 'var(--nv-text-soft)', lineHeight: 1.5, fontWeight: 600 }}>
          <b style={{ color: 'var(--nv-primary)' }}>{bus?.busNumber ? `Bus ${bus.busNumber}` : 'Bus'}</b>
          {bus?.plate ? <><br />Plate {bus.plate}</> : null}
          {bus?.capacity ? <><br />Capacity {bus.capacity}</> : null}
        </div>
      )}
    >
        {/* Sub-line: bus number + route */}
        <div style={styles.subLine} className="nv-card">
          <div style={styles.busIcon}><Bus size={26} /></div>
          <div>
            <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: 'var(--nv-text)' }}>
              {bus?.busNumber ? `Bus ${bus.busNumber}` : 'Bus'} <span style={{ color: 'var(--nv-text-disabled)' }}>·</span>{' '}
              <span style={{ color: 'var(--nv-primary)' }}>{route?.name || 'My Route'}</span>
            </h2>
            <p style={{ color: 'var(--nv-text-soft)', margin: '0.2rem 0 0', fontSize: 13, fontWeight: 500 }}>
              {bus?.plate ? `Plate ${bus.plate}` : ''}{bus?.capacity ? ` · Capacity ${bus.capacity}` : ''}
              {route?.notifyLeadMinutes != null ? ` · Notify ${route.notifyLeadMinutes} min ahead` : ''}
            </p>
          </div>
        </div>

        {error && (
          <div style={styles.errorBox}>
            <AlertCircle size={20} />
            <span>{error}</span>
          </div>
        )}

        {/* Stat cards (reference lavender anatomy) */}
        <div style={styles.statsRow}>
          {statTiles.map(tile => (
            <div key={tile.label} className="nv-stat" style={{ flex: 1, minWidth: 150 }}>
              <div className="nv-stat__icon"><tile.icon size={17} color="var(--nv-primary)" /></div>
              <div className="nv-stat__value">{tile.value}</div>
              <div className="nv-stat__label">{tile.label}</div>
            </div>
          ))}
        </div>

        {/* Action buttons */}
        <div style={styles.actionRow}>
          <button onClick={onTheWay} style={styles.actionBtnPrimary}>
            <Navigation size={18} /> 🚌 I'm on the way
          </button>
          <button onClick={arrived} style={styles.actionBtnSecondary}>
            <Flag size={18} /> 🏫 Arrived at School
          </button>
          <button
            onClick={toggleSharing}
            style={sharing ? styles.liveBtnOn : styles.liveBtnOff}
            title={t('bus.live.toggle')}
          >
            <Radio size={18} /> {sharing ? t('bus.live.stop') : t('bus.live.start')}
          </button>
        </div>

        {(sharing || liveError) && (
          <div style={sharing ? styles.liveBanner : styles.errorBox}>
            {sharing ? (
              <>
                <span style={styles.liveDot} />
                <span>
                  {t('bus.live.sharing')}
                  {lastFix && ` · ${lastFix.lat.toFixed(5)}, ${lastFix.lng.toFixed(5)}`}
                </span>
              </>
            ) : (
              <>
                <AlertCircle size={18} />
                <span>{liveError}</span>
              </>
            )}
          </div>
        )}

        {/* Map */}
        <div style={styles.reportCard} className="nv-card">
          <h3 style={styles.cardTitle}>
            <MapPin size={20} style={{ color: 'var(--brand-primary)' }} />
            Route Map
          </h3>
          <div ref={mapRef} style={{ height: 360, borderRadius: 14, overflow: 'hidden', border: '1px solid #f1f5f9' }} />
          <p style={{ color: '#94a3b8', fontSize: '0.8rem', marginTop: '0.6rem', marginBottom: 0 }}>
            Showing {students.filter(s => s.homeLat != null && s.homeLng != null && s.willRide !== false).length} riding student(s). Absent students are hidden.
          </p>
        </div>

        {/* Student list */}
        <div style={styles.reportCard} className="nv-card">
          <h3 style={styles.cardTitle}>
            <Users size={20} style={{ color: 'var(--brand-primary)' }} />
            Students (by stop order)
          </h3>
          {sorted.length === 0 ? (
            <div style={styles.emptyState}>
              <Users size={48} style={{ color: '#cbd5e1' }} />
              <p>No students assigned to this route yet.</p>
            </div>
          ) : (
            <div style={styles.historyList}>
              {sorted.map(s => {
                const isSelected = selected === s.studentId;
                return (
                  <div
                    key={s.studentId}
                    onClick={() => {
                      setSelected(s.studentId);
                      if (s.homeLat != null && s.homeLng != null && s.willRide !== false && mapInstance.current) {
                        mapInstance.current.setView([s.homeLat, s.homeLng], 15);
                      }
                    }}
                    style={{
                      ...styles.studentRow,
                      ...(isSelected ? styles.studentRowActive : {})
                    }}
                  >
                    <div style={styles.stopBadge}>{s.stopOrder ?? '–'}</div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <strong>{s.name || 'Student'}</strong>
                        {s.grade != null && <small style={{ color: '#94a3b8' }}>Grade {s.grade}</small>}
                        <span style={{ ...styles.statusBadge, ...statusStyle(s.willRide === false ? 'absent' : s.status) }}>
                          {statusLabel(s.willRide === false ? 'absent' : s.status)}
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginTop: '0.25rem', fontSize: '0.82rem', color: '#64748b' }}>
                        {s.parentPhone && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                            <Phone size={13} /> {s.parentPhone}
                          </span>
                        )}
                        {s.homeAddress && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                            <MapPin size={13} /> {s.homeAddress}
                          </span>
                        )}
                        {s.homeLat != null && s.homeLng != null && (
                          <a
                            href={`https://www.google.com/maps?q=${s.homeLat},${s.homeLng}`}
                            target="_blank"
                            rel="noreferrer"
                            onClick={e => e.stopPropagation()}
                            style={styles.mapsLink}
                          >
                            📍 Google Maps
                          </a>
                        )}
                      </div>
                    </div>

                    <div onClick={e => e.stopPropagation()} style={{ flexShrink: 0 }}>
                      {s.willRide === false ? (
                        <span style={styles.absentPill}>Absent</span>
                      ) : s.status === 'expected' ? (
                        <button onClick={() => pickup(s.studentId)} style={styles.pickupBtn}>
                          Mark as Picked Up
                        </button>
                      ) : (
                        <span style={{ fontSize: '0.8rem', color: '#64748b', textAlign: 'right', display: 'block' }}>
                          {statusLabel(s.status)}
                          <br />
                          <small style={{ color: '#94a3b8' }}>
                            {s.status === 'arrived' && s.arrivedAt
                              ? new Date(s.arrivedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                              : s.status === 'picked_up' && s.pickedUpAt
                                ? new Date(s.pickedUpAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                                : ''}
                          </small>
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes livePulse {
          0% { box-shadow: 0 0 0 0 rgba(16,185,129,0.5); }
          70% { box-shadow: 0 0 0 8px rgba(16,185,129,0); }
          100% { box-shadow: 0 0 0 0 rgba(16,185,129,0); }
        }
        .leaflet-container { font-family: inherit; }
      `}</style>
    </DashboardShell>
  );
};

/* Token-based styles matching the reference (cards 16px, pills 999, 44px targets). */
const styles = {
  loadingContainer: {
    display: 'flex', flexDirection: 'column', alignItems: 'center',
    justifyContent: 'center', minHeight: '100vh', background: 'var(--nv-frame)'
  },
  subLine: {
    display: 'flex', alignItems: 'center', gap: '1rem', padding: '1.1rem 1.25rem'
  },
  busIcon: {
    width: 52, height: 52, borderRadius: 14, background: 'var(--nv-lavender)',
    color: 'var(--nv-primary)', display: 'flex', alignItems: 'center',
    justifyContent: 'center', flexShrink: 0
  },
  statsRow: { display: 'flex', gap: '1rem', flexWrap: 'wrap' },
  actionRow: { display: 'flex', gap: '0.75rem', flexWrap: 'wrap' },
  actionBtnPrimary: {
    display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
    padding: '11px 20px', minHeight: 44, background: 'var(--nv-primary)', color: '#fff',
    border: 'none', borderRadius: 11, fontWeight: 700, cursor: 'pointer',
    fontFamily: 'inherit', fontSize: 13.5, boxShadow: 'var(--nv-shadow-pop)'
  },
  actionBtnSecondary: {
    display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
    padding: '11px 20px', minHeight: 44, background: 'var(--nv-surface-3)', color: 'var(--nv-primary)',
    border: 'none', borderRadius: 11, fontWeight: 700,
    cursor: 'pointer', fontFamily: 'inherit', fontSize: 13.5
  },
  liveBtnOff: {
    display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
    padding: '11px 20px', minHeight: 44, background: '#fff', color: '#16a34a',
    border: '2px solid #a7dbb8', borderRadius: 11, fontWeight: 700,
    cursor: 'pointer', fontFamily: 'inherit', fontSize: 13.5
  },
  liveBtnOn: {
    display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
    padding: '11px 20px', minHeight: 44, background: '#16a34a', color: '#fff',
    border: 'none', borderRadius: 11, fontWeight: 700, cursor: 'pointer',
    fontFamily: 'inherit', fontSize: 13.5, boxShadow: '0 4px 12px rgba(22,163,74,0.3)'
  },
  liveBanner: {
    display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.85rem 1rem',
    background: '#e7f6ed', border: '1px solid #bfe6cb', borderRadius: 12,
    color: '#16a34a', fontWeight: 600, fontSize: 13
  },
  liveDot: {
    width: 10, height: 10, borderRadius: '50%', background: '#16a34a',
    boxShadow: '0 0 0 0 rgba(16,185,129,0.6)', animation: 'livePulse 1.4s infinite'
  },
  reportCard: { minWidth: 280, padding: 18 },
  cardTitle: { fontSize: 14, fontWeight: 700, color: 'var(--nv-text)', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' },
  historyList: { display: 'flex', flexDirection: 'column', gap: '0.5rem' },
  studentRow: {
    display: 'flex', alignItems: 'center', gap: '0.85rem',
    padding: '9px 11px', background: 'var(--nv-frame)', borderRadius: 11,
    border: '1px solid #f3effa', cursor: 'pointer', transition: 'all 0.15s'
  },
  studentRowActive: {
    background: 'var(--nv-surface-3)', borderColor: 'var(--nv-light)', boxShadow: '0 0 0 3px rgba(147,112,219,0.12)'
  },
  stopBadge: {
    width: 34, height: 34, borderRadius: 10, background: 'var(--nv-grad-brand)',
    color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontWeight: 800, fontSize: 13, flexShrink: 0
  },
  statusBadge: { padding: '4px 10px', borderRadius: 999, fontSize: 11, fontWeight: 700 },
  mapsLink: { color: 'var(--nv-primary)', fontWeight: 700, textDecoration: 'none', fontSize: 12.5 },
  pickupBtn: {
    padding: '9px 14px', minHeight: 40, background: 'var(--nv-primary)', color: '#fff',
    border: 'none', borderRadius: 11, fontWeight: 700, cursor: 'pointer',
    fontFamily: 'inherit', fontSize: 12.5, whiteSpace: 'nowrap'
  },
  absentPill: {
    padding: '5px 12px', background: '#fbe9e9', color: '#dc2626',
    borderRadius: 999, fontWeight: 700, fontSize: 12, whiteSpace: 'nowrap'
  },
  errorBox: {
    display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '1rem',
    background: '#fbe9e9', border: '1px solid #f4caca', borderRadius: 12,
    color: '#dc2626', fontWeight: 600
  },
  emptyState: {
    textAlign: 'center', padding: '3rem 1rem', color: 'var(--nv-text-faint)',
    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem', fontWeight: 600
  }
};

export default BusSupervisorDashboard;
