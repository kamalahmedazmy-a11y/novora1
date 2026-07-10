import React, { useState } from 'react';
import { Search, Bell, Menu, TrendingUp, TrendingDown } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import LanguageToggle from '../common/LanguageToggle';
import NotificationBell from '../common/NotificationBell';

/* ============================================================
   Novora Core shared components — the ONLY place dashboard
   chrome is defined. Every Core role (teacher / student /
   school admin / super admin / parent / bus staff) renders
   through these so the design stays identical everywhere.
   Novora Kids never imports from this file.
   ============================================================ */

const initialsOf = (name = '') =>
    name.split(' ').filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase()).join('') || '?';

// Rounded-square gradient avatar (reference topbar/table anatomy).
export const AvatarBadge = ({ name, size = 40, radius }) => (
    <div
        className="nv-avatar-badge"
        style={{ width: size, height: size, borderRadius: radius ?? Math.round(size * 0.3), fontSize: Math.max(11, size * 0.35) }}
    >
        {initialsOf(name)}
    </div>
);

// Status pill. tone: purple | success | warn | danger | info | neutral | cream
export const Badge = ({ tone = 'purple', children, style }) => (
    <span className={`nv-badge nv-badge--${tone}`} style={style}>{children}</span>
);

// Thin purple-gradient progress bar (radius 999).
export const ProgressBar = ({ value = 0, height = 7, style }) => (
    <div className="nv-progress" style={{ height, ...style }}>
        <i style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
);

// Search input (topbar / list filters).
export const SearchInput = ({ value, onChange, placeholder, style }) => (
    <label className="nv-search" style={style}>
        <Search size={16} color="#9b8fb0" />
        <input type="text" value={value} onChange={onChange} placeholder={placeholder} />
    </label>
);

// Reference card: white, 1px border, radius 16, padding 18.
export const Card = ({ title, action, children, className = '', style, bodyStyle }) => (
    <div className={`nv-card ${className}`} style={style}>
        {(title || action) && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 14 }}>
                {title && <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--nv-text)' }}>{title}</div>}
                {action}
            </div>
        )}
        <div style={bodyStyle}>{children}</div>
    </div>
);

// Stat card. variant: lavender (default) | gradient | white
export const StatCard = ({ icon, value, suffix, label, delta, deltaUp, variant = 'lavender' }) => (
    <div className={`nv-stat ${variant === 'gradient' ? 'nv-stat--gradient' : ''} ${variant === 'white' ? 'nv-stat--white' : ''}`}>
        <div className="nv-stat__row">
            <div className="nv-stat__icon">{icon}</div>
            {delta != null && (
                <span className={`nv-stat__delta ${deltaUp === true ? 'nv-stat__delta--up' : ''} ${deltaUp === false ? 'nv-stat__delta--down' : ''}`}>
                    {deltaUp === true && <TrendingUp size={12} />}
                    {deltaUp === false && <TrendingDown size={12} />}
                    {delta}
                </span>
            )}
        </div>
        <div className="nv-stat__value">{value}{suffix && <span>{suffix}</span>}</div>
        <div className="nv-stat__label">{label}</div>
    </div>
);

export const StatGrid = ({ children }) => <div className="nv-stats">{children}</div>;

// Unified data table. columns: [{ key, header, render?(row), width? }]
// Scrolls horizontally inside its container on narrow screens.
export const DataTable = ({ columns, rows, rowKey = (r, i) => r._id || i, empty }) => (
    <div className="nv-tablewrap">
        {(!rows || rows.length === 0) ? (
            <p style={{ color: 'var(--nv-text-faint)', fontSize: 13.5, fontWeight: 600, padding: '18px 4px', margin: 0 }}>{empty}</p>
        ) : (
            <table className="nv-table">
                <thead>
                    <tr>
                        {columns.map(c => <th key={c.key} style={c.width ? { width: c.width } : undefined}>{c.header}</th>)}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row, i) => (
                        <tr key={rowKey(row, i)}>
                            {columns.map(c => <td key={c.key}>{c.render ? c.render(row) : row[c.key]}</td>)}
                        </tr>
                    ))}
                </tbody>
            </table>
        )}
    </div>
);

