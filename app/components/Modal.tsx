'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  children: React.ReactNode;
  title?: string;
  maxWidth?: string;
}

export default function Modal({ isOpen, onClose, children, title, maxWidth = '440px' }: ModalProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  if (!mounted || !isOpen) return null;

  return createPortal(
   <div className="modal-portal-overlay" onClick={onClose}>
     <div className="modal-portal-content glass-panel" onClick={e => e.stopPropagation()} style={{ maxWidth }}>
        {title && (
         <div className="modal-portal-header">
           <h3>{title}</h3>
           <button className="modal-close-icon" onClick={onClose} aria-label="Close"><X size={18} strokeWidth={1.5} /></button>
         </div>
        )}
       <div className="modal-portal-body">
          {children}
       </div>
     </div>
     <style jsx>{`
        .modal-portal-overlay {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: rgba(31, 27, 22, 0.45);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 10000;
          animation: modalFadeIn 200ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }

        .modal-portal-content {
          width: 90%;
          background: var(--surface-base);
          border-radius: var(--radius-xl);
          box-shadow: var(--shadow-float);
          border: 1px solid var(--surface-border);
          position: relative;
          padding: 24px;
          animation: modalPopup 280ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }

        .modal-portal-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 1.5rem;
        }

        .modal-close-icon {
          font-size: 1.5rem;
          color: var(--text-muted);
          transition: var(--transition);
          line-height: 1;
        }
        .modal-close-icon:hover {
          color: var(--text-main);
          
        }

        @keyframes modalFadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }

        @keyframes modalPopup {
          from { opacity: 0; transform: scale(0.99) translateY(8px); }
          to { opacity: 1; transform: scale(1) translateY(0); }
        }

        .modal-portal-body {
          display: flex;
          flex-direction: column;
          gap: 1.5rem;
        }
      `}</style>
   </div>,
    document.body
  );
}
