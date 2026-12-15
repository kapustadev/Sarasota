'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLanguage } from './LanguageContext';
import { useAuth } from './AuthProvider';
import {
  Flower2, Settings, LogOut, Bell, Menu, X, ChevronDown,
  Warehouse, ShoppingBag, Store, Scissors, Truck, BarChart3, Receipt,
} from 'lucide-react';

const NAV = [
  { href: '/', key: 'nav.stock', Icon: Warehouse },
  { href: '/wp-products', key: 'nav.wp-products', Icon: ShoppingBag },
  { href: '/showcase', key: 'nav.showcase', Icon: Store },
  { href: '/assembly', key: 'nav.assembly', Icon: Scissors },
  { href: '/purchases', key: 'nav.purchases', Icon: Truck },
  { href: '/analytics', key: 'nav.analytics', Icon: BarChart3 },
  { href: '/expenses', key: 'nav.expenses', Icon: Receipt },
];

export default function Header() {
  const { t, language, setLanguage } = useLanguage();
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);

  useEffect(() => {
    if (!isUserMenuOpen && !isNotifOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('.desktop-user-section')) setIsUserMenuOpen(false);
      if (!target.closest('.notif-wrap')) setIsNotifOpen(false);
    };
    document.addEventListener('click', handleOutsideClick);
    return () => document.removeEventListener('click', handleOutsideClick);
  }, [isUserMenuOpen, isNotifOpen]);

  const fetchNotifications = async () => {
    try {
      const res = await fetch('/api/notifications');
      if (res.ok) {
        const data = await res.json();
        
        // Read directly from localStorage to ensure we use the absolute freshest settings
        let currentSettings = {
          enableSales: true,
          enableLowStock: true,
          enableOperations: true,
          categories: {
            FLOWER: true,
            GIFT: true,
            PACKAGING: true,
            MATERIAL: true
          }
        };

        const saved = localStorage.getItem('sarasota_notification_settings');
        if (saved) {
          try {
            currentSettings = JSON.parse(saved);
          } catch (e) {}
        }

        // Apply filters based on currentSettings
        const filtered = data.filter((n: any) => {
          if (n.type === 'NEW_SALE') {
            return currentSettings.enableSales;
          }
          if (n.type === 'OPERATIONS') {
            return currentSettings.enableOperations !== false;
          }
          if (n.type === 'LOW_STOCK') {
            if (!currentSettings.enableLowStock) return false;
            const cat = n.metadata?.category;
            if (cat && currentSettings.categories) {
              return (currentSettings.categories as any)[cat] !== false;
            }
          }
          return true;
        });

        // Set notifications and check for new ones to play chime
        setNotifications(prev => {
          // If we had notifications, and now we loaded more, play the sound!
          if (prev.length > 0 && filtered.length > prev.length) {
            const soundAlerts = localStorage.getItem('sarasota_sound_alerts') !== 'false';
            if (soundAlerts) {
              try {
                const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
                
                const osc1 = ctx.createOscillator();
                const gain1 = ctx.createGain();
                osc1.connect(gain1);
                gain1.connect(ctx.destination);
                osc1.type = 'sine';
                osc1.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
                gain1.gain.setValueAtTime(0.08, ctx.currentTime);
                gain1.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
                osc1.start(ctx.currentTime);
                osc1.stop(ctx.currentTime + 0.3);

                const osc2 = ctx.createOscillator();
                const gain2 = ctx.createGain();
                osc2.connect(gain2);
                gain2.connect(ctx.destination);
                osc2.type = 'sine';
                osc2.frequency.setValueAtTime(880, ctx.currentTime + 0.12); // A5
                gain2.gain.setValueAtTime(0.08, ctx.currentTime + 0.12);
                gain2.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.42);
                osc2.start(ctx.currentTime + 0.12);
                osc2.stop(ctx.currentTime + 0.42);
              } catch (soundErr) {
                console.error('Audio chime error:', soundErr);
              }
            }
          }
          return filtered;
        });

        const lastViewed = localStorage.getItem('last_notifications_viewed') || '0';
        const unread = filtered.filter((n: any) => new Date(n.createdAt).getTime() > parseInt(lastViewed)).length;
        setUnreadCount(unread);
      }
    } catch (e) {
      console.error('Error fetching notifications:', e);
    }
  };

  useEffect(() => {
    if (user) {
      fetchNotifications();
      const interval = setInterval(fetchNotifications, 45000);

      // Listen for custom 'storage' event to instantly trigger notification refetch when settings update
      const handleStorageUpdate = () => {
        fetchNotifications();
      };
      window.addEventListener('storage', handleStorageUpdate);

      return () => {
        clearInterval(interval);
        window.removeEventListener('storage', handleStorageUpdate);
      };
    }
  }, [user]);

  const handleToggleNotifications = () => {
    setIsNotifOpen(!isNotifOpen);
    if (!isNotifOpen) {
      setUnreadCount(0);
      localStorage.setItem('last_notifications_viewed', String(Date.now()));
    }
  };


  useEffect(() => {
    setIsMenuOpen(false);
    setIsNotifOpen(false);
    setIsUserMenuOpen(false);
  }, [pathname]);

  if (pathname === '/login' || !user) return null;

  const visibleNav = NAV.filter((item) => user.role !== 'EMPLOYEE' || (item.href !== '/analytics' && item.href !== '/expenses'));
  const current = visibleNav.find((item) => item.href === pathname);
  const pageTitle = pathname === '/settings'
    ? (language === 'RU' ? 'Настройки' : 'Settings')
    : current ? t(current.key) : 'Sarasota Flowers';
  const initials = (user.name || user.username || '?')
    .split(/\s+/).map((w: string) => w[0]).slice(0, 2).join('').toUpperCase();

  return (
    <>
      <div className={`sidebar-scrim ${isMenuOpen ? 'open' : ''}`} onClick={() => setIsMenuOpen(false)} />
      <aside className={`app-sidebar ${isMenuOpen ? 'open' : ''}`}>
        <Link href="/" className="sidebar-logo" onClick={() => setIsMenuOpen(false)}>
          <span className="logo-mark"><Flower2 size={19} strokeWidth={1.8} /></span>
          <span>
            <span className="logo-name">Sarasota <em>Flowers</em></span>
            <span className="logo-sub" style={{ display: 'block' }}>
              {language === 'RU' ? 'Панель магазина' : 'Shop panel'}
            </span>
          </span>
          <button className="sidebar-close" aria-label="Close menu" onClick={(e) => { e.preventDefault(); setIsMenuOpen(false); }}>
            <X size={20} />
          </button>
        </Link>

        <nav className="main-nav">
          {visibleNav.map(({ href, key, Icon }) => (
            <Link key={href} href={href} className={`nav-item ${pathname === href ? 'active' : ''}`}>
              <Icon size={19} strokeWidth={1.7} />
              {t(key)}
            </Link>
          ))}
        </nav>

        <div className="sidebar-foot">
          <Link href="/settings" className={`nav-item ${pathname === '/settings' ? 'active' : ''}`}>
            <Settings size={19} strokeWidth={1.7} />
            {language === 'RU' ? 'Настройки' : 'Settings'}
          </Link>
          <button className="nav-item" onClick={logout} style={{ textAlign: 'left', width: '100%' }}>
            <LogOut size={19} strokeWidth={1.7} />
            {language === 'RU' ? 'Выйти' : 'Log out'}
          </button>
          <div className="sidebar-user">
            <span className="avatar">{initials}</span>
            <span style={{ minWidth: 0 }}>
              <span className="u-name" style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {user.name || user.username}
              </span>
              <span className="u-role">
                <span className="dot" />
                {t('role.only.' + user.role.toLowerCase())}
              </span>
            </span>
          </div>
        </div>
      </aside>

      <header className="app-topbar">
        <button className="hamburger-btn" onClick={() => setIsMenuOpen(true)} aria-label="Open menu">
          <Menu size={20} />
        </button>
        <div className="topbar-title">
          <h2>{pageTitle}</h2>
          <div className="topbar-crumbs">Sarasota Flowers / <b>{pageTitle}</b></div>
        </div>

        <div className="topbar-actions">
          <div className="lang-toggle">
            <button className={language === 'RU' ? 'on' : ''} onClick={() => setLanguage('RU')}>RU</button>
            <button className={language === 'EN' ? 'on' : ''} onClick={() => setLanguage('EN')}>EN</button>
          </div>

          <div className="notif-wrap" style={{ position: 'relative' }}>
            <button
              className="icon-btn"
              onClick={handleToggleNotifications}
              title={language === 'RU' ? 'Уведомления' : 'Notifications'}
            >
              <Bell size={18} strokeWidth={1.7} />
              {unreadCount > 0 && <span className="pulse-badge" />}
            </button>
            {isNotifOpen && (
              <div className="dropdown-panel notifications-dropdown pop-in">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--surface-border)', paddingBottom: '0.5rem', marginBottom: '0.5rem' }}>
                  <span style={{ fontWeight: 700, fontSize: '0.92rem' }}>
                    {language === 'RU' ? 'Уведомления' : 'Notifications'}
                  </span>
                  <button onClick={() => setIsNotifOpen(false)} style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                    {language === 'RU' ? 'Закрыть' : 'Close'}
                  </button>
                </div>
                {notifications.length === 0 ? (
                  <div style={{ padding: '2rem 1rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                    {language === 'RU' ? 'Нет новых уведомлений' : 'No new notifications'}
                  </div>
                ) : (
                  notifications.map((n) => (
                    <div
                      key={n.id}
                      style={{
                        padding: '0.65rem 0.75rem', borderRadius: 'var(--radius-md)', marginBottom: '0.4rem',
                        background: n.type === 'LOW_STOCK' ? '#fef3f2' : 'var(--primary-soft)',
                        border: `1px solid ${n.type === 'LOW_STOCK' ? '#fecdca' : 'rgba(74,158,47,0.3)'}`,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontWeight: 700, fontSize: '0.82rem', color: n.type === 'LOW_STOCK' ? 'var(--error)' : 'var(--primary-hover)' }}>
                          {n.title[language]}
                        </span>
                        <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                          {new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <p style={{ margin: '0.15rem 0 0', fontSize: '0.8rem', lineHeight: 1.4 }}>{n.message[language]}</p>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          <div className="desktop-user-section" style={{ position: 'relative' }}>
            <button
              className="role-badge"
              onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); setIsUserMenuOpen(!isUserMenuOpen); }}
            >
              <span className="avatar" style={{ width: 26, height: 26, fontSize: '0.68rem' }}>{initials}</span>
              <span>{user.name || user.username}</span>
              <ChevronDown size={14} style={{ transform: isUserMenuOpen ? 'rotate(180deg)' : 'none', transition: 'transform 180ms var(--ease)', opacity: 0.7 }} />
            </button>
            {isUserMenuOpen && (
              <div className="dropdown-panel pop-in" style={{ width: 200 }}>
                <div style={{ padding: '0.45rem 0.7rem 0.6rem', borderBottom: '1px solid var(--surface-border)', marginBottom: '0.35rem' }}>
                  <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>{user.name || user.username}</div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{t('role.only.' + user.role.toLowerCase())}</div>
                </div>
                <Link href="/settings" className="user-menu-item" onClick={() => setIsUserMenuOpen(false)}>
                  <Settings size={16} /> {language === 'RU' ? 'Настройки' : 'Settings'}
                </Link>
                <button className="user-menu-item" onClick={logout} style={{ color: 'var(--error)' }}>
                  <LogOut size={16} /> {language === 'RU' ? 'Выйти' : 'Log out'}
                </button>
              </div>
            )}
          </div>
        </div>
      </header>
    </>
  );
}
