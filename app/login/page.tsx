'use client';

import { Flower2 } from 'lucide-react';

import { useState } from 'react';
import { useAuth } from '../components/AuthProvider';
import { useLanguage } from '../components/LanguageContext';

export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const { tr } = useLanguage();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });

      const data = await res.json();
      
      if (!res.ok) {
        setError(tr('Неверный логин или пароль', 'Invalid username or password'));
      } else {
        login(data.user);
      }
    } catch (e) {
      setError(tr('Ошибка сети. Проверьте подключение.', 'Network error. Check your connection.'));
    } finally {
      setLoading(false);
    }
  };

  return (
   <div className="login-container fade-in">
     <div className="login-card">
       <div className="login-brand">
         <div className="logo-mark"><Flower2 size={26} strokeWidth={1.8} /></div>
         <h1>Sarasota <em>Flowers</em></h1>
         <p>{tr('Склад, витрина, сборка букетов, закупки и аналитика магазина в одной панели.', 'Stock, showcase, bouquet assembly, purchases and shop analytics in one panel.')}</p>
       </div>
       <div className="login-main">
       <div className="login-header">
         <h2>{tr('Вход в панель', 'Sign in')}</h2>
         <p>{tr('Введите логин и пароль сотрудника', 'Enter your staff username and password')}</p>
       </div>

       <form onSubmit={handleLogin} className="login-form">
          {error && <div className="error-message">{error}</div>}
          
         <div className="form-group">
           <label>{tr('Логин', 'Username')}</label>
           <input 
              type="text" 
              className="input-field" 
              placeholder={tr('Введите ваш логин', 'Enter your username')}
              value={username}
              onChange={e => setUsername(e.target.value)}
              required
            />
         </div>

         <div className="form-group">
           <label>{tr('Пароль', 'Password')}</label>
           <input 
              type="password" 
              className="input-field" 
              placeholder={tr('Введите ваш пароль', 'Enter your password')}
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
            />
         </div>

         <button type="submit" className="btn btn-primary w-full" disabled={loading}>
            {loading ? tr('Вход…', 'Signing in…') : tr('Войти', 'Sign in')}
         </button>
       </form>
       </div>
     </div>

     <style jsx>{`
        .login-container { min-height: 100vh; display: flex; align-items: center; justify-content: center; background: var(--bg-deep); padding: 1rem; }
        .login-card { width: 100%; max-width: 860px; display: grid; grid-template-columns: 1fr 1fr; background: var(--surface-base); border: 1px solid var(--surface-border); border-radius: var(--radius-xl); box-shadow: var(--shadow-float); overflow: hidden; }
        .login-brand { background: var(--primary-soft); padding: 3rem 2.5rem; display: flex; flex-direction: column; justify-content: center; gap: 1rem; }
        .login-brand .logo-mark { width: 52px; height: 52px; border-radius: 14px; background: var(--primary); color: #fff; display: flex; align-items: center; justify-content: center; box-shadow: 0 6px 16px rgba(74,158,47,0.3); }
        .login-brand h1 { font-size: 1.9rem; font-weight: 700; }
        .login-brand h1 em { font-style: normal; color: var(--primary); }
        .login-brand p { color: var(--text-secondary); font-size: 0.95rem; max-width: 300px; }
        .login-main { padding: 3rem 2.5rem; display: flex; flex-direction: column; justify-content: center; gap: 1.75rem; }
        .login-header h2 { font-size: 1.35rem; margin-bottom: 4px; }
        .login-header p { color: var(--text-muted); font-size: 0.9rem; }
        .login-form { display: flex; flex-direction: column; gap: 1.1rem; }
        .form-group { display: flex; flex-direction: column; gap: 0.45rem; }
        .form-group label { font-size: 0.85rem; font-weight: 600; color: var(--text-secondary); }
        .error-message { background: #fef3f2; color: var(--error); padding: 0.75rem; border-radius: var(--radius-md); font-size: 0.85rem; font-weight: 600; text-align: center; border: 1px solid #fecdca; }
        .w-full { width: 100%; padding: 0.8rem; font-size: 0.98rem; margin-top: 0.35rem; }
        @media (max-width: 720px) {
          .login-card { grid-template-columns: 1fr; max-width: 430px; }
          .login-brand { padding: 1.75rem 1.75rem 1.25rem; gap: 0.6rem; }
          .login-brand h1 { font-size: 1.45rem; }
          .login-brand p { display: none; }
          .login-main { padding: 1.5rem 1.75rem 2rem; }
        }
      `}</style>
   </div>
  );
}
