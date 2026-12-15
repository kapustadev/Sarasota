'use client';
import { fmtMoney, fmtQty } from '../../lib/format';

import { useState, useEffect } from 'react';
import { Package, Trash2, CreditCard, Flower2, Search } from 'lucide-react';
import { useLanguage } from '../components/LanguageContext';
import { useAuth } from '../components/AuthProvider';

export default function ShowcasePage() {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [products, setProducts] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  
  const [decomposeModalOpen, setDecomposeModalOpen] = useState(false);
  const [selectedDecomposeItem, setSelectedDecomposeItem] = useState<any>(null);
  const [decomposeReason, setDecomposeReason] = useState('Defective');
  const [decomposeCustomReason, setDecomposeCustomReason] = useState('');

  const WRITE_OFF_REASONS = [
    "Theft", "TransportDamage", "Expired", "Defective", "Shortage", "Obsolete",
    "Lost", "Damaged", "SupplierReturn", "ProductionWaste", "Disaster", "AdminWriteOff",
    "QualityFailure", "Spoilage", "BadStorage", "PromoGiveaway", "GiftToCustomer",
    "Complimentary", "FOC", "Marketing", "PromoWriteOff", "GiftWriteOff", "CUSTOM"
  ];

  const { t, language, tr } = useLanguage();
  const { user } = useAuth();
  const userRole = user?.role || 'EMPLOYEE';

  // Show all active showcase items (AVAILABLE + RESERVED), filter out SOLD/DEFECT/DECOMPOSED
  const activeItems = items.filter(i => i.status === 'AVAILABLE' || i.status === 'RESERVED');
  const filteredItems = activeItems.filter(i =>
    i.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  useEffect(() => {
    Promise.all([
      fetch('/api/showcase').then(res => res.json()),
      fetch('/api/products').then(res => res.json())
    ]).then(([showcaseData, productData]) => {
      const itemsData = Array.isArray(showcaseData) ? showcaseData : [];
      setItems(itemsData);
      setProducts(productData);
      setLoading(false);
    });
  }, []);

  const handleSell = async (id: string) => {
    if (userRole === 'DESIGNER') { alert('Действие недоступно для вашей роли.'); return; }
        await fetch('/api/showcase/sell', {
      method: 'POST',
      body: JSON.stringify({ id }),
      headers: { 'Content-Type': 'application/json' }
    });
    setItems(items.map(i => i.id === id ? { ...i, status: 'SOLD' } : i));
  };

  // isDefect=false → "Разобрать": returns stock, NOT a defect, not in write-off analytics
  // isDefect=true  → "Списать":   goods lost, IS a defect, counted in analytics write-offs
  const handleDecompose = async (item: any, isDefect: boolean, reasonText?: string) => {
    if (userRole === 'DESIGNER') { alert('Действие недоступно для вашей роли.'); return; }
        const components = JSON.parse(item.components);
    const actions: Record<string, { returnQty: number, defectQty: number }> = {};
    for (const comp of components) {
      if (isDefect) {
        actions[comp.id] = { returnQty: 0, defectQty: comp.quantity };
      } else {
        actions[comp.id] = { returnQty: comp.quantity, defectQty: 0 };
      }
    }

    await fetch('/api/showcase/decompose', {
      method: 'POST',
      body: JSON.stringify({ id: item.id, actions, isDefect, reason: reasonText }),
      headers: { 'Content-Type': 'application/json' }
    });
    setItems(items.filter(i => i.id !== item.id));
  };

  const executeWriteOff = () => {
    if (!selectedDecomposeItem) return;
    const finalReason = decomposeReason === 'CUSTOM' ? decomposeCustomReason : t(`reason.${decomposeReason}`);
    handleDecompose(selectedDecomposeItem, true, finalReason);
    setDecomposeModalOpen(false);
  };

  const getProductName = (id: string) => {
    const p = products.find(p => p.id === id);
    if (!p) return 'Unknown Item';
    return language === 'EN' && p.nameEn ? p.nameEn : p.name;
  };

  if (loading) return (
   <div className="loader fade-in">
     <div className="spinner"></div>
     <span>{t('showcase.loading')}</span>
   </div>
  );

  return (
   <div className="fade-in">
     <header className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
       <div className="title-section" style={{ flex: '1 1 auto' }}>
         <h1 style={{ margin: 0 }}>{t('showcase.title')}</h1>
         <p className="subtitle" style={{ margin: '0.25rem 0 0 0' }}>{t('showcase.subtitle')}</p>
       </div>
       <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
         <span className="badge badge-green" style={{ textTransform: 'none', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
           <Flower2 size={16} strokeWidth={1.5} /> {tr('На витрине', 'On display')}: {activeItems.length}
         </span>
       </div>
     </header>

     <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
       <div style={{ position: 'relative', flex: 1, minWidth: '200px' }}>
         <Search size={16} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
         <input
            type="text"
            placeholder={tr('Поиск по букетам...', 'Search bouquets…')}
            className="input-field"
            style={{ width: '100%', paddingLeft: '2.5rem' }}
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
          />
       </div>
     </div>

      {filteredItems.length === 0 ? (
       <div className="glass-card" style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}>
         <div style={{ marginBottom: '1rem', opacity: 0.5, display: 'flex', justifyContent: 'center' }}>
           <Flower2 size={48} />
         </div>
         <p>{searchQuery ? tr('Ничего не найдено', 'Nothing found') : t('showcase.empty')}</p>
       </div>
      ) : (
       <div className="showcase-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(280px, 100%), 1fr))', gap: '1.5rem' }}>
          {filteredItems.map((item: any, index: number) => {
            const components = JSON.parse(item.components);
            return (
             <div key={item.id} className={`glass-card fade-in delay-${(index % 3) + 1}`} style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
               <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                 <h3 style={{ fontSize: '1.25rem', margin: 0 }}>{item.name}</h3>
                 <span style={{ fontSize: '1.25rem', fontWeight: 'bold', color: 'var(--primary)' }}>
                    {fmtMoney(item.retailPrice)}
                 </span>
               </div>

               <div style={{ background: 'rgba(0,0,0,0.02)', padding: '1rem', borderRadius: 'var(--radius-sm)' }}>
                 <h4 style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>{tr('Состав:', 'Composition:')}</h4>
                 <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.9rem' }}>
                    {components.map((comp: any, i: number) => (
                     <li key={i} style={{ display: 'flex', justifyContent: 'space-between' }}>
                       <span>{getProductName(comp.id)}</span>
                       <span style={{ fontWeight: 600, color: 'var(--text-muted)' }}>x{comp.quantity}</span>
                     </li>
                    ))}
                 </ul>
               </div>

               <div className="showcase-buttons" style={{ display: 'flex', gap: '0.5rem', marginTop: 'auto', flexWrap: 'wrap' }}>
                 <button
                    onClick={() => handleDecompose(item, false)}
                    className="btn btn-secondary"
                   
                    style={{ flex: 1, padding: '0.5rem', minWidth: '100px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem' }}
                    title={tr('Разобрать букет — ингредиенты вернутся на склад', 'Disassemble bouquet — ingredients return to stock')}
                  >
                   <Package size={16} /> {tr('Разобрать', 'Disassemble')}
                 </button>
                 <button
                    onClick={() => {
                      setSelectedDecomposeItem(item);
                      setDecomposeReason('Defective');
                      setDecomposeCustomReason('');
                      setDecomposeModalOpen(true);
                    }}
                    className="btn btn-secondary"
                   
                    style={{ flex: 1, padding: '0.5rem', minWidth: '100px', color: 'var(--error)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem' }}
                    title={tr('Списать в брак — ингредиенты не возвращаются, фиксируется в аналитике', 'Write off as defective — ingredients are not returned')}
                  >
                   <Trash2 size={16} /> {tr('Списать', 'Write off')}
                 </button>
                 <button
                    onClick={() => handleSell(item.id)}
                    className="btn btn-primary"
                   
                    style={{ flex: '1 1 100%', padding: '0.5rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem' }}
                  >
                   <CreditCard size={16} /> {tr('Продать', 'Sell')}
                 </button>
               </div>
             </div>
            );
          })}
       </div>
      )}

      {decomposeModalOpen && (
       <div className="modal-overlay fade-in">
         <div className="modal-content glass-card" style={{ maxWidth: '400px' }}>
           <h2 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}><Trash2 size={24} /> {tr('Списание букета', 'Write off bouquet')}</h2>
           <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '1rem' }}>
              Вы собираетесь списать букет <strong>{selectedDecomposeItem?.name}</strong>. Выберите причину списания.
           </p>

           <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
             <div>
               <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)', display: 'block', marginBottom: '0.35rem' }}>
                  {tr('Причина списания', 'Write-off reason')}
               </label>
               <select 
                  value={decomposeReason} 
                  onChange={e => setDecomposeReason(e.target.value)} 
                  className="input-field"
                  style={{ width: '100%' }}
                >
                  {WRITE_OFF_REASONS.map(r => (
                   <option key={r} value={r}>{t(`reason.${r}`)}</option>
                  ))}
               </select>
             </div>

              {decomposeReason === 'CUSTOM' && (
               <div>
                 <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)', display: 'block', marginBottom: '0.35rem' }}>
                    {tr('Укажите причину (свой вариант)', 'Specify a reason')}
                 </label>
                 <input 
                    type="text" 
                    placeholder={tr('Введите причину...', 'Enter a reason…')} 
                    value={decomposeCustomReason} 
                    onChange={e => setDecomposeCustomReason(e.target.value)} 
                    className="input-field" 
                    style={{ width: '100%' }}
                  />
               </div>
              )}
           </div>

           <div className="modal-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem', paddingTop: '1rem', borderTop: '1px solid var(--surface-border)' }}>
             <button className="btn btn-secondary" onClick={() => setDecomposeModalOpen(false)}>{tr('Отмена', 'Cancel')}</button>
             <button 
                className="btn btn-primary" 
                onClick={executeWriteOff}
               
                style={{ background: 'hsl(350, 75%, 50%)', borderColor: 'hsl(350, 75%, 45%)', color: '#fff', fontWeight: 600 }}
              >
                {tr('Подтвердить списание', 'Confirm write-off')}
             </button>
           </div>
         </div>
       </div>
      )}

     <style jsx>{`
        .loader { height: 60vh; display: flex; flex-direction: column; gap: 1rem; align-items: center; justify-content: center; font-weight: 600; color: var(--primary); }
        .spinner { width: 30px; height: 30px; border: 2px solid rgba(0,0,0,0.1); border-top-color: var(--primary); border-radius: 50%; animation: spin 1s linear infinite; }
        @keyframes spin { to { transform: rotate(360deg); } }
        
        @media (max-width: 768px) {
          .showcase-grid { grid-template-columns: 1fr !important; }
        }
        @media (max-width: 480px) {
          .showcase-buttons { flex-direction: column !important; flex-wrap: nowrap !important; }
          .showcase-buttons button { width: 100% !important; margin: 0 !important; flex: none !important; }
        }
        .modal-overlay { position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.6); display: flex; align-items: center; justify-content: center; z-index: 1000; padding: 1rem; }
        .modal-content { padding: 2rem; width: 100%; max-width: 600px; display: flex; flex-direction: column; gap: 1.5rem; background: #ffffff; border-radius: var(--radius-lg); box-shadow: 0 10px 30px rgba(0,0,0,0.2); }
        .modal-content h2 { font-size: 1.5rem; margin: 0; color: var(--text-main); }
      `}</style>
   </div>
  );
}
