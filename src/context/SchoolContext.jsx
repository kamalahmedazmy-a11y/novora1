import { createContext, useContext, useState, useEffect } from 'react';
import { useAuth } from './AuthContext';

const SchoolContext = createContext();

export const useSchool = () => useContext(SchoolContext);

// Default Novora brand (mirrors --nv-primary in src/styles/theme.css). Used to
// reset the theme when no school / no brandColor is active, so a previous
// school's color never lingers after logout or a school switch.
const DEFAULT_PRIMARY = '#663399';

// Darken a hex color by a factor (0..1) for hover/deep variants so a custom
// brand color still gets a sensible hover state.
const shade = (hex, factor) => {
    const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '');
    if (!m) return hex;
    const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));
    const r = clamp(parseInt(m[1], 16) * factor);
    const g = clamp(parseInt(m[2], 16) * factor);
    const b = clamp(parseInt(m[3], 16) * factor);
    return `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
};

// Apply (or reset) the brand color as CSS custom properties on <html>.
const applyBrandColor = (color) => {
    const root = document.documentElement;
    const primary = color || DEFAULT_PRIMARY;
    root.style.setProperty('--nv-primary', primary);
    root.style.setProperty('--brand', primary);
    root.style.setProperty('--nv-primary-hover', shade(primary, 0.85));
    root.style.setProperty('--nv-primary-deep', shade(primary, 0.55));
};

// Remove the inline overrides entirely so the stylesheet defaults take over.
const resetBrandColor = () => {
    const root = document.documentElement;
    ['--nv-primary', '--brand', '--nv-primary-hover', '--nv-primary-deep'].forEach((v) =>
        root.style.removeProperty(v)
    );
};

export const SchoolProvider = ({ children }) => {
    const { user } = useAuth();
    const [school, setSchool] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let cancelled = false;

        const fetchSchoolInfo = async () => {
            if (user && user.schoolId) {
                try {
                    const token = user.token;
                    const res = await fetch('/api/auth/school', {
                        headers: {
                            Authorization: `Bearer ${token}`
                        }
                    });
                    if (res.ok) {
                        const data = await res.json();
                        if (!cancelled) setSchool(data);
                    } else if (!cancelled) {
                        setSchool(null);
                    }
                } catch (err) {
                    console.error('Failed to fetch school details', err);
                    if (!cancelled) setSchool(null);
                }
            } else if (!cancelled) {
                setSchool(null);
            }
            if (!cancelled) setLoading(false);
        };

        fetchSchoolInfo();
        return () => { cancelled = true; };
    }, [user]);

    // Re-apply branding whenever the loaded school changes (login, school
    // switch). When there is no school or no brandColor, fall back to the
    // default Novora theme so a stale color is never left behind.
    useEffect(() => {
        if (school && school.brandColor) {
            applyBrandColor(school.brandColor);
        } else {
            resetBrandColor();
        }
        return () => {
            // On unmount (e.g. full logout tearing down the provider) reset.
            resetBrandColor();
        };
    }, [school]);

    const branding = {
        name: school?.name || 'Novora',
        logoUrl: school?.settings?.logoUrl || '',
        brandColor: school?.brandColor || DEFAULT_PRIMARY,
        hasCustomBrand: !!(school?.brandColor),
    };

    return (
        <SchoolContext.Provider value={{ school, loading, branding }}>
            {children}
        </SchoolContext.Provider>
    );
};