// Person cell for tables: avatar + name (+ optional sub line).
export const PersonCell = ({ name, sub }) => (
    <div className="nv-personcell">
        <AvatarBadge name={name} size={30} radius={9} />
        <div style={{ minWidth: 0 }}>
            <strong style={{ display: 'block' }}>{name}</strong>
            {sub && <span style={{ fontSize: 11, color: 'var(--nv-text-faint)', fontWeight: 600 }}>{sub}</span>}
        </div>
    </div>
);

/* ============================================================
   DashboardShell — sidebar + topbar + content.
   nav: [{ id, label, icon: <svg/>, divider? }]
   On <1024px the sidebar becomes an off-canvas drawer.
   ============================================================ */
export const DashboardShell = ({
    nav = [],
    active,
    onNavigate,
    roleLabel,
    userName,
    onLogout,
    logoutLabel,
    searchValue,
    onSearchChange,
    searchPlaceholder,
    sidebarFoot,
    showBell = true,
    children,
}) => {
    const { t } = useLocale();
    const [drawerOpen, setDrawerOpen] = useState(false);

    const go = (id) => {
        setDrawerOpen(false);
        onNavigate?.(id);
    };

    return (
        <div className={`nv-shell ${drawerOpen ? 'drawer-open' : ''}`}>
            <div className="nv-drawer-overlay" onClick={() => setDrawerOpen(false)} />

            <aside className="nv-sidebar">
                <div className="nv-sidebar__logo">
                    <img src="/novora-logo.png" alt="Novora" />
                </div>
                <nav className="nv-nav">
                    {nav.map(item => item.divider ? (
                        <div key={item.id} style={{ height: 1, background: 'var(--nv-border)', margin: '10px 6px' }} />
                    ) : (
                        <button
                            key={item.id}
                            className={`nv-nav-item ${active === item.id ? 'active' : ''}`}
                            onClick={() => go(item.id)}
                        >
                            {item.icon}
                            <span>{item.label}</span>
                        </button>
                    ))}
                </nav>
                {sidebarFoot && <div className="nv-sidebar__foot">{sidebarFoot}</div>}
                {onLogout && (
                    <button
                        className="nv-nav-item"
                        style={{ marginTop: sidebarFoot ? 10 : 'auto', color: '#b3403a' }}
                        onClick={onLogout}
                    >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5M21 12H9" /></svg>
                        <span>{logoutLabel || t('common.logout')}</span>
                    </button>
                )}
            </aside>

            <div className="nv-maincol">
                <header className="nv-topbar">
                    <button className="nv-burger" onClick={() => setDrawerOpen(true)} aria-label="Menu">
                        <Menu size={20} />
                    </button>

                    {onSearchChange ? (
                        <SearchInput value={searchValue} onChange={onSearchChange} placeholder={searchPlaceholder || t('common.search')} />
                    ) : <div style={{ flex: 1 }} />}

                    <div className="nv-topbar__end">
                        {roleLabel && (
                            <span className="nv-role-pill">
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2L9.2 8.6 2 9.2l5.5 4.7L5.8 21 12 17l6.2 4-1.7-7.1L22 9.2l-7.2-.6z" /></svg>
                                <span className="nv-role-label">{roleLabel}</span>
                            </span>
                        )}
                        <LanguageToggle />
                        {showBell && <NotificationBell />}
                        {userName && <AvatarBadge name={userName} />}
                    </div>
                </header>

                <main className="nv-content">{children}</main>
            </div>
        </div>
    );
};

export const PageTitle = ({ title, sub, action }) => (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' }}>
        <div>
            <h1 className="nv-page-title">{title}</h1>
            {sub && <p className="nv-page-sub">{sub}</p>}
        </div>
        {action}
    </div>
);
